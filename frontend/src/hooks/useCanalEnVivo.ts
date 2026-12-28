import { useCallback, useEffect, useRef, useState } from 'react';
import {
  obtenerConfigCanal,
  obtenerGrupos,
  obtenerResultadosVivo,
  registrarCorte as apiRegistrarCorte,
} from '../api';
import type {
  ConfigCanal,
  CorteResumen,
  EstadoConexion,
  Grupo,
  SnapshotVotos,
} from '../types';

const MAX_INTENTOS = 8;
const ESPERA_INICIAL_MS = 1000;
const ESPERA_MAXIMA_MS = 15000;

function esSnapshot(valor: unknown): valor is SnapshotVotos {
  if (!valor || typeof valor !== 'object') return false;
  const candidato = valor as Partial<SnapshotVotos>;
  return (
    typeof candidato.votos === 'object' &&
    candidato.votos !== null &&
    typeof candidato.totalVotos === 'number'
  );
}

export interface CanalEnVivo {
  grupos: Grupo[];
  config: ConfigCanal | null;
  snapshot: SnapshotVotos | null;
  estado: EstadoConexion;
  cargando: boolean;
  errorCarga: string | null;
  registrarCorte: (votos: Record<string, number>) => Promise<CorteResumen>;
}

/**
 * Flujo en vivo similar al del proyecto original:
 * 1. Carga inicial por HTTP (grupos, configuración del canal y último total en Dynamo).
 * 2. Consulta `/api/config/canal-en-vivo` y abre un WebSocket plano contra la URL
 *    que indique el backend (`?idEleccion=...`).
 * 3. Queda a la escucha: cada mensaje del backend es un snapshot de totales que
 *    reemplaza al anterior. Al reconectar vuelve a pedir el snapshot por HTTP para
 *    cubrir el hueco, con backoff exponencial y límite de intentos.
 */
export function useCanalEnVivo(): CanalEnVivo {
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [config, setConfig] = useState<ConfigCanal | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotVotos | null>(null);
  const [estado, setEstado] = useState<EstadoConexion>('desconectado');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const idEleccionRef = useRef<string | null>(null);

  const aplicarSnapshot = useCallback((entrante: unknown) => {
    if (!esSnapshot(entrante)) return;
    const esperado = idEleccionRef.current;
    if (esperado && entrante.idEleccion && entrante.idEleccion !== esperado) {
      return; // Mensaje de otra elección: se descarta.
    }
    setSnapshot(entrante);
  }, []);

  useEffect(() => {
    let cancelado = false;

    const cargar = async () => {
      setCargando(true);
      setErrorCarga(null);
      try {
        const [gruposCargados, configCargada, snapshotInicial] = await Promise.all([
          obtenerGrupos(),
          obtenerConfigCanal(),
          obtenerResultadosVivo(),
        ]);
        if (cancelado) return;
        idEleccionRef.current = configCargada.idEleccion;
        setGrupos(gruposCargados);
        setConfig(configCargada);
        setSnapshot(snapshotInicial);
      } catch (error) {
        if (cancelado) return;
        setErrorCarga(
          error instanceof Error ? error.message : 'No se pudieron cargar los datos.',
        );
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    void cargar();
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (!config?.webSocketUrl) return;

    let cerradoAProposito = false;
    let socket: WebSocket | null = null;
    let temporizador: number | null = null;
    let intentos = 0;

    const programarReintento = () => {
      intentos += 1;
      if (intentos >= MAX_INTENTOS) {
        setEstado('no-disponible');
        return;
      }
      setEstado('desconectado');
      const espera = Math.min(
        ESPERA_INICIAL_MS * 2 ** (intentos - 1),
        ESPERA_MAXIMA_MS,
      );
      temporizador = window.setTimeout(abrirSocket, espera);
    };

    const abrirSocket = () => {
      if (cerradoAProposito) return;

      const separador = config.webSocketUrl.includes('?') ? '&' : '?';
      const url = `${config.webSocketUrl}${separador}idEleccion=${encodeURIComponent(
        config.idEleccion,
      )}`;

      setEstado('conectando');
      try {
        socket = new WebSocket(url);
      } catch {
        programarReintento();
        return;
      }

      socket.onopen = () => {
        intentos = 0;
        setEstado('conectado');
        // Al (re)conectar, cubre cualquier mensaje perdido mientras estuvo caído.
        obtenerResultadosVivo().then(aplicarSnapshot).catch(() => undefined);
      };

      socket.onmessage = (evento) => {
        if (typeof evento.data !== 'string') return;
        try {
          aplicarSnapshot(JSON.parse(evento.data));
        } catch {
          // Mensaje malformado: se descarta.
        }
      };

      socket.onerror = () => {
        if (!cerradoAProposito) setEstado('error');
      };

      socket.onclose = () => {
        if (cerradoAProposito) return;
        programarReintento();
      };
    };

    abrirSocket();

    return () => {
      cerradoAProposito = true;
      if (temporizador !== null) window.clearTimeout(temporizador);
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close();
      }
    };
  }, [config, aplicarSnapshot]);

  const registrarCorte = useCallback(
    async (votos: Record<string, number>): Promise<CorteResumen> => {
      const respuesta = await apiRegistrarCorte(votos);
      aplicarSnapshot(respuesta.resultado);
      return respuesta.corte;
    },
    [aplicarSnapshot],
  );

  return {
    grupos,
    config,
    snapshot,
    estado,
    cargando,
    errorCarga,
    registrarCorte,
  };
}
