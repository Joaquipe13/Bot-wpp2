import { listarSugerencias } from '@top/core';
import { Commands } from '../classes';
import DatabaseManager from '../db/database';

/** Solo las abiertas: las aceptadas y rechazadas quedan en la web. */
export function sugerenciasCommand(userId: string): string {
	const abiertas = listarSugerencias(DatabaseManager.getInstance().getDB(), Commands.actor(userId)).filter(
		(s) => s.estado === 'pendiente'
	);
	if (abiertas.length === 0) {
		return '📭 No hay sugerencias abiertas.';
	}

	const web = process.env.WEB_DOMINIO;
	return (
		`📋 Sugerencias abiertas (${abiertas.length}):\n\n` +
		abiertas
			.map((s) => {
				const [, mes, dia] = s.creadaEn.slice(0, 10).split('-');
				const respuesta = s.respuesta ? `\n↪ ${s.respondidaPor}: ${s.respuesta}` : '';
				return `#${s.id} — ${s.autor ?? 'Anónima'} (${dia}/${mes}):\n${s.texto}${respuesta}`;
			})
			.join('\n\n') +
		(web ? `\n\nPara responderlas: https://${web}/sugerencias/recibidas` : '')
	);
}
