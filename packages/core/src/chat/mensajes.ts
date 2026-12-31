import { leerConfig } from '../base/config';
import { auditar, preparar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { fechaDe } from '../base/fechas';
import { grupoDeAvisos } from '../juntadas/avisos';
import type { Usuario } from '../personas/usuarios';
import { CLASES_TERMINO, contarPalabras, desarmar } from './texto';

/**
 * Los mensajes del grupo, para las estadísticas. Se guardan los de quien está registrado, desde que
 * se registró. De una foto, un sticker o un audio queda la huella que le pone WhatsApp: el archivo
 * no se descarga ni se guarda.
 */

export const TIPOS_MENSAJE = ['texto', 'foto', 'sticker', 'video', 'gif', 'audio', 'archivo', 'encuesta', 'otro'] as const;
export type TipoMensaje = (typeof TIPOS_MENSAJE)[number];

export interface MensajeNuevo {
	waId: string;
	grupo: string;
	/** Los ids de WhatsApp de quien lo mandó: puede venir el LID, el teléfono o los dos. */
	autor: string[];
	/** Segundos. */
	momento: number;
	tipo: TipoMensaje;
	texto: string | null;
	archivo?: { huella: Buffer; nombre: string | null } | null;
	segundos?: number | null;
	/** De quién es el mensaje citado. */
	respondeA?: string | null;
	menciona?: string[];
	reenviado?: boolean;
}

interface Guardado {
	id: number;
	usuarioId: number;
	fecha: string;
	texto: string | null;
}

/** El usuario registrado con alguno de esos ids. Los que esperan aprobación no cuentan. */
function registrado(db: Db, ids: string[]): number | null {
	const buscar = preparar(db, "SELECT id FROM usuarios WHERE estado = 'activo' AND nombre IS NOT jid AND (jid = @id OR telefono = @id)").pluck();
	for (const id of ids) {
		const usuario = id ? (buscar.get({ id }) as number | undefined) : undefined;
		if (usuario !== undefined) return usuario;
	}
	return null;
}

const buscarGuardado = (db: Db, waId: string) =>
	preparar(db, 'SELECT id, usuario_id AS usuarioId, fecha, texto FROM chat_mensajes WHERE wa_id = ? AND borrado = 0').get(waId) as Guardado | undefined;

/** Suma lo que tiene el texto a las cuentas de ese mes, o lo resta si se editó o se borró. */
function contarTexto(db: Db, { usuarioId, fecha, texto }: Pick<Guardado, 'usuarioId' | 'fecha' | 'texto'>, cuanto: 1 | -1): void {
	// Si la primera vez se escribió sin tilde y después con tilde, se muestra con tilde.
	const anotar = preparar(
		db,
		`INSERT INTO chat_terminos (clase, valor, muestra) VALUES (@clase, @valor, @muestra)
		ON CONFLICT (clase, valor) DO UPDATE SET muestra = CASE WHEN muestra = valor THEN excluded.muestra ELSE muestra END
		RETURNING id`
	).pluck();
	const sumar = preparar(
		db,
		`INSERT INTO chat_cuentas (clase, mes, usuario_id, termino_id, n) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (clase, mes, usuario_id, termino_id) DO UPDATE SET n = n + excluded.n`
	);
	const mes = fecha.slice(0, 7);
	for (const { clase: nombre, valor, muestra } of desarmar(texto)) {
		const clase = CLASES_TERMINO[nombre];
		const id = anotar.get({ clase, valor, muestra }) as number;
		sumar.run(clase, mes, usuarioId, id, cuanto);
		if (cuanto < 0) preparar(db, 'DELETE FROM chat_cuentas WHERE clase = ? AND mes = ? AND usuario_id = ? AND termino_id = ? AND n <= 0').run(clase, mes, usuarioId, id);
	}
}

/** false si no se guardó: otro grupo, alguien sin registrar, repetido o apagado en la configuración. */
export function guardarMensaje(db: Db, m: MensajeNuevo): boolean {
	const config = leerConfig(db);
	if (!config.guardarChat || grupoDeAvisos(db, config)?.jid !== m.grupo) return false;
	const usuarioId = registrado(db, m.autor);
	if (usuarioId === null) return false;
	const cuando = new Date(m.momento * 1000);
	const [fecha, texto] = [fechaDe(cuando), m.texto || null];
	return db.transaction(() => {
		const archivoId = m.archivo
			? preparar(
					db,
					`INSERT INTO chat_archivos (huella, tipo, nombre) VALUES (?, ?, ?)
					ON CONFLICT (huella) DO UPDATE SET nombre = COALESCE(nombre, excluded.nombre) RETURNING id`
				)
					.pluck()
					.get(m.archivo.huella, m.tipo, m.archivo.nombre)
			: null;
		const { changes, lastInsertRowid } = preparar(
			db,
			`INSERT OR IGNORE INTO chat_mensajes (wa_id, usuario_id, momento, fecha, hora, tipo, texto, palabras, archivo_id, segundos, responde_a, reenviado)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		).run(
			m.waId, usuarioId, m.momento, fecha, cuando.getHours(), m.tipo, texto, contarPalabras(texto), archivoId, m.segundos ?? null,
			m.respondeA ? registrado(db, [m.respondeA]) : null, m.reenviado ? 1 : 0
		);
		// Al reconectarse, WhatsApp puede mandar de nuevo los últimos.
		if (!changes) return false;
		const mencionados = new Set((m.menciona ?? []).map((id) => registrado(db, [id])));
		for (const id of mencionados) if (id !== null) preparar(db, 'INSERT INTO chat_menciones (mensaje_id, usuario_id) VALUES (?, ?)').run(lastInsertRowid, id);
		contarTexto(db, { usuarioId, fecha, texto }, 1);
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
export function guardarReaccion(db: Db, waId: string, autor: string[], emoji: string | null, momento = new Date()): void {
	const mensaje = buscarGuardado(db, waId);
	const usuarioId = mensaje ? registrado(db, autor) : null;
	if (!mensaje || usuarioId === null) return;
	if (!emoji) preparar(db, 'DELETE FROM chat_reacciones WHERE mensaje_id = ? AND usuario_id = ?').run(mensaje.id, usuarioId);
	else {
		preparar(
			db,
			`INSERT INTO chat_reacciones (mensaje_id, usuario_id, emoji, fecha) VALUES (?, ?, ?, ?)
			ON CONFLICT (mensaje_id, usuario_id) DO UPDATE SET emoji = excluded.emoji`
		).run(mensaje.id, usuarioId, emoji, fechaDe(momento));
	}
}

/** Vuelve a contar todo desde los textos. Hace falta si cambia cómo se desarman. */
export function recontar(db: Db): void {
	db.transaction(() => {
		db.exec('DELETE FROM chat_cuentas; DELETE FROM chat_terminos;');
		const palabras = db.prepare('UPDATE chat_mensajes SET palabras = ? WHERE id = ?');
		const todos = db.prepare('SELECT id, usuario_id AS usuarioId, fecha, texto FROM chat_mensajes WHERE texto IS NOT NULL ORDER BY id').all() as Guardado[];
		for (const mensaje of todos) {
			palabras.run(contarPalabras(mensaje.texto), mensaje.id);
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
