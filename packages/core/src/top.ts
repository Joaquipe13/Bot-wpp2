import type { TipoEvento } from './calendario';
import type { Db } from './db';
import { diaDeSemana, sumarDias, type Fecha } from './fechas';
import { toperosConHorario } from './horarios';
import { ErrorDeNegocio } from './permisos';

/**
 * Lo que se calcula a partir de los tops diarios, los finales y el calendario: tablas,
 * evolución, estadísticas y campeones. No se guarda nada: se arma al pedirlo.
 *
 * Antipala = puntos de los tops diarios menos puntos pala. Pala = 1 por final rendido,
 * más 2 si sacó 6 o 7, 3 si sacó 8 o 9 y 4 si sacó 10.
 */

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

/** Con qué puntaje se carga un final. Sin nota (no aprobó, o no se sabe) vale 1. */
export function puntosPala(nota: number | null): number {
	if (nota === null || nota < 6) return 1;
	return nota >= 10 ? 5 : nota >= 8 ? 4 : 3;
}

/** Cada cuatrimestre del calendario es un torneo: el primero del año, Apertura; el segundo, Clausura. */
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

/** El torneo en curso o, entre dos, el último que empezó. */
export function torneoActual(db: Db, hoy: Fecha): Torneo | null {
	return listarTorneos(db, hoy).filter((t) => t.desde <= hoy).pop() ?? null;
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

const SIN_LIMITE = '9999-12-31';
type Tramo = Pick<Torneo, 'anio' | 'desde' | 'cierre'>;

function ordenar<F extends { nombre: string; puntos: number }>(filas: F[]): Array<F & { puesto: number }> {
	const orden = [...filas].sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, 'es'));
	return orden.map((f) => ({ ...f, puesto: orden.findIndex((o) => o.puntos === f.puntos) + 1 }));
}

/**
 * Los que compiten: quienes cargaron su horario ese año. Si nadie lo cargó, los que entraron a
 * algún top o rindieron en ese tramo.
 */
function participantes(db: Db, { anio, desde, cierre }: Tramo): Array<{ id: number; nombre: string }> {
	const conHorario = toperosConHorario(db, anio);
	if (conHorario.length) return conHorario;
	return db
		.prepare(
			`SELECT id, name AS nombre FROM toperos WHERE
				id IN (SELECT p.topero_id FROM top_diario_toperos p JOIN top_diarios d ON d.id = p.top_diario_id WHERE d.date_top BETWEEN @desde AND @hasta)
				OR id IN (SELECT topero_id FROM finales WHERE date_top BETWEEN @desde AND @hasta)
			ORDER BY name COLLATE NOCASE`
		)
		.all({ desde, hasta: cierre ?? SIN_LIMITE }) as Array<{ id: number; nombre: string }>;
}

function filasAntipala(db: Db, tramo: Tramo, quienes = participantes(db, tramo)) {
	const { desde, cierre } = tramo;
	const tops = db.prepare(
		`SELECT COALESCE(SUM(p.points), 0) AS puntosTop, COUNT(DISTINCT d.id) AS diasEnTop,
			COUNT(CASE WHEN p.posicion = 1 THEN 1 END) AS vecesPrimero
		FROM top_diario_toperos p JOIN top_diarios d ON d.id = p.top_diario_id
		WHERE p.topero_id = @id AND d.date_top BETWEEN @desde AND @hasta`
	);
	const pala = db
		.prepare('SELECT COALESCE(SUM(points), 0) FROM finales WHERE topero_id = @id AND date_top BETWEEN @desde AND @hasta')
		.pluck();
	return ordenar(
		quienes.map(({ id, nombre }) => {
			const datos = { id, desde, hasta: cierre ?? SIN_LIMITE };
			const t = tops.get(datos) as Pick<FilaAntipala, 'puntosTop' | 'diasEnTop' | 'vecesPrimero'>;
			const puntosPala = pala.get(datos) as number;
			return { nombre, ...t, puntosPala, puntos: t.puntosTop - puntosPala };
		})
	);
}

