import { createHash, randomBytes, randomInt } from 'crypto';
import type { Db } from './db';
import { ErrorDeNegocio } from './permisos';
import { buscarUsuario, crearUsuario, type Usuario } from './usuarios';

/**
 * Inicio de sesión sin contraseña: la web muestra un código, la persona se lo manda al
 * bot por WhatsApp y eso prueba quién es. El navegador guarda un secreto aparte, así que
 * ver el código en un grupo no alcanza para entrar.
 */

const MINUTO = 60_000;
export const DURACION_CODIGO_MS = 5 * MINUTO;
export const DURACION_SESION_MS = 30 * 24 * 60 * MINUTO;
const MAX_CODIGOS_ABIERTOS = 500;

// En la base solo quedan los hashes: con una copia de la base no se puede entrar.
const hash = (valor: string) => createHash('sha256').update(valor).digest('hex');
const nuevoSecreto = () => randomBytes(32).toString('base64url');

export function iniciarLogin(db: Db): { codigo: string; secreto: string } {
	return db.transaction(() => {
		db.prepare('DELETE FROM codigos_login WHERE expira < ?').run(Date.now());
		const abiertos = db.prepare('SELECT COUNT(*) FROM codigos_login').pluck().get() as number;
		if (abiertos >= MAX_CODIGOS_ABIERTOS) {
			throw new ErrorDeNegocio('Hay demasiados inicios de sesión en curso. Probá en unos minutos.', 429);
		}
		const usado = db.prepare('SELECT 1 FROM codigos_login WHERE codigo = ?');
		let codigo: string;
		do codigo = String(randomInt(100_000, 1_000_000));
		while (usado.get(codigo));
		const secreto = nuevoSecreto();
		db.prepare('INSERT INTO codigos_login (secreto_hash, codigo, expira) VALUES (?, ?, ?)').run(
			hash(secreto),
			codigo,
			Date.now() + DURACION_CODIGO_MS
		);
		return { codigo, secreto };
	}).immediate();
}

/** La llama el bot al recibir /login. Quien no existía queda pendiente de aprobación. */
export function confirmarLogin(
	db: Db,
	codigo: string,
	quien: { jid: string; telefono?: string | null; nombre?: string | null }
): Usuario {
	return db.transaction(() => {
		const fila = db
			.prepare('SELECT secreto_hash FROM codigos_login WHERE codigo = ? AND usuario_id IS NULL AND expira >= ?')
			.get(codigo, Date.now()) as { secreto_hash: string } | undefined;
		if (!fila) throw new ErrorDeNegocio('Ese código no existe o ya venció. Pedí otro en la web.');

		let usuario = buscarUsuario(db, { jid: quien.jid });
		if (!usuario) {
			usuario = crearUsuario(db, { jid: quien.jid, nombre: quien.nombre?.trim().slice(0, 60) || quien.jid });
		}
		if (usuario.estado === 'inactivo') throw new ErrorDeNegocio('Tu usuario está desactivado.', 403);
		if (quien.telefono && usuario.telefono !== quien.telefono) {
			db.prepare('UPDATE usuarios SET telefono = NULL WHERE telefono = ?').run(quien.telefono);
			db.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?').run(quien.telefono, usuario.id);
		}
		db.prepare('UPDATE codigos_login SET usuario_id = ? WHERE secreto_hash = ?').run(usuario.id, fila.secreto_hash);
		return buscarUsuario(db, { id: usuario.id })!;
	}).immediate();
}

export type EstadoLogin = { estado: 'esperando' } | { estado: 'vencido' } | { estado: 'listo'; token: string };

/** La consulta la web hasta que el bot confirme. El código sirve para una sola sesión. */
export function completarLogin(db: Db, secreto: string): EstadoLogin {
	return db.transaction((): EstadoLogin => {
		const fila = db
			.prepare('SELECT usuario_id FROM codigos_login WHERE secreto_hash = ? AND expira >= ?')
			.get(hash(secreto), Date.now()) as { usuario_id: number | null } | undefined;
		if (!fila) return { estado: 'vencido' };
		if (fila.usuario_id === null) return { estado: 'esperando' };

		db.prepare('DELETE FROM codigos_login WHERE secreto_hash = ?').run(hash(secreto));
		db.prepare('DELETE FROM sesiones WHERE expira < ?').run(Date.now());
		const token = nuevoSecreto();
		db.prepare('INSERT INTO sesiones (token_hash, usuario_id, expira) VALUES (?, ?, ?)').run(
			hash(token),
			fila.usuario_id,
			Date.now() + DURACION_SESION_MS
		);
		return { estado: 'listo', token };
	}).immediate();
}

export function usuarioDeSesion(db: Db, token: string): Usuario | null {
	const fila = db
		.prepare('SELECT usuario_id FROM sesiones WHERE token_hash = ? AND expira >= ?')
		.get(hash(token), Date.now()) as { usuario_id: number } | undefined;
	const usuario = fila ? buscarUsuario(db, { id: fila.usuario_id }) : null;
	return usuario && usuario.estado !== 'inactivo' ? usuario : null;
}

export function cerrarSesion(db: Db, token: string): void {
	db.prepare('DELETE FROM sesiones WHERE token_hash = ?').run(hash(token));
}
