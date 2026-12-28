import { crearSugerencia } from '@top/core';
import DatabaseManager from '../db/database';

export function sugerirCommand(userId: string, texto: string): string {
	const textoLimpio = (texto || '').trim();
	if (!textoLimpio) {
		throw new Error('❌ Escribí la sugerencia. Uso: /sugerir [tu sugerencia]');
	}

	crearSugerencia(DatabaseManager.getInstance().getDB(), userId, textoLimpio);

	return '✅ Gracias, tu sugerencia quedó guardada.';
}