function filasPala(db: Db, tramo: Tramo, quienes = participantes(db, tramo)): FilaPala[] {
	const { desde, cierre } = tramo;
	const consulta = db.prepare(
		`SELECT COUNT(*) AS rendidos, COALESCE(SUM(points), 0) AS puntos, COUNT(CASE points WHEN 3 THEN 1 END) AS seisSiete,
			COUNT(CASE points WHEN 4 THEN 1 END) AS ochoNueve, COUNT(CASE points WHEN 5 THEN 1 END) AS diez
		FROM finales WHERE topero_id = @id AND date_top BETWEEN @desde AND @hasta`
	);
	return ordenar(
		quienes.map(({ id, nombre }) => ({
			nombre,
			...(consulta.get({ id, desde, hasta: cierre ?? SIN_LIMITE }) as Omit<FilaPala, 'nombre' | 'puesto'>),
		}))
	);
}

/** Desde el principio del primer torneo del año hasta el cierre del último. */
function tramoAnual(torneos: Torneo[]): Tramo | null {
	return torneos.length ? { anio: torneos[0]!.anio, desde: torneos[0]!.desde, cierre: torneos.at(-1)!.cierre } : null;
}

function porTorneo<F>(db: Db, anio: number, hoy: Fecha, armar: (tramo: Tramo, quienes: ReturnType<typeof participantes>) => F[]): Tablas<F> {
	const torneos = listarTorneos(db, hoy).filter((t) => t.anio === anio);
	const anual = tramoAnual(torneos);
	const quienes = anual ? participantes(db, anual) : [];
	const de = (nombre: NombreTorneo) => {
		const torneo = torneos.find((t) => t.nombre === nombre);
		return torneo && torneo.desde <= hoy ? armar(torneo, quienes) : [];
	};
	return { Apertura: de('Apertura'), Clausura: de('Clausura'), Anual: anual && anual.desde <= hoy ? armar(anual, quienes) : [] };
}

export const tablasAntipala = (db: Db, anio: number, hoy: Fecha): Tablas<FilaAntipala> =>
	porTorneo(db, anio, hoy, (tramo, quienes) => filasAntipala(db, tramo, quienes));

export const tablasPala = (db: Db, anio: number, hoy: Fecha): Tablas<FilaPala> =>
	porTorneo(db, anio, hoy, (tramo, quienes) => filasPala(db, tramo, quienes));

/** La tabla de un solo torneo, con los que compitieron en él. */
export const tablaDelTorneo = (db: Db, torneo: Torneo): FilaAntipala[] => filasAntipala(db, torneo);

export interface FinalRendido {
	fecha: Fecha;
	/** No se sabe el día exacto: solo a qué torneo pertenece. */
	fechaEstimada: boolean;
	nombre: string;
	materia: string | null;
	/** Null: no aprobó, o solo se sabe el puntaje. */
	nota: number | null;
	puntos: number;
}

export function finalesDelAnio(db: Db, anio: number, hoy: Fecha): FinalRendido[] {
	const tramo = tramoAnual(listarTorneos(db, hoy).filter((t) => t.anio === anio));
	if (!tramo) return [];
	const filas = db
		.prepare(
			`SELECT f.date_top AS fecha, f.fecha_estimada AS fechaEstimada, t.name AS nombre, m.nombre AS materia, f.nota, f.points AS puntos
			FROM finales f JOIN toperos t ON t.id = f.topero_id LEFT JOIN materias m ON m.id = f.materia_id
			WHERE f.date_top BETWEEN ? AND ? ORDER BY f.date_top, f.id`
		)
		.all(tramo.desde, tramo.cierre ?? SIN_LIMITE) as Array<Omit<FinalRendido, 'fechaEstimada'> & { fechaEstimada: number }>;
	const compiten = new Set(participantes(db, tramo).map((p) => p.nombre));
	return filas.filter((f) => compiten.has(f.nombre)).map((f) => ({ ...f, fechaEstimada: f.fechaEstimada === 1 }));
}

