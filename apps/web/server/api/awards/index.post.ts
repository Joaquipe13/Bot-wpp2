import { crearAwards } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ anio: z.number().int().min(2020).max(2100), ...FECHAS_AWARDS });

export default endpoint('web:awards.editar', async (event, { db, usuario }) => {
	crearAwards(db, usuario, Datos.parse(await readBody(event)));
	return { ok: true };
});
