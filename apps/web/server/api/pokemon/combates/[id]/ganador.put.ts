import { definirGanador, reabrirCombate } from '@top/core';
import { z } from 'zod';

/** Null: lo vuelve a abrir. */
const Datos = z.strictObject({ usuarioId: z.number().int().positive().nullable() });

export default endpoint('web:pokemon.editar', async (event, { db, usuario }) => {
	const { usuarioId } = Datos.parse(await readBody(event));
	if (usuarioId === null) reabrirCombate(db, usuario, idPedido(event));
	else definirGanador(db, usuario, idPedido(event), usuarioId);
	return { ok: true };
});
