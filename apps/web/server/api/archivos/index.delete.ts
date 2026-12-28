import { auditar } from '@top/core';
import { z } from 'zod';

const Datos = z.object({ ruta: z.string().max(400) });

export default endpoint('web:archivos.borrar', async (event, { db, usuario }) => {
	const { ruta } = Datos.parse(getQuery(event));
	await useBiblioteca().borrar(ruta);
	auditar(db, usuario.id, 'archivos.borrar', { ruta });
	return { ok: true };
});
