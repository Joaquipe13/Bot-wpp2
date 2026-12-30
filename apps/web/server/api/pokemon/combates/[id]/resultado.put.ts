import { cargarResultado } from '@top/core';
import { z } from 'zod';

const Ganadas = z.number().int();
const Datos = z.strictObject({ ganados: z.tuple([Ganadas, Ganadas]) });

export default endpoint(['web:pokemon.participar', 'web:pokemon.editar'], async (event, { db, usuario }) => {
	cargarResultado(db, usuario, idPedido(event), Datos.parse(await readBody(event)).ganados, { organiza: organizaPokemon(db, usuario) });
	return { ok: true };
});
