import { listarSugerencias } from '@top/core';

export default endpoint('sugerencias.gestionar', (_event, { db, usuario }) => listarSugerencias(db, usuario));
