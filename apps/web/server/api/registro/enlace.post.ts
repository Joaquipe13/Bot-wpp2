import { DURACION_REGISTRO_MS } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ secreto: z.string().regex(/^[0-9a-f]{48}$/) });

/** Deja el secreto del link que mandó el bot donde lo espera /api/login/estado. */
export default endpoint('publico', async (event) => {
	limitarPorIp(event);
	guardarCookie(event, COOKIE_LOGIN, Datos.parse(await readBody(event)).secreto, DURACION_REGISTRO_MS);
	return { ok: true };
});
