import { guardarHorario } from '@top/core';
import { z } from 'zod';

const Clases = z
	.array(
		z.strictObject({
			materia: z.string(),
			dia: z.number().int(),
			inicio: z.string(),
			modulos: z.number().int(),
		})
	)
	.max(200);

export default endpoint('web:horario.editar', async (event, { db, usuario }) =>
	guardarHorario(db, usuario, Clases.parse(await readBody(event)))
);
