import { ESTADOS_CATEGORIA, organizarCategoria } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({
	...DATOS_CATEGORIA,
	estado: z.enum(ESTADOS_CATEGORIA),
	opciones: z.array(z.strictObject({ nombre: z.string().max(300), miembros: z.array(z.number().int().positive()).max(10) })).max(200),
});

export default endpoint('web:awards.editar', async (event, { db, usuario }) => {
	organizarCategoria(db, usuario, idPedido(event), Datos.parse(await readBody(event)), hoy());
	return { ok: true };
});
