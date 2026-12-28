import type { FilaResultado } from '../types';
import { IconoAnimal, colorIconoSobre } from './IconoAnimal';

const numero = new Intl.NumberFormat('es-MX');
const hora = new Intl.DateTimeFormat('es-MX', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

interface Props {
  totalVotos: number;
  noCortes: number;
  maxCortes: number;
  maxVotosTotales: number;
  grupoLider: FilaResultado | null;
  actualizadoEn: string | null;
}

export function ResumenTarjetas({
  totalVotos,
  noCortes,
  maxCortes,
  maxVotosTotales,
  grupoLider,
  actualizadoEn,
}: Props) {
  let textoHora = '—';
  if (actualizadoEn) {
    const fecha = new Date(actualizadoEn);
    if (!Number.isNaN(fecha.getTime())) textoHora = hora.format(fecha);
  }

  return (
    <dl className="resumen">
      <div className="tarjeta resumen__item">
        <dt>Total de votos</dt>
        <dd>
          {numero.format(totalVotos)}
          <span className="resumen__de">
            / {numero.format(maxVotosTotales)}
          </span>
        </dd>
      </div>
      <div className="tarjeta resumen__item">
        <dt>Urnas registradas</dt>
        <dd>
          {numero.format(noCortes)}
          <span className="resumen__de">/ {numero.format(maxCortes)}</span>
        </dd>
      </div>
      <div className="tarjeta resumen__item">
        <dt>Grupo líder</dt>
        <dd className="resumen__lider">
          {grupoLider && grupoLider.votos > 0 ? (
            <>
              <span
                className="resumen__lider-icono"
                style={{
                  background: grupoLider.color,
                  color: colorIconoSobre(grupoLider.color),
                }}
                aria-hidden="true"
              >
                <IconoAnimal grupoId={grupoLider.id} />
              </span>
              <span className="resumen__lider-texto">{grupoLider.nombre}</span>
            </>
          ) : (
            <span className="resumen__vacio">Sin votos</span>
          )}
        </dd>
      </div>
      <div className="tarjeta resumen__item">
        <dt>Última actualización</dt>
        <dd className="tabular">{textoHora}</dd>
      </div>
    </dl>
  );
}
