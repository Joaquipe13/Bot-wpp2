import { auditar, ErrorDeNegocio, nombreParaComando } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ nombre: z.string().max(300) });

export default endpoint('archivos.gestionar', async (event, { db, usuario }) => {
	const nombre = nombreParaComando(Datos.parse(await readBody(event)).nombre);
	if (!nombre) throw new ErrorDeNegocio('El nombre tiene que tener letras o números.');
	const ruta = `audios/${nombre}`;
	await useBiblioteca().crearCarpeta(ruta);
	auditar(db, usuario.id, 'archivos.crear-carpeta', { ruta });
	return { ruta };
});
