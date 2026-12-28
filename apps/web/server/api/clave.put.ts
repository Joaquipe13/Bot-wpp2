import { cambiarClave } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ clave: z.string().max(200) });

export default endpoint('sesion', async (event, { db, usuario }) => {
	await cambiarClave(db, usuario, Datos.parse(await readBody(event)).clave, getCookie(event, COOKIE_SESION)!);
	return { ok: true };
});
