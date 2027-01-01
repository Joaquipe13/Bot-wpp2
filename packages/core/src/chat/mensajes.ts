import { leerConfig } from '../base/config';
import { auditar, preparar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { fechaDe } from '../base/fechas';
import { grupoDeAvisos } from '../juntadas/avisos';
import type { Usuario } from '../personas/usuarios';
import { CLASES_TERMINO, contarPalabras, desarmar, huellaDeFrase, type Termino } from './texto';

/**
 * Los mensajes del grupo, para las estadísticas. Se guardan los de todos, cada uno con su número. De
 * una foto, un sticker o un audio queda la huella que le pone WhatsApp. El archivo se guarda solo si
 * está entre los más mandados: ver copias.ts.
 */

export const TIPOS_MENSAJE = ['texto', 'foto', 'sticker', 'video', 'gif', 'audio', 'archivo', 'encuesta', 'otro'] as const;
export type TipoMensaje = (typeof TIPOS_MENSAJE)[number];

/** Con qué nombra WhatsApp a alguien: el número, el otro id (LID) o los dos. */
export interface Quien {
	jid?: string | null;
	telefono?: string | null;
	/** El nombre que se puso en WhatsApp. */
	apodo?: string | null;
}

interface ArchivoNuevo {
	huella: Buffer;
	nombre: string | null;
}

export interface MensajeNuevo {
	waId: string;
	grupo: string;
	autor: Quien;
	/** Segundos. */
	momento: number;
	tipo: TipoMensaje;
	texto: string | null;
	archivo?: ArchivoNuevo | null;
	segundos?: number | null;
	/** De quién es el mensaje citado. */
	respondeA?: Quien | null;
	menciona?: Quien[];
	reenviado?: boolean;
}

interface Guardado {
	id: number;
	numeroId: number;
	fecha: string;
	texto: string | null;
}

/**
 * El número de esa persona. La primera vez lo anota, y después completa lo que falte. Si el LID y el
 * teléfono llegaron por separado quedan dos: al registrarse son del mismo usuario.
 */
export function numeroDe(db: Db, quien: Quien): number {
	const telefono = quien.telefono || null;
	const jid = quien.jid && quien.jid !== telefono ? quien.jid : null;
	if (!telefono && !jid) throw new ErrorDeNegocio('Falta de quién es.');
	const visto = preparar(db, 'SELECT id, jid, telefono, apodo FROM chat_numeros WHERE telefono IN (@telefono, @jid) OR jid = @jid ORDER BY telefono IS NULL, id LIMIT 1').get({ telefono, jid }) as
		| { id: number; jid: string | null; telefono: string | null; apodo: string | null }
		| undefined;
	if (!visto) return Number(preparar(db, 'INSERT INTO chat_numeros (telefono, jid, apodo) VALUES (?, ?, ?)').run(telefono, jid, quien.apodo || null).lastInsertRowid);
	const nuevo = { id: visto.id, telefono: telefono ?? visto.telefono, jid: jid && jid !== visto.telefono ? jid : visto.jid, apodo: quien.apodo || visto.apodo };
	if (nuevo.telefono !== visto.telefono || nuevo.jid !== visto.jid || nuevo.apodo !== visto.apodo) {
		preparar(db, 'UPDATE OR IGNORE chat_numeros SET telefono = @telefono, jid = @jid, apodo = @apodo WHERE id = @id').run(nuevo);
	}
	return visto.id;
}

export function guardarMenciones(db: Db, waId: string, menciona: Quien[]): void {
	const mensajeId = preparar(db, 'SELECT id FROM chat_mensajes WHERE wa_id = ?').pluck().get(waId) as number | undefined;
	if (mensajeId === undefined) return;
	for (const quien of menciona) preparar(db, 'INSERT OR IGNORE INTO chat_menciones (mensaje_id, numero_id) VALUES (?, ?)').run(mensajeId, numeroDe(db, quien));
}

const idDeArchivo = (db: Db, tipo: TipoMensaje, { huella, nombre }: ArchivoNuevo) =>
	preparar(
		db,
		`INSERT INTO chat_archivos (huella, tipo, nombre) VALUES (?, ?, ?)
		ON CONFLICT (huella) DO UPDATE SET nombre = COALESCE(nombre, excluded.nombre) RETURNING id`
	)
		.pluck()
		.get(huella, tipo, nombre) as number;

/** De uno que se guardó sin saber qué se había mandado. */
export function completarArchivo(db: Db, waId: string, tipo: TipoMensaje, archivo: ArchivoNuevo, segundos: number | null): void {
	const falta = preparar(db, "SELECT id FROM chat_mensajes WHERE wa_id = ? AND tipo = 'otro' AND archivo_id IS NULL AND borrado = 0").pluck().get(waId);
	if (falta) preparar(db, 'UPDATE chat_mensajes SET tipo = ?, archivo_id = ?, segundos = ? WHERE id = ?').run(tipo, idDeArchivo(db, tipo, archivo), segundos, falta);
}

const buscarGuardado = (db: Db, waId: string) =>
	preparar(db, 'SELECT id, numero_id AS numeroId, fecha, texto FROM chat_mensajes WHERE wa_id = ? AND borrado = 0').get(waId) as Guardado | undefined;

const claveDe = ({ clase, valor }: Termino) => ({ clase: CLASES_TERMINO[clase], valor });

function sumarTermino(db: Db, { numeroId, fecha }: Guardado, termino: Termino, cuanto: 1 | -1): void {
	const { clase, valor } = claveDe(termino);
	// Si la primera vez se escribió sin tilde y después con tilde, se muestra con tilde.
	const anotar = preparar(
		db,
		`INSERT INTO chat_terminos (clase, valor, muestra) VALUES (@clase, @valor, @muestra)
		ON CONFLICT (clase, valor) DO UPDATE SET muestra = CASE WHEN muestra = valor THEN excluded.muestra ELSE muestra END
		RETURNING id`
	).pluck();
	const id = anotar.get({ clase, valor, muestra: termino.muestra }) as number;
	const mes = fecha.slice(0, 7);
	preparar(
		db,
		`INSERT INTO chat_cuentas (clase, mes, numero_id, termino_id, n) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (clase, mes, numero_id, termino_id) DO UPDATE SET n = n + excluded.n`
	).run(clase, mes, numeroId, id, cuanto);
	if (cuanto < 0) preparar(db, 'DELETE FROM chat_cuentas WHERE clase = ? AND mes = ? AND numero_id = ? AND termino_id = ? AND n <= 0').run(clase, mes, numeroId, id);
}

/**
 * Casi todas las frases se dicen una sola vez, y esas no entran en ningún ranking. Hasta que una se
 * repite queda solo en qué mensaje está; la segunda vez se cuentan las dos.
 */
function seRepite(db: Db, mensaje: Guardado, frase: Termino, cuanto: 1 | -1): boolean {
	if (preparar(db, 'SELECT 1 FROM chat_terminos WHERE clase = @clase AND valor = @valor').get(claveDe(frase))) return true;
	const huella = huellaDeFrase(frase.valor);
	if (cuanto < 0) {
		preparar(db, 'DELETE FROM chat_frases WHERE huella = ? AND mensaje_id = ?').run(huella, mensaje.id);
		return false;
	}
	const otro = preparar(db, 'SELECT m.id, m.numero_id AS numeroId, m.fecha, m.texto FROM chat_frases f JOIN chat_mensajes m ON m.id = f.mensaje_id WHERE f.huella = ?').get(huella) as Guardado | undefined;
	const suya = otro && desarmar(otro.texto).find((t) => t.clase === 'frase' && t.valor === frase.valor);
	if (!suya) {
		preparar(db, 'INSERT OR REPLACE INTO chat_frases (huella, mensaje_id) VALUES (?, ?)').run(huella, mensaje.id);
		return false;
	}
	preparar(db, 'DELETE FROM chat_frases WHERE huella = ?').run(huella);
	sumarTermino(db, otro, suya, 1);
	return true;
}

/** Suma lo que tiene el texto a las cuentas de ese mes, o lo resta si se editó o se borró. */
function contarTexto(db: Db, mensaje: Guardado, cuanto: 1 | -1): void {
	for (const termino of desarmar(mensaje.texto)) {
		if (termino.clase !== 'frase' || seRepite(db, mensaje, termino, cuanto)) sumarTermino(db, mensaje, termino, cuanto);
	}
}

/** Sube con cada uno que se guarda: sirve para saber si hay nuevos sin contarlos. */
export const ultimoGuardado = (db: Db): number => (preparar(db, 'SELECT MAX(id) FROM chat_mensajes').pluck().get() as number | null) ?? 0;

/** false si no se guardó: otro grupo, repetido o apagado en la configuración. */
export function guardarMensaje(db: Db, m: MensajeNuevo): boolean {
	const config = leerConfig(db);
	if (!config.guardarChat || grupoDeAvisos(db, config)?.jid !== m.grupo) return false;
	const cuando = new Date(m.momento * 1000);
	const [fecha, texto] = [fechaDe(cuando), m.texto || null];
	return db.transaction(() => {
		const numeroId = numeroDe(db, m.autor);
		const archivoId = m.archivo ? idDeArchivo(db, m.tipo, m.archivo) : null;
		const { changes, lastInsertRowid } = preparar(
			db,
			`INSERT OR IGNORE INTO chat_mensajes (wa_id, numero_id, momento, fecha, hora, tipo, texto, palabras, archivo_id, segundos, responde_a, reenviado)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		).run(
			m.waId, numeroId, m.momento, fecha, cuando.getHours(), m.tipo, texto, contarPalabras(texto), archivoId, m.segundos ?? null,
			m.respondeA ? numeroDe(db, m.respondeA) : null, m.reenviado ? 1 : 0
		);
		// Al reconectarse, WhatsApp puede mandar de nuevo los últimos.
		if (!changes) return false;
		guardarMenciones(db, m.waId, m.menciona ?? []);
		contarTexto(db, { id: Number(lastInsertRowid), numeroId, fecha, texto }, 1);
		return true;
	}).immediate();
}

export function editarMensaje(db: Db, waId: string, texto: string | null): void {
	db.transaction(() => {
		const mensaje = buscarGuardado(db, waId);
		if (!mensaje) return;
		contarTexto(db, mensaje, -1);
		preparar(db, 'UPDATE chat_mensajes SET texto = ?, palabras = ?, editado = 1 WHERE id = ?').run(texto || null, contarPalabras(texto), mensaje.id);
		contarTexto(db, { ...mensaje, texto }, 1);
	}).immediate();
}

/** Lo que alguien borró para todos no se guarda: queda solo que mandó algo y lo borró. */
export function borrarMensaje(db: Db, waId: string): void {
	db.transaction(() => {
		const mensaje = buscarGuardado(db, waId);
		if (!mensaje) return;
		contarTexto(db, mensaje, -1);
		preparar(db, 'UPDATE chat_mensajes SET texto = NULL, palabras = 0, archivo_id = NULL, borrado = 1 WHERE id = ?').run(mensaje.id);
	}).immediate();
}

/** `emoji` null: la sacó. */
export function guardarReaccion(db: Db, waId: string, autor: Quien, emoji: string | null, momento = new Date()): void {
	const mensaje = buscarGuardado(db, waId);
	if (!mensaje) return;
	const numeroId = numeroDe(db, autor);
	if (!emoji) preparar(db, 'DELETE FROM chat_reacciones WHERE mensaje_id = ? AND numero_id = ?').run(mensaje.id, numeroId);
	else {
		preparar(
			db,
			`INSERT INTO chat_reacciones (mensaje_id, numero_id, emoji, fecha) VALUES (?, ?, ?, ?)
			ON CONFLICT (mensaje_id, numero_id) DO UPDATE SET emoji = excluded.emoji`
		).run(mensaje.id, numeroId, emoji, fechaDe(momento));
	}
}

/** Vuelve a contar todo desde los textos. Hace falta si cambia cómo se desarman. */
export function recontar(db: Db): void {
	db.transaction(() => {
		db.exec('DELETE FROM chat_cuentas; DELETE FROM chat_terminos; DELETE FROM chat_frases;');
		const palabras = db.prepare('UPDATE chat_mensajes SET palabras = @n WHERE id = @id AND palabras <> @n');
		const todos = db.prepare('SELECT id, numero_id AS numeroId, fecha, texto FROM chat_mensajes WHERE texto IS NOT NULL ORDER BY id').all() as Guardado[];
		for (const mensaje of todos) {
			palabras.run({ id: mensaje.id, n: contarPalabras(mensaje.texto) });
			contarTexto(db, mensaje, 1);
		}
	}).immediate();
}

/** Las fotos y los stickers llegan sin nombre: se lo ponen en la web. Vacío, se lo saca. */
export function nombrarArchivo(db: Db, actor: Usuario, id: number, nombre: string): void {
	const limpio = nombre.trim().replace(/\s+/g, ' ');
	if (limpio.length > 60) throw new ErrorDeNegocio('El nombre puede tener hasta 60 letras.');
	const { changes } = db.prepare('UPDATE chat_archivos SET nombre = ? WHERE id = ?').run(limpio || null, id);
	if (!changes) throw new ErrorDeNegocio('Ese archivo ya no está.', 404);
	auditar(db, actor.id, 'chat.nombrar', { id, nombre: limpio });
}
