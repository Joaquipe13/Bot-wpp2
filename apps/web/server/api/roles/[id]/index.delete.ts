import { borrarRol } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();

export default endpoint('owner', (event, { db, usuario }) => {
	borrarRol(db, usuario, Id.parse(getRouterParam(event, 'id')));
	return { ok: true };
});
