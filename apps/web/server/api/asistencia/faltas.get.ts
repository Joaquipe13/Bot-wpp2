import { faltasPorDia, faltasPorMateria, faltasPorPersona, inicioDelCiclo, inicioDelSegundo, registroDeAsistencia, sumarDias } from '@top/core';
import { z } from 'zod';

const De = z.object({ de: z.coerce.number().int().positive().optional() });

/** Las faltas de un cuatrimestre: de cada uno, y por materia y por día de todos o de ?de=. */
export default endpoint('web:asistencias.ver', (event, { db }) => {
	const { hoy, anio, anios, cuatrimestre } = periodoPedido(db, getQuery(event));
	const { de = null } = De.parse(getQuery(event));
	const segundo = inicioDelSegundo(db, anio);
	const [desde, hasta] = cuatrimestre === '1C' ? [inicioDelCiclo(anio), sumarDias(segundo, -1)] : [segundo, sumarDias(inicioDelCiclo(anio + 1), -1)];
	const todos = registroDeAsistencia(db, desde, hasta);
	const elegidos = de ? todos.filter((r) => r.toperoId === de) : todos;
	return { hoy, anio, anios, cuatrimestre, de, personas: faltasPorPersona(todos), materias: faltasPorMateria(elegidos), dias: faltasPorDia(elegidos) };
});
