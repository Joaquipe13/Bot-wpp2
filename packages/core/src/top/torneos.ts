import type { Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { sumarDias, type Fecha } from '../base/fechas';
import { toperosConHorario } from '../facultad/horarios';

/** Cada cuatrimestre del calendario es un torneo, y acá se decide quiénes compiten en él. */

export const TORNEOS = ['Apertura', 'Clausura'] as const;
export type NombreTorneo = (typeof TORNEOS)[number];

export interface Torneo {
	anio: number;
	nombre: NombreTorneo;
	/** Primer y último día de cursada. */
	desde: Fecha;
	hasta: Fecha;
	/**
	 * Último día cuyos finales y tops cuentan: el anterior al cuatrimestre siguiente, porque
	 * se sigue rindiendo después de cursar. Null si todavía no hay otro cargado.
	 */
	cierre: Fecha | null;
	terminado: boolean;
}

/** Las fechas entre las que se suma: un torneo o el año entero. */
export interface Tramo {
	anio: number;
	desde: Fecha;
	hasta: Fecha;
}
export interface Competidor {
	id: number;
	nombre: string;
}

const SIN_LIMITE = '9999-12-31';

/** El primero del año es el Apertura; el segundo, el Clausura. */
export function listarTorneos(db: Db, hoy: Fecha): Torneo[] {
	const cuatris = db
		.prepare("SELECT desde, hasta FROM calendario WHERE tipo = 'cuatrimestre' ORDER BY desde, id")
		.all() as Array<{ desde: Fecha; hasta: Fecha }>;
	const torneos: Torneo[] = [];
	cuatris.forEach((c, i) => {
		const anio = Number(c.desde.slice(0, 4));
		const nombre = TORNEOS[torneos.filter((t) => t.anio === anio).length];
		if (!nombre) return;
		const siguiente = cuatris[i + 1]?.desde ?? null;
		torneos.push({
			anio,
			nombre,
			...c,
			cierre: siguiente && sumarDias(siguiente, -1),
			terminado: siguiente !== null && siguiente <= hoy,
		});
	});
	return torneos;
}

export const torneosDelAnio = (db: Db, anio: number, hoy: Fecha): Torneo[] => listarTorneos(db, hoy).filter((t) => t.anio === anio);

/** El torneo en curso o, entre dos, el último que empezó. */
export function torneoActual(db: Db, hoy: Fecha): Torneo | null {
	return listarTorneos(db, hoy).filter((t) => t.desde <= hoy).pop() ?? null;
}

export const tramoDe = (torneo: Torneo): Tramo => ({ anio: torneo.anio, desde: torneo.desde, hasta: torneo.cierre ?? SIN_LIMITE });

/** Desde el principio del primer torneo del año hasta el cierre del último. */
export function tramoAnual(torneos: Torneo[]): Tramo | null {
	return torneos.length ? { ...tramoDe(torneos.at(-1)!), desde: torneos[0]!.desde } : null;
}

/**
 * Los que compiten: quienes cargaron su horario ese año. Si nadie lo cargó, los que entraron a
 * algún top o rindieron en ese tramo.
 */
export function participantes(db: Db, { anio, desde, hasta }: Tramo): Competidor[] {
	const conHorario = toperosConHorario(db, anio);
	if (conHorario.length) return conHorario;
	return db
		.prepare(
			`SELECT id, name AS nombre FROM toperos WHERE
				id IN (SELECT p.topero_id FROM top_diarios d JOIN top_diario_toperos p ON p.top_diario_id = d.id WHERE d.date_top BETWEEN @desde AND @hasta)
				OR id IN (SELECT topero_id FROM finales WHERE date_top BETWEEN @desde AND @hasta)
			ORDER BY name COLLATE NOCASE`
		)
		.all({ desde, hasta }) as Competidor[];
}

/** A quiénes se les puede cargar algo ese día: los que cargaron su horario ese año o, si nadie lo hizo, cualquiera. */
export function habilitados(db: Db, fecha: Fecha): Competidor[] {
	const torneo = torneoActual(db, fecha);
	const conHorario = torneo ? toperosConHorario(db, torneo.anio) : [];
	return conHorario.length ? conHorario : (db.prepare('SELECT id, name AS nombre FROM toperos ORDER BY name COLLATE NOCASE').all() as Competidor[]);
}

/** Para no cargarle un top o un final a alguien que no va a figurar en la tabla. */
export function exigirParticipantes(db: Db, quienes: Competidor[], fecha: Fecha): void {
	const pueden = new Set(habilitados(db, fecha).map((h) => h.id));
	const afuera = quienes.filter((q) => !pueden.has(q.id)).map((q) => q.nombre);
	if (!afuera.length) return;
	const anio = torneoActual(db, fecha)?.anio ?? fecha.slice(0, 4);
	throw new ErrorDeNegocio(`${afuera.join(', ')} no ${afuera.length === 1 ? 'participa' : 'participan'} del top ${anio}: falta cargar el horario en la web.`);
}
