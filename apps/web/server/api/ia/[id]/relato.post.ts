import { buscarModelo, ErrorDeIa, ErrorDeNegocio, fechaDe, relatoDePrueba } from '@top/core';

/** Relata el último top y lo muestra solo en la web: sirve para probar la clave y para ver cómo escribe. */
export default endpoint('owner', async (event, { db }) => {
	const modelo = buscarModelo(db, idPedido(event));
	try {
		return { texto: await relatoDePrueba(db, modelo, fechaDe(new Date())) };
	} catch (error) {
		throw error instanceof ErrorDeIa ? new ErrorDeNegocio(error.message, 502) : error;
	}
});
