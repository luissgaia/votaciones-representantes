import type { FilaResultado, Grupo, OrdenTabla, SnapshotVotos } from '../types';

/**
 * Eje con números redondos: el tope es el primer múltiplo de un paso
 * "bonito" (1, 2, 2.5 o 5 × 10ⁿ) que alcanza el máximo, con 4 a 6 marcas.
 */
export function ejeBonito(maximo: number): { tope: number; marcas: number[] } {
  if (!(maximo > 0)) {
    return { tope: 4, marcas: [0, 1, 2, 3, 4] };
  }
  const crudo = maximo / 5;
  const potencia = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 2.5, 5, 10]
    .map((multiplicador) => multiplicador * potencia)
    .find((candidato) => candidato >= crudo)!;
  const tope = Math.ceil(maximo / paso) * paso;
  const marcas = Array.from(
    { length: Math.round(tope / paso) + 1 },
    (_, indice) => Math.round(indice * paso * 100) / 100,
  );
  return { tope, marcas };
}

function compararPorNombre(a: FilaResultado, b: FilaResultado): number {
  return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
}

/**
 * Ordena las filas según la opción elegida:
 * - votos-desc: más votos primero (empate: nombre A-Z)
 * - votos-asc: menos votos primero (empate: nombre A-Z)
 * - nombre-asc: alfabéticamente por nombre del grupo
 */
export function ordenarFilas(
  filas: FilaResultado[],
  orden: OrdenTabla,
): FilaResultado[] {
  const copia = [...filas];
  if (orden === 'nombre-asc') {
    return copia.sort(compararPorNombre);
  }
  const direccion = orden === 'votos-desc' ? -1 : 1;
  return copia.sort(
    (a, b) => (a.votos - b.votos) * direccion || compararPorNombre(a, b),
  );
}

export function construirFilas(
  grupos: Grupo[],
  snapshot: SnapshotVotos | null,
  orden: OrdenTabla,
): FilaResultado[] {
  const crudas = grupos.map((grupo) => ({
    id: grupo.id,
    nombre: grupo.nombre,
    color: grupo.color,
    votos: snapshot?.votos[grupo.id] ?? 0,
  }));
  const total = crudas.reduce((suma, fila) => suma + fila.votos, 0);
  const conPorcentaje = crudas.map((fila) => ({
    ...fila,
    porcentaje: total > 0 ? (fila.votos / total) * 100 : 0,
  }));
  return ordenarFilas(conPorcentaje, orden);
}
