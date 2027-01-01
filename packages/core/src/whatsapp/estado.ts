import type { Db } from '../base/db';
import { fechaDe } from '../base/fechas';

/**
 * Lo que el bot anota de WhatsApp y la web muestra. El registro se guarda 30 días: alcanza para
 * medir el riesgo y ver cómo viene.
 */

export const TIPOS_REGISTRO = [
	/** Contestó un comando. */
	'respuesta',
	/** Escribió en el grupo sin que nadie le pidiera nada. */
	'aviso',
	/** No se mandó, para no pasarse de los límites. */
	'descartado',
	/** WhatsApp no aceptó el mensaje. */
	'rechazado',
	'desconexion',
	/** WhatsApp cortó por algo que hizo la cuenta: baneo temporal, bloqueo o restricción. */
	'sancion',
] as const;
export type TipoRegistro = (typeof TIPOS_REGISTRO)[number];

export const HORA_MS = 60 * 60_000;
export const DIA_MS = 24 * HORA_MS;
const DIAS_GUARDADOS = 30;

export function registrarWhatsapp(db: Db, tipo: TipoRegistro, { chat = null, detalle = null, momento = Date.now() }: { chat?: string | null; detalle?: string | null; momento?: number } = {}): void {
	db.prepare('INSERT INTO whatsapp_registro (momento, tipo, chat, detalle) VALUES (?, ?, ?, ?)').run(momento, tipo, chat, detalle);
}

export function contar(db: Db, tipos: readonly TipoRegistro[], desde: number): number {
	const consulta = db.prepare('SELECT COUNT(*) FROM whatsapp_registro WHERE tipo = ? AND momento > ?').pluck();
	return tipos.reduce((n, tipo) => n + (consulta.get(tipo, desde) as number), 0);
}

export function limpiarRegistro(db: Db, ahora = Date.now()): void {
	db.prepare('DELETE FROM whatsapp_registro WHERE momento < ?').run(ahora - DIAS_GUARDADOS * DIA_MS);
	db.prepare('DELETE FROM whatsapp_riesgo WHERE fecha < ?').run(fechaDe(new Date(ahora - DIAS_GUARDADOS * DIA_MS)));
}

export interface EstadoWhatsapp {
	conexion: {
		/** `detenida`: el bot dejó de intentar a propósito y hay que mirarlo. */
		estado: 'conectada' | 'conectando' | 'esperando-qr' | 'detenida';
		desde: number;
		/** Por qué se cortó la última vez. */
		motivo: string | null;
	};
	/** Lo dice WhatsApp: no deja escribirle a gente nueva hasta ese momento. */
	restriccion: { hasta: number | null; tipo: string } | null;
	/** También de WhatsApp: cuántos chats nuevos se pueden abrir por mes. */
	cupo: { usados: number; total: number; aviso: 'ninguno' | 'primero' | 'segundo' | 'agotado' } | null;
	/** Última señal de vida del proceso. */
	latido: number;
	/** Lo que ocupa el bot, en bytes. */
	memoria: number;
}

const INICIAL: EstadoWhatsapp = {
	conexion: { estado: 'conectando', desde: 0, motivo: null },
	restriccion: null,
	cupo: null,
	latido: 0,
	memoria: 0,
};

export function leerEstado(db: Db): EstadoWhatsapp {
	const filas = db.prepare('SELECT clave, valor FROM whatsapp_estado').all() as Array<{ clave: string; valor: string }>;
	return { ...INICIAL, ...Object.fromEntries(filas.map((f) => [f.clave, JSON.parse(f.valor)])) };
}

export function anotarEstado<K extends keyof EstadoWhatsapp>(db: Db, clave: K, valor: EstadoWhatsapp[K]): void {
	db.prepare('INSERT INTO whatsapp_estado (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(
		clave,
		JSON.stringify(valor)
	);
}

/** El bot avisa que sigue vivo una vez por minuto. */
export const estaVivo = (estado: EstadoWhatsapp, ahora = Date.now()): boolean => ahora - estado.latido < 3 * 60_000;

export interface Grupo {
	jid: string;
	nombre: string;
	personas: number;
}

export function guardarGrupos(db: Db, grupos: Grupo[]): void {
	db.transaction(() => {
		db.prepare('DELETE FROM grupos').run();
		const agregar = db.prepare('INSERT INTO grupos (jid, nombre, personas) VALUES (?, ?, ?)');
		for (const g of grupos) agregar.run(g.jid, g.nombre, g.personas);
	})();
}

export const listarGrupos = (db: Db): Grupo[] => db.prepare('SELECT jid, nombre, personas FROM grupos ORDER BY nombre COLLATE NOCASE').all() as Grupo[];
