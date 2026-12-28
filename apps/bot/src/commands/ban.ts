import { estaBaneado, modificarUsuario } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

export async function banCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuarioOCrear(targetJid);
	const nombre = Commands.nombreDe(objetivo);
	if (estaBaneado(objetivo)) throw new Error(`❌ ${nombre} ya está baneado.`);

	const { roles } = modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { baneado: true });
	const perdidos = objetivo.roles.filter((r) => !roles.some((q) => q.id === r.id)).map((r) => r.nombre.toLowerCase());
	return `🚫 ${nombre} fue baneado.${perdidos.length ? ` Ya no es ${perdidos.join(' ni ')}.` : ''}`;
}

export async function unbanCommand(actorJid: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const objetivo = Commands.usuario(targetJid);
	if (!objetivo || !estaBaneado(objetivo)) throw new Error('❌ Ese contacto no está baneado.');

	modificarUsuario(db, Commands.actor(actorJid), objetivo.id, { baneado: false });
	return `✅ ${Commands.nombreDe(objetivo)} fue desbaneado.`;
}
