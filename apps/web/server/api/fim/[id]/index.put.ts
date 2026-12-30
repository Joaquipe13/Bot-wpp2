import { editarFim } from '@top/core';
import { z } from 'zod';

const Nombre = z.string().max(300);
const Criterio = z.strictObject({ nombre: Nombre, peso: z.number(), minimo: z.number(), maximo: z.number() });
const Datos = z.strictObject({
	nombre: Nombre,
	fecha: z.string().max(10),
	recorteDesde: z.number().nullable(),
	grupos: z.array(z.strictObject({ nombre: Nombre, peso: z.number(), criterios: z.array(Criterio).max(30) })).max(20),
});

export default endpoint('web:fim.editar', async (event, { db, usuario }) => {
	editarFim(db, usuario, idPedido(event), Datos.parse(await readBody(event)));
	return { ok: true };
});
