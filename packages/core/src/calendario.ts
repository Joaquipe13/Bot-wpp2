import { auditar, type Db } from './db';
import { exigirFecha, type Fecha } from './fechas';
import { ErrorDeNegocio, exigir } from './permisos';
import type { Usuario } from './usuarios';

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

export function listarEventos(db: Db, anio: number): Evento[] {
	return db
		.prepare('SELECT id, tipo, desde, hasta, descripcion FROM calendario WHERE desde <= ? AND hasta >= ? ORDER BY desde, hasta, id')
		.all(`${anio}-12-31`, `${anio}-01-01`) as Evento[];
}

export function crearEvento(db: Db, actor: Usuario, datos: DatosEvento): Evento {
	exigir(actor, 'calendario.gestionar');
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
	exigir(actor, 'calendario.gestionar');
	db.transaction(() => {
		const evento = db.prepare('SELECT * FROM calendario WHERE id = ?').get(id);
		if (!evento) throw new ErrorDeNegocio('Ese evento ya no existe.', 404);
		db.prepare('DELETE FROM calendario WHERE id = ?').run(id);
		auditar(db, actor.id, 'calendario.borrar', evento);
	})();
}

/** Por qué ese día no hay top, o null si es un día normal de cursada. */
export function motivoSinTop(db: Db, fecha: Fecha): { tipo: TipoEvento | 'fuera-de-cursada'; descripcion: string } | null {
	exigirFecha(fecha);
	const eventos = db
		.prepare('SELECT tipo, descripcion FROM calendario WHERE desde <= @fecha AND hasta >= @fecha ORDER BY id')
		.all({ fecha }) as Array<Pick<Evento, 'tipo' | 'descripcion'>>;
	const corte = eventos.find((e) => e.tipo !== 'cuatrimestre');
	if (corte) return corte;
	return eventos.length > 0 ? null : { tipo: 'fuera-de-cursada', descripcion: '' };
}
