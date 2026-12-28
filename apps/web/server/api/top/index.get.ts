import {
	diasDelTorneo, estadisticas, evolucion, fechaDe, finalesDelAnio, listarTorneos, tablasAntipala, tablasPala, torneoActual,
} from '@top/core';
import { z } from 'zod';

const Anio = z.coerce.number().int().min(2000).max(2100).optional();

/** Todo lo de un año: tablas, finales, evolución y estadísticas. Sin año, el actual. */
export default endpoint('web:top.ver', (event, { db }) => {
	const hoy = fechaDe(new Date());
	const torneos = listarTorneos(db, hoy).filter((t) => t.desde <= hoy);
	const anios = [...new Set(torneos.map((t) => t.anio))];
	const anio = Anio.parse(getQuery(event).anio) ?? torneoActual(db, hoy)?.anio ?? Number(hoy.slice(0, 4));
	const delAnio = torneos.filter((t) => t.anio === anio);
	return {
		anio,
		anios,
		torneos: delAnio.map((t) => ({ ...t, estadisticas: estadisticas(diasDelTorneo(db, t, hoy)), evolucion: evolucion(db, [t], hoy) })),
		evolucionAnual: evolucion(db, delAnio, hoy),
		antipala: tablasAntipala(db, anio, hoy),
		pala: tablasPala(db, anio, hoy),
		finales: finalesDelAnio(db, anio, hoy),
	};
});
