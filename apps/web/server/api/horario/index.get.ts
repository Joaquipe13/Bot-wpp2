import {
	cicloACargar, cicloDe, ciclosConHorario, ErrorDeNegocio, exigir, fechaDe, horarioVigente, leerConfig, leerModulos, listarMaterias,
	listarToperos, puede, toperosConHorario, versionesDelCiclo,
} from '@top/core';
import { z } from 'zod';

const Datos = z.object({
	anio: z.coerce.number().int().min(2000).max(2100).optional(),
	de: z.coerce.number().int().positive().optional(),
	desde: z.string().max(10).optional(),
});

/**
 * El horario propio o, con ?de=, el de otro topero. Sin ?anio=, el del ciclo actual. Si en el año
 * hubo varios, el último o el que empezó en ?desde=.
 */
export default endpoint('web:horario.ver', (event, { db, usuario }) => {
	const hoy = fechaDe(new Date());
	const actual = cicloDe(hoy);
	const aCargar = cicloACargar(db, hoy);
	const pedido = Datos.parse(getQuery(event));
	const anio = pedido.anio ?? actual;
	const yo = usuario.topero;
	const de = pedido.de ?? yo?.id ?? null;
	const propio = de !== null && de === yo?.id;
	if (de !== null && !propio) exigir(db, usuario, 'web:horario.otros');
	const elegido = listarToperos(db).find((t) => t.id === de);
	if (de !== null && !elegido) throw new ErrorDeNegocio('Ese topero no existe.', 404);

	// Los que participan ese año, más uno mismo aunque todavía no haya cargado el suyo.
	const participan = puede(db, usuario, 'web:horario.otros') ? toperosConHorario(db, anio) : [];
	const toperos = yo && !participan.some((t) => t.id === yo.id) ? [...participan, { id: yo.id, nombre: yo.nombre }] : participan;

	const versiones = de === null ? [] : versionesDelCiclo(db, de, anio);
	const ultima = versiones.at(-1) ?? null;
	const version = versiones.find((v) => v === pedido.desde) ?? ultima;
	// De la que está en uso, lo de hoy: sin las materias que ya se dejaron.
	const fecha = anio === actual && version === ultima ? hoy : version;
	return {
		hoy,
		anio,
		anios: [...new Set([...ciclosConHorario(db), actual, aCargar])].sort(),
		actual,
		/** El año que se puede cargar ahora. */
		aCargar,
		de,
		nombre: elegido?.nombre ?? null,
		propio,
		editable: propio && anio === aCargar && version === ultima,
		toperos,
		versiones,
		version,
		modulos: leerModulos(leerConfig(db).modulos),
		materias: listarMaterias(db),
		clases: de === null || version === null ? [] : horarioVigente(db, de, fecha!),
	};
});
