import { crearSugerencia, ErrorDeNegocio } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ texto: z.string().max(5000), anonima: z.boolean() });

export default endpoint('web:sugerencias.enviar', async (event, { db, usuario }) => {
	const { texto, anonima } = Datos.parse(await readBody(event));
	if (!usuario.jid) throw new ErrorDeNegocio('Tu usuario no tiene un número de WhatsApp asociado.');
	limitarSugerencias(usuario.id);
	crearSugerencia(db, usuario.jid, texto, { anonima });
	return { ok: true };
});
