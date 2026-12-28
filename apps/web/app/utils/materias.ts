export const PERIODO = { '1C': 'Primer cuatrimestre', '2C': 'Segundo cuatrimestre', anual: 'Todo el año' } as const;
export const PERIODO_CORTO = { '1C': '1C', '2C': '2C', anual: 'Anual' } as const;

const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Las que tienen todo lo escrito al comienzo de alguna palabra o sigla, primero las que coinciden justo ("so", "am2"). */
export function filtrarMaterias<M extends { claves: string[] }>(materias: M[], texto: string): M[] {
	const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
	const justa = (m: M) => palabras.every((p) => m.claves.includes(p));
	return materias
		.filter((m) => palabras.every((p) => m.claves.some((c) => c.startsWith(p))))
		.sort((a, b) => Number(justa(b)) - Number(justa(a)));
}
