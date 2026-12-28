import type { Db } from '../base/db';
import type { Fecha } from '../base/fechas';
import { participantes, torneosDelAnio, tramoAnual, tramoDe, type Competidor, type NombreTorneo, type Torneo, type Tramo } from './torneos';

/**
 * Las tablas de posiciones. No se guardan: se arman al pedirlas con los tops diarios y los
 * finales.
 *
 * Antipala = puntos de los tops diarios menos puntos pala. Pala = 1 por final rendido,
 * más 2 si sacó 6 o 7, 3 si sacó 8 o 9 y 4 si sacó 10.
 */

/** Con qué puntaje se carga un final. Sin nota (no aprobó, o no se sabe) vale 1. */
export function puntosPala(nota: number | null): number {
	if (nota === null || nota < 6) return 1;
	return nota >= 10 ? 5 : nota >= 8 ? 4 : 3;
}

export interface FilaAntipala {
	/** Los empatados comparten puesto. */
	puesto: number;
	nombre: string;
	puntos: number;
	puntosTop: number;
	puntosPala: number;
	diasEnTop: number;
	vecesPrimero: number;
}
export interface FilaPala {
	puesto: number;
	nombre: string;
	rendidos: number;
	seisSiete: number;
	ochoNueve: number;
	diez: number;
	puntos: number;
}
export interface Tablas<F> {
	Apertura: F[];
	Clausura: F[];
	Anual: F[];
}

/** De más a menos puntos; a igual puntaje, por nombre y con el mismo puesto. */
export function ordenar<F extends { nombre: string; puntos: number }>(filas: F[]): Array<F & { puesto: number }> {
	const orden = [...filas].sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, 'es'));
	return orden.map((f) => ({ ...f, puesto: orden.findIndex((o) => o.puntos === f.puntos) + 1 }));
}

/** Una consulta por tabla, no una por persona. */
function sumarPor<F extends { id: number }>(db: Db, sql: string, { desde, hasta }: Tramo): Map<number, F> {
	return new Map((db.prepare(sql).all(desde, hasta) as F[]).map((f) => [f.id, f]));
}

const SUMA_TOPS = `
	SELECT p.topero_id AS id, SUM(p.points) AS puntosTop, COUNT(*) AS diasEnTop, COUNT(CASE p.posicion WHEN 1 THEN 1 END) AS vecesPrimero
	FROM top_diarios d JOIN top_diario_toperos p ON p.top_diario_id = d.id
	WHERE d.date_top BETWEEN ? AND ? GROUP BY p.topero_id`;
const SUMA_FINALES = `
	SELECT topero_id AS id, COUNT(*) AS rendidos, SUM(points) AS puntos, COUNT(CASE points WHEN 3 THEN 1 END) AS seisSiete,
		COUNT(CASE points WHEN 4 THEN 1 END) AS ochoNueve, COUNT(CASE points WHEN 5 THEN 1 END) AS diez
	FROM finales WHERE date_top BETWEEN ? AND ? GROUP BY topero_id`;

type SumaTops = { id: number } & Pick<FilaAntipala, 'puntosTop' | 'diasEnTop' | 'vecesPrimero'>;
type SumaFinales = { id: number } & Omit<FilaPala, 'puesto' | 'nombre'>;
const SIN_TOPS = { puntosTop: 0, diasEnTop: 0, vecesPrimero: 0 };
const SIN_FINALES = { rendidos: 0, seisSiete: 0, ochoNueve: 0, diez: 0, puntos: 0 };

const sinId = <F extends { id: number }>({ id: _id, ...resto }: F): Omit<F, 'id'> => resto;

export function filasAntipala(db: Db, tramo: Tramo, quienes: Competidor[] = participantes(db, tramo)): FilaAntipala[] {
	const tops = sumarPor<SumaTops>(db, SUMA_TOPS, tramo);
	const finales = sumarPor<SumaFinales>(db, SUMA_FINALES, tramo);
	return ordenar(
		quienes.map(({ id, nombre }) => {
			const t = sinId({ id, ...SIN_TOPS, ...tops.get(id) });
			const puntosPala = finales.get(id)?.puntos ?? 0;
			return { nombre, ...t, puntosPala, puntos: t.puntosTop - puntosPala };
		})
	);
}

export function filasPala(db: Db, tramo: Tramo, quienes: Competidor[] = participantes(db, tramo)): FilaPala[] {
	const finales = sumarPor<SumaFinales>(db, SUMA_FINALES, tramo);
	return ordenar(quienes.map(({ id, nombre }) => ({ nombre, ...sinId({ id, ...SIN_FINALES, ...finales.get(id) }) })));
}

function porTorneo<F>(db: Db, anio: number, hoy: Fecha, armar: (tramo: Tramo, quienes: Competidor[]) => F[]): Tablas<F> {
	const torneos = torneosDelAnio(db, anio, hoy);
	const anual = tramoAnual(torneos);
	const quienes = anual ? participantes(db, anual) : [];
	const de = (nombre: NombreTorneo) => {
		const torneo = torneos.find((t) => t.nombre === nombre);
		return torneo && torneo.desde <= hoy ? armar(tramoDe(torneo), quienes) : [];
	};
	return { Apertura: de('Apertura'), Clausura: de('Clausura'), Anual: anual && anual.desde <= hoy ? armar(anual, quienes) : [] };
}

export const tablasAntipala = (db: Db, anio: number, hoy: Fecha): Tablas<FilaAntipala> =>
	porTorneo(db, anio, hoy, (tramo, quienes) => filasAntipala(db, tramo, quienes));

export const tablasPala = (db: Db, anio: number, hoy: Fecha): Tablas<FilaPala> =>
	porTorneo(db, anio, hoy, (tramo, quienes) => filasPala(db, tramo, quienes));

/** La tabla de un solo torneo, con los que compitieron en él. */
export const tablaDelTorneo = (db: Db, torneo: Torneo): FilaAntipala[] => filasAntipala(db, tramoDe(torneo));