/** Para no cargarle un top o un final a alguien que no va a figurar en la tabla. */
export function exigirParticipantes(db: Db, quienes: Array<{ id: number; nombre: string }>, fecha: Fecha): void {
	const torneo = listarTorneos(db, fecha).filter((t) => t.desde <= fecha).pop();
	const conHorario = torneo ? toperosConHorario(db, torneo.anio) : [];
	const afuera = quienes.filter((q) => !conHorario.some((c) => c.id === q.id)).map((q) => q.nombre);
	if (!conHorario.length || !afuera.length) return;
	throw new ErrorDeNegocio(
		`${afuera.join(', ')} no ${afuera.length === 1 ? 'participa' : 'participan'} del top ${torneo!.anio}: falta cargar el horario en la web.`
	);
}

export interface DiaCalendario {
	fecha: Fecha;
	/** Por qué no se cursó, o null si hubo clases. */
	motivo: Exclude<TipoEvento, 'cuatrimestre'> | null;
	descripcion: string;
	/** Nombres del primero al último. Vacío: no hubo top, o todavía no se cargó. */
	top: string[];
	nota: string | null;
	pasado: boolean;
}

/** De lunes a viernes, los días de cursada del torneo. */
export function diasDelTorneo(db: Db, torneo: Torneo, hoy: Fecha): DiaCalendario[] {
	const eventos = db
		.prepare("SELECT tipo, desde, hasta, descripcion FROM calendario WHERE tipo <> 'cuatrimestre' AND desde <= ? AND hasta >= ? ORDER BY id")
		.all(torneo.hasta, torneo.desde) as Array<{ tipo: Exclude<TipoEvento, 'cuatrimestre'>; desde: Fecha; hasta: Fecha; descripcion: string }>;
	const puestos = db
		.prepare(
			`SELECT d.date_top AS fecha, d.nota, t.name AS nombre FROM top_diarios d
			LEFT JOIN top_diario_toperos p ON p.top_diario_id = d.id LEFT JOIN toperos t ON t.id = p.topero_id
			WHERE d.date_top BETWEEN ? AND ? ORDER BY d.date_top, p.posicion`
		)
		.all(torneo.desde, torneo.hasta) as Array<{ fecha: Fecha; nota: string | null; nombre: string | null }>;
	const dias: DiaCalendario[] = [];
	for (let fecha = torneo.desde; fecha <= torneo.hasta; fecha = sumarDias(fecha, 1)) {
		const delDia = puestos.filter((p) => p.fecha === fecha);
		const top = delDia.flatMap((p) => p.nombre ?? []);
		const finDeSemana = [0, 6].includes(diaDeSemana(fecha));
		if (finDeSemana && !top.length) continue;
		const evento = eventos.find((e) => e.desde <= fecha && e.hasta >= fecha);
		dias.push({
			fecha,
			motivo: evento?.tipo ?? null,
			descripcion: evento?.descripcion ?? '',
			top,
			nota: delDia[0]?.nota ?? null,
			pasado: fecha < hoy,
		});
	}
	return dias;
}

export interface Conteo {
	/** Días en que se cursó, con o sin top. */
	clase: number;
	/** Días de clase en que no hubo top. */
	sinTop: number;
	paro: number;
	mesa: number;
	feriado: number;
	receso: number;
	restantes: number;
}
export interface Estadisticas {
	total: Conteo;
	/** Lunes a viernes. */
	porDia: Conteo[];
}

const vacio = (): Conteo => ({ clase: 0, sinTop: 0, paro: 0, mesa: 0, feriado: 0, receso: 0, restantes: 0 });

