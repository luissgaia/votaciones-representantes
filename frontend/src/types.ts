export interface Grupo {
  id: string;
  nombre: string;
  color: string;
  orden: number;
}

export interface SnapshotVotos {
  idEleccion: string;
  tipoEleccion?: string;
  votos: Record<string, number>;
  totalVotos: number;
  noCortes: number;
  actualizadoEn: string | null;
}

export interface ConfigCanal {
  mode: string;
  webSocketUrl: string;
  idEleccion: string;
  maxCortes: number;
  maxVotosPorCorte: number;
}

export interface CorteResumen {
  id: number;
  totalVotos: number;
  creadoEn: string;
}

export type EstadoConexion =
  | 'desconectado'
  | 'conectando'
  | 'conectado'
  | 'error'
  | 'no-disponible';

export type VistaApp = 'inicio' | 'resultados' | 'captura' | 'urnas';

export interface UrnaDetalle {
  id: number;
  creadoEn: string;
  totalVotos: number;
  votos: Record<string, number>;
}

export interface RespuestaUrnas {
  urnas: UrnaDetalle[];
  totalUrnas: number;
  maxUrnas: number;
  maxVotosPorUrna: number;
}

export type OrdenTabla = 'votos-desc' | 'votos-asc' | 'nombre-asc';

export type VistaResultados = 'grafica' | 'tabla';

export interface FilaResultado {
  id: string;
  nombre: string;
  color: string;
  votos: number;
  porcentaje: number;
}
