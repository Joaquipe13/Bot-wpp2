import { cicloACargar, clasesDelDia, fechaDe, motivoSinTop, puede, toperosConHorario } from '@top/core';

export default endpoint('web:horario.ver', (_event, { db, usuario }) => {
	const fecha = fechaDe(new Date());
	const ciclo = cicloACargar(db, fecha);
	const yo = usuario.topero;
	const falta = yo && puede(db, usuario, 'web:horario.editar') && !toperosConHorario(db, ciclo).some((t) => t.id === yo.id);
	return {
		fecha,
		sinTop: motivoSinTop(db, fecha),
		/** Año cuyo horario todavía no cargó, y sin eso no participa. */
		faltaHorario: falta ? ciclo : null,
		clases: yo ? clasesDelDia(db, yo.id, fecha) : [],
	};
});
