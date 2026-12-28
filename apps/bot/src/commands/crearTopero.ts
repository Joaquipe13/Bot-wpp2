import { asignarTopero, crearTopero } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';
import { toTitleCase } from '../utils';

export async function crearToperoCommand(nombre: string | undefined, mentionedJid?: string): Promise<string> {
	const nombreLimpio = toTitleCase((nombre || '').trim());
	if (!nombreLimpio) {
		throw new Error('❌ Uso: /crear topero [nombre] o /crear topero [nombre] @contacto');
	}
	const db = DatabaseManager.getInstance().getDB();
	return db.transaction(() => {
		const usuario = mentionedJid ? Commands.usuarioOCrear(mentionedJid, true) : null;
		if (usuario?.topero) {
			throw new Error(`❌ Ese contacto ya está vinculado a "${usuario.topero.nombre}".`);
		}
		const topero = crearTopero(db, nombreLimpio);
		if (!usuario) return `✅ Topero "${topero.nombre}" creado.`;
		asignarTopero(db, usuario.id, topero.id);
		return `✅ Topero "${topero.nombre}" creado y vinculado al contacto.`;
	})();
}
