import { createHash, randomBytes, randomInt } from 'crypto';
import { hashearClave, verificarClave } from './claves';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { ponerRoles, rolBase } from './roles';
import { normalizar } from '../base/texto';
import { buscarUsuario, crearUsuario, exigirNombreLibre, tieneNombre, type Usuario } from './usuarios';

/**
 * Se entra con nombre y contraseña. WhatsApp se usa para probar de quién es el número: al
 * registrarse o si se olvidó la contraseña. Hay dos caminos y los dos dejan una fila en
 * codigos_login con el número confirmado:
 *
 * - La web muestra un código y la persona se lo manda al bot. El navegador guarda un
 *   secreto aparte, así que ver el código en un grupo no alcanza para entrar.
 * - La persona le escribe /register al bot y recibe por privado un link con el secreto.
 *
 * Después, si ese número ya tiene contraseña, entra. Si no, completa el registro.
 */

const MINUTO = 60_000;
export const DURACION_CODIGO_MS = 5 * MINUTO;
/** Desde que se confirma el número hasta que completa el formulario. */
export const DURACION_REGISTRO_MS = 20 * MINUTO;
/** Tras entrar por WhatsApp, cuánto tiempo se puede elegir otra contraseña sin saber la actual. */
export const DURACION_SIN_CLAVE_MS = 20 * MINUTO;
export const DURACION_SESION_MS = 30 * 24 * 60 * MINUTO;
const MAX_CODIGOS_ABIERTOS = 500;

export interface Contacto {
	jid: string;
	telefono?: string | null;
	nombre?: string | null;
}

// En la base solo quedan los hashes: con una copia de la base no se puede entrar.
const hash = (valor: string) => createHash('sha256').update(valor).digest('hex');
const nuevoSecreto = () => randomBytes(32).toString('base64url');

function crearSesion(db: Db, usuarioId: number, porWhatsApp = false): string {
	db.prepare('DELETE FROM sesiones WHERE expira < ?').run(Date.now());
	const token = nuevoSecreto();
	db.prepare('INSERT INTO sesiones (token_hash, usuario_id, expira, sin_clave_hasta) VALUES (?, ?, ?, ?)').run(
		hash(token),
		usuarioId,
		Date.now() + DURACION_SESION_MS,
		porWhatsApp ? Date.now() + DURACION_SIN_CLAVE_MS : 0
	);
	return token;
}

function exigirHabilitado(usuario: Usuario | null): void {
	if (usuario?.estado === 'inactivo') throw new ErrorDeNegocio('Tu usuario está desactivado.', 403);
}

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

/** La llama el bot cuando le mandan el código. Devuelve el usuario de ese número, si tiene. */
export function confirmarLogin(db: Db, codigo: string, quien: Contacto): Usuario | null {
	return db.transaction(() => {
		const usuario = buscarUsuario(db, { jid: quien.jid });
		exigirHabilitado(usuario);
		const { changes } = db
			.prepare(
				'UPDATE codigos_login SET jid = ?, telefono = ?, nombre = ?, expira = ? WHERE codigo = ? AND jid IS NULL AND expira >= ?'
			)
			.run(quien.jid, quien.telefono ?? null, quien.nombre ?? null, Date.now() + DURACION_REGISTRO_MS, codigo, Date.now());
		if (changes === 0) throw new ErrorDeNegocio('Ese código no existe o ya venció. Pedí otro en la web.');
		return usuario;
	}).immediate();
}

/** Secreto para el link de registro que manda el bot, o null si ese número ya tiene contraseña. */
export function crearEnlaceDeRegistro(db: Db, quien: Contacto): string | null {
	return db.transaction(() => {
		const usuario = buscarUsuario(db, { jid: quien.jid });
		exigirHabilitado(usuario);
		if (usuario?.tieneClave) return null;
		// Un link nuevo anula los anteriores.
		db.prepare("DELETE FROM codigos_login WHERE expira < ? OR (jid = ? AND codigo LIKE 'link-%')").run(Date.now(), quien.jid);
		// Hexadecimal, para que WhatsApp no corte el link en un guion.
		const secreto = randomBytes(24).toString('hex');
		db.prepare('INSERT INTO codigos_login (secreto_hash, codigo, expira, jid, telefono, nombre) VALUES (?, ?, ?, ?, ?, ?)').run(
			hash(secreto),
			`link-${randomBytes(8).toString('hex')}`,
			Date.now() + DURACION_REGISTRO_MS,
			quien.jid,
			quien.telefono ?? null,
			quien.nombre ?? null
		);
		return secreto;
	}).immediate();
}

export type EstadoLogin =
	| { estado: 'esperando' }
	| { estado: 'vencido' }
	| { estado: 'registrar'; nombre: string; existe: boolean }
	| { estado: 'listo'; token: string };

interface Confirmacion {
	jid: string | null;
	telefono: string | null;
	nombre: string | null;
}

function buscarConfirmacion(db: Db, secreto: string): Confirmacion | undefined {
	return db
		.prepare('SELECT jid, telefono, nombre FROM codigos_login WHERE secreto_hash = ? AND expira >= ?')
		.get(hash(secreto), Date.now()) as Confirmacion | undefined;
}

function guardarTelefono(db: Db, usuarioId: number, telefono: string | null): void {
	if (!telefono) return;
	db.prepare('UPDATE usuarios SET telefono = NULL WHERE telefono = ? AND id <> ?').run(telefono, usuarioId);
	db.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?').run(telefono, usuarioId);
}

