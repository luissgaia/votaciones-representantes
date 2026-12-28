import type { CSSProperties } from 'react';
import { ELECCION } from '../constants';
import type { EstadoConexion, Grupo, SnapshotVotos } from '../types';
import { EstadoCanal } from './EstadoCanal';
import {
  IconoAnimal,
  atenuarColor,
  colorIconoSobre,
} from './IconoAnimal';

const numero = new Intl.NumberFormat('es-MX');

interface Props {
  grupos: Grupo[];
  snapshot: SnapshotVotos | null;
  totalVotos: number;
  maxCortes: number;
  maxVotosPorCorte: number;
  estado: EstadoConexion;
  onIrAResultados: () => void;
  onIrACaptura: () => void;
  onIrAUrnas: () => void;
}

export function InicioPage({
  grupos,
  snapshot,
  totalVotos,
  maxCortes,
  maxVotosPorCorte,
  estado,
  onIrAResultados,
  onIrACaptura,
  onIrAUrnas,
}: Props) {
  const noCortes = snapshot?.noCortes ?? 0;
  const maxVotosTotales = maxCortes * maxVotosPorCorte;
  const urnasRestantes = Math.max(0, maxCortes - noCortes);
  const votosRestantes = Math.max(0, maxVotosTotales - totalVotos);
  const pctUrnas =
    maxCortes > 0 ? Math.min(100, (noCortes / maxCortes) * 100) : 0;
  const pctVotos =
    maxVotosTotales > 0
      ? Math.min(100, (totalVotos / maxVotosTotales) * 100)
      : 0;

  return (
    <div className="inicio">
      <section className="tarjeta hero" aria-labelledby="titulo-inicio">
        <div className="hero__contenido">
          <h1 id="titulo-inicio" className="hero__titulo">
            Elige a tus representantes estudiantiles
          </h1>
          <p className="hero__texto">
            Consulta los resultados de la elección de {ELECCION} en tiempo real
            y registra los votos de cada corte (urna) cuando varios alumnos
            hayan votado.
          </p>
          <div className="hero__acciones">
            <button
              type="button"
              className="boton boton--primario boton--grande"
              onClick={onIrACaptura}
            >
              Registrar votos
            </button>
            <button
              type="button"
              className="boton boton--secundario boton--grande"
              onClick={onIrAResultados}
            >
              Ver resultados en vivo
            </button>
            <button
              type="button"
              className="boton boton--secundario boton--grande"
              onClick={onIrAUrnas}
            >
              Ver votos por urna
            </button>
          </div>
          <p className="hero__nota">
            8 grupos participantes · {maxCortes} urnas · hasta{' '}
            {maxVotosPorCorte} votos por urna
          </p>
        </div>

        <aside className="hero__panel" aria-label="Avance de la votación">
          <div className="hero__panel-cabecera">
            <span className="hero__panel-titulo">Avance de la votación</span>
            <EstadoCanal estado={estado} />
          </div>

          <div className="avance">
            <div className="avance__cabecera">
              <span>Urnas registradas</span>
              <strong>
                {numero.format(noCortes)} / {numero.format(maxCortes)}
              </strong>
            </div>
            <div
              className="avance__pista"
              role="progressbar"
              aria-label="Urnas registradas"
              aria-valuemin={0}
              aria-valuemax={maxCortes}
              aria-valuenow={Math.min(noCortes, maxCortes)}
            >
              <span
                className="avance__relleno"
                style={{ width: `${pctUrnas}%` }}
              />
            </div>
            <span className="avance__detalle">
              {urnasRestantes === 0
                ? 'Todas las urnas registradas'
                : `${numero.format(urnasRestantes)} ${
                    urnasRestantes === 1 ? 'urna por registrar' : 'urnas por registrar'
                  }`}
            </span>
          </div>

          <div className="avance">
            <div className="avance__cabecera">
              <span>Votos registrados</span>
              <strong>
                {numero.format(totalVotos)} / {numero.format(maxVotosTotales)}
              </strong>
            </div>
            <div
              className="avance__pista"
              role="progressbar"
              aria-label="Votos registrados"
              aria-valuemin={0}
              aria-valuemax={maxVotosTotales}
              aria-valuenow={Math.min(totalVotos, maxVotosTotales)}
            >
              <span
                className="avance__relleno avance__relleno--votos"
                style={{ width: `${pctVotos}%` }}
              />
            </div>
            <span className="avance__detalle">
              {numero.format(votosRestantes)} votos disponibles
            </span>
          </div>
        </aside>
      </section>

      <div className="inicio__grid">
        <article className="tarjeta" aria-labelledby="titulo-grupos">
          <h2 id="titulo-grupos" className="tarjeta__titulo">
            Grupos participantes
          </h2>
          <ul className="grupos-lista">
            {grupos.map((grupo) => {
              const colorCardAtenuado = atenuarColor(grupo.color, 0.2);
              return (
                <li
                  key={grupo.id}
                  className="grupo-tarjeta"
                  style={
                    {
                      '--grupo-color': grupo.color,
                      '--icono-contraste': colorIconoSobre(grupo.color),
                      '--card-bg-hover': colorCardAtenuado,
                      '--card-contraste-hover': colorIconoSobre(
                        colorCardAtenuado,
                        0.2,
                      ),
                    } as CSSProperties
                  }
                >
                  <span className="grupo-tarjeta__icono" aria-hidden="true">
                    <IconoAnimal grupoId={grupo.id} />
                  </span>
                  <span className="grupo-tarjeta__nombre">{grupo.nombre}</span>
                </li>
              );
            })}
          </ul>
        </article>
      </div>
    </div>
  );
}
