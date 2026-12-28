import type { Db } from '../base/db';
import type { Fecha } from '../base/fechas';
import { filasAntipala, filasPala, ordenar } from './tablas';
import { listarTorneos, participantes, TORNEOS, tramoAnual, tramoDe, type Tramo } from './torneos';

export interface Titulo {
	torneo: string;
	/** Más de uno si terminaron empatados. Vacío si todavía se está jugando. */
	campeones: string[];
}
export interface Campeones {
	titulos: Titulo[];
	historica: Array<{ puesto: number; nombre: string; titulos: number }>;
}

/** El Top Pala se juega desde 2025. */
const PRIMER_PALA = 2025;

export function campeones(db: Db, hoy: Fecha): Campeones {
	const titulos: Titulo[] = (
		db
			.prepare('SELECT v.torneo, t.name AS nombre FROM titulos_viejos v JOIN toperos t ON t.id = v.topero_id ORDER BY v.anio, v.id')
			.all() as Array<{ torneo: string; nombre: string }>
	).map((v) => ({ torneo: v.torneo, campeones: [v.nombre] }));

	const primeros = (filas: Array<{ puesto: number; nombre: string; puntos: number }>) =>
		filas.filter((f) => f.puesto === 1 && f.puntos > 0).map((f) => f.nombre);
	const torneos = listarTorneos(db, hoy).filter((t) => t.desde <= hoy);
	for (const anio of new Set(torneos.map((t) => t.anio))) {
		const delAnio = torneos.filter((t) => t.anio === anio);
		const agregar = (nombre: string, tramo: Tramo, terminado: boolean) => {
			const quienes = terminado ? participantes(db, tramo) : [];
			titulos.push({ torneo: `Top Antipala ${nombre}`, campeones: primeros(filasAntipala(db, tramo, quienes)) });
			if (anio >= PRIMER_PALA) titulos.push({ torneo: `Top Pala ${nombre}`, campeones: primeros(filasPala(db, tramo, quienes)) });
		};
		for (const t of delAnio) agregar(`${anio} ${t.nombre}`, tramoDe(t), t.terminado);
		agregar(String(anio), tramoAnual(delAnio)!, delAnio.length === TORNEOS.length && delAnio.every((t) => t.terminado));
	}

	const nombres = db.prepare('SELECT name FROM toperos').pluck().all() as string[];
	const historica = ordenar(nombres.map((nombre) => ({ nombre, puntos: titulos.filter((t) => t.campeones.includes(nombre)).length })));
	return { titulos, historica: historica.map(({ puesto, nombre, puntos }) => ({ puesto, nombre, titulos: puntos })) };
}
