import { auditar, type Db } from './db';
import { ErrorDeNegocio, type RolBase } from './permisos';
import { type Rol, rolAsignable, rolBase } from './roles';
import { normalizar } from './texto';

export const ESTADOS = ['pendiente', 'activo', 'inactivo'] as const;
export type Estado = (typeof ESTADOS)[number];
export const BANEO_PERMANENTE = 'siempre';

export interface Usuario {
	id: number;
	nombre: string;
	jid: string | null;
	telefono: string | null;
	rol: Rol;
	estado: Estado;
	baneadoHasta: string | null;
	topero: { id: number; nombre: string } | null;
	tieneClave: boolean;
}

export interface Topero {
	id: number;
	nombre: string;
	usuarioId: number | null;
}

const SELECT = `
	SELECT u.id, u.nombre, u.jid, u.telefono, u.estado, u.baneado_hasta,
		u.clave_hash IS NOT NULL AS tiene_clave, t.id AS topero_id, t.name AS topero,
		r.id AS rol_id, r.clave AS rol_clave, r.nombre AS rol, r.orden AS rol_orden
	FROM usuarios u JOIN roles r ON r.id = u.rol_id LEFT JOIN toperos t ON t.usuario_id = u.id`;

function desdeFila(fila: any): Usuario {
	return {
		id: fila.id,
		nombre: fila.nombre,
		jid: fila.jid,
		telefono: fila.telefono,
		rol: { id: fila.rol_id, clave: fila.rol_clave, nombre: fila.rol, orden: fila.rol_orden },
		estado: fila.estado,
		baneadoHasta: fila.baneado_hasta,
		topero: fila.topero_id ? { id: fila.topero_id, nombre: fila.topero } : null,
		tieneClave: fila.tiene_clave === 1,
	};
}

export function buscarUsuario(db: Db, por: { id: number } | { jid: string }): Usuario | null {
	const fila =
		'id' in por
			? db.prepare(`${SELECT} WHERE u.id = ?`).get(por.id)
			: db.prepare(`${SELECT} WHERE u.jid = ?`).get(por.jid);
	return fila ? desdeFila(fila) : null;
}

function buscarOFallar(db: Db, id: number): Usuario {
	const usuario = buscarUsuario(db, { id });
	if (!usuario) throw new ErrorDeNegocio('Ese usuario no existe.', 404);
	return usuario;
}

/** Los que anotó el bot sin conocerlos tienen el id de WhatsApp como nombre. */
export function tieneNombre(usuario: Usuario): boolean {
	return usuario.nombre !== usuario.jid;
}

/** Con el nombre se inicia sesión, por eso no se puede repetir. */
export function exigirNombreLibre(db: Db, nombre: string, id: number | null): string {
	const limpio = nombre.trim().replace(/\s+/g, ' ');
	if (!limpio || limpio.length > 60) throw new ErrorDeNegocio('El nombre tiene que tener entre 1 y 60 letras.');
	const usuarios = db.prepare('SELECT id, nombre FROM usuarios').all() as Array<{ id: number; nombre: string }>;
	if (usuarios.some((u) => u.id !== id && normalizar(u.nombre) === normalizar(limpio))) {
		throw new ErrorDeNegocio('Ya hay alguien con ese nombre. Probá agregando el apellido.');
	}
	return limpio;
}

export function listarUsuarios(db: Db): Usuario[] {
	return db.prepare(`${SELECT} ORDER BY u.estado = 'pendiente' DESC, u.nombre COLLATE NOCASE`).all().map(desdeFila);
}

export function crearUsuario(
	db: Db,
	datos: { nombre: string; jid: string; telefono?: string | null; rol?: RolBase; estado?: Estado }
): Usuario {
	const { lastInsertRowid } = db
		.prepare('INSERT INTO usuarios (nombre, jid, telefono, rol_id, estado) VALUES (?, ?, ?, ?, ?)')
		.run(datos.nombre, datos.jid, datos.telefono ?? null, rolBase(db, datos.rol ?? 'miembro').id, datos.estado ?? 'pendiente');
	return buscarOFallar(db, Number(lastInsertRowid));
}

export function estaBaneado(usuario: Usuario, ahora = new Date()): boolean {
	if (!usuario.baneadoHasta) return false;
	return usuario.baneadoHasta === BANEO_PERMANENTE || new Date(usuario.baneadoHasta) > ahora;
}

/** Nadie se modifica a sí mismo ni a alguien de su nivel o más. El owner no se toca. */
function exigirJerarquia(actor: Usuario, objetivo: Usuario): void {
	if (actor.id === objetivo.id) throw new ErrorDeNegocio('No podés hacer eso con tu propio usuario.', 403);
	if (actor.rol.orden >= objetivo.rol.orden) {
		throw new ErrorDeNegocio('No podés modificar a alguien con tu mismo rol o superior.', 403);
	}
}

