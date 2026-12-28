import { guardarPermisos } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();
const Permisos = z.array(z.string().max(100)).max(500);

export default endpoint('owner', async (event, { db, usuario }) => {
	guardarPermisos(db, usuario, Id.parse(getRouterParam(event, 'id')), Permisos.parse(await readBody(event)));
	return { ok: true };
});