/** La consulta la web hasta que el número quede confirmado. Sirve para una sola sesión. */
export function completarLogin(db: Db, secreto: string): EstadoLogin {
	return db.transaction((): EstadoLogin => {
		const fila = buscarConfirmacion(db, secreto);
		if (!fila) return { estado: 'vencido' };
		if (fila.jid === null) return { estado: 'esperando' };

		const usuario = buscarUsuario(db, { jid: fila.jid });
		if (usuario?.estado === 'inactivo') return { estado: 'vencido' };
		if (!usuario?.tieneClave) {
			const existe = usuario !== null && tieneNombre(usuario);
			const nombre = existe ? usuario.nombre : (fila.nombre ?? '');
			return { estado: 'registrar', nombre: nombre.trim().slice(0, 60), existe };
		}
		db.prepare('DELETE FROM codigos_login WHERE secreto_hash = ?').run(hash(secreto));
		guardarTelefono(db, usuario.id, fila.telefono);
		return { estado: 'listo', token: crearSesion(db, usuario.id, true) };
	}).immediate();
}

/**
 * Crea el usuario del número confirmado, pendiente de aprobación. Si ya existía sin
 * contraseña (lo cargó un admin desde el bot), lo completa y conserva rol y topero.
 */
export async function registrar(db: Db, secreto: string, datos: { nombre: string; clave: string }): Promise<string> {
	if (!buscarConfirmacion(db, secreto)?.jid) throw new ErrorDeNegocio('El registro venció. Empezá de nuevo.', 410);
	const claveHash = await hashearClave(datos.clave);
	return db.transaction(() => {
		// Se vuelve a buscar: pudo usarse mientras se calculaba el hash.
		const fila = buscarConfirmacion(db, secreto);
		if (!fila?.jid) throw new ErrorDeNegocio('El registro venció. Empezá de nuevo.', 410);
		const existente = buscarUsuario(db, { jid: fila.jid });
		exigirHabilitado(existente);
		if (existente?.tieneClave) throw new ErrorDeNegocio('Ese número ya tiene un usuario. Iniciá sesión.', 409);

		const nombre = exigirNombreLibre(db, datos.nombre, existente?.id ?? null);
		const { id, roles, estado } = existente ?? crearUsuario(db, { jid: fila.jid, nombre });
		// El bot deja como invitado a quien no conoce; al registrarse pasa a ser uno más.
		if (estado === 'pendiente' && roles.every((r) => r.clave === 'invitado')) ponerRoles(db, id, [rolBase(db, 'miembro').id]);
		db.prepare('UPDATE usuarios SET nombre = ?, clave_hash = ? WHERE id = ?').run(nombre, claveHash, id);
		guardarTelefono(db, id, fila.telefono);
		db.prepare('DELETE FROM codigos_login WHERE jid = ?').run(fila.jid);
		auditar(db, id, 'usuarios.registrar', { nombre });
		return crearSesion(db, id);
	}).immediate();
}

export async function entrarConClave(db: Db, nombre: string, clave: string): Promise<string> {
	const buscado = normalizar(nombre);
	const usuarios = db.prepare('SELECT id, nombre, clave_hash FROM usuarios WHERE clave_hash IS NOT NULL').all() as Array<{
		id: number;
		nombre: string;
		clave_hash: string;
	}>;
	const candidato = usuarios.find((u) => normalizar(u.nombre) === buscado);
	if (!(await verificarClave(clave, candidato?.clave_hash ?? null))) {
		throw new ErrorDeNegocio('El nombre o la contraseña no son correctos.', 401);
	}
	exigirHabilitado(buscarUsuario(db, { id: candidato!.id }));
	return crearSesion(db, candidato!.id);
}

/** Quien acaba de entrar por WhatsApp porque se la olvidó no tiene que poner la actual. */
export function pideClaveActual(db: Db, usuario: Usuario, token: string): boolean {
	const hasta = db.prepare('SELECT sin_clave_hasta FROM sesiones WHERE token_hash = ?').pluck().get(hash(token)) as number | undefined;
	return usuario.tieneClave && (hasta ?? 0) < Date.now();
}

/** Cierra las demás sesiones, por si la cambió porque alguien más la sabía. */
export async function cambiarClave(
	db: Db,
	usuario: Usuario,
	datos: { actual?: string; clave: string },
	tokenActual: string
): Promise<void> {
	if (pideClaveActual(db, usuario, tokenActual)) {
		const guardada = db.prepare('SELECT clave_hash FROM usuarios WHERE id = ?').pluck().get(usuario.id) as string | null;
		if (!(await verificarClave(datos.actual ?? '', guardada))) throw new ErrorDeNegocio('La contraseña actual no es correcta.');
	}
	const claveHash = await hashearClave(datos.clave);
	db.transaction(() => {
		db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(claveHash, usuario.id);
		db.prepare('DELETE FROM sesiones WHERE usuario_id = ? AND token_hash <> ?').run(usuario.id, hash(tokenActual));
		db.prepare('UPDATE sesiones SET sin_clave_hasta = 0 WHERE usuario_id = ?').run(usuario.id);
		auditar(db, usuario.id, 'usuarios.cambiar-clave', {});
	})();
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
