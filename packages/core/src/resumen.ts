import type { Db } from './base/db';
import type { Fecha } from './base/fechas';
import { actividadPorPersona, genteDelChat, horariosDelChat, palabrasDelChat, rangoDe } from './chat/estadisticas';
import { ordenar, puntosPala } from './top/tablas';

/** Lo que pasó en un mes, para /resumen. Solo números: el texto lo arma el bot. */
export interface ResumenDelMes {
	/** Cuántos días hubo top, y los puntos que sumó cada uno. */
	tops: number;
	top: Array<{ puesto: number; nombre: string; puntos: number; primero: number }>;
	finales: Array<{ nombre: string; rendidos: number; aprobados: number }>;
	/** Las que no se suspendieron. */
	juntadas: number;
	/** Null si en el grupo no se guardó nada ese mes. */
	chat: {
		mensajes: number;
		stickers: number;
		fotos: number;
		audios: number;
		hablan: Array<{ nombre: string; mensajes: number }>;
		palabra: string | null;
		emoji: string | null;
		mejorDia: { fecha: Fecha; n: number } | null;
	} | null;
}

/** `mes`: "2027-03". */
export function resumenDelMes(db: Db, mes: string, hoy: Fecha): ResumenDelMes {
	const rango = rangoDe(mes);
	const top = db
		.prepare(
			`SELECT t.name AS nombre, SUM(p.points) AS puntos, COUNT(CASE p.posicion WHEN 1 THEN 1 END) AS primero FROM top_diarios d
			JOIN top_diario_toperos p ON p.top_diario_id = d.id JOIN toperos t ON t.id = p.topero_id WHERE d.date_top BETWEEN @desde AND @hasta GROUP BY t.id`
		)
		.all(rango) as Array<{ nombre: string; puntos: number; primero: number }>;
	const actividad = actividadPorPersona(db, rango);
	const gente = genteDelChat(db);
	const sumar = (campo: 'mensajes' | 'stickers' | 'fotos' | 'audios') => actividad.reduce((n, a) => n + a[campo], 0);
	const chat = () => {
		const { palabras, emojis } = palabrasDelChat(db, rango, null);
		return {
			mensajes: sumar('mensajes'),
			stickers: sumar('stickers'),
			fotos: sumar('fotos'),
			audios: sumar('audios'),
			hablan: actividad.slice(0, 3).map((a) => ({ nombre: gente.get(a.usuarioId)!, mensajes: a.mensajes })),
			palabra: palabras[0]?.texto ?? null,
			emoji: emojis[0]?.texto ?? null,
			mejorDia: horariosDelChat(db, rango, null).diasTop[0] ?? null,
		};
	};
	return {
		tops: db.prepare('SELECT COUNT(DISTINCT d.date_top) FROM top_diarios d JOIN top_diario_toperos p ON p.top_diario_id = d.id WHERE d.date_top BETWEEN @desde AND @hasta').pluck().get(rango) as number,
		top: ordenar(top),
		// Los que no tienen día vienen del Excel: no se sabe de qué mes son.
		finales: db
			.prepare(
				`SELECT t.name AS nombre, COUNT(*) AS rendidos, COUNT(CASE WHEN f.points > @soloRendir THEN 1 END) AS aprobados FROM finales f JOIN toperos t ON t.id = f.topero_id
				WHERE f.date_top BETWEEN @desde AND @hasta AND NOT f.fecha_estimada GROUP BY t.id ORDER BY aprobados DESC, rendidos DESC, nombre COLLATE NOCASE`
			)
			.all({ ...rango, soloRendir: puntosPala(null) }) as ResumenDelMes['finales'],
		juntadas: db.prepare("SELECT COUNT(*) FROM juntadas WHERE estado <> 'suspendida' AND fecha BETWEEN @desde AND MIN(@hasta, @hoy)").pluck().get({ ...rango, hoy }) as number,
		chat: actividad.length ? chat() : null,
	};
}
