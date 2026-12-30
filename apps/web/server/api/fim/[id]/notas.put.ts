import { puntuar } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ competidorId: z.number().int().positive(), notas: z.record(z.string().regex(/^\d+$/), z.number()) });

export default endpoint('web:fim.puntuar', async (event, { db, usuario }) => {
	const { competidorId, notas } = Datos.parse(await readBody(event));
	puntuar(db, usuario, idPedido(event), competidorId, notas);
	return { ok: true };
});
