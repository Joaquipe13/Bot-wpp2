import { ErrorDeNegocio, exigir, usuarioDeSesion, type Db, type Permiso, type Usuario } from '@top/core';
import type { EventHandlerRequest, H3Event } from 'h3';
import { ZodError } from 'zod';

type Acceso = Permiso | 'publico' | 'sesion';
interface Contexto<A extends Acceso> {
	db: Db;
	usuario: A extends 'publico' ? Usuario | null : Usuario;
}

/**
 * Envuelve cada endpoint y declara quién puede usarlo, como un decorador:
 *
 *   export default endpoint('usuarios.ver', (event, { db, usuario }) => ...)
 *
 * 'publico' no pide nada, 'sesion' pide haber iniciado sesión (aunque el usuario siga
 * pendiente) y cualquier otro valor es un permiso de @top/core.
 */
export function endpoint<A extends Acceso, R>(
	acceso: A,
	manejar: (event: H3Event<EventHandlerRequest>, contexto: Contexto<A>) => R | Promise<R>
) {
	return defineEventHandler(async (event) => {
		try {
			const db = useDb();
			const token = getCookie(event, COOKIE_SESION);
			const usuario = token ? usuarioDeSesion(db, token) : null;
			if (acceso !== 'publico') {
				if (!usuario) throw new ErrorDeNegocio('Iniciá sesión para continuar.', 401);
				if (acceso !== 'sesion') exigir(usuario, acceso as Permiso);
			}
			return await manejar(event, { db, usuario } as Contexto<A>);
		} catch (error) {
			if (error instanceof ErrorDeNegocio) {
				throw createError({ statusCode: error.status, message: error.message });
			}
			if (error instanceof ZodError) throw createError({ statusCode: 400, message: 'Datos inválidos.' });
			throw error;
		}
	});
}
