import { buscarFinal, capturaDelFinal, ErrorDeNegocio } from '@top/core';

export default endpoint(['web:misfinales.ver', 'web:finales.ver'], (event, { db, usuario }) => {
	const { id, toperoId } = buscarFinal(db, idPedido(event));
	if (!veCaptura(db, usuario, toperoId)) throw new ErrorDeNegocio('Solo podés ver las capturas de tus finales.', 403);
	return enviarAdjunto(event, db, capturaDelFinal(db, id));
});
