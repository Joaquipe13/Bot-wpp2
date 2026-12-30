import { auditar, preparar, type Db } from '../base/db';
import { exigirFecha, inicioDelCiclo, type Fecha } from '../base/fechas';
import { ErrorDeNegocio } from '../base/errores';
import type { Usuario } from '../personas/usuarios';

/** Calendario anual. Solo hay top dentro de un cuatrimestre y si ningún otro evento cae ese día. */
export const TIPOS_EVENTO = ['cuatrimestre', 'feriado', 'paro', 'mesa', 'receso'] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export interface DatosEvento {
	tipo: TipoEvento;
	desde: Fecha;
	/** Incluido. Igual a `desde` si dura un día. */
	hasta: Fecha;
	descripcion: string;
}
export interface Evento extends DatosEvento {
	id: number;
}

/** Los que caen, aunque sea en parte, entre esas fechas. */
export function eventosEntre(db: Db, desde: Fecha, hasta: Fecha): Evento[] {
	return db
		.prepare('SELECT id, tipo, desde, hasta, descripcion FROM calendario WHERE desde <= ? AND hasta >= ? ORDER BY desde, hasta, id')
		.all(hasta, desde) as Evento[];
}

export const listarEventos = (db: Db, anio: number): Evento[] => eventosEntre(db, `${anio}-01-01`, `${anio}-12-31`);

export function crearEvento(db: Db, actor: Usuario, datos: DatosEvento): Evento {
	exigirFecha(datos.desde);
	exigirFecha(datos.hasta);
	const descripcion = datos.descripcion.trim();
	if (!TIPOS_EVENTO.includes(datos.tipo)) throw new ErrorDeNegocio('Ese tipo de evento no existe.');
	if (datos.hasta < datos.desde) throw new ErrorDeNegocio('La fecha de fin es anterior a la de inicio.');
	if (descripcion.length > 100) throw new ErrorDeNegocio('La descripción puede tener hasta 100 letras.');
	return db.transaction(() => {
		const { lastInsertRowid } = db
			.prepare('INSERT INTO calendario (tipo, desde, hasta, descripcion) VALUES (?, ?, ?, ?)')
			.run(datos.tipo, datos.desde, datos.hasta, descripcion);
		const evento = { id: Number(lastInsertRowid), tipo: datos.tipo, desde: datos.desde, hasta: datos.hasta, descripcion };
		auditar(db, actor.id, 'calendario.crear', evento);
		return evento;
	})();
}

export function borrarEvento(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const evento = db.prepare('SELECT * FROM calendario WHERE id = ?').get(id);
		if (!evento) throw new ErrorDeNegocio('Ese evento ya no existe.', 404);
		db.prepare('DELETE FROM calendario WHERE id = ?').run(id);
		auditar(db, actor.id, 'calendario.borrar', evento);
	})();
}

/** Los del ciclo lectivo, en orden. */
export function cuatrimestresDe(db: Db, anio: number): Array<Pick<Evento, 'desde' | 'hasta'>> {
	return preparar(db, "SELECT desde, hasta FROM calendario WHERE tipo = 'cuatrimestre' AND desde >= ? AND desde < ? ORDER BY desde")
		.all(inicioDelCiclo(anio), inicioDelCiclo(anio + 1)) as Array<Pick<Evento, 'desde' | 'hasta'>>;
}

/** Mientras no esté cargado en el calendario, el 15 de julio. */
export function inicioDelSegundo(db: Db, anio: number): Fecha {
	return cuatrimestresDe(db, anio)[1]?.desde ?? `${anio}-07-15`;
}

/** Por qué ese día no hay top, o null si es un día normal de cursada. */
export function motivoSinTop(db: Db, fecha: Fecha): { tipo: TipoEvento | 'fuera-de-cursada'; descripcion: string } | null {
	exigirFecha(fecha);
	const eventos = preparar(db, 'SELECT tipo, descripcion FROM calendario WHERE desde <= @fecha AND hasta >= @fecha ORDER BY id')
		.all({ fecha }) as Array<Pick<Evento, 'tipo' | 'descripcion'>>;
	const corte = eventos.find((e) => e.tipo !== 'cuatrimestre');
	if (corte) return corte;
	return eventos.length > 0 ? null : { tipo: 'fuera-de-cursada', descripcion: '' };
}
