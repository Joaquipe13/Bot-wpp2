import { listarMaterias } from '@top/core';

/** El horario propio. */
export default endpoint('web:horario.ver', (event, { db, usuario }) => {
	const periodo = periodoPedido(db, getQuery(event));
	const { anio, aCargar, cuatrimestre, cuatrimestreActual } = periodo;
	/** En el segundo cuatrimestre, el primero queda como terminó. */
	const primeroCerrado = cuatrimestreActual === '2C';
	const editable = usuario.topero !== null && anio === aCargar && !(primeroCerrado && cuatrimestre === '1C');
	return {
		...periodo,
		primeroCerrado,
		editable,
		materias: editable ? listarMaterias(db) : [],
		clases: clasesPedidas(db, usuario.topero?.id ?? null, periodo),
	};
});
