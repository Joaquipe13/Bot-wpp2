import { pedirAviso } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ tipo: z.enum(['invitacion', 'recordatorio', 'cambio']) });

/** No lo manda: lo deja para que el bot lo mande cuando corresponda. */
export default endpoint('web:juntadas.avisar', async (event, { db, usuario }) => {
	pedirAviso(db, quienPide(db, usuario, 'editar'), idPedido(event), Datos.parse(await readBody(event)).tipo);
	return { ok: true };
});
