import type { Db } from '../base/db';
import type { TipoMateria } from './planDeEstudios';
import { normalizar } from '../base/texto';

/** Cuándo se cursa una clase: un cuatrimestre o todo el año. */
export const PERIODOS = ['1C', '2C', 'anual'] as const;
export type Periodo = (typeof PERIODOS)[number];

export interface Materia {
	id: number;
	nombre: string;
	/** Año del plan. Null si no figura en el plan. */
	anio: number | null;
	tipo: TipoMateria;
	/** Cómo la cursó la mayoría hasta ahora. Null si nadie la cargó todavía. */
	periodo: Periodo | null;
	/** Palabras y siglas con que se la puede buscar. */
	claves: string[];
}

const ARTICULOS = ['la', 'las', 'el', 'los'];
const NEXOS = [...ARTICULOS, 'de', 'del', 'a', 'en', 'e', 'con', 'para', 'y'];
const NUMEROS: Record<string, string> = { i: '1', ii: '2' };

/** "Análisis Matemático II" → analisis, matematico, ii, 2, amii, am2. Las siglas se arman con y sin los nexos. */
export function clavesDeMateria(nombre: string): string[] {
	const palabras = normalizar(nombre).replace(/\./g, '').split(' ');
	const claves = new Set(palabras);
	const numero = NUMEROS[palabras.at(-1)!];
	if (numero) claves.add(numero);
	for (const saltear of [[], ARTICULOS, [...ARTICULOS, 'de', 'del'], NEXOS]) {
		const usadas = palabras.filter((p) => !saltear.includes(p));
		if (usadas.length < 2) continue;
		const iniciales = (ps: string[]) => ps.map((p) => p[0]).join('');
		claves.add(numero ? iniciales(usadas.slice(0, -1)) + usadas.at(-1) : iniciales(usadas));
		if (numero) claves.add(iniciales(usadas.slice(0, -1)) + numero);
	}
	return [...claves];
}

export function listarMaterias(db: Db): Materia[] {
	const cursadas = db
		.prepare(
			`SELECT c.materia_id AS id, c.periodo FROM clases c JOIN horarios h ON h.id = c.horario_id
			GROUP BY c.materia_id, c.periodo ORDER BY COUNT(DISTINCT h.topero_id || h.desde) DESC, c.periodo DESC`
		)
		.all() as Array<{ id: number; periodo: Periodo }>;
	const filas = db.prepare('SELECT id, nombre, anio, tipo FROM materias').all() as Array<Omit<Materia, 'periodo' | 'claves'>>;
	return filas
		.map((m) => ({ ...m, periodo: cursadas.find((c) => c.id === m.id)?.periodo ?? null, claves: clavesDeMateria(m.nombre) }))
		.sort((a, b) => (a.anio ?? 9) - (b.anio ?? 9) || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Las que coinciden con lo escrito: el nombre exacto, si no una sigla, y si no el comienzo de sus palabras. */
export function buscarMaterias(db: Db, texto: string): Materia[] {
	const buscado = normalizar(texto);
	if (!buscado) return [];
	const materias = listarMaterias(db);
	const exacta = materias.filter((m) => normalizar(m.nombre) === buscado);
	if (exacta.length) return exacta;
	const sigla = materias.filter((m) => m.claves.includes(buscado) && !normalizar(m.nombre).split(' ').includes(buscado));
	if (sigla.length) return sigla;
	// Un número suelto tiene que ser ese: "física i" no es Física II.
	const coincide = (clave: string, palabra: string) => (/^(i+|\d)$/.test(palabra) ? clave === palabra : clave.startsWith(palabra));
	return materias.filter((m) => buscado.split(' ').every((palabra) => m.claves.some((clave) => coincide(clave, palabra))));
}
