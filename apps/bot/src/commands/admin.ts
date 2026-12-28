import { esOwner, estaBaneado, modificarUsuario, rolBase, type Usuario } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

const esAdmin = (usuario: Usuario) => usuario.roles.some((r) => r.clave === 'admin');

export async function adminCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuarioOCrear(targetJid);
	const nombre = Commands.nombreDe(objetivo);
	if (esOwner(objetivo)) throw new Error('❌ Ese contacto ya es owner.');
	if (estaBaneado(objetivo)) throw new Error(`❌ ${nombre} está baneado. Desbaneálo primero con /unban.`);
	if (esAdmin(objetivo)) throw new Error(`❌ ${nombre} ya es admin.`);

	const roles = [...objetivo.roles.map((r) => r.id), rolBase(db, 'admin').id];
	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { roles, estado: 'activo' });
	return `✅ ${nombre} ahora es admin.`;
}

export async function adminRemoveCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuario(targetJid);
	if (!objetivo || !esAdmin(objetivo)) throw new Error('❌ Ese contacto no es admin.');

	const otros = objetivo.roles.filter((r) => r.clave !== 'admin').map((r) => r.id);
	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { roles: otros.length ? otros : [rolBase(db, 'miembro').id] });
	return `✅ ${Commands.nombreDe(objetivo)} ya no es admin.`;
}
