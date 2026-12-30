import { cambiarCruce, cambiarMejorDe, empezarPokemon, reabrirInscripcion, sortear } from '@top/core';
import { z } from 'zod';

const Id = z.number().int().positive();
const Datos = z.discriminatedUnion('accion', [
	z.strictObject({ accion: z.literal('sortear') }),
	z.strictObject({ accion: z.literal('reabrir') }),
	z.strictObject({ accion: z.literal('empezar') }),
	z.strictObject({ accion: z.literal('cruce'), uno: Id, otro: Id }),
	z.strictObject({ accion: z.literal('mejor-de'), ronda: z.number().int().min(0).max(10), mejorDe: z.number().int() }),
]);

export default endpoint('web:pokemon.editar', async (event, { db, usuario }) => {
	const id = idPedido(event);
	const datos = Datos.parse(await readBody(event));
	if (datos.accion === 'sortear') sortear(db, usuario, id);
	else if (datos.accion === 'reabrir') reabrirInscripcion(db, usuario, id);
	else if (datos.accion === 'empezar') empezarPokemon(db, usuario, id);
	else if (datos.accion === 'cruce') cambiarCruce(db, usuario, id, datos.uno, datos.otro);
	else cambiarMejorDe(db, usuario, id, datos.ronda, datos.mejorDe);
	return { ok: true };
});
