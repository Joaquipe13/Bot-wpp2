import { leerCopia } from '@top/core';

/** Lo más mandado, para verlo o escucharlo. */
export default endpoint('web:chat.ver', async (event, { db }) => {
	const { nombre, contenido } = await leerCopia(db, useBiblioteca(), idPedido(event));
	return enviarArchivo(event, nombre, contenido);
});
