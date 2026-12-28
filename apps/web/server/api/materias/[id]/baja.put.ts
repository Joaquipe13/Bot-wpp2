import { dejarMateria } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ fecha: z.string().nullable() });

export default endpoint('web:horario.editar', async (event, { db, usuario }) => {
	dejarMateria(db, usuario, idPedido(event), Datos.parse(await readBody(event)).fecha);
	return { ok: true };
});
