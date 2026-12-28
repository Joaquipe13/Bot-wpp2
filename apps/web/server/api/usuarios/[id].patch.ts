import { ESTADOS, modificarUsuario, ROLES } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();
const Cambios = z.strictObject({
	nombre: z.string().optional(),
	rol: z.enum(ROLES).optional(),
	estado: z.enum(ESTADOS).optional(),
	baneado: z.boolean().optional(),
	toperoId: z.number().int().positive().nullable().optional(),
});

export default endpoint('usuarios.gestionar', async (event, { db, usuario }) => {
	const id = Id.parse(getRouterParam(event, 'id'));
	modificarUsuario(db, usuario, id, Cambios.parse(await readBody(event)));
	return { ok: true };
});
