import path from 'path';
import { biblioteca } from '../drive/media';

const MIMETYPES: Record<string, string> = {
	'.png': 'image/png',
	'.webp': 'image/webp',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
};

/** La carpeta pedida o, si no existe, un error que lista las que hay. */
export async function carpetaDeImagenes(nombre?: string) {
	const { memes } = await biblioteca.listar();
	const carpeta = memes.find((c) => c.nombre === nombre);
	if (carpeta) return carpeta;
	if (memes.length === 0) {
		throw new Error('❌ Todavía no hay carpetas de imágenes. Creá una con /crear imagen [nombre_carpeta].');
	}
	const disponibles = memes.map((c) => c.nombre).join(', ');
	throw new Error(
		nombre
			? `❌ La carpeta de imágenes "${nombre}" no existe. Carpetas disponibles: ${disponibles}`
			: `❌ Falta la carpeta. Carpetas disponibles: ${disponibles}`
	);
}

export async function imagenCommand(carpeta?: string, nombre?: string): Promise<{ buffer: Buffer; mimetype: string }> {
	const imagenes = carpeta
		? (await carpetaDeImagenes(carpeta)).archivos
		: (await biblioteca.listar()).memes.flatMap((c) => c.archivos);
	if (imagenes.length === 0) {
		throw new Error(`❌ No hay imágenes ${carpeta ? `en "${carpeta}"` : 'guardadas'} todavía.`);
	}

	const elegida = nombre
		? imagenes.find((i) => path.parse(i.nombre).name === nombre)
		: imagenes[Math.floor(Math.random() * imagenes.length)];
	if (!elegida) {
		throw new Error(`❌ La imagen "${nombre}" no existe en "${carpeta}". Usá /help imagen ${carpeta} para ver las disponibles.`);
	}
	return { buffer: await biblioteca.leer(elegida.ruta), mimetype: MIMETYPES[path.extname(elegida.nombre)] };
}
