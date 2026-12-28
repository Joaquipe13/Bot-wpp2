import type { Db } from '../base/db';

/** Cuántas veces usó cada comando cada persona, por chat. */

export function registrarUso(db: Db, jid: string, chat: string, comando: string): void {
	db.prepare(
		`INSERT INTO comando_usos (jid, group_jid, command, count) VALUES (?, ?, ?, 1)
		ON CONFLICT(jid, group_jid, command) DO UPDATE SET count = count + 1`
	).run(jid, chat, comando);
}

export interface Usos {
	total: number;
	masUsado: { comando: string; veces: number } | null;
}

export function usosDe(db: Db, jid: string, chat: string): Usos {
	const filas = db
		.prepare('SELECT command AS comando, count AS veces FROM comando_usos WHERE jid = ? AND group_jid = ? ORDER BY count DESC, command')
		.all(jid, chat) as Array<{ comando: string; veces: number }>;
	return { total: filas.reduce((n, f) => n + f.veces, 0), masUsado: filas[0] ?? null };
}
