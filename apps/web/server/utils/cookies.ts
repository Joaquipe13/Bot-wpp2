import type { H3Event } from 'h3';

export const COOKIE_SESION = 'sesion';
export const COOKIE_LOGIN = 'login';

export function guardarCookie(event: H3Event, nombre: string, valor: string, duracionMs: number): void {
	setCookie(event, nombre, valor, {
		httpOnly: true,
		secure: !import.meta.dev,
		sameSite: 'lax',
		path: '/',
		maxAge: Math.floor(duracionMs / 1000),
	});
}
