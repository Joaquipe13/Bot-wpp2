import type { InternalApi } from 'nitropack';

type Respuesta = InternalApi['/api/top']['get'];
export type DatosTop = Respuesta;
export type Torneo = Respuesta['torneo'];

/** Con todos iguales no hay a quién destacar: pasa el primer día, cuando nadie tiene puntos. */
export const hayPrimero = (filas: Array<{ puntos: number }>) => filas.length > 1 && filas[0]!.puntos > filas.at(-1)!.puntos;
