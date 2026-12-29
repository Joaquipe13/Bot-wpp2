import { audioAOgg, auditar, ErrorDeNegocio, nombreParaComando, tipoDeImagen } from '@top/core';
import { z } from 'zod';

const MAXIMO = 25 * 1024 * 1024;
const Destino = z.object({ carpeta: z.string().max(200), nombre: z.string().max(300) });

/** Sube un archivo, que viaja tal cual en el cuerpo. `carpeta`: "audios/<nombre>" o "memes/<nombre>". */
export default endpoint('web:archivos.crear', async (event, { db, usuario }) => {
	const { carpeta, nombre } = Destino.parse(getQuery(event));
	const largo = Number(getHeader(event, 'content-length'));
	if (!largo) throw new ErrorDeNegocio('El archivo está vacío.');
	if (largo > MAXIMO) throw new ErrorDeNegocio('El archivo es muy pesado (máximo 25 MB).', 413);
	const limpio = nombreParaComando(nombre);
	if (!limpio) throw new ErrorDeNegocio('El nombre tiene que tener letras o números.');

	const origen = (await readRawBody(event, false)) ?? Buffer.alloc(0);
	const esImagen = carpeta.startsWith('memes/');
	const { extension, mimetype } = esImagen ? tipoDeImagen(origen) : { extension: 'ogg', mimetype: 'audio/ogg' };
	const ruta = `${carpeta}/${limpio}.${extension}`;
	await useBiblioteca().guardar(ruta, esImagen ? origen : await audioAOgg(origen), mimetype);
	auditar(db, usuario.id, 'archivos.subir', { ruta });
	return { ruta };
});
