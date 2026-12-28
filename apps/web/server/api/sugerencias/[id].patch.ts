import { ESTADOS_SUGERENCIA, responderSugerencia } from '@top/core';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();
const Datos = z.strictObject({ estado: z.enum(ESTADOS_SUGERENCIA).optional(), respuesta: z.string().max(5000) });

export default endpoint('web:recibidas.responder', async (event, { db, usuario }) => {
	responderSugerencia(db, usuario, Id.parse(getRouterParam(event, 'id')), Datos.parse(await readBody(event)));
	return { ok: true };
});
