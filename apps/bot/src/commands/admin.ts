import { estaBaneado, modificarUsuario } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

export async function adminCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuarioOCrear(targetJid);
	const nombre = Commands.nombreDe(objetivo);
	if (objetivo.rol === 'owner') throw new Error('❌ Ese contacto ya es owner.');
	if (estaBaneado(objetivo)) throw new Error(`❌ ${nombre} está baneado. Desbaneálo primero con /unban.`);
	if (objetivo.rol === 'admin') throw new Error(`❌ ${nombre} ya es admin.`);

	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { rol: 'admin', estado: 'activo' });
	return `✅ ${nombre} ahora es admin.`;
}

export async function adminRemoveCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuario(targetJid);
	if (objetivo?.rol !== 'admin') throw new Error('❌ Ese contacto no es admin.');

	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { rol: 'miembro' });
	return `✅ ${Commands.nombreDe(objetivo)} ya no es admin.`;
}
