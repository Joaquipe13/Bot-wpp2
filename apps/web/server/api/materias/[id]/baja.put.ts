import { dejarMateria } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();
const Datos = z.strictObject({ fecha: z.string().nullable() });

export default endpoint('web:horario.editar', async (event, { db, usuario }) => {
	dejarMateria(db, usuario, Id.parse(getRouterParam(event, 'id')), Datos.parse(await readBody(event)).fecha);
	return { ok: true };
});
