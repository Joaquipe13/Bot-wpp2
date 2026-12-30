import { buscarPrueba, ErrorDeNegocio, puede } from '@top/core';

export default endpoint(['web:asistencia.ver', 'web:asistencias.ver'], (event, { db, usuario }) => {
	const { toperoId, adjuntoId } = buscarPrueba(db, idPedido(event));
	if (toperoId !== usuario.topero?.id && !puede(db, usuario, 'web:asistencias.ver')) throw new ErrorDeNegocio('Solo podés ver tus pruebas.', 403);
	return enviarAdjunto(event, db, adjuntoId);
});
