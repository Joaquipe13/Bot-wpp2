import { auditar, ErrorDeNegocio, nombreParaComando } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ raiz: z.enum(['audios', 'memes']), nombre: z.string().max(300) });

export default endpoint('web:archivos.crear', async (event, { db, usuario }) => {
	const datos = Datos.parse(await readBody(event));
	const nombre = nombreParaComando(datos.nombre);
	if (!nombre) throw new ErrorDeNegocio('El nombre tiene que tener letras o números.');
	const ruta = `${datos.raiz}/${nombre}`;
	await useBiblioteca().crearCarpeta(ruta);
	auditar(db, usuario.id, 'archivos.crear-carpeta', { ruta });
	return { ruta };
});
