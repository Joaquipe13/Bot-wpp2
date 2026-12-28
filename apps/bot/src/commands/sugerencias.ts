import { listarSugerencias } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

export function sugerenciasCommand(userId: string): string {
	const sugerencias = listarSugerencias(DatabaseManager.getInstance().getDB(), Commands.actor(userId));
	if (sugerencias.length === 0) {
		return '📭 Todavía no hay sugerencias.';
	}

	return (
		`📋 Sugerencias (${sugerencias.length}):\n\n` +
		sugerencias
			.map((s) => `#${s.id} — ${s.autor ?? 'Anónimo'} (${s.creadaEn.slice(0, 10)}, ${s.estado}):\n${s.texto}`)
			.join('\n\n')
	);
}
