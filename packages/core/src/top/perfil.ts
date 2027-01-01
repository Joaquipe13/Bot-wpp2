import type { Db } from '../base/db';
import { diaDeSemana, type Fecha } from '../base/fechas';
import { campeones } from './campeones';
import { puntosPala, tablaDelTorneo } from './tablas';
import { listarTorneos, type Competidor } from './torneos';

/** La historia de un topero en el top: todo lo que jugó, no solo este año. */
export interface PerfilTopero {
	titulos: string[];
	/** En cuántos tops diarios entró, y en cuántos quedó primero. */
	entro: number;
	primero: number;
	/** Los más tops seguidos en que entró. Los días sin top no la cortan. */
	racha: number;
	/** Cuántas veces entró cada día, de lunes a sábado. */
	porDia: number[];
	torneos: Array<{ torneo: string; enJuego: boolean; puesto: number; compiten: number; puntos: number }>;
}
export interface FinalesTopero {
	rendidos: number;
	aprobados: number;
	/** De los que tienen nota. Los que se cargaron solo con el puntaje no cuentan. */
	promedio: number | null;
}

/** Los días con top, con el puesto de esa persona o null si no entró. */
const puestosDe = (db: Db, id: number) =>
	db
		.prepare(
			`SELECT d.date_top AS fecha, MAX(CASE p.topero_id WHEN ? THEN p.posicion END) AS puesto
			FROM top_diarios d JOIN top_diario_toperos p ON p.top_diario_id = d.id GROUP BY d.date_top ORDER BY d.date_top`
		)
		.all(id) as Array<{ fecha: Fecha; puesto: number | null }>;

export function perfilDeTopero(db: Db, { id, nombre }: Competidor, hoy: Fecha): PerfilTopero {
	const perfil: PerfilTopero = { titulos: [], entro: 0, primero: 0, racha: 0, porDia: [0, 0, 0, 0, 0, 0], torneos: [] };
	let seguidos = 0;
	for (const { fecha, puesto } of puestosDe(db, id)) {
		seguidos = puesto ? seguidos + 1 : 0;
		perfil.racha = Math.max(perfil.racha, seguidos);
		if (!puesto) continue;
		perfil.entro++;
		if (puesto === 1) perfil.primero++;
		const dia = diaDeSemana(fecha) - 1;
		if (dia >= 0) perfil.porDia[dia]!++;
	}
	perfil.titulos = campeones(db, hoy).titulos.filter((t) => t.campeones.includes(nombre)).map((t) => t.torneo);
	for (const torneo of listarTorneos(db, hoy).filter((t) => t.desde <= hoy)) {
		const tabla = tablaDelTorneo(db, torneo);
		const fila = tabla.find((f) => f.nombre === nombre);
		// Con todos en cero, todos van primeros: todavía no hay nada que contar.
		if (fila && tabla.some((f) => f.puntos !== 0)) perfil.torneos.push({ torneo: `${torneo.nombre} ${torneo.anio}`, enJuego: !torneo.terminado, puesto: fila.puesto, compiten: tabla.length, puntos: fila.puntos });
	}
	return perfil;
}

export function finalesDeTopero(db: Db, id: number): FinalesTopero {
	const fila = db
		.prepare('SELECT COUNT(*) AS rendidos, COUNT(CASE WHEN points > @soloRendir THEN 1 END) AS aprobados, AVG(nota) AS promedio FROM finales WHERE topero_id = @id')
		.get({ id, soloRendir: puntosPala(null) }) as FinalesTopero;
	return { ...fila, promedio: fila.promedio === null ? null : Math.round(fila.promedio * 10) / 10 };
}

/** De los días en que entraron los dos, cuántas veces quedó arriba cada uno. */
export function manoAMano(db: Db, uno: number, otro: number): { uno: number; otro: number } {
	return db
		.prepare(
			`SELECT COUNT(CASE WHEN a.posicion < b.posicion THEN 1 END) AS uno, COUNT(CASE WHEN a.posicion > b.posicion THEN 1 END) AS otro
			FROM top_diario_toperos a JOIN top_diario_toperos b ON b.top_diario_id = a.top_diario_id WHERE a.topero_id = ? AND b.topero_id = ?`
		)
		.get(uno, otro) as { uno: number; otro: number };
}
