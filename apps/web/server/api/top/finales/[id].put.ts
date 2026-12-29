import { buscarFinal, editarFinal, fechaDe } from '@top/core';
import { z } from 'zod';

/** En null, lo que no se sabe de un final viejo. */
const Datos = z.strictObject({ materiaId: z.number().int().positive().nullable(), nota: z.number().nullable(), fecha: z.string().max(10).nullable() });

export default endpoint(PERMISOS_FINAL.editar, async (event, { db, usuario }) => {
	const id = idPedido(event);
	const datos = Datos.parse(await readBody(event));
	exigirFinal(db, usuario, 'editar', buscarFinal(db, id).toperoId);
	editarFinal(db, usuario, id, datos, fechaDe(new Date()));
	return { ok: true };
});
