import { agregarAdjunto, type Adjunto } from '../archivos/adjuntos';
import { audioAOgg, esAnimado, imagenChica } from '../archivos/ffmpeg';
import { preparar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { MENSAJES, PUESTOS, REGISTRADOS } from './estadisticas';
import type { TipoMensaje } from './mensajes';

/**
 * De lo más mandado se guarda una copia, para verlo y escucharlo en las estadísticas. Solo de los
 * primeros puestos y hasta un límite: de todo lo demás queda nada más que la huella. Los videos no,
 * porque pesan mucho. Van a Drive igual que los adjuntos.
 */

const TIPOS = ['sticker', 'foto', 'audio'] as const satisfies readonly TipoMensaje[];
export type TipoConCopia = (typeof TIPOS)[number];
export const tieneCopia = (tipo: TipoMensaje): tipo is TipoConCopia => (TIPOS as readonly TipoMensaje[]).includes(tipo);

export const LIMITE_COPIAS = 100_000_000;
/** Que uno solo no ocupe el lugar de muchos. */
const MAXIMO_COPIA = 2_000_000;

const ranking = (desde: number, quienes: string, por: string) => `
	SELECT archivo_id, MAX(ultimo) AS ultimo, ${desde * PUESTOS} AS desde, ROW_NUMBER() OVER (PARTITION BY tipo, ${por} ORDER BY SUM(n) DESC, MAX(ultimo) DESC) AS puesto
	FROM vistos WHERE ${quienes} GROUP BY archivo_id, ${por} HAVING SUM(n) > 1`;
const PERIODOS = ["'siempre'", 'substr(mes, 1, 4)', 'mes'];

/**
 * De qué archivos hay que tener copia, del más importante al menos: los que se ven sin filtrar en cada
 * período, los de cada persona, y los que se verían si se registrara el resto del grupo.
 */
const elegidos = (db: Db) =>
	preparar(
		db,
		`WITH vistos AS MATERIALIZED (
			SELECT m.archivo_id, a.tipo, substr(m.fecha, 1, 7) AS mes, g.usuario_id, COALESCE(g.usuario_id, -m.numero_id) AS persona, COUNT(*) AS n, MAX(m.momento) AS ultimo
			FROM chat_mensajes m JOIN chat_archivos a ON a.id = m.archivo_id LEFT JOIN ${REGISTRADOS} g ON g.numero_id = m.numero_id
			WHERE m.archivo_id IS NOT NULL AND a.tipo IN (${TIPOS.map((t) => `'${t}'`)}) GROUP BY m.archivo_id, mes, persona
		)
		SELECT archivo_id FROM (${[
			...PERIODOS.map((p) => ranking(0, 'usuario_id IS NOT NULL', p)),
			...PERIODOS.map((p, i) => ranking(1 + i, 'usuario_id IS NOT NULL', `persona, ${p}`)),
			...PERIODOS.map((p) => ranking(4, 'TRUE', p)),
			...PERIODOS.map((p, i) => ranking(5 + i, 'usuario_id IS NULL', `persona, ${p}`)),
		].join(' UNION ALL ')})
		WHERE puesto <= ${PUESTOS} GROUP BY archivo_id ORDER BY MIN(desde + puesto), MAX(ultimo) DESC`
	)
		.pluck()
		.all() as number[];

/** Las que habría que tener y no están, por huella. */
export function copiasQueFaltan(db: Db): Map<string, { id: number; tipo: TipoConCopia }> {
	const leer = preparar(db, 'SELECT id, tipo, lower(hex(huella)) AS huella FROM chat_archivos WHERE id = ? AND adjunto_id IS NULL');
	const faltan = elegidos(db).map((id) => leer.get(id) as { id: number; tipo: TipoConCopia; huella: string } | undefined);
	return new Map(faltan.filter((f) => f !== undefined).map(({ huella, ...f }) => [huella, f]));
}

/** El id, si de ese archivo hay que guardar una copia y todavía no está. */
export function faltaCopia(db: Db, huella: Buffer): number | null {
	const archivo = preparar(db, 'SELECT id, tipo FROM chat_archivos WHERE huella = ? AND adjunto_id IS NULL').get(huella) as { id: number; tipo: TipoMensaje } | undefined;
	if (!archivo || !tieneCopia(archivo.tipo)) return null;
	const veces = preparar(db, 'SELECT COUNT(*) FROM (SELECT 1 FROM chat_mensajes WHERE archivo_id = ? LIMIT 2)').pluck().get(archivo.id) as number;
	return veces > 1 && elegidos(db).includes(archivo.id) ? archivo.id : null;
}

const achicar = (tipo: Exclude<TipoConCopia, 'audio'>, origen: Buffer) =>
	tipo === 'foto' ? imagenChica(origen, 800, 75) : esAnimado(origen) ? imagenChica(origen, 224, 40) : imagenChica(origen, 320, 70);

/** Como se va a guardar: las imágenes achicadas y los audios como nota de voz. Falla si no es lo que dice ser. */
export async function prepararCopia(tipo: TipoConCopia, origen: Buffer): Promise<Pick<Adjunto, 'mimetype' | 'contenido'>> {
	const esOgg = origen.toString('latin1', 0, 4) === 'OggS';
	const copia =
		tipo === 'audio' ? { mimetype: 'audio/ogg', contenido: esOgg ? origen : await audioAOgg(origen) } : { mimetype: 'image/webp', contenido: await achicar(tipo, origen) };
	if (copia.contenido.length > MAXIMO_COPIA) throw new ErrorDeNegocio('Pesa mucho para guardar una copia.', 413);
	return copia;
}

export function guardarCopia(db: Db, id: number, { mimetype, contenido }: Pick<Adjunto, 'mimetype' | 'contenido'>): void {
	db.transaction(() => {
		const archivo = preparar(db, 'SELECT tipo, lower(substr(hex(huella), 1, 6)) AS codigo FROM chat_archivos WHERE id = ? AND adjunto_id IS NULL').get(id) as { tipo: string; codigo: string } | undefined;
		if (!archivo) return;
		const adjuntoId = agregarAdjunto(db, { carpeta: 'chat', nombre: `${archivo.tipo} ${archivo.codigo}`, mimetype, contenido });
		preparar(db, 'UPDATE chat_archivos SET adjunto_id = ?, bytes = ? WHERE id = ?').run(adjuntoId, contenido.length, id);
	}).immediate();
}

/** Suelta las que salieron de los primeros puestos y, si no entran todas, las menos importantes. El bot después las borra. */
export function recortarCopias(db: Db, limite = LIMITE_COPIAS): void {
	const orden = elegidos(db);
	db.transaction(() => {
		const sobran = new Map(preparar(db, 'SELECT id, bytes FROM chat_archivos WHERE adjunto_id IS NOT NULL').raw().all() as Array<[number, number]>);
		let total = 0;
		for (const id of orden) {
			const bytes = sobran.get(id);
			if (bytes === undefined || total + bytes > limite) continue;
			total += bytes;
			sobran.delete(id);
		}
		for (const id of sobran.keys()) preparar(db, 'UPDATE chat_archivos SET adjunto_id = NULL, bytes = NULL WHERE id = ?').run(id);
	}).immediate();
}

/** El adjunto con la copia. Falla si no hay, o si no la mandó nadie que se muestre en las estadísticas. */
export function buscarCopia(db: Db, id: number): number {
	const adjuntoId = preparar(db, `SELECT adjunto_id FROM chat_archivos WHERE id = ? AND EXISTS (SELECT 1 FROM ${MENSAJES} WHERE archivo_id = chat_archivos.id)`).pluck().get(id) as number | null | undefined;
	if (!adjuntoId) throw new ErrorDeNegocio('De ese archivo no hay copia.', 404);
	return adjuntoId;
}
