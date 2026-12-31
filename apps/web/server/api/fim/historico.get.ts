import { historicoDeFim } from '@top/core';

/** Null: todavía no terminó ninguno. */
export default endpoint('web:fim.ver', (event, { db }) => ({ historico: historicoDeFim(db, Pedido.parse(getQuery(event)).cual) }));
