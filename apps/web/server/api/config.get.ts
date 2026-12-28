import { leerConfig, OPCIONES } from '@top/core';

export default endpoint('config.ver', (_event, { db }) => ({ opciones: OPCIONES, valores: leerConfig(db) }));