export function estadisticas(dias: DiaCalendario[]): Estadisticas {
	const total = vacio();
	const porDia = [vacio(), vacio(), vacio(), vacio(), vacio()];
	for (const d of dias) {
		const conteos = [total, porDia[diaDeSemana(d.fecha) - 1]].filter((c) => c !== undefined);
		for (const c of conteos) {
			if (d.motivo) c[d.motivo]++;
			else if (d.pasado || d.top.length) {
				c.clase++;
				if (!d.top.length) c.sinTop++;
			} else c.restantes++;
		}
	}
	return { total, porDia };
}

export interface Evolucion {
	fechas: Fecha[];
	/** Un valor por fecha: puntos acumulados y puesto (sin repetir, desempata el nombre). */
	series: Array<{ nombre: string; puntos: number[]; puestos: number[] }>;
}

/** Puntos acumulados día a día: cada día de cursada, más los días en que alguien rindió. */
export function evolucion(db: Db, torneos: Torneo[], hoy: Fecha): Evolucion {
	const tramo = tramoAnual(torneos);
	if (!tramo) return { fechas: [], series: [] };
	const rango = [tramo.desde, tramo.cierre ?? SIN_LIMITE];
	const cambios = [
		...(db
			.prepare(
				`SELECT d.date_top AS fecha, t.name AS nombre, p.points AS puntos FROM top_diario_toperos p
				JOIN top_diarios d ON d.id = p.top_diario_id JOIN toperos t ON t.id = p.topero_id WHERE d.date_top BETWEEN ? AND ?`
			)
			.all(...rango) as Array<{ fecha: Fecha; nombre: string; puntos: number }>),
		...finalesEntre(db, rango[0]!, rango[1]!),
	];
	const fechas = new Set(cambios.map((c) => c.fecha));
	for (const t of torneos) for (const d of diasDelTorneo(db, t, hoy)) if (d.pasado) fechas.add(d.fecha);
	const orden = [...fechas].sort();
	const series = participantes(db, tramo).map(({ nombre }) => {
		const propios = cambios.filter((c) => c.nombre === nombre);
		let suma = 0;
		const puntos = orden.map((f) => (suma += propios.reduce((s, c) => (c.fecha === f ? s + c.puntos : s), 0)));
		return { nombre, puntos, puestos: [] as number[] };
	});
	orden.forEach((_, i) => {
		// La lista ya viene por nombre y sort es estable: los empatados quedan en ese orden.
		[...series].sort((a, b) => b.puntos[i]! - a.puntos[i]!).forEach((s, puesto) => s.puestos.push(puesto + 1));
	});
	return { fechas: orden, series };
}

const finalesEntre = (db: Db, desde: Fecha, hasta: Fecha) =>
	db
		.prepare(
			`SELECT f.date_top AS fecha, t.name AS nombre, -f.points AS puntos FROM finales f JOIN toperos t ON t.id = f.topero_id
			WHERE f.date_top BETWEEN ? AND ?`
		)
		.all(desde, hasta) as Array<{ fecha: Fecha; nombre: string; puntos: number }>;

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
		const anual = { ...tramoAnual(delAnio)!, terminado: delAnio.length === TORNEOS.length && delAnio.every((t) => t.terminado) };
		const agregar = (nombre: string, tramo: Tramo & { terminado: boolean }) => {
			titulos.push({ torneo: `Top Antipala ${nombre}`, campeones: tramo.terminado ? primeros(filasAntipala(db, tramo)) : [] });
			if (anio >= PRIMER_PALA) titulos.push({ torneo: `Top Pala ${nombre}`, campeones: tramo.terminado ? primeros(filasPala(db, tramo)) : [] });
		};
		for (const t of delAnio) agregar(`${anio} ${t.nombre}`, t);
		agregar(String(anio), anual);
	}

	const nombres = db.prepare('SELECT name FROM toperos').pluck().all() as string[];
	const historica = ordenar(nombres.map((nombre) => ({ nombre, puntos: titulos.filter((t) => t.campeones.includes(nombre)).length })));
	return { titulos, historica: historica.map(({ puesto, nombre, puntos }) => ({ puesto, nombre, titulos: puntos })) };
}
