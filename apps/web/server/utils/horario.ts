import {
	cicloACargar, cicloDe, ciclosConHorario, cuatrimestreDe, fechaDe, horarioDelCuatrimestre, leerConfig, leerModulos, PERIODOS,
	type Cuatrimestre, type Db,
} from '@top/core';
import { z } from 'zod';

const Pedido = z.object({
	anio: z.coerce.number().int().min(2000).max(2100).optional(),
	cuatri: z.enum(['1C', '2C']).optional(),
});

/** Qué año y cuatrimestre mirar, y qué se puede cambiar hoy. Sin aclarar, los actuales. */
export function periodoPedido(db: Db, query: unknown) {
	const pedido = Pedido.parse(query);
	const hoy = fechaDe(new Date());
	const actual = cicloDe(hoy);
	const aCargar = cicloACargar(db, hoy);
	const anio = pedido.anio ?? actual;
	const cuatrimestreActual = anio === actual ? cuatrimestreDe(db, hoy) : null;
	return {
		hoy,
		anio,
		anios: [...new Set([...ciclosConHorario(db), actual, aCargar])].sort(),
		actual,
		/** El año que se puede cargar ahora. */
		aCargar,
		cuatrimestre: pedido.cuatri ?? cuatrimestreActual ?? ('1C' as Cuatrimestre),
		cuatrimestreActual,
		modulos: leerModulos(leerConfig(db).modulos),
	};
}

export const clasesPedidas = (db: Db, toperoId: number | null, { anio, cuatrimestre, hoy }: ReturnType<typeof periodoPedido>) =>
	toperoId === null ? [] : horarioDelCuatrimestre(db, toperoId, anio, cuatrimestre, hoy);

export const DatosClase = z.strictObject({
	materiaId: z.number().int().positive(),
	dia: z.number().int(),
	inicio: z.string().max(5),
	modulos: z.number().int(),
	periodo: z.enum(PERIODOS),
});
