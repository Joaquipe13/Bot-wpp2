import { ponerEnFim } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ usuarioId: z.number().int().positive(), esta: z.boolean() });

export default endpoint('web:fim.editar', async (event, { db, usuario }) => {
	const { usuarioId, esta } = Datos.parse(await readBody(event));
	ponerEnFim(db, usuario, idPedido(event), usuarioId, 'jurado', esta);
	return { ok: true };
});
