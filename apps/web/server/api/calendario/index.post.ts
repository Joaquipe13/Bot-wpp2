import { crearEvento, TIPOS_EVENTO } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({
	tipo: z.enum(TIPOS_EVENTO),
	desde: z.string(),
	hasta: z.string(),
	descripcion: z.string(),
});

export default endpoint('calendario.gestionar', async (event, { db, usuario }) =>
	crearEvento(db, usuario, Datos.parse(await readBody(event)))
);
