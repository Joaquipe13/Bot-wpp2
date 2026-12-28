import { misSugerencias } from '@top/core';

export default endpoint('sugerencias.enviar', (_event, { db, usuario }) => misSugerencias(db, usuario));
