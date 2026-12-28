import { auditar, type Db } from './db';
import { ErrorDeNegocio, exigir } from './permisos';
import type { Usuario } from './usuarios';

export const ESTADOS_SUGERENCIA = ['pendiente', 'aceptada', 'rechazada'] as const;
export type EstadoSugerencia = (typeof ESTADOS_SUGERENCIA)[number];
const LARGO_MAXIMO = 2000;

export interface Sugerencia {
	id: number;
	texto: string;
	/** Su nombre o, si no tiene usuario, su número. null si la mandó como anónima: nadie recibe el nombre, tampoco los admins ni el bot. */
	autor: string | null;
	anonima: boolean;
	estado: EstadoSugerencia;
	respuesta: string | null;
	respondidaPor: string | null;
	/** UTC, "AAAA-MM-DD HH:MM:SS". */
	creadaEn: string;
}

const SELECT = `
	SELECT s.id, s.texto, s.anonima, s.estado, s.respuesta, s.created_at AS creadaEn, r.nombre AS respondidaPor,
		CASE s.anonima WHEN 0 THEN COALESCE(NULLIF(u.nombre, u.jid), '+' || COALESCE(u.telefono, s.telefono), s.user_id) END AS autor
	FROM sugerencias s
	LEFT JOIN usuarios u ON u.jid = s.user_id
	LEFT JOIN usuarios r ON r.id = s.respondida_por`;

const desdeFila = (fila: any): Sugerencia => ({ ...fila, anonima: fila.anonima === 1 });

function limpiar(texto: string): string {
	const limpio = texto.trim();
	if (limpio.length > LARGO_MAXIMO) throw new ErrorDeNegocio(`El texto es muy largo (máximo ${LARGO_MAXIMO} letras).`);
	return limpio;
}

/** Se guarda de quién es aunque sea anónima, para que esa persona pueda ver la respuesta. */
export function crearSugerencia(
	db: Db,
	jid: string,
	texto: string,
	{ anonima = false, telefono = null }: { anonima?: boolean; telefono?: string | null } = {}
): void {
	const limpio = limpiar(texto);
	if (!limpio) throw new ErrorDeNegocio('Escribí la sugerencia.');
	db.prepare('INSERT INTO sugerencias (user_id, texto, anonima, telefono) VALUES (?, ?, ?, ?)').run(jid, limpio, anonima ? 1 : 0, telefono);
}

/** Las de esa persona, también las que mandó por WhatsApp. */
export function misSugerencias(db: Db, usuario: Usuario): Sugerencia[] {
	return db.prepare(`${SELECT} WHERE s.user_id = ? ORDER BY s.id DESC`).all(usuario.jid).map(desdeFila);
}

export function listarSugerencias(db: Db, actor: Usuario): Sugerencia[] {
	exigir(actor, 'sugerencias.gestionar');
	return db.prepare(`${SELECT} ORDER BY s.id DESC`).all().map(desdeFila);
}

/** Sin `estado` solo se responde, y queda como estaba. */
export function responderSugerencia(
	db: Db,
	actor: Usuario,
	id: number,
	datos: { estado?: EstadoSugerencia; respuesta: string }
): void {
	exigir(actor, 'sugerencias.gestionar');
	const respuesta = limpiar(datos.respuesta) || null;
	if (!datos.estado && !respuesta) throw new ErrorDeNegocio('Escribí la respuesta.');
	db.transaction(() => {
		const { changes } = db
			.prepare(
				`UPDATE sugerencias SET estado = COALESCE(?, estado), respuesta = ?, respondida_por = ?, respondida_en = datetime('now')
				WHERE id = ?`
			)
			.run(datos.estado ?? null, respuesta, actor.id, id);
		if (changes === 0) throw new ErrorDeNegocio('Esa sugerencia no existe.', 404);
		auditar(db, actor.id, 'sugerencias.responder', { id, estado: datos.estado, respuesta });
	})();
}