export interface CambiosUsuario {
	nombre?: string;
	rolId?: number;
	estado?: Estado;
	baneado?: boolean;
	/** null desasigna el topero. */
	toperoId?: number | null;
}

/** Quien la llama ya controló que `actor` tenga el permiso, que es distinto en la web y en el chat. */
export function modificarUsuario(db: Db, actor: Usuario, id: number, cambios: CambiosUsuario): Usuario {
	return db.transaction(() => {
		const objetivo = buscarOFallar(db, id);
		const { nombre, rolId, estado, baneado, toperoId } = cambios;

		// El nombre y el topero propios sí se pueden cambiar.
		const sensible = rolId !== undefined || estado !== undefined || baneado !== undefined;
		if (sensible || actor.id !== objetivo.id) exigirJerarquia(actor, objetivo);

		if (nombre !== undefined) {
			const limpio = exigirNombreLibre(db, nombre, id);
			db.prepare('UPDATE usuarios SET nombre = ? WHERE id = ?').run(limpio, id);
		}
		if (rolId !== undefined && rolId !== objetivo.rol.id) {
			db.prepare('UPDATE usuarios SET rol_id = ? WHERE id = ?').run(rolAsignable(db, actor, rolId).id, id);
		}
		if (estado !== undefined) {
			db.prepare('UPDATE usuarios SET estado = ? WHERE id = ?').run(estado, id);
			if (estado === 'inactivo') db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').run(id);
		}
		if (baneado !== undefined) {
			db.prepare('UPDATE usuarios SET baneado_hasta = ? WHERE id = ?').run(baneado ? BANEO_PERMANENTE : null, id);
			// Un baneado pierde el rol, si tenía uno más alto que miembro.
			const miembro = rolBase(db, 'miembro');
			if (baneado && objetivo.rol.orden < miembro.orden) db.prepare('UPDATE usuarios SET rol_id = ? WHERE id = ?').run(miembro.id, id);
		}
		if (toperoId !== undefined) asignarTopero(db, id, toperoId);

		auditar(db, actor.id, 'usuarios.modificar', { id, ...cambios });
		return buscarOFallar(db, id);
	})();
}

/** Baneo automático por abuso: lo aplica el sistema, no una persona. */
export function banearHasta(db: Db, id: number, hasta: Date): void {
	db.prepare('UPDATE usuarios SET baneado_hasta = ? WHERE id = ?').run(hasta.toISOString(), id);
	auditar(db, null, 'usuarios.baneo-automatico', { id, hasta });
}

export function listarToperos(db: Db): Topero[] {
	return (
		db.prepare('SELECT id, name, usuario_id FROM toperos ORDER BY name COLLATE NOCASE').all() as Array<{
			id: number;
			name: string;
			usuario_id: number | null;
		}>
	).map((f) => ({ id: f.id, nombre: f.name, usuarioId: f.usuario_id }));
}

export function buscarToperoPorNombre(db: Db, nombre: string): Topero | null {
	const buscado = nombre.trim().toLowerCase();
	return listarToperos(db).find((t) => t.nombre.toLowerCase() === buscado) ?? null;
}

export function crearTopero(db: Db, nombre: string): Topero {
	const limpio = nombre.trim();
	if (!limpio || limpio.length > 60) throw new ErrorDeNegocio('El nombre tiene que tener entre 1 y 60 letras.');
	if (buscarToperoPorNombre(db, limpio)) throw new ErrorDeNegocio(`Ya existe un topero "${limpio}".`);
	const { lastInsertRowid } = db.prepare('INSERT INTO toperos (name) VALUES (?)').run(limpio);
	return { id: Number(lastInsertRowid), nombre: limpio, usuarioId: null };
}

export function asignarTopero(db: Db, usuarioId: number, toperoId: number | null): void {
	db.transaction(() => {
		if (toperoId !== null) {
			const topero = listarToperos(db).find((t) => t.id === toperoId);
			if (!topero) throw new ErrorDeNegocio('Ese topero no existe.', 404);
			if (topero.usuarioId !== null && topero.usuarioId !== usuarioId) {
				throw new ErrorDeNegocio(`${topero.nombre} ya está asignado a otro usuario.`);
			}
		}
		db.prepare('UPDATE toperos SET usuario_id = NULL WHERE usuario_id = ?').run(usuarioId);
		if (toperoId !== null) db.prepare('UPDATE toperos SET usuario_id = ? WHERE id = ?').run(usuarioId, toperoId);
	})();
}
