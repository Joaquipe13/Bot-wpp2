import { ESTADOS, exigir, modificarUsuario, type CambiosUsuario, type PermisoWeb } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();
const Cambios = z.strictObject({
	nombre: z.string().optional(),
	roles: z.array(z.number().int().positive()).max(50).optional(),
	estado: z.enum(ESTADOS).optional(),
	baneado: z.boolean().optional(),
	toperoId: z.number().int().positive().nullable().optional(),
});

/** Cada dato tiene su permiso. Además, modificarUsuario controla la jerarquía. */
const PERMISO: Record<keyof CambiosUsuario, PermisoWeb> = {
	nombre: 'web:usuarios.editar',
	toperoId: 'web:usuarios.editar',
	roles: 'web:usuarios.roles',
	estado: 'web:usuarios.estado',
	baneado: 'web:usuarios.banear',
};

export default endpoint('web:usuarios.ver', async (event, { db, usuario }) => {
	const id = Id.parse(getRouterParam(event, 'id'));
	const cambios = Cambios.parse(await readBody(event));
	for (const dato of Object.keys(cambios) as Array<keyof CambiosUsuario>) exigir(db, usuario, PERMISO[dato]);
	modificarUsuario(db, usuario, id, cambios);
	return { ok: true };
});
