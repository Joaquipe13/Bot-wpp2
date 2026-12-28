import { marcarLlegada } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ usuarioId: z.number().int().positive(), llego: z.boolean() });

/** La marca quien organiza, sin QR. */
export default endpoint('web:juntadas.crear', async (event, { db, usuario }) => {
	const { usuarioId, llego } = Datos.parse(await readBody(event));
	marcarLlegada(db, quienPide(db, usuario), idPedido(event), usuarioId, llego);
	return { ok: true };
});
