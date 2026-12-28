import { borrarEvento } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();

export default endpoint('web:calendario.borrar', (event, { db, usuario }) => {
	borrarEvento(db, usuario, Id.parse(getRouterParam(event, 'id')));
	return { ok: true };
});
