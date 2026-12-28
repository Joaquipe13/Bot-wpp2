import type { Db } from '../base/db';
import type { Fecha } from '../base/fechas';
import { diasDelTorneo } from './dias';
import { participantes, tramoAnual, type Torneo } from './torneos';

export interface Evolucion {
	fechas: Fecha[];
	/** Un valor por fecha: puntos acumulados y puesto (sin repetir, desempata el nombre). */
	series: Array<{ nombre: string; puntos: number[]; puestos: number[] }>;
}

/** Puntos acumulados día a día: cada día de cursada, más los días en que alguien rindió. */
export function evolucion(db: Db, torneos: Torneo[], hoy: Fecha): Evolucion {
	const tramo = tramoAnual(torneos);
	if (!tramo) return { fechas: [], series: [] };
	const cambios = db
		.prepare(
			`SELECT d.date_top AS fecha, p.topero_id AS id, p.points AS puntos FROM top_diarios d
			JOIN top_diario_toperos p ON p.top_diario_id = d.id WHERE d.date_top BETWEEN @desde AND @hasta
			UNION ALL SELECT date_top, topero_id, -points FROM finales WHERE date_top BETWEEN @desde AND @hasta`
		)
		.all({ desde: tramo.desde, hasta: tramo.hasta }) as Array<{ fecha: Fecha; id: number; puntos: number }>;

	const fechas = new Set<Fecha>();
	const porPersona = new Map<number, Map<Fecha, number>>();
	for (const { fecha, id, puntos } of cambios) {
		fechas.add(fecha);
		const suyos = porPersona.get(id) ?? new Map<Fecha, number>();
		suyos.set(fecha, (suyos.get(fecha) ?? 0) + puntos);
		porPersona.set(id, suyos);
	}
	for (const t of torneos) for (const d of diasDelTorneo(db, t, hoy)) if (d.pasado) fechas.add(d.fecha);

	const orden = [...fechas].sort();
	const series = participantes(db, tramo).map(({ id, nombre }) => {
		const suyos = porPersona.get(id);
		let suma = 0;
		return { nombre, puntos: orden.map((f) => (suma += suyos?.get(f) ?? 0)), puestos: [] as number[] };
	});
	orden.forEach((_, i) => {
		// La lista ya viene por nombre y sort es estable: los empatados quedan en ese orden.
		[...series].sort((a, b) => b.puntos[i]! - a.puntos[i]!).forEach((s, puesto) => s.puestos.push(puesto + 1));
	});
	return { fechas: orden, series };
}
