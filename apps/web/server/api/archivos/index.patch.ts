import { auditar, ErrorDeNegocio, nombreParaComando } from '@top/core';
import path from 'node:path';
import { z } from 'zod';

const Datos = z.strictObject({
	ruta: z.string().max(400),
	/** Sin extensión. */
	nombre: z.string().max(300).optional(),
	/** "audios/<nombre>" o "memes/<nombre>", para pasar un archivo a otra carpeta. */
	carpeta: z.string().max(200).optional(),
});

export default endpoint('web:archivos.editar', async (event, { db, usuario }) => {
	const { ruta, nombre, carpeta } = Datos.parse(await readBody(event));
	const esCarpeta = ruta.split('/').length === 2;
	const extension = esCarpeta ? '' : path.posix.extname(ruta);
	const limpio = nombre === undefined ? path.posix.basename(ruta, extension) : nombreParaComando(nombre);
	if (!limpio) throw new ErrorDeNegocio('El nombre tiene que tener letras o números.');
	const nueva = `${carpeta ?? path.posix.dirname(ruta)}/${limpio}${extension}`;
	await useBiblioteca().mover(ruta, nueva);
	auditar(db, usuario.id, 'archivos.mover', { ruta, nueva });
	return { ruta: nueva };
});
