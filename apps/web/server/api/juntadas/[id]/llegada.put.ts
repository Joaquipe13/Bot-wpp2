import { marcarLlegada } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ usuarioId: z.number().int().positive(), llego: z.boolean() });

/** La marca quien organiza, sin QR. */
export default endpoint(PERMISOS_JUNTADA.editar, async (event, { db, usuario }) => {
	const { usuarioId, llego } = Datos.parse(await readBody(event));
	marcarLlegada(db, quienPide(db, usuario, 'editar'), idPedido(event), usuarioId, llego);
	return { ok: true };
});
