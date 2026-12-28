import type { InternalApi } from 'nitropack';

type Respuesta = InternalApi['/api/top']['get'];
export type DatosTop = Respuesta;
export type Torneo = Respuesta['torneo'];
