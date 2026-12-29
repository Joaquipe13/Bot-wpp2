import { tipoDeImagen } from '../archivos/biblioteca';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { exigirFecha, fechaLegible, type Fecha } from '../base/fechas';
import { puede } from '../personas/permisos';
import type { Usuario } from '../personas/usuarios';
import { buscarToperos } from './cargas';
import { puntosPala } from './tablas';
import { exigirParticipantes, participantes, torneosDelAnio, tramoAnual } from './torneos';

/** Los finales que rindió cada uno. Quien llama a las que cambian algo ya controló el permiso. */

export interface FinalRendido {
	id: number;
	toperoId: number;
	nombre: string;
	fecha: Fecha;
	/** No se sabe el día exacto: solo a qué torneo pertenece. */
	fechaEstimada: boolean;
	materiaId: number | null;
	materia: string | null;
	/** Null: no aprobó, o solo se sabe el puntaje. */
	nota: number | null;
	puntos: number;
	tieneCaptura: boolean;
}

const SELECT = `SELECT f.id, f.topero_id AS toperoId, t.name AS nombre, f.date_top AS fecha, f.fecha_estimada AS fechaEstimada,
	f.materia_id AS materiaId, m.nombre AS materia, f.nota, f.points AS puntos,
	EXISTS (SELECT 1 FROM final_capturas c WHERE c.final_id = f.id) AS tieneCaptura
	FROM finales f JOIN toperos t ON t.id = f.topero_id LEFT JOIN materias m ON m.id = f.materia_id`;
const desdeFila = (fila: any): FinalRendido => ({ ...fila, fechaEstimada: fila.fechaEstimada === 1, tieneCaptura: fila.tieneCaptura === 1 });

export function finalesDelAnio(db: Db, anio: number, hoy: Fecha): FinalRendido[] {
	const tramo = tramoAnual(torneosDelAnio(db, anio, hoy));
	if (!tramo) return [];
	const compiten = new Set(participantes(db, tramo).map((p) => p.id));
	return db
		.prepare(`${SELECT} WHERE f.date_top BETWEEN ? AND ? ORDER BY f.date_top, f.id`)
		.all(tramo.desde, tramo.hasta)
		.map(desdeFila)
		.filter((f) => compiten.has(f.toperoId));
}

export function buscarFinal(db: Db, id: number): FinalRendido {
	const fila = db.prepare(`${SELECT} WHERE f.id = ?`).get(id);
	if (!fila) throw new ErrorDeNegocio('Ese final ya no existe.', 404);
	return desdeFila(fila);
}

export interface ResultadoFinales {
	aprobados: number;
	desaprobados: number;
}

/** Los de todo el grupo juntos. Rendir da un punto; aprobar, más. */
export function resultadoDeFinales(finales: FinalRendido[]): ResultadoFinales {
	const aprobados = finales.filter((f) => f.puntos > puntosPala(null)).length;
	return { aprobados, desaprobados: finales.length - aprobados };
}

function exigirNota(nota: number): void {
	if (!Number.isInteger(nota) || nota < 1 || nota > 10) throw new ErrorDeNegocio('La nota va de 1 a 10.');
}
function exigirMateria(db: Db, id: number): void {
	if (!db.prepare('SELECT 1 FROM materias WHERE id = ?').get(id)) throw new ErrorDeNegocio('Elegí una materia de la lista.');
}
function exigirRendido(fecha: Fecha, hoy: Fecha): void {
	exigirFecha(fecha);
	if (fecha > hoy) throw new ErrorDeNegocio(`El ${fechaLegible(fecha)} todavía no llegó.`);
}
function exigirUnico(db: Db, toperoId: number, materiaId: number, fecha: Fecha, menos = 0): void {
	const otro = db.prepare('SELECT 1 FROM finales WHERE topero_id = ? AND materia_id = ? AND date_top = ? AND id <> ?').get(toperoId, materiaId, fecha, menos);
	if (otro) throw new ErrorDeNegocio('Ese final ya está cargado.', 409);
}

export const MAXIMO_CAPTURA = 5 * 1024 * 1024;
export const FALTA_CAPTURA = 'Falta la captura del Sysacad. Para cargar un final tuyo, adjuntá una donde se vean la materia, la nota y la fecha.';

/** Cada uno muestra la captura de sus finales, salvo quien tiene permiso para cargarlos sin ella. */
export const necesitaCaptura = (db: Db, actor: Usuario, toperoId: number): boolean =>
	actor.topero?.id === toperoId && !puede(db, actor, 'web:misfinales.sincaptura');

