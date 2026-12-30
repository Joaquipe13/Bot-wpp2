import { historicoDePokemon } from '@top/core';

/** Null: todavía no terminó ninguno. */
export default endpoint('web:historico.ver', (event, { db }) => ({ historico: historicoDePokemon(db, Pedido.parse(getQuery(event)).cual) }));
