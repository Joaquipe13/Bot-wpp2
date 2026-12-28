import { auditar, crearTopero } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ nombre: z.string() });

export default endpoint('web:usuarios.toperos', async (event, { db, usuario }) => {
	const topero = crearTopero(db, Datos.parse(await readBody(event)).nombre);
	auditar(db, usuario.id, 'toperos.crear', topero);
	return topero;
});
