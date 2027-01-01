import { leerConfig, OPCIONES, SECCIONES, type ClaveConfig, type Db } from '@top/core';

/** Lo de la pantalla Servidor tiene su propio permiso: no se ve ni se cambia desde Configuración. */
export const esDelServidor = (clave: string) => OPCIONES[clave as ClaveConfig]?.seccion === 'servidor';
const sinServidor = <T extends object>(datos: T): T => Object.fromEntries(Object.entries(datos).filter(([clave]) => !esDelServidor(clave))) as T;

export const OPCIONES_VISIBLES = sinServidor(OPCIONES);
export const SECCIONES_VISIBLES = Object.fromEntries(Object.entries(SECCIONES).filter(([clave]) => clave !== 'servidor'));
export const configVisible = (db: Db) => sinServidor(leerConfig(db));
