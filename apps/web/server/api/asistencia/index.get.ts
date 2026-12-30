import { asistenciaAbierta, asistenciaDelDia, cicloDe, faltasPorMateria, fechaDe, inicioDelCiclo, motivoSinTop, registroDeAsistencia, sumarDias } from '@top/core';

/** La propia: los días que se pueden cargar y las faltas del año por materia. */
export default endpoint('web:asistencia.ver', (_event, { db, usuario }) => {
	const ahora = new Date();
	const hoy = fechaDe(ahora);
	const anio = cicloDe(hoy);
	const yo = usuario.topero?.id;
	return {
		hoy,
		anio,
		dias: [hoy, sumarDias(hoy, -1)]
			.filter((fecha) => yo && asistenciaAbierta(fecha, ahora))
			.map((fecha) => ({ fecha, sinTop: motivoSinTop(db, fecha), clases: asistenciaDelDia(db, yo!, fecha) })),
		materias: yo ? faltasPorMateria(registroDeAsistencia(db, inicioDelCiclo(anio), hoy, ahora).filter((r) => r.toperoId === yo)) : [],
	};
});
