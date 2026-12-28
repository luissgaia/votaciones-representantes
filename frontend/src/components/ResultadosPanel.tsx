import { useMemo } from 'react';
import { ejeBonito } from '../lib/resultados';
import type { FilaResultado, OrdenTabla, VistaResultados } from '../types';

const OPCIONES_ORDEN: { valor: OrdenTabla; texto: string }[] = [
  { valor: 'votos-desc', texto: 'Votos: mayor a menor' },
  { valor: 'votos-asc', texto: 'Votos: menor a mayor' },
  { valor: 'nombre-asc', texto: 'Nombre: A → Z' },
];

const numero = new Intl.NumberFormat('es-MX');

interface Props {
  filas: FilaResultado[];
  orden: OrdenTabla;
  onCambiarOrden: (orden: OrdenTabla) => void;
  vista: VistaResultados;
  onCambiarVista: (vista: VistaResultados) => void;
}

function Grafica({ filas }: { filas: FilaResultado[] }) {
  const maximo = Math.max(0, ...filas.map((fila) => fila.votos));
  const { tope, marcas } = useMemo(() => ejeBonito(maximo), [maximo]);

  return (
    <div className="grafica">
      <div className="grafica__filas" role="list" aria-label="Votos por grupo">
        {filas.map((fila) => {
          const posicion = (fila.votos / tope) * 100;
          const etiqueta = `${fila.nombre}: ${numero.format(fila.votos)} votos, ${fila.porcentaje.toFixed(1)} %`;
          return (
            <div
              key={fila.id}
              className="grafica__fila"
              role="listitem"
              aria-label={etiqueta}
              title={etiqueta}
            >
              <span className="grafica__nombre">
                <span
                  className="punto-color"
                  style={{ background: fila.color }}
                  aria-hidden="true"
                />
                <span>{fila.nombre}</span>
              </span>
              <div className="grafica__track" aria-hidden="true">
                <div className="grafica__track-interior">
                  {marcas.map((marca) => (
                    <span
                      key={marca}
                      className="grafica__linea"
                      style={{ left: `${(marca / tope) * 100}%` }}
                    />
                  ))}
                  <span
                    className="grafica__barra"
                    style={{
                      width: `${posicion}%`,
                      background: fila.color,
                    }}
                  />
                  <span
                    className="grafica__valor"
                    style={{ left: `${posicion}%` }}
                  >
                    <strong>{numero.format(fila.votos)}</strong>
                    <span>{fila.porcentaje.toFixed(1)} %</span>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="grafica__eje" aria-hidden="true">
        <span />
        <div className="grafica__track">
          <div className="grafica__track-interior">
            {marcas.map((marca, indice) => (
              <span
                key={marca}
                className="grafica__marca"
                style={{
                  left: `${(marca / tope) * 100}%`,
                  transform: indice === 0 ? undefined : 'translateX(-50%)',
                }}
              >
                {numero.format(marca)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Tabla({ filas }: { filas: FilaResultado[] }) {
  return (
    <div className="tabla-contenedor">
      <table className="tabla">
        <caption className="sr-only">
          Resultados por grupo con votos y porcentaje
        </caption>
        <thead>
          <tr>
            <th scope="col">Grupo</th>
            <th scope="col" className="tabular">
              Votos
            </th>
            <th scope="col" className="tabular">
              Porcentaje
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={fila.id}>
              <td>
                <span className="tabla__grupo">
                  <span
                    className="punto-color"
                    style={{ background: fila.color }}
                    aria-hidden="true"
                  />
                  {fila.nombre}
                </span>
              </td>
              <td className="tabular">{numero.format(fila.votos)}</td>
              <td className="tabular">{fila.porcentaje.toFixed(1)} %</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ResultadosPanel({
  filas,
  orden,
  onCambiarOrden,
  vista,
  onCambiarVista,
}: Props) {
  return (
    <section className="tarjeta resultados" aria-labelledby="titulo-resultados">
      <div className="resultados__cabecera">
        <div>
          <h2 id="titulo-resultados" className="tarjeta__titulo">
            Votos por grupo
          </h2>
          <p className="tarjeta__subtitulo">
            Gráfica o tabla · ordenables por votos o por nombre
          </p>
        </div>
        <div className="resultados__controles">
          <div
            className="segmentado"
            role="group"
            aria-label="Tipo de orden"
          >
            <label htmlFor="orden-resultados" className="sr-only">
              Ordenar resultados
            </label>
            <select
              id="orden-resultados"
              className="selector"
              value={orden}
              onChange={(evento) =>
                onCambiarOrden(evento.target.value as OrdenTabla)
              }
            >
              {OPCIONES_ORDEN.map((opcion) => (
                <option key={opcion.valor} value={opcion.valor}>
                  {opcion.texto}
                </option>
              ))}
            </select>
          </div>
          <div
            className="segmentado"
            role="group"
            aria-label="Vista de resultados"
          >
            <button
              type="button"
              className="segmentado__boton"
              aria-pressed={vista === 'grafica'}
              onClick={() => onCambiarVista('grafica')}
            >
              Gráfica
            </button>
            <button
              type="button"
              className="segmentado__boton"
              aria-pressed={vista === 'tabla'}
              onClick={() => onCambiarVista('tabla')}
            >
              Tabla
            </button>
          </div>
        </div>
      </div>

      {vista === 'grafica' ? <Grafica filas={filas} /> : <Tabla filas={filas} />}
    </section>
  );
}
