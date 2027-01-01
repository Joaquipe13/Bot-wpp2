import fs from 'fs';
import os from 'os';
import type { Db } from '../base/db';
import { leerEstado } from '../whatsapp/estado';

/** Cuánto usa todo y cuánto queda. Lo pide la web, que corre en el mismo servidor que el bot. */
export function recursosDelServidor(db: Db, datos: string) {
	const disco = fs.statfsSync(datos);
	const estado = leerEstado(db);
	const numero = (sql: string) => db.prepare(sql).pluck().get() as number;
	return {
		memoria: { total: os.totalmem(), usada: os.totalmem() - os.freemem(), bot: estado.memoria, web: process.memoryUsage.rss() },
		disco: { total: disco.blocks * disco.bsize, usado: (disco.blocks - disco.bfree) * disco.bsize },
		/** De 0 a 1 por cada procesador, en promedio del último minuto. */
		procesador: os.loadavg()[0]! / os.cpus().length,
		base: (db.pragma('page_count', { simple: true }) as number) * (db.pragma('page_size', { simple: true }) as number),
		mensajes: numero('SELECT COUNT(*) FROM chat_mensajes'),
		/** Lo que ocupan en Drive las copias de lo más mandado. */
		copiasDelChat: numero('SELECT COALESCE(SUM(bytes), 0) FROM chat_archivos'),
	};
}
