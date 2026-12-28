import { z } from 'zod';

const Nombre = z.string().max(300);

export default endpoint('web:archivos.ver', async (event) => {
	const nombre = Nombre.parse(getRouterParam(event, 'nombre', { decode: true }));
	return enviarArchivo(event, `${nombre}.webp`, await useBiblioteca().leerSticker(nombre));
});
