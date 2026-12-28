import { DURACION_SESION_MS, entrarConClave, normalizar } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ nombre: z.string().max(200), clave: z.string().max(200) });

export default endpoint('publico', async (event, { db }) => {
	limitarPorIp(event);
	const { nombre, clave } = Datos.parse(await readBody(event));
	const quien = normalizar(nombre);
	limitarPorNombre(quien);
	const token = await entrarConClave(db, nombre, clave);
	olvidarIntentos(quien);
	guardarCookie(event, COOKIE_SESION, token, DURACION_SESION_MS);
	return { ok: true };
});
