/** Para comparar nombres sin distinguir mayúsculas, tildes ni espacios de más. */
export function normalizar(texto: string): string {
	return texto.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
}
