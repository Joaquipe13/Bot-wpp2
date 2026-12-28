import { ErrorDeNegocio, LimiteIntentos } from '@top/core';
import type { H3Event } from 'h3';

const MINUTO = 60_000;
// Alto porque todos los que están en la wifi de la facultad salen con la misma IP.
const porIp = new LimiteIntentos(100, 15 * MINUTO);
const porNombre = new LimiteIntentos(8, 15 * MINUTO);
const sugerencias = new LimiteIntentos(10, 60 * MINUTO);

function exigir(permitido: boolean): void {
	if (!permitido) throw new ErrorDeNegocio('Demasiados intentos. Esperá unos minutos y probá de nuevo.', 429);
}

/** Para todo lo que se puede llamar sin sesión. El proxy pone la IP real en X-Forwarded-For. */
export function limitarPorIp(event: H3Event): void {
	exigir(porIp.permitir(getRequestIP(event, { xForwardedFor: true }) ?? ''));
}

export function limitarPorNombre(nombre: string): void {
	exigir(porNombre.permitir(nombre));
}

export function limitarSugerencias(usuarioId: number): void {
	exigir(sugerencias.permitir(String(usuarioId)));
}

export function olvidarIntentos(nombre: string): void {
	porNombre.olvidar(nombre);
}
