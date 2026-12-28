import fs from 'fs';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import type { Usuario } from '../personas/usuarios';

export interface Chiste {
	id: number;
	texto: string;
	/** null si es de antes de que se anotara, o si quien lo mandó no tiene usuario. */
	autor: string | null;
}

const LARGO_MAXIMO = 2000;

export function listarChistes(db: Db): Chiste[] {
	return db
		.prepare(
			`SELECT c.id, c.texto, NULLIF(u.nombre, u.jid) AS autor FROM chistes c LEFT JOIN usuarios u ON u.id = c.creado_por ORDER BY c.id DESC`
		)
		.all() as Chiste[];
}

export function chisteAlAzar(db: Db): string | null {
	return (db.prepare('SELECT texto FROM chistes ORDER BY random() LIMIT 1').pluck().get() as string | undefined) ?? null;
}

export function guardarChiste(db: Db, usuarioId: number | null, texto: string): void {
	const limpio = texto.trim();
	if (!limpio) throw new ErrorDeNegocio('Escribí el chiste.');
	if (limpio.length > LARGO_MAXIMO) throw new ErrorDeNegocio(`El chiste es muy largo (máximo ${LARGO_MAXIMO} letras).`);
	const { changes } = db.prepare('INSERT OR IGNORE INTO chistes (texto, creado_por) VALUES (?, ?)').run(limpio, usuarioId);
	if (!changes) throw new ErrorDeNegocio('Ese chiste ya está guardado.', 409);
}

export function borrarChiste(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const texto = db.prepare('SELECT texto FROM chistes WHERE id = ?').pluck().get(id);
		if (!texto) throw new ErrorDeNegocio('Ese chiste ya no existe.', 404);
		db.prepare('DELETE FROM chistes WHERE id = ?').run(id);
		auditar(db, actor.id, 'chistes.borrar', { id, texto });
	})();
}

/** Pasa a la base el chistes.json de las versiones anteriores y lo deja renombrado como copia. */
export function importarChistes(db: Db, ruta: string): number {
	if (!fs.existsSync(ruta)) return 0;
	const chistes = (JSON.parse(fs.readFileSync(ruta, 'utf-8')) as unknown[]).filter((c): c is string => typeof c === 'string' && c.trim() !== '');
	const agregar = db.prepare('INSERT OR IGNORE INTO chistes (texto) VALUES (?)');
	const nuevos = db.transaction(() => chistes.reduce((n, c) => n + agregar.run(c.trim()).changes, 0))();
	fs.renameSync(ruta, `${ruta}.importado`);
	return nuevos;
}
