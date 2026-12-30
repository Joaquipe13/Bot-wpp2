import { fechaDe, guardarFinal } from '@top/core';
import { z } from 'zod';

const DATOS = {
	toperoId: z.number().int().positive(),
	materiaId: z.number().int().positive(),
	nota: z.number(),
	fecha: z.string().max(10),
};

export default endpoint(PERMISOS_FINAL.crear, async (event, { db, usuario }) => {
	const datos = await leerConCaptura(event, DATOS);
	exigirFinal(db, usuario, 'crear', datos.toperoId);
	guardarFinal(db, usuario, datos, fechaDe(new Date()));
	return { ok: true };
});
