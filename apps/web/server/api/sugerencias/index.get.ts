import { misSugerencias } from '@top/core';

export default endpoint('web:sugerencias.enviar', (_event, { db, usuario }) => misSugerencias(db, usuario));
