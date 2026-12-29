import { cambiarModelo, moverModelo } from '@top/core';
import { z } from 'zod';

const Datos = z.union([
	/** clave en null: queda la que tenía. */
	z.strictObject({ modelo: z.string().max(200), clave: z.string().max(1000).nullable() }),
	z.strictObject({ mover: z.enum(['arriba', 'abajo']) }),
]);

export default endpoint('owner', async (event, { db, usuario }) => {
	const id = idPedido(event);
	const datos = Datos.parse(await readBody(event));
	if ('mover' in datos) moverModelo(db, usuario, id, datos.mover);
	else cambiarModelo(db, usuario, id, datos);
	return { ok: true };
});
