import { guardarClase } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();

export default endpoint('web:horario.editar', async (event, { db, usuario }) => {
	guardarClase(db, usuario, Id.parse(getRouterParam(event, 'id')), DatosClase.parse(await readBody(event)));
	return { ok: true };
});
