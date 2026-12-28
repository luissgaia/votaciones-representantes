import { useEffect, useState } from 'react';
import { obtenerUrnas } from '../api';
import type { Grupo, UrnaDetalle } from '../types';
import { IconoAnimal, colorIconoSobre } from './IconoAnimal';

const numero = new Intl.NumberFormat('es-MX');
const fechaHora = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatearFecha(iso: string): string {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime()) ? '—' : fechaHora.format(fecha);
}

interface Props {
  grupos: Grupo[];
  noCortes: number;
  maxCortes: number;
  maxVotosPorCorte: number;
  onIrACaptura: () => void;
}

/**
 * Módulo de consulta de votos por urna: lee el detalle desde RDS
 * (`GET /api/urnas`) y vuelve a consultarlo cada vez que el snapshot en vivo
 * avisa que se registró una nueva urna.
 */
export function UrnasPanel({
  grupos,
  noCortes,
  maxCortes,
  maxVotosPorCorte,
  onIrACaptura,
}: Props) {
  const [urnas, setUrnas] = useState<UrnaDetalle[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    let cancelado = false;
    setError(null);
    obtenerUrnas()
      .then((respuesta) => {
        if (!cancelado) setUrnas(respuesta.urnas);
      })
      .catch((fallo) => {
        if (cancelado) return;
        setError(
          fallo instanceof Error
            ? fallo.message
            : 'No se pudo cargar el detalle de las urnas.',
        );
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [noCortes, recarga]);

  if (cargando && urnas.length === 0) {
    return (
      <section className="tarjeta mensaje-carga" aria-busy="true">
        <p>Cargando detalle de las urnas…</p>
      </section>
    );
  }

  if (urnas.length === 0) {
    return (
      <section className="tarjeta urnas__vacio">
        <h2 className="tarjeta__titulo">Aún no hay urnas registradas</h2>
        {error ? (
          <p className="mensaje mensaje--error" role="alert">
            {error}
          </p>
        ) : (
          <p className="tarjeta__subtitulo">
            Cuando se registre la primera urna podrás consultar aquí los votos
            que recibió cada grupo.
          </p>
        )}
        <div className="urnas__vacio-acciones">
          <button
            type="button"
            className="boton boton--primario"
            onClick={onIrACaptura}
          >
            Registrar votos
          </button>
          {error && (
            <button
              type="button"
              className="boton boton--secundario"
              onClick={() => setRecarga((valor) => valor + 1)}
            >
              Reintentar
            </button>
          )}
        </div>
      </section>
    );
  }

  const totalVotos = urnas.reduce((suma, urna) => suma + urna.totalVotos, 0);
  const ordenadas = [...urnas].reverse();

  return (
    <div className="urnas">
      <div className="urnas__resumen">
        <span>
          <strong>{numero.format(urnas.length)}</strong> de{' '}
          {numero.format(maxCortes)} urnas registradas
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong>{numero.format(totalVotos)}</strong> votos en total
        </span>
        <span className="urnas__nota">Más reciente primero</span>
      </div>

      {error && (
        <p className="mensaje mensaje--error" role="alert">
          {error}
        </p>
      )}

      <div className="urnas-grid">
        {ordenadas.map((urna) => (
          <article
            key={urna.id}
            className="tarjeta urna-card"
            aria-labelledby={`urna-${urna.id}-titulo`}
          >
            <header className="urna-card__cabecera">
              <div>
                <h3
                  id={`urna-${urna.id}-titulo`}
                  className="urna-card__titulo"
                >
                  Urna #{urna.id}
                </h3>
                <p className="urna-card__fecha">
                  {formatearFecha(urna.creadoEn)}
                </p>
              </div>
              <span className="urna-card__total">
                <strong>{numero.format(urna.totalVotos)}</strong> /{' '}
                {numero.format(maxVotosPorCorte)} votos
              </span>
            </header>

            <ul
              className="urna-card__grupos"
              aria-label={`Votos por grupo en la urna ${urna.id}`}
            >
              {grupos.map((grupo) => {
                const votos = urna.votos[grupo.id] ?? 0;
                return (
                  <li
                    key={grupo.id}
                    className={`urna-grupo${
                      votos === 0 ? ' urna-grupo--cero' : ''
                    }`}
                    aria-label={`${grupo.nombre}: ${numero.format(votos)} ${
                      votos === 1 ? 'voto' : 'votos'
                    }`}
                  >
                    <span
                      className="urna-grupo__icono"
                      style={{
                        background: grupo.color,
                        color: colorIconoSobre(grupo.color),
                      }}
                      aria-hidden="true"
                    >
                      <IconoAnimal grupoId={grupo.id} />
                    </span>
                    <span className="urna-grupo__nombre">{grupo.nombre}</span>
                    <span className="urna-grupo__votos">
                      {numero.format(votos)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
