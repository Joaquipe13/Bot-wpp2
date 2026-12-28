import path from 'node:path';
import { z } from 'zod';

const Datos = z.object({ ruta: z.string().max(400) });

export default endpoint('archivos.gestionar', async (event) => {
	const { ruta } = Datos.parse(getQuery(event));
	return enviarArchivo(event, path.posix.basename(ruta), await useBiblioteca().leer(ruta));
});
