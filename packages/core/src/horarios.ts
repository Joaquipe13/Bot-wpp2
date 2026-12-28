import { cuatrimestresDe, inicioDelSegundo } from './calendario';
import { leerConfig, leerModulos } from './config';
import { auditar, type Db } from './db';
import { cicloDe, diaDeSemana, exigirFecha, fechaDe, inicioDelCiclo, sumarDias, type Fecha } from './fechas';
import { PERIODOS, type Periodo } from './materias';
import { ErrorDeNegocio } from './permisos';
import type { Usuario } from './usuarios';

/**
 * Horario semanal de cada topero, uno por ciclo lectivo: en marzo todos arrancan sin horario y
 * los anteriores quedan guardados. Cada clase es de un cuatrimestre o de todo el año. Dentro del
 * ciclo, cada cambio guarda una versión nueva que vale desde hoy, así los días anteriores
 * conservan el horario que tenían.
 *
 * Quien no cargó horario en un ciclo no participa del top de ese año.
 */

export type Cuatrimestre = Exclude<Periodo, 'anual'>;

export interface Clase {
	materiaId: number;
	/** 1 lunes … 6 sábado. */
	dia: number;
	inicio: string;
	/** Horas cátedra seguidas. */
	modulos: number;
	periodo: Periodo;
}

export interface ClaseGuardada extends Clase {
	id: number;
	materia: string;
	/** Día de la primera clase que falta por haber dejado la materia. Después ya no aparece. */
	dejadaEl: Fecha | null;
}

function toperoDe(usuario: Usuario): number {
	if (!usuario.topero) throw new ErrorDeNegocio('Todavía no tenés un topero asignado. Pedíselo a un admin.', 403);
	return usuario.topero.id;
}

export function cuatrimestreDe(db: Db, fecha: Fecha): Cuatrimestre {
	return fecha < inicioDelSegundo(db, cicloDe(fecha)) ? '1C' : '2C';
}

/**
 * Las clases de la semana en la última versión que hubo hasta `version`, sin las materias dejadas
 * antes de `fecha`. Sin cuatrimestre, las de todo el año.
 */
function leerClases(db: Db, toperoId: number, version: Fecha, cuatrimestre: Cuatrimestre | null, fecha: Fecha): ClaseGuardada[] {
	return db
		.prepare(
			`SELECT c.id, c.materia_id AS materiaId, m.nombre AS materia, c.dia, c.inicio, c.modulos, c.periodo, d.fecha AS dejadaEl
			FROM clases c
			JOIN horarios h ON h.id = c.horario_id
			JOIN materias m ON m.id = c.materia_id
			LEFT JOIN materias_dejadas d
				ON d.topero_id = h.topero_id AND d.materia_id = c.materia_id AND d.fecha >= h.desde
			WHERE h.id = (SELECT id FROM horarios WHERE topero_id = @toperoId AND desde BETWEEN @inicio AND @version ORDER BY desde DESC LIMIT 1)
				AND (d.fecha IS NULL OR d.fecha >= @fecha)
				AND (@cuatrimestre IS NULL OR c.periodo IN ('anual', @cuatrimestre))
			ORDER BY c.dia, c.inicio`
		)
		.all({ toperoId, version, fecha, cuatrimestre, inicio: inicioDelCiclo(cicloDe(version)) }) as ClaseGuardada[];
}

/** Las clases de la semana según el horario que valía ese día, sin las materias ya dejadas. */
export function horarioVigente(db: Db, toperoId: number, fecha: Fecha): ClaseGuardada[] {
	return leerClases(db, toperoId, fecha, cuatrimestreDe(db, fecha), fecha);
}

