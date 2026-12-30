import { apoyarCategoria } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ aFavor: z.boolean().nullable() });

export default endpoint('web:awards.votar', async (event, { db, usuario }) => {
	apoyarCategoria(db, usuario, idPedido(event), Datos.parse(await readBody(event)).aFavor, hoy());
	return { ok: true };
});