function guardarCaptura(db: Db, actor: Usuario, finalId: number, imagen: Buffer): void {
	if (imagen.length > MAXIMO_CAPTURA) throw new ErrorDeNegocio('La captura es muy pesada (máximo 5 MB).', 413);
	tipoDeImagen(imagen); // corta si no es una imagen
	db.prepare('INSERT OR REPLACE INTO final_capturas (final_id, subida_por, imagen) VALUES (?, ?, ?)').run(finalId, actor.id, imagen);
}

export function leerCaptura(db: Db, finalId: number): { imagen: Buffer; mimetype: string } {
	const imagen = db.prepare('SELECT imagen FROM final_capturas WHERE final_id = ?').pluck().get(finalId) as Buffer | undefined;
	if (!imagen) throw new ErrorDeNegocio('Ese final no tiene captura.', 404);
	return { imagen, mimetype: tipoDeImagen(imagen).mimetype };
}

export function guardarFinal(
	db: Db,
	actor: Usuario,
	{ toperoId, materiaId, nota, fecha, captura = null }: { toperoId: number; materiaId: number; nota: number; fecha: Fecha; captura?: Buffer | null },
	hoy: Fecha
): void {
	exigirRendido(fecha, hoy);
	exigirNota(nota);
	db.transaction(() => {
		exigirParticipantes(db, buscarToperos(db, [toperoId]), fecha);
		exigirMateria(db, materiaId);
		exigirUnico(db, toperoId, materiaId, fecha);
		if (!captura && necesitaCaptura(db, actor, toperoId)) throw new ErrorDeNegocio(FALTA_CAPTURA);
		const { lastInsertRowid } = db
			.prepare('INSERT INTO finales (topero_id, materia_id, date_top, nota, points) VALUES (?, ?, ?, ?, ?)')
			.run(toperoId, materiaId, fecha, nota, puntosPala(nota));
		if (captura) guardarCaptura(db, actor, Number(lastInsertRowid), captura);
		auditar(db, actor.id, 'finales.cargar', { id: Number(lastInsertRowid), toperoId, materiaId, nota, fecha, captura: !!captura });
	}).immediate();
}

export interface CambiosFinal {
	materiaId: number | null;
	nota: number | null;
	fecha: Fecha | null;
	/** Sin una nueva, queda la que tenía. */
	captura?: Buffer | null;
}

/** Lo que no se sabía de un final viejo puede seguir en null: así se completa de a una cosa. */
export function editarFinal(db: Db, actor: Usuario, id: number, { materiaId, nota, fecha, captura = null }: CambiosFinal, hoy: Fecha): void {
	db.transaction(() => {
		const antes = buscarFinal(db, id);
		if (materiaId !== null) exigirMateria(db, materiaId);
		else if (antes.materiaId !== null) throw new ErrorDeNegocio('Elegí una materia de la lista.');
		if (nota !== null) exigirNota(nota);
		else if (antes.nota !== null) throw new ErrorDeNegocio('Falta la nota.');
		if (fecha === null && !antes.fechaEstimada) throw new ErrorDeNegocio('Falta el día.');
		const dia = fecha ?? antes.fecha;
		if (dia !== antes.fecha) {
			exigirRendido(dia, hoy);
			exigirParticipantes(db, buscarToperos(db, [antes.toperoId]), dia);
		}
		if (materiaId !== null) exigirUnico(db, antes.toperoId, materiaId, dia, id);
		if (!captura && !antes.tieneCaptura && necesitaCaptura(db, actor, antes.toperoId)) throw new ErrorDeNegocio(FALTA_CAPTURA);
		db.prepare('UPDATE finales SET materia_id = ?, nota = ?, points = ?, date_top = ?, fecha_estimada = ? WHERE id = ?').run(
			materiaId,
			nota,
			nota === null ? antes.puntos : puntosPala(nota),
			dia,
			fecha === null ? 1 : 0,
			id
		);
		if (captura) guardarCaptura(db, actor, id, captura);
		auditar(db, actor.id, 'finales.editar', { antes, materiaId, nota, fecha, captura: !!captura });
	}).immediate();
}

export function borrarFinal(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const final = buscarFinal(db, id);
		db.prepare('DELETE FROM finales WHERE id = ?').run(id);
		auditar(db, actor.id, 'finales.borrar', final);
	})();
}
