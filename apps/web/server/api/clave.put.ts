import { cambiarClave } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ actual: z.string().max(200).optional(), clave: z.string().max(200) });

export default endpoint('sesion', async (event, { db, usuario }) => {
	const datos = Datos.parse(await readBody(event));
	const quien = `cambiar-clave:${usuario.id}`;
	limitarPorNombre(quien);
	await cambiarClave(db, usuario, datos, getCookie(event, COOKIE_SESION)!);
	olvidarIntentos(quien);
	return { ok: true };
});
