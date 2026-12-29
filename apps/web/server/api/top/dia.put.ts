import { exigir, fechaDe, guardarTop, topsEntre } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ fecha: z.string().max(10), toperoIds: z.array(z.number().int().positive()).max(20), corregir: z.boolean() });

export default endpoint(['web:top.crear', 'web:top.editar'], async (event, { db, usuario }) => {
	const datos = Datos.parse(await readBody(event));
	const cargado = (topsEntre(db, datos.fecha, datos.fecha)[0]?.puestos.length ?? 0) > 0;
	exigir(db, usuario, cargado && datos.corregir ? 'web:top.editar' : 'web:top.crear');
	guardarTop(db, usuario, datos, fechaDe(new Date()));
	return { ok: true };
});
