import { buscarEnElChat, rangoDe } from '@top/core';
import { z } from 'zod';

const Pedido = z.object({ palabra: z.string().trim().min(1).max(60), periodo: z.string().max(10).default('siempre') });

/** Quién dice más una palabra o un emoji. */
export default endpoint('web:chat.ver', (event, { db }) => {
	const { palabra, periodo } = Pedido.parse(getQuery(event));
	return buscarEnElChat(db, rangoDe(periodo), palabra);
});
