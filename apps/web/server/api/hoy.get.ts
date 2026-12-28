import { clasesDelDia, fechaDe, motivoSinTop } from '@top/core';

export default endpoint('asistencia.cargar', (_event, { db, usuario }) => {
	const fecha = fechaDe(new Date());
	return {
		fecha,
		sinTop: motivoSinTop(db, fecha),
		clases: usuario.topero ? clasesDelDia(db, usuario.topero.id, fecha) : [],
	};
});
