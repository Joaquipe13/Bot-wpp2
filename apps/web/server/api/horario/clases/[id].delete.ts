import { borrarClase } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();

export default endpoint('web:horario.editar', (event, { db, usuario }) => {
	borrarClase(db, usuario, Id.parse(getRouterParam(event, 'id')));
	return { ok: true };
});
