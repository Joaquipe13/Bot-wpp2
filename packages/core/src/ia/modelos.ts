import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import type { Usuario } from '../personas/usuarios';

/**
 * Las IA que puede usar el bot, cada una con su clave. Las carga el owner desde la web y se usan en
 * orden: si una falla sigue la próxima. Puede haber varias claves para el mismo modelo. La clave se guarda en la base, que ya tiene la sesión de WhatsApp, y no vuelve a salir:
 * a la web solo le llega cómo termina.
 */

export const PROVEEDORES = {
	groq: {
		titulo: 'Groq',
		sugerido: 'openai/gpt-oss-120b',
		claves: 'https://console.groq.com/keys',
		nota: 'Tiene plan gratis, con un límite por día para cada modelo. Por defecto no guarda lo que recibe.',
	},
	gemini: {
		titulo: 'Gemini (Google)',
		sugerido: 'gemini-3.5-flash-lite',
		claves: 'https://aistudio.google.com/apikey',
		nota: 'Tiene plan gratis. En ese plan, Google usa lo que recibe para mejorar sus productos y lo puede leer una persona.',
	},
	claude: { titulo: 'Claude (Anthropic)', sugerido: 'claude-opus-5-6', claves: 'https://platform.claude.com/keys/api-keys', nota: 'Se paga por uso.' },
	grok: { titulo: 'Grok (xAI)', sugerido: 'grok-4.7', claves: 'https://console.x.ai/team/default/api-keys', nota: 'Se paga por uso. No es lo mismo que Groq.' },
} as const;
export type Proveedor = keyof typeof PROVEEDORES;

export interface ModeloConClave {
	id: number;
	proveedor: Proveedor;
	modelo: string;
	clave: string;
}
interface Uso {
	momento: number;
	error: string | null;
}
export interface ModeloIa extends Omit<ModeloConClave, 'clave'> {
	/** Los últimos cuatro caracteres, para reconocerla. */
	termina: string;
	/** En las últimas 24 horas. */
	bien: number;
	mal: number;
	/** Lo último que pasó. Null: todavía no se usó. */
	ultimo: Uso | null;
	/** Hasta cuándo queda última en la fila por haber fallado. Null: está en su lugar. */
	descansaHasta: number | null;
}

const DIA_MS = 24 * 60 * 60_000;
/** Para no esperar en cada mensaje a una que no anda. */
const DESCANSO_MS = 10 * 60_000;

/** Con la clave: es para llamar a la IA, no para mostrar. */
export const modelosConClave = (db: Db): ModeloConClave[] =>
	db.prepare('SELECT id, proveedor, modelo, clave FROM ia_modelos ORDER BY orden, id').all() as ModeloConClave[];

const ultimoUso = (db: Db, id: number): Uso | null =>
	(db.prepare('SELECT momento, error FROM ia_usos WHERE modelo_id = ? ORDER BY id DESC LIMIT 1').get(id) as Uso | undefined) ?? null;
const descanso = (uso: Uso | null, ahora: number): number | null => (uso?.error && uso.momento + DESCANSO_MS > ahora ? uso.momento + DESCANSO_MS : null);

/** Como se van probando: las que fallaron hace poco, al final. Si no queda otra, se prueban igual. */
export function enOrdenDeUso(db: Db, ahora = Date.now()): ModeloConClave[] {
	const todos = modelosConClave(db);
	const descansan = new Set(todos.filter((m) => descanso(ultimoUso(db, m.id), ahora) !== null));
	return [...todos.filter((m) => !descansan.has(m)), ...descansan];
}

export const hayIa = (db: Db): boolean => db.prepare('SELECT 1 FROM ia_modelos LIMIT 1').get() !== undefined;

export function listarModelos(db: Db, ahora = Date.now()): ModeloIa[] {
	const cuenta = db.prepare('SELECT COUNT(CASE WHEN error IS NULL THEN 1 END) AS bien, COUNT(error) AS mal FROM ia_usos WHERE modelo_id = ? AND momento > ?');
	return modelosConClave(db).map(({ clave, ...m }) => {
		const ultimo = ultimoUso(db, m.id);
		const { bien, mal } = cuenta.get(m.id, ahora - DIA_MS) as { bien: number; mal: number };
		return { ...m, termina: clave.slice(-4), bien, mal, ultimo, descansaHasta: descanso(ultimo, ahora) };
	});
}

export function buscarModelo(db: Db, id: number): ModeloConClave {
	const modelo = modelosConClave(db).find((m) => m.id === id);
	if (!modelo) throw new ErrorDeNegocio('Esa IA ya no está cargada.', 404);
	return modelo;
}

