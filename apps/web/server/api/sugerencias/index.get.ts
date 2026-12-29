import { misSugerencias } from '@top/core';

export default endpoint('web:sugerencias.ver', (_event, { db, usuario }) => misSugerencias(db, usuario));
