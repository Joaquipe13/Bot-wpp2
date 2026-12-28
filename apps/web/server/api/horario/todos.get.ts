import { toperosConHorario } from '@top/core';
import { z } from 'zod';

const De = z.object({ de: z.coerce.number().int().positive().optional() });

/** Los que cargaron su horario ese año, y el de uno: el de ?de= o el primero. */
export default endpoint('web:horario.otros', (event, { db }) => {
	const periodo = periodoPedido(db, getQuery(event));
	const { de } = De.parse(getQuery(event));
	const toperos = toperosConHorario(db, periodo.anio);
	const elegido = toperos.find((t) => t.id === de) ?? toperos[0] ?? null;
	return { ...periodo, toperos, elegido, clases: clasesPedidas(db, elegido?.id ?? null, periodo) };
});