function exigirModelo(texto: string): string {
	const modelo = texto.trim();
	if (!/^[\w./:@-]{2,100}$/.test(modelo)) throw new ErrorDeNegocio('El nombre del modelo no es válido. Copialo de la página del proveedor.');
	return modelo;
}
function exigirClave(texto: string): string {
	const clave = texto.trim();
	// Viaja en un encabezado: ni espacios ni saltos de línea.
	if (!/^[\x21-\x7e]{16,400}$/.test(clave)) throw new ErrorDeNegocio('Esa clave no parece válida. Copiala entera, sin espacios.');
	return clave;
}
function exigirUnico(db: Db, proveedor: Proveedor, modelo: string, clave: string, menos = 0): void {
	if (db.prepare('SELECT 1 FROM ia_modelos WHERE proveedor = ? AND modelo = ? AND clave = ? AND id <> ?').get(proveedor, modelo, clave, menos)) {
		throw new ErrorDeNegocio(`Esa clave ya está cargada para ${modelo}.`, 409);
	}
}

/** Queda última. Devuelve su id. */
export function agregarModelo(db: Db, actor: Usuario, datos: { proveedor: Proveedor; modelo: string; clave: string }): number {
	const modelo = exigirModelo(datos.modelo);
	const clave = exigirClave(datos.clave);
	return db
		.transaction(() => {
			exigirUnico(db, datos.proveedor, modelo, clave);
			const { lastInsertRowid } = db
				.prepare('INSERT INTO ia_modelos (proveedor, modelo, clave, orden) VALUES (?, ?, ?, (SELECT COALESCE(MAX(orden), 0) + 1 FROM ia_modelos))')
				.run(datos.proveedor, modelo, clave);
			auditar(db, actor.id, 'ia.agregar', { proveedor: datos.proveedor, modelo });
			return Number(lastInsertRowid);
		})
		.immediate();
}

/** Sin clave, queda la que tenía. */
export function cambiarModelo(db: Db, actor: Usuario, id: number, datos: { modelo: string; clave: string | null }): void {
	const modelo = exigirModelo(datos.modelo);
	db.transaction(() => {
		const antes = buscarModelo(db, id);
		const clave = datos.clave === null ? antes.clave : exigirClave(datos.clave);
		exigirUnico(db, antes.proveedor, modelo, clave, id);
		db.prepare('UPDATE ia_modelos SET modelo = ?, clave = ? WHERE id = ?').run(modelo, clave, id);
		// Las fallas eran de lo que tenía antes.
		db.prepare('DELETE FROM ia_usos WHERE modelo_id = ? AND error IS NOT NULL').run(id);
		auditar(db, actor.id, 'ia.cambiar', { proveedor: antes.proveedor, antes: antes.modelo, modelo, otraClave: clave !== antes.clave });
	}).immediate();
}

export function moverModelo(db: Db, actor: Usuario, id: number, hacia: 'arriba' | 'abajo'): void {
	db.transaction(() => {
		buscarModelo(db, id);
		const ids = modelosConClave(db).map((m) => m.id);
		const lugar = ids.indexOf(id);
		const otro = lugar + (hacia === 'arriba' ? -1 : 1);
		if (ids[otro] === undefined) throw new ErrorDeNegocio('Esa IA ya no se puede mover más.');
		[ids[lugar], ids[otro]] = [ids[otro]!, id];
		const ordenar = db.prepare('UPDATE ia_modelos SET orden = ? WHERE id = ?');
		ids.forEach((x, i) => ordenar.run(i + 1, x));
		auditar(db, actor.id, 'ia.mover', { id, hacia });
	}).immediate();
}

export function borrarModelo(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const { proveedor, modelo } = buscarModelo(db, id);
		db.prepare('DELETE FROM ia_modelos WHERE id = ?').run(id);
		auditar(db, actor.id, 'ia.borrar', { proveedor, modelo });
	}).immediate();
}

/** `quien`: el id de WhatsApp de quien preguntó, o null si no lo pidió una persona. */
export function anotarUsoDeIa(db: Db, modeloId: number, quien: string | null, error: string | null, ahora = Date.now()): void {
	db.prepare('INSERT INTO ia_usos (momento, modelo_id, quien, error) VALUES (?, ?, ?, ?)').run(ahora, modeloId, quien, error);
	db.prepare('DELETE FROM ia_usos WHERE momento < ?').run(ahora - 30 * DIA_MS);
}

/** Cuántas veces le contestó en las últimas 24 horas. */
export const respuestasDeIa = (db: Db, quien: string, ahora = Date.now()): number =>
	db.prepare('SELECT COUNT(*) FROM ia_usos WHERE quien = ? AND error IS NULL AND momento > ?').pluck().get(quien, ahora - DIA_MS) as number;
