import { moverRol, renombrarRol } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();
const Datos = z.union([
	z.strictObject({ nombre: z.string().max(200) }),
	z.strictObject({ mover: z.enum(['arriba', 'abajo']) }),
]);

export default endpoint('owner', async (event, { db, usuario }) => {
	const id = Id.parse(getRouterParam(event, 'id'));
	const datos = Datos.parse(await readBody(event));
	if ('nombre' in datos) renombrarRol(db, usuario, id, datos.nombre);
	else moverRol(db, usuario, id, datos.mover);
	return { ok: true };
});
