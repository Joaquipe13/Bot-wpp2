import { abrirBase } from '@top/core';
import { RUTA_BASE } from './entorno';

/** El esquema y las migraciones están en packages/core, compartidos con la web. */
export const db = abrirBase(RUTA_BASE);
