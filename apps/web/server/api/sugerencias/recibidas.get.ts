import { listarSugerencias } from '@top/core';

export default endpoint('web:recibidas.ver', (_event, { db }) => listarSugerencias(db));
