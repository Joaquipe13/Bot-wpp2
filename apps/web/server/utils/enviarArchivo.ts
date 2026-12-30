import { leerAdjunto, type Db } from '@top/core';
import type { H3Event } from 'h3';

const TIPOS: Record<string, string> = {
	ogg: 'audio/ogg',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
};

/** Manda un archivo para verlo en la página o, con ?descargar, para guardarlo. */
export function enviarArchivo(event: H3Event, nombre: string, contenido: Buffer): Buffer {
	setHeader(event, 'Content-Type', TIPOS[nombre.split('.').pop()!] ?? 'application/octet-stream');
	// La dirección cambia con cada versión del archivo, así que se puede guardar en el navegador.
	setHeader(event, 'Cache-Control', 'private, max-age=86400');
	if (getQuery(event).descargar !== undefined) {
		setHeader(event, 'Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
	}
	// Safari solo reproduce audio si el servidor acepta pedidos por partes.
	setHeader(event, 'Accept-Ranges', 'bytes');
	const rango = /^bytes=(\d+)-(\d*)$/.exec(getHeader(event, 'range') ?? '');
	if (!rango) return contenido;
	const desde = Number(rango[1]);
	const hasta = Math.min(rango[2] ? Number(rango[2]) : Infinity, contenido.length - 1);
	if (desde > hasta) {
		setHeader(event, 'Content-Range', `bytes */${contenido.length}`);
		throw createError({ statusCode: 416, message: 'Rango inválido.' });
	}
	setResponseStatus(event, 206);
	setHeader(event, 'Content-Range', `bytes ${desde}-${hasta}/${contenido.length}`);
	return contenido.subarray(desde, hasta + 1);
}

/** Las imágenes se ven en la página. Lo demás es una página ajena: solo se descarga, nunca se abre acá. */
export async function enviarAdjunto(event: H3Event, db: Db, id: number): Promise<Buffer> {
	const { nombre, mimetype, contenido } = await leerAdjunto(db, useBiblioteca(), id);
	const esImagen = mimetype.startsWith('image/');
	setHeader(event, 'Content-Type', esImagen ? mimetype : 'application/octet-stream');
	setHeader(event, 'X-Content-Type-Options', 'nosniff');
	// Que no quede en el navegador: los permisos para verlo pueden cambiar.
	setHeader(event, 'Cache-Control', 'no-store');
	if (!esImagen) setHeader(event, 'Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
	return contenido;
}
