import { useMemo, useState } from 'react';
import { EstadoCanal } from './components/EstadoCanal';
import { InicioPage } from './components/InicioPage';
import { RegistrarCorteForm } from './components/RegistrarCorteForm';
import { ResultadosPanel } from './components/ResultadosPanel';
import { ResumenTarjetas } from './components/ResumenTarjetas';
import { UrnasPanel } from './components/UrnasPanel';
import {
  ELECCION,
  MAX_URNAS,
  MAX_VOTOS_POR_URNA,
  SIGLAS_UNIVERSIDAD,
  UNIVERSIDAD,
} from './constants';
import { useCanalEnVivo } from './hooks/useCanalEnVivo';
import { useVistaApp } from './hooks/useVistaApp';
import { construirFilas, ordenarFilas } from './lib/resultados';
import type { OrdenTabla, VistaResultados } from './types';

export default function App() {
  const {
    grupos,
    config,
    snapshot,
    estado,
    cargando,
    errorCarga,
    registrarCorte,
  } = useCanalEnVivo();
  const { vista, navegar } = useVistaApp();

  const maxCortes = config?.maxCortes ?? MAX_URNAS;
  const maxVotosPorCorte =
    config?.maxVotosPorCorte ?? MAX_VOTOS_POR_URNA;
  const maxVotosTotales = maxCortes * maxVotosPorCorte;

  const [orden, setOrden] = useState<OrdenTabla>('votos-desc');
  const [vistaResultados, setVistaResultados] =
    useState<VistaResultados>('grafica');

  const filas = useMemo(
    () => construirFilas(grupos, snapshot, orden),
    [grupos, snapshot, orden],
  );

  const totalVotos = useMemo(
    () => filas.reduce((suma, fila) => suma + fila.votos, 0),
    [filas],
  );

  const grupoLider = useMemo(
    () => ordenarFilas(filas, 'votos-desc')[0] ?? null,
    [filas],
  );

  return (
    <div className="app">
      <header className="barra-superior">
        <div className="barra-superior__contenido">
          <button
            type="button"
            className="marca"
            onClick={() => navegar('inicio')}
            aria-label={`${UNIVERSIDAD} — Ir al inicio`}
          >
            <span className="marca__escudo" aria-hidden="true">
              {SIGLAS_UNIVERSIDAD}
            </span>
            <span className="marca__texto">
              <span className="marca__universidad">{UNIVERSIDAD}</span>
              <span className="marca__eleccion">
                Elección de {ELECCION}
              </span>
            </span>
          </button>
          {/* El indicador "En vivo" pertenece solo a la página de resultados;
              el canal WebSocket sigue activo en todas para actualizar el avance. */}
          {vista === 'resultados' && (
            <EstadoCanal estado={cargando ? 'conectando' : estado} />
          )}
        </div>
      </header>

      <main className="contenido">
        {errorCarga ? (
          <section className="tarjeta mensaje-carga" role="alert">
            <h2 className="tarjeta__titulo">
              No se pudieron cargar los resultados
            </h2>
            <p>{errorCarga}</p>
            <p className="tarjeta__subtitulo">
              Verifica que el servicio esté disponible e intenta de nuevo.
            </p>
            <button
              type="button"
              className="boton boton--primario"
              onClick={() => window.location.reload()}
            >
              Reintentar
            </button>
          </section>
        ) : cargando ? (
          <section className="tarjeta mensaje-carga" aria-busy="true">
            <p>Cargando información de la votación…</p>
          </section>
        ) : vista === 'inicio' ? (
          <InicioPage
            grupos={grupos}
            snapshot={snapshot}
            totalVotos={totalVotos}
            maxCortes={maxCortes}
            maxVotosPorCorte={maxVotosPorCorte}
            estado={estado}
            onIrAResultados={() => navegar('resultados')}
            onIrACaptura={() => navegar('captura')}
            onIrAUrnas={() => navegar('urnas')}
          />
        ) : vista === 'resultados' ? (
          <div className="pagina">
            <div className="pagina__cabecera">
              <button
                type="button"
                className="boton boton--secundario boton--volver"
                onClick={() => navegar('inicio')}
              >
                ← Inicio
              </button>
              <div className="pagina__titulo">
                <h1 className="titulo">Resultados en vivo</h1>
                <p className="tarjeta__subtitulo">Elección de {ELECCION}</p>
              </div>
              <div className="pagina__acciones boton--accion">
                <button
                  type="button"
                  className="boton boton--secundario"
                  onClick={() => navegar('urnas')}
                >
                  Ver votos por urna
                </button>
                <button
                  type="button"
                  className="boton boton--primario"
                  onClick={() => navegar('captura')}
                >
                  Registrar votos
                </button>
              </div>
            </div>

            <ResumenTarjetas
              totalVotos={totalVotos}
              noCortes={snapshot?.noCortes ?? 0}
              maxCortes={maxCortes}
              maxVotosTotales={maxVotosTotales}
              grupoLider={grupoLider}
              actualizadoEn={snapshot?.actualizadoEn ?? null}
            />
            <ResultadosPanel
              filas={filas}
              orden={orden}
              onCambiarOrden={setOrden}
              vista={vistaResultados}
              onCambiarVista={setVistaResultados}
            />
          </div>
        ) : vista === 'captura' ? (
          <div className="pagina">
            <div className="pagina__cabecera">
              <button
                type="button"
                className="boton boton--secundario boton--volver"
                onClick={() => navegar('inicio')}
              >
                ← Inicio
              </button>
              <div className="pagina__titulo">
                <h1 className="titulo">Registrar votos</h1>
                <p className="tarjeta__subtitulo">
                  Captura una urna · Elección de {ELECCION}
                </p>
              </div>
              <button
                type="button"
                className="boton boton--secundario boton--accion"
                onClick={() => navegar('resultados')}
              >
                Ver resultados
              </button>
            </div>

            <div className="pagina__centro">
              <RegistrarCorteForm
                grupos={grupos}
                noCortes={snapshot?.noCortes ?? 0}
                maxCortes={maxCortes}
                maxVotosPorCorte={maxVotosPorCorte}
                onRegistrar={registrarCorte}
                onIrAResultados={() => navegar('resultados')}
              />
            </div>
          </div>
        ) : (
          <div className="pagina">
            <div className="pagina__cabecera">
              <button
                type="button"
                className="boton boton--secundario boton--volver"
                onClick={() => navegar('inicio')}
              >
                ← Inicio
              </button>
              <div className="pagina__titulo">
                <h1 className="titulo">Votos por urna</h1>
                <p className="tarjeta__subtitulo">
                  Detalle de votos por grupo en cada urna registrada
                </p>
              </div>
              <div className="pagina__acciones boton--accion">
                <button
                  type="button"
                  className="boton boton--secundario"
                  onClick={() => navegar('resultados')}
                >
                  Resultados
                </button>
                <button
                  type="button"
                  className="boton boton--primario"
                  onClick={() => navegar('captura')}
                >
                  Registrar votos
                </button>
              </div>
            </div>

            <UrnasPanel
              grupos={grupos}
              noCortes={snapshot?.noCortes ?? 0}
              maxCortes={maxCortes}
              maxVotosPorCorte={maxVotosPorCorte}
              onIrACaptura={() => navegar('captura')}
            />
          </div>
        )}
      </main>

      <footer className="pie">
        <span>
          {UNIVERSIDAD} · Los resultados se actualizan en vivo conforme se
          registran las urnas.
        </span>
      </footer>
    </div>
  );
}
