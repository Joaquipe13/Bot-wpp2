import { ESTADOS_SUGERENCIA, responderSugerencia } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ estado: z.enum(ESTADOS_SUGERENCIA).optional(), respuesta: z.string().max(5000) });

export default endpoint('web:recibidas.responder', async (event, { db, usuario }) => {
	responderSugerencia(db, usuario, idPedido(event), Datos.parse(await readBody(event)));
	return { ok: true };
});
