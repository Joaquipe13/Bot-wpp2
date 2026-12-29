import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { diaDeSemana, exigirFecha, fechaLegible, type Fecha } from '../base/fechas';
import { motivoSinTop } from '../facultad/calendario';
import type { Usuario } from '../personas/usuarios';
import { TAMANIOS_POSIBLES } from './calcular';
import { exigirParticipantes, type Competidor } from './torneos';

/**
 * Carga y corrección de los tops. La usan el chat y la web, así las reglas son las mismas.
 * Quien la llama ya controló el permiso.
 */

const SIN_TOP = {
	'fuera-de-cursada': 'no está dentro de un cuatrimestre del calendario',
	cuatrimestre: '',
	feriado: 'es feriado en el calendario',
	paro: 'hay paro en el calendario',
	mesa: 'hay mesas de examen en el calendario',
	receso: 'hay receso en el calendario',
};

export function buscarToperos(db: Db, ids: number[]): Competidor[] {
	const buscar = db.prepare('SELECT id, name AS nombre FROM toperos WHERE id = ?');
	return ids.map((id) => {
		const topero = buscar.get(id) as Competidor | undefined;
		if (!topero) throw new ErrorDeNegocio('Ese topero no existe.', 404);
		return topero;
	});
}

function exigirDiaConTop(db: Db, fecha: Fecha, hoy: Fecha): void {
	exigirFecha(fecha);
	const dia = fechaLegible(fecha);
	if (fecha > hoy) throw new ErrorDeNegocio(`El ${dia} todavía no llegó.`);
	if ([0, 6].includes(diaDeSemana(fecha))) throw new ErrorDeNegocio(`El ${dia} es fin de semana: no hay top.`);
	const motivo = motivoSinTop(db, fecha);
	if (motivo) throw new ErrorDeNegocio(`El ${dia} no hay top: ${SIN_TOP[motivo.tipo]}.`);
}

/**
 * Guarda el top de un día, del primero al último. El primero suma tantos puntos como personas
 * entraron y el último, uno. Con `corregir` reemplaza el que ya estaba.
 */
export function guardarTop(
	db: Db,
	actor: Usuario,
	{ fecha, toperoIds, corregir = false }: { fecha: Fecha; toperoIds: number[]; corregir?: boolean },
	hoy: Fecha
): void {
	db.transaction(() => {
		const antes = db
			.prepare('SELECT p.topero_id FROM top_diarios d JOIN top_diario_toperos p ON p.top_diario_id = d.id WHERE d.date_top = ? ORDER BY p.posicion')
			.pluck()
			.all(fecha) as number[];
		if (antes.length && !corregir) {
			throw new ErrorDeNegocio(`El top del ${fechaLegible(fecha)} ya está cargado. Se corrige desde el calendario de la web.`, 409);
		}
		if (!antes.length) exigirDiaConTop(db, fecha, hoy);
		const toperos = buscarToperos(db, toperoIds);
		const repetido = toperos.find((t, i) => toperoIds.indexOf(t.id) !== i);
		if (repetido) throw new ErrorDeNegocio(`${repetido.nombre} está más de una vez.`);
		// En los primeros meses hubo de otros tamaños: esos se pueden corregir sin cambiarlos.
		if (!TAMANIOS_POSIBLES.includes(toperos.length) && toperos.length !== antes.length) {
			throw new ErrorDeNegocio(`El top es de 3, 5, 7 o 10 personas (9 si no hay más), y pusiste ${toperos.length}.`);
		}
		exigirParticipantes(db, toperos.filter((t) => !antes.includes(t.id)), fecha);

		// La fila del día puede existir sin nadie: guarda la nota de un día sin top.
		db.prepare('INSERT OR IGNORE INTO top_diarios (date_top) VALUES (?)').run(fecha);
		const id = db.prepare('SELECT id FROM top_diarios WHERE date_top = ?').pluck().get(fecha) as number;
		db.prepare('DELETE FROM top_diario_toperos WHERE top_diario_id = ?').run(id);
		const insertar = db.prepare('INSERT INTO top_diario_toperos (top_diario_id, topero_id, posicion, points) VALUES (?, ?, ?, ?)');
		toperoIds.forEach((toperoId, i) => insertar.run(id, toperoId, i + 1, toperoIds.length - i));
		auditar(db, actor.id, antes.length ? 'top.corregir' : 'top.cargar', { fecha, toperoIds, ...(antes.length && { antes }) });
	}).immediate();
}

export function borrarTop(db: Db, actor: Usuario, fecha: Fecha): void {
	db.transaction(() => {
		const antes = db
			.prepare('SELECT p.topero_id FROM top_diarios d JOIN top_diario_toperos p ON p.top_diario_id = d.id WHERE d.date_top = ? ORDER BY p.posicion')
			.pluck()
			.all(fecha);
		if (!antes.length) throw new ErrorDeNegocio('Ese día no tiene un top cargado.', 404);
		db.prepare('DELETE FROM top_diario_toperos WHERE top_diario_id = (SELECT id FROM top_diarios WHERE date_top = ?)').run(fecha);
		db.prepare('DELETE FROM top_diarios WHERE date_top = ? AND nota IS NULL').run(fecha);
		auditar(db, actor.id, 'top.borrar', { fecha, antes });
	}).immediate();
}
