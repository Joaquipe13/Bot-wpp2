import { leerConfig, leerRecreos, type Config } from './config';
import { auditar, type Db } from './db';
import { aHora, aMinutos, diaDeSemana, exigirFecha, fechaDe, sumarDias, type Fecha } from './fechas';
import { ErrorDeNegocio, exigir } from './permisos';
import type { Usuario } from './usuarios';

/**
 * Horario semanal de cada topero. Cada cambio guarda una versión nueva que vale desde hoy,
 * así los días anteriores conservan el horario que tenían.
 */

export const MINUTOS_MODULO = 45;

export interface Modulo {
	inicio: string;
	fin: string;
}

export interface Clase {
	materia: string;
	/** 1 lunes … 6 sábado. */
	dia: number;
	inicio: string;
	/** Horas cátedra seguidas. */
	modulos: number;
}

export interface ClaseGuardada extends Clase {
	id: number;
	materiaId: number;
	/** Día de la primera clase que falta por haber dejado la materia. Después ya no aparece. */
	dejadaEl: Fecha | null;
}

/** Horas cátedra en que se divide el día, salteando los recreos. */
export function modulosDelDia(config: Pick<Config, 'aperturaFacultad' | 'cierreFacultad' | 'recreos'>): Modulo[] {
	const cierre = aMinutos(config.cierreFacultad);
	const recreos = leerRecreos(config.recreos);
	const modulos: Modulo[] = [];
	let inicio = aMinutos(config.aperturaFacultad);
	while (inicio + MINUTOS_MODULO <= cierre) {
		const fin = inicio + MINUTOS_MODULO;
		const recreo = recreos.find((r) => r.desde < fin && r.hasta > inicio);
		if (recreo) {
			inicio = recreo.hasta;
			continue;
		}
		modulos.push({ inicio: aHora(inicio), fin: aHora(fin) });
		inicio = fin;
	}
	return modulos;
}

export function listarMaterias(db: Db): string[] {
	return db.prepare('SELECT nombre FROM materias ORDER BY nombre COLLATE NOCASE').pluck().all() as string[];
}

function toperoDe(usuario: Usuario): number {
	exigir(usuario, 'asistencia.cargar');
	if (!usuario.topero) throw new ErrorDeNegocio('Todavía no tenés un topero asignado. Pedíselo a un admin.', 403);
	return usuario.topero.id;
}

/** Las clases de la semana según el horario que valía ese día, sin las materias ya dejadas. */
export function horarioVigente(db: Db, toperoId: number, fecha: Fecha): ClaseGuardada[] {
	return db
		.prepare(
			`SELECT c.id, c.materia_id AS materiaId, m.nombre AS materia, c.dia, c.inicio, c.modulos, d.fecha AS dejadaEl
			FROM clases c
			JOIN horarios h ON h.id = c.horario_id
			JOIN materias m ON m.id = c.materia_id
			LEFT JOIN materias_dejadas d
				ON d.topero_id = h.topero_id AND d.materia_id = c.materia_id AND d.fecha >= h.desde
			WHERE h.id = (SELECT id FROM horarios WHERE topero_id = @toperoId AND desde <= @fecha ORDER BY desde DESC LIMIT 1)
				AND (d.fecha IS NULL OR d.fecha >= @fecha)
			ORDER BY c.dia, c.inicio`
		)
		.all({ toperoId, fecha }) as ClaseGuardada[];
}

export function clasesDelDia(db: Db, toperoId: number, fecha: Fecha): ClaseGuardada[] {
	exigirFecha(fecha);
	const dia = diaDeSemana(fecha);
	return horarioVigente(db, toperoId, fecha).filter((c) => c.dia === dia);
}

export function miHorario(db: Db, usuario: Usuario, hoy = fechaDe(new Date())): ClaseGuardada[] {
	return horarioVigente(db, toperoDe(usuario), hoy);
}

function validar(clases: Clase[], modulos: Modulo[]): void {
	const ocupados = new Set<string>();
	for (const c of clases) {
		const desde = modulos.findIndex((m) => m.inicio === c.inicio);
		const entra = Number.isInteger(c.modulos) && c.modulos >= 1 && desde + c.modulos <= modulos.length;
		if (!Number.isInteger(c.dia) || c.dia < 1 || c.dia > 6 || desde < 0 || !entra) {
			throw new ErrorDeNegocio('Hay una clase fuera del horario de la facultad. Recargá la página.');
		}
		for (let i = desde; i < desde + c.modulos; i++) {
			const lugar = `${c.dia}-${i}`;
			if (ocupados.has(lugar)) throw new ErrorDeNegocio('Hay dos clases a la misma hora.');
			ocupados.add(lugar);
		}
	}
}

function idDeMateria(db: Db, nombre: string): number {
	const limpio = nombre.trim().replace(/\s+/g, ' ');
	if (!limpio || limpio.length > 60) throw new ErrorDeNegocio('La materia tiene que tener entre 1 y 60 letras.');
	// SQLite solo ignora mayúsculas en letras sin tilde, por eso se compara acá.
	const clave = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	const materias = db.prepare('SELECT id, nombre FROM materias').all() as Array<{ id: number; nombre: string }>;
	const existente = materias.find((m) => clave(m.nombre) === clave(limpio));
	return existente?.id ?? Number(db.prepare('INSERT INTO materias (nombre) VALUES (?)').run(limpio).lastInsertRowid);
}

export function guardarHorario(db: Db, usuario: Usuario, clases: Clase[], hoy = fechaDe(new Date())): ClaseGuardada[] {
	const toperoId = toperoDe(usuario);
	validar(clases, modulosDelDia(leerConfig(db)));
	return db
		.transaction(() => {
			db.prepare('DELETE FROM horarios WHERE topero_id = ? AND desde = ?').run(toperoId, hoy);
			const { lastInsertRowid } = db.prepare('INSERT INTO horarios (topero_id, desde) VALUES (?, ?)').run(toperoId, hoy);
			const insertar = db.prepare('INSERT INTO clases (horario_id, materia_id, dia, inicio, modulos) VALUES (?, ?, ?, ?, ?)');
			for (const c of clases) insertar.run(lastInsertRowid, idDeMateria(db, c.materia), c.dia, c.inicio, c.modulos);
			auditar(db, usuario.id, 'horario.guardar', { toperoId, clases: clases.length });
			return horarioVigente(db, toperoId, hoy);
		})
		.immediate();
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
