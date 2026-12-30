const PIXELES = 5_000_000;

/**
 * La misma imagen como JPEG en base64, más chica si hace falta. Al dibujarla de nuevo se pierden la
 * ubicación y los demás datos que guarda el celular. El tope es por superficie y no por lado, para
 * que una captura muy larga se siga leyendo.
 */
export async function achicarImagen(archivo: Blob): Promise<string> {
	const imagen = await createImageBitmap(archivo);
	const escala = Math.min(1, Math.sqrt(PIXELES / (imagen.width * imagen.height)));
	const lienzo = document.createElement('canvas');
	lienzo.width = Math.round(imagen.width * escala);
	lienzo.height = Math.round(imagen.height * escala);
	const pincel = lienzo.getContext('2d')!;
	// JPEG no tiene transparencia: sin esto, lo transparente queda negro.
	pincel.fillStyle = '#fff';
	pincel.fillRect(0, 0, lienzo.width, lienzo.height);
	pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
	imagen.close();
	return lienzo.toDataURL('image/jpeg', 0.85).split(',')[1]!;
}

/** Cualquier otro archivo, tal cual. */
export async function enBase64(archivo: Blob): Promise<string> {
	let texto = '';
	for (const byte of new Uint8Array(await archivo.arrayBuffer())) texto += String.fromCharCode(byte);
	return btoa(texto);
}
