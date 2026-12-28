import { guardarChiste } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ texto: z.string().max(5000) });

export default endpoint('web:archivos.chistes', async (event, { db, usuario }) => {
	guardarChiste(db, usuario.id, Datos.parse(await readBody(event)).texto);
	return { ok: true };
});
