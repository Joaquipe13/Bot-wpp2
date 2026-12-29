import { buscarFinal, ErrorDeNegocio, leerCaptura } from '@top/core';

export default endpoint(['web:misfinales.ver', 'web:finales.ver'], (event, { db, usuario }) => {
	const { id, toperoId } = buscarFinal(db, idPedido(event));
	if (!veCaptura(db, usuario, toperoId)) throw new ErrorDeNegocio('Solo podés ver las capturas de tus finales.', 403);
	const { imagen, mimetype } = leerCaptura(db, id);
	setHeader(event, 'Content-Type', mimetype);
	return imagen;
});
