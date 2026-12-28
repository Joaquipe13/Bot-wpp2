import { cicloACargar, clasesDelDia, fechaDe, motivoSinTop, puede, versionesDelCiclo } from '@top/core';

export default endpoint('web:horario.ver', (_event, { db, usuario }) => {
	const fecha = fechaDe(new Date());
	const ciclo = cicloACargar(db, fecha);
	const falta = usuario.topero && puede(db, usuario, 'web:horario.editar') && !versionesDelCiclo(db, usuario.topero.id, ciclo).length;
	return {
		fecha,
		sinTop: motivoSinTop(db, fecha),
		/** Año cuyo horario todavía no cargó, y sin eso no participa. */
		faltaHorario: falta ? ciclo : null,
		clases: usuario.topero ? clasesDelDia(db, usuario.topero.id, fecha) : [],
	};
});