/** El horario de un cuatrimestre: como está hoy, o como terminó si ya pasó. */
export function horarioDelCuatrimestre(db: Db, toperoId: number, anio: number, cuatrimestre: Cuatrimestre, hoy: Fecha): ClaseGuardada[] {
	const segundo = inicioDelSegundo(db, anio);
	const desde = cuatrimestre === '1C' ? inicioDelCiclo(anio) : segundo;
	const hasta = sumarDias(cuatrimestre === '1C' ? segundo : inicioDelCiclo(anio + 1), -1);
	const fecha = hoy < desde ? desde : hoy > hasta ? hasta : hoy;
	return leerClases(db, toperoId, hasta, cuatrimestre, fecha);
}

export function ciclosConHorario(db: Db): number[] {
	const fechas = db.prepare('SELECT DISTINCT desde FROM horarios').pluck().all() as Fecha[];
	return [...new Set(fechas.map(cicloDe))].sort();
}

/** Los que cargaron alguna clase en ese ciclo: son los que participan del top. */
export function toperosConHorario(db: Db, anio: number): Array<{ id: number; nombre: string }> {
	return db
		.prepare(
			`SELECT id, name AS nombre FROM toperos WHERE id IN (
				SELECT h.topero_id FROM horarios h JOIN clases c ON c.horario_id = h.id WHERE h.desde >= ? AND h.desde < ?
			) ORDER BY name COLLATE NOCASE`
		)
		.all(inicioDelCiclo(anio), inicioDelCiclo(anio + 1)) as Array<{ id: number; nombre: string }>;
}

/** El ciclo que se puede cargar: el actual o, cuando terminó su segundo cuatrimestre, el siguiente. */
export function cicloACargar(db: Db, hoy: Fecha): number {
	const actual = cicloDe(hoy);
	const cuatrimestres = cuatrimestresDe(db, actual);
	return cuatrimestres.length >= 2 && cuatrimestres.every((c) => c.hasta < hoy) ? actual + 1 : actual;
}

/** Desde qué día vale lo que se cambie hoy: desde hoy, o desde marzo si es el ciclo que viene. */
function desdeCuando(db: Db, hoy: Fecha): Fecha {
	const anio = cicloACargar(db, hoy);
	return anio === cicloDe(hoy) ? hoy : inicioDelCiclo(anio);
}

export function clasesDelDia(db: Db, toperoId: number, fecha: Fecha): ClaseGuardada[] {
	exigirFecha(fecha);
	const dia = diaDeSemana(fecha);
	return horarioVigente(db, toperoId, fecha).filter((c) => c.dia === dia);
}

export function miHorario(db: Db, usuario: Usuario, hoy = fechaDe(new Date())): ClaseGuardada[] {
	return horarioVigente(db, toperoDe(usuario), hoy);
}

function validar(db: Db, clase: Clase, otras: ClaseGuardada[], desde: Fecha): void {
	const modulos = leerModulos(leerConfig(db).modulos);
	const lugar = (c: Clase) => modulos.findIndex((m) => m.inicio === c.inicio);
	const primero = lugar(clase);
	const entra = Number.isInteger(clase.modulos) && clase.modulos >= 1 && primero + clase.modulos <= modulos.length;
	if (!Number.isInteger(clase.dia) || clase.dia < 1 || clase.dia > 6 || primero < 0 || !entra) {
		throw new ErrorDeNegocio('Ese horario no es de la facultad. Recargá la página.');
	}
	if (!PERIODOS.includes(clase.periodo)) throw new ErrorDeNegocio('Elegí si es del primer cuatrimestre, del segundo o anual.');
	if (clase.periodo === '1C' && cuatrimestreDe(db, desde) === '2C') throw new ErrorDeNegocio('El primer cuatrimestre ya terminó.');
	if (!db.prepare('SELECT 1 FROM materias WHERE id = ?').get(clase.materiaId)) throw new ErrorDeNegocio('Elegí una materia de la lista.');

	const pisada = otras.find((o) => {
		const inicio = lugar(o);
		const mismoPeriodo = o.periodo === clase.periodo || o.periodo === 'anual' || clase.periodo === 'anual';
		return inicio >= 0 && o.dia === clase.dia && mismoPeriodo && inicio < primero + clase.modulos && primero < inicio + o.modulos;
	});
	if (pisada) {
		const fin = modulos[Math.min(lugar(pisada) + pisada.modulos, modulos.length) - 1]!.fin;
		throw new ErrorDeNegocio(`A esa hora ya tenés ${pisada.materia}, de ${pisada.inicio} a ${fin}.`);
	}
}

