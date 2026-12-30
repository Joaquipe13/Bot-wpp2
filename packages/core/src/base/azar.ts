import { randomInt } from 'crypto';

export function mezclar<T>(lista: readonly T[]): T[] {
	const mezclada = [...lista];
	for (let i = mezclada.length - 1; i > 0; i--) {
		const j = randomInt(i + 1);
		[mezclada[i], mezclada[j]] = [mezclada[j]!, mezclada[i]!];
	}
	return mezclada;
}
