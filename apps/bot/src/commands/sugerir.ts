import { crearSugerencia } from '@top/core';
import DatabaseManager from '../db/database';

/** Va a la misma lista que las de la web. */
export function sugerirCommand(userId: string, texto: string, telefono?: string | null): string {
	if (!texto?.trim()) {
		throw new Error('❌ Escribí la sugerencia. Uso: /sugerir [tu sugerencia]');
	}
	crearSugerencia(DatabaseManager.getInstance().getDB(), userId, texto, { telefono });

	const web = process.env.WEB_DOMINIO;
	return `✅ Gracias, tu sugerencia quedó guardada.${web ? ` La respuesta la vas a ver en https://${web}/sugerencias` : ''}`;
}
