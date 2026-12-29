import { ErrorDeNegocio, esOwner, exigir, usuarioDeSesion, type Db, type PermisoWeb, type Usuario } from '@top/core';
import type { EventHandlerRequest, H3Event } from 'h3';
import { ZodError } from 'zod';

type Acceso = PermisoWeb | readonly PermisoWeb[] | 'publico' | 'sesion' | 'owner';
interface Contexto<A extends Acceso> {
	db: Db;
	usuario: A extends 'publico' ? Usuario | null : Usuario;
}

/**
 * Envuelve cada endpoint y declara quién puede usarlo, como un decorador:
 *
 *   export default endpoint('web:usuarios.ver', (event, { db, usuario }) => ...)
 *
 * 'publico' no pide nada, 'sesion' pide haber iniciado sesión (aunque el usuario siga
 * pendiente), 'owner' es solo para el owner y cualquier otro valor es un permiso de la web. Con una
 * lista de permisos alcanza con tener uno.
 * El control se hace acá: las funciones de @top/core las usa también el bot, que tiene los suyos.
 */
export function endpoint<const A extends Acceso, R>(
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
				if (acceso === 'owner') {
					if (!esOwner(usuario)) throw new ErrorDeNegocio('Eso solo lo puede hacer el owner.', 403);
				} else if (acceso !== 'sesion') exigir(db, usuario, ...([acceso].flat() as PermisoWeb[]));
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
