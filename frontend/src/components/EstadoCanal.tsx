import type { EstadoConexion } from '../types';

const TEXTOS: Record<EstadoConexion, string> = {
  conectado: 'En vivo',
  conectando: 'Conectando…',
  desconectado: 'Reconectando…',
  error: 'Reconectando…',
  'no-disponible': 'Canal no disponible',
};

export function EstadoCanal({ estado }: { estado: EstadoConexion }) {
  return (
    <span
      className={`estado-canal estado-canal--${estado}`}
      role="status"
      aria-live="polite"
      title="Estado de la actualización en vivo"
    >
      <span className="estado-canal__punto" aria-hidden="true" />
      {TEXTOS[estado]}
    </span>
  );
}
