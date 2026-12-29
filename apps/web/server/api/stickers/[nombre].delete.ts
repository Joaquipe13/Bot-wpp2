import { auditar } from '@top/core';
import { z } from 'zod';

const Nombre = z.string().max(300);

export default endpoint('web:stickers.borrar', async (event, { db, usuario }) => {
	const nombre = Nombre.parse(getRouterParam(event, 'nombre', { decode: true }));
	await useBiblioteca().borrarSticker(nombre);
	auditar(db, usuario.id, 'archivos.borrar', { ruta: `stickers/${nombre}` });
	return { ok: true };
});
