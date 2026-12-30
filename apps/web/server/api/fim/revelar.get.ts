import { fimPorRevelar, revelarFim } from '@top/core';
import { z } from 'zod';

const Datos = z.object({ paso: z.coerce.number().int().min(0).max(5).default(0) });

/** Null: todavía faltan puntajes, o no hay ningún concurso. */
export default endpoint('owner', (event, { db }) => {
	const fim = fimPorRevelar(db);
	return { revelacion: fim && { id: fim.id, ...revelarFim(db, fim.id, Datos.parse(getQuery(event)).paso) } };
});
