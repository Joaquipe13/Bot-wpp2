import { ErrorDeNegocio, fechaDe, horarioVigente, leerConfig, leerModulos, listarMaterias, listarToperos } from '@top/core';
import { z } from 'zod';

const De = z.coerce.number().int().positive().optional();

/** El horario propio o, con ?de=, el de otro topero. */
export default endpoint('asistencia.cargar', (event, { db, usuario }) => {
	const hoy = fechaDe(new Date());
	const toperos = listarToperos(db).map(({ id, nombre }) => ({ id, nombre }));
	const de = De.parse(getQuery(event).de) ?? usuario.topero?.id ?? null;
	if (de !== null && !toperos.some((t) => t.id === de)) throw new ErrorDeNegocio('Ese topero no existe.', 404);
	return {
		hoy,
		de,
		propio: de !== null && de === usuario.topero?.id,
		toperos,
		modulos: leerModulos(leerConfig(db).modulos),
		materias: listarMaterias(db),
		clases: de === null ? [] : horarioVigente(db, de, hoy),
	};
});
