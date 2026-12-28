import { estaBaneado, modificarUsuario, rolBase } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

export async function adminCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuarioOCrear(targetJid);
	const nombre = Commands.nombreDe(objetivo);
	if (objetivo.rol.clave === 'owner') throw new Error('❌ Ese contacto ya es owner.');
	if (estaBaneado(objetivo)) throw new Error(`❌ ${nombre} está baneado. Desbaneálo primero con /unban.`);
	if (objetivo.rol.clave === 'admin') throw new Error(`❌ ${nombre} ya es admin.`);

	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { rolId: rolBase(db, 'admin').id, estado: 'activo' });
	return `✅ ${nombre} ahora es admin.`;
}

export async function adminRemoveCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuario(targetJid);
	if (objetivo?.rol.clave !== 'admin') throw new Error('❌ Ese contacto no es admin.');

	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { rolId: rolBase(db, 'miembro').id });
	return `✅ ${Commands.nombreDe(objetivo)} ya no es admin.`;
}
