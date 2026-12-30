import { ErrorDeNegocio, leerPrueba, puede } from '@top/core';

export default endpoint(['web:asistencia.ver', 'web:asistencias.ver'], (event, { db, usuario }) => {
	const { toperoId, imagen, mimetype } = leerPrueba(db, idPedido(event));
	if (toperoId !== usuario.topero?.id && !puede(db, usuario, 'web:asistencias.ver')) throw new ErrorDeNegocio('Solo podés ver tus pruebas.', 403);
	setHeader(event, 'Content-Type', mimetype);
	return imagen;
});
