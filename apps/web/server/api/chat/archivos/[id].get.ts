import { buscarCopia, leerAdjunto } from '@top/core';

/** Lo más mandado, para verlo o escucharlo. */
export default endpoint('web:chat.abrir', async (event, { db }) => {
	const adjuntoId = buscarCopia(db, idPedido(event));
	const version = `"${adjuntoId}"`;
	const guardar = () => setHeaders(event, { ETag: version, 'Cache-Control': 'private, no-cache' });
	// El navegador lo guarda, pero pregunta cada vez: así, sin el permiso ya no se ve, y con él no se baja de nuevo de Drive.
	if (getHeader(event, 'if-none-match') === version) {
		guardar();
		return sendNoContent(event, 304);
	}
	const { nombre, contenido } = await leerAdjunto(db, useBiblioteca(), adjuntoId);
	const cuerpo = enviarArchivo(event, nombre, contenido);
	guardar();
	return cuerpo;
});
