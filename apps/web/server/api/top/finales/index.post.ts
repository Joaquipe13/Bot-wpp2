import { fechaDe, guardarFinal } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({
	toperoId: z.number().int().positive(),
	materiaId: z.number().int().positive(),
	nota: z.number(),
	fecha: z.string().max(10),
});

export default endpoint('web:top.finales', async (event, { db, usuario }) => {
	guardarFinal(db, usuario, Datos.parse(await readBody(event)), fechaDe(new Date()));
	return { ok: true };
});