/** Cambia el horario que se está cargando (ver cicloACargar) y guarda el resultado como versión nueva. */
function editar(db: Db, usuario: Usuario, hoy: Fecha, accion: string, cambio: (clases: ClaseGuardada[], desde: Fecha) => Clase[]): void {
	const toperoId = toperoDe(usuario);
	db.transaction(() => {
		const desde = desdeCuando(db, hoy);
		const clases = cambio(leerClases(db, toperoId, desde, null, desde), desde);
		db.prepare('DELETE FROM horarios WHERE topero_id = ? AND desde = ?').run(toperoId, desde);
		const { lastInsertRowid } = db.prepare('INSERT INTO horarios (topero_id, desde) VALUES (?, ?)').run(toperoId, desde);
		const insertar = db.prepare('INSERT INTO clases (horario_id, materia_id, dia, inicio, modulos, periodo) VALUES (?, ?, ?, ?, ?, ?)');
		for (const c of clases) insertar.run(lastInsertRowid, c.materiaId, c.dia, c.inicio, c.modulos, c.periodo);
		auditar(db, usuario.id, accion, { toperoId, desde, clases: clases.length });
	}).immediate();
}

function sinLaClase(clases: ClaseGuardada[], id: number): ClaseGuardada[] {
	const otras = clases.filter((c) => c.id !== id);
	if (otras.length === clases.length) throw new ErrorDeNegocio('Tu horario cambió mientras tanto. Recargá la página.', 404);
	return otras;
}

/** Agrega una clase o, con `id`, reemplaza esa. */
export function guardarClase(db: Db, usuario: Usuario, id: number | null, clase: Clase, hoy = fechaDe(new Date())): void {
	editar(db, usuario, hoy, 'horario.guardar', (clases, desde) => {
		const otras = id === null ? clases : sinLaClase(clases, id);
		validar(db, clase, otras, desde);
		return [...otras, clase];
	});
}

export function borrarClase(db: Db, usuario: Usuario, id: number, hoy = fechaDe(new Date())): void {
	editar(db, usuario, hoy, 'horario.borrar-clase', (clases) => sinLaClase(clases, id));
}

/** `fecha`: día de la primera clase que falta por haberla dejado; null deshace. */
export function dejarMateria(
	db: Db,
	usuario: Usuario,
	materiaId: number,
	fecha: Fecha | null,
	hoy = fechaDe(new Date())
): void {
	const toperoId = toperoDe(usuario);
	db.transaction(() => {
		// Desde ayer, porque la asistencia de un día se carga hasta el siguiente.
		const minimo = sumarDias(hoy, -1);
		// Solo la baja que se está por hacer o se acaba de hacer: las viejas son historial.
		db.prepare('DELETE FROM materias_dejadas WHERE topero_id = ? AND materia_id = ? AND fecha >= ?').run(toperoId, materiaId, minimo);
		if (fecha !== null) {
			exigirFecha(fecha);
			if (fecha < minimo) throw new ErrorDeNegocio('La fecha tiene que ser desde ayer en adelante.');
			if (!clasesDelDia(db, toperoId, fecha).some((c) => c.materiaId === materiaId)) {
				throw new ErrorDeNegocio('Ese día no tenés esa materia. Elegí el día de la primera clase que vas a faltar.');
			}
			db.prepare('INSERT INTO materias_dejadas (topero_id, materia_id, fecha) VALUES (?, ?, ?)').run(toperoId, materiaId, fecha);
		}
		auditar(db, usuario.id, 'horario.dejar-materia', { toperoId, materiaId, fecha });
	}).immediate();
}
