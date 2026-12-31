import { historicoDeAwards } from '@top/core';

/** Null: todavía no terminó ninguno. */
export default endpoint('web:awards.ver', (event, { db }) => ({ historico: historicoDeAwards(db, Pedido.parse(getQuery(event)).cual) }));
