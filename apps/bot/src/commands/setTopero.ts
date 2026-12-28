import { asignarTopero, buscarToperoPorNombre } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

export async function setToperoCommand(nombreTopero: string, targetJid: string): Promise<string> {
	const db = DatabaseManager.getInstance().getDB();
	const topero = buscarToperoPorNombre(db, nombreTopero);
	if (!topero) throw new Error(`❌ No existe el topero "${nombreTopero}".`);

	const usuario = Commands.usuarioOCrear(targetJid, true);
	if (usuario.topero && usuario.topero.id !== topero.id) {
		throw new Error(`❌ Ese contacto ya está vinculado a "${usuario.topero.nombre}".`);
	}
	asignarTopero(db, usuario.id, topero.id);
	return `✅ ${topero.nombre} vinculado correctamente.`;
}
