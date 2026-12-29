import { fechaDe, guardarFinal } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({
	toperoId: z.number().int().positive(),
	materiaId: z.number().int().positive(),
	nota: z.number(),
	fecha: z.string().max(10),
});

export default endpoint(PERMISOS_FINAL.crear, async (event, { db, usuario }) => {
	const datos = Datos.parse(await readBody(event));
	exigirFinal(db, usuario, 'crear', datos.toperoId);
	guardarFinal(db, usuario, datos, fechaDe(new Date()));
	return { ok: true };
});
