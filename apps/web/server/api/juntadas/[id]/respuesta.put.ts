import { responderJuntada } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ respuesta: z.enum(['va', 'no']).nullable() });

export default endpoint('web:juntadas.responder', async (event, { db, usuario }) => {
	const { respuesta } = Datos.parse(await readBody(event));
	return { respuesta: responderJuntada(db, quienPide(db, usuario), idPedido(event), respuesta).respuesta };
});
