import { leerConfig, OPCIONES } from '@top/core';

export default endpoint('web:configuracion.ver', (_event, { db }) => ({ opciones: OPCIONES, valores: leerConfig(db) }));
