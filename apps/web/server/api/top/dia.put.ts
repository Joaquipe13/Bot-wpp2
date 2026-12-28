import { fechaDe, guardarTop } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ fecha: z.string().max(10), toperoIds: z.array(z.number().int().positive()).max(20), corregir: z.boolean() });

export default endpoint('web:top.cargar', async (event, { db, usuario }) => {
	guardarTop(db, usuario, Datos.parse(await readBody(event)), fechaDe(new Date()));
	return { ok: true };
});
