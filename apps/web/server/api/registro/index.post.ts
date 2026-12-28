import { DURACION_SESION_MS, registrar } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ nombre: z.string().max(200), clave: z.string().max(200) });

export default endpoint('publico', async (event, { db }) => {
	limitarPorIp(event);
	const token = await registrar(db, getCookie(event, COOKIE_LOGIN) ?? '', Datos.parse(await readBody(event)));
	guardarCookie(event, COOKIE_SESION, token, DURACION_SESION_MS);
	deleteCookie(event, COOKIE_LOGIN, { path: '/' });
	return { ok: true };
});
