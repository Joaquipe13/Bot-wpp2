import { votarCategoria } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ elegidos: z.array(z.number().int().positive()).max(3) });

export default endpoint('web:awards.votar', async (event, { db, usuario }) => {
	votarCategoria(db, usuario, idPedido(event), Datos.parse(await readBody(event)).elegidos, hoy());
	return { ok: true };
});
