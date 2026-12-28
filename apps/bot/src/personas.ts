import { asignarTopero, buscarToperoPorNombre, buscarUsuario, crearTopero, crearUsuario, ponerRoles, rolBase, type Usuario } from '@top/core';
import { db } from './db';

/** Dueños fijos, para que siempre haya alguien que pueda dar los demás roles. */
const OWNERS: Record<string, string> = { '222359231398085': 'Joaquin' };

/** Se corre al arrancar: cada dueño tiene que existir, con su rol y su topero. */
export function asegurarOwners(): void {
	for (const [jid, nombre] of Object.entries(OWNERS)) {
		const usuario = buscarUsuario(db, { jid }) ?? crearUsuario(db, { jid, nombre, rol: 'owner', estado: 'activo' });
		if (!usuario.roles.some((r) => r.clave === 'owner')) ponerRoles(db, usuario.id, [rolBase(db, 'owner').id]);
		db.prepare("UPDATE usuarios SET estado = 'activo', baneado_hasta = NULL WHERE id = ?").run(usuario.id);
		if (usuario.topero) continue;
		const topero = buscarToperoPorNombre(db, nombre) ?? crearTopero(db, nombre);
		if (topero.usuarioId === null) asignarTopero(db, usuario.id, topero.id);
	}
}

/**
 * Para comandos sobre un contacto que quizás nunca usó el bot. Solo queda registrado si
 * `activo`; si no, pendiente de aprobación.
 */
export function usuarioOCrear(jid: string, activo = false): Usuario {
	return (
		buscarUsuario(db, { jid }) ??
		crearUsuario(db, { jid, nombre: jid, rol: activo ? 'miembro' : 'invitado', estado: activo ? 'activo' : 'pendiente' })
	);
}

/** "juan CABALLO" → "Juan Caballo". Solo para mostrar. */
export const capitalizar = (nombre: string): string =>
	nombre
		.trim()
		.split(/\s+/)
		.map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
		.join(' ');

export const nombreDe = (usuario: Usuario): string => capitalizar(usuario.topero?.nombre ?? usuario.nombre);
