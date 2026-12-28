import type {
  ConfigCanal,
  CorteResumen,
  Grupo,
  RespuestaUrnas,
  SnapshotVotos,
} from './types';

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5001').replace(
  /\/+$/,
  '',
);

async function pedir<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_URL}${ruta}`, {
      headers: { 'Content-Type': 'application/json' },
      ...opciones,
    });
  } catch {
    throw new Error('No se pudo conectar con el backend.');
  }

  const texto = await respuesta.text();
  let cuerpo: unknown = null;
  if (texto) {
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      cuerpo = null;
    }
  }

  if (!respuesta.ok) {
    const mensaje =
      cuerpo && typeof cuerpo === 'object' && 'error' in cuerpo
        ? String((cuerpo as { error: unknown }).error)
        : `Error del servidor (HTTP ${respuesta.status}).`;
    throw new Error(mensaje);
  }

  return cuerpo as T;
}

export async function obtenerGrupos(): Promise<Grupo[]> {
  const datos = await pedir<{ grupos: Grupo[] }>('/api/grupos');
  return datos.grupos;
}

export function obtenerConfigCanal(): Promise<ConfigCanal> {
  return pedir<ConfigCanal>('/api/config/canal-en-vivo');
}

export function obtenerResultadosVivo(): Promise<SnapshotVotos> {
  return pedir<SnapshotVotos>('/api/resultados/vivo');
}

export function obtenerUrnas(): Promise<RespuestaUrnas> {
  return pedir<RespuestaUrnas>('/api/urnas');
}

export async function registrarCorte(
  votos: Record<string, number>,
): Promise<{ resultado: SnapshotVotos; corte: CorteResumen }> {
  return pedir<{ resultado: SnapshotVotos; corte: CorteResumen }>('/api/cortes', {
    method: 'POST',
    body: JSON.stringify({ votos }),
  });
}
