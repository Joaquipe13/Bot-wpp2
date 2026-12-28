import type { Db } from '../base/db';
import { ordenar } from '../top/tablas';

export interface FilaRecuento {
	puesto: number;
	nombre: string;
	fue: number;
	organizo: number;
	/** Dijo que iba y no apareció. */
	falto: number;
	/** Fue sin haber dicho que iba. */
	sorpresas: number;
	/** De las veces que dijo que iba, en cuántas apareció (0 a 100). Null si nunca dijo que iba. */
	palabra: number | null;
}
export interface Recuento {
	/** Las que se hicieron. */
	juntadas: number;
	filas: FilaRecuento[];
}

/**
 * Cuántas fue cada uno, en un año o en total. Cuentan las que no se suspendieron, ya empezaron y
 * tienen al menos una llegada: si nadie registró nada, no se sabe quién fue.
 */
export function recuentoJuntadas(db: Db, anio: number | null, ahora = Date.now()): Recuento {
	const local = new Date(ahora);
	const dos = (n: number) => String(n).padStart(2, '0');
	const params = {
		desde: anio ? `${anio}-01-01` : '0000-01-01',
		hasta: anio ? `${anio}-12-31` : '9999-12-31',
		ahora: `${local.getFullYear()}-${dos(local.getMonth() + 1)}-${dos(local.getDate())} ${dos(local.getHours())}:${dos(local.getMinutes())}`,
	};
	const HECHAS = `
		SELECT j.id FROM juntadas j WHERE j.estado <> 'suspendida' AND j.fecha BETWEEN @desde AND @hasta AND j.fecha || ' ' || j.hora <= @ahora
			AND EXISTS (SELECT 1 FROM juntada_invitados i WHERE i.juntada_id = j.id AND i.llego_en IS NOT NULL)`;
	const juntadas = db.prepare(`SELECT COUNT(*) FROM (${HECHAS})`).pluck().get(params) as number;
	const filas = db
		.prepare(
			`WITH hechas AS (${HECHAS})
			SELECT u.nombre, COUNT(i.llego_en) AS fue,
				(SELECT COUNT(*) FROM juntada_organizadores o WHERE o.usuario_id = u.id AND o.juntada_id IN (SELECT id FROM hechas)) AS organizo,
				COUNT(CASE WHEN i.respuesta = 'va' AND i.llego_en IS NULL THEN 1 END) AS falto,
				COUNT(CASE WHEN i.respuesta IS NOT 'va' AND i.llego_en IS NOT NULL THEN 1 END) AS sorpresas
			FROM juntada_invitados i JOIN usuarios u ON u.id = i.usuario_id
			WHERE i.juntada_id IN (SELECT id FROM hechas)
			GROUP BY u.id HAVING fue + falto > 0`
		)
		.all(params) as Array<Omit<FilaRecuento, 'puesto' | 'palabra'>>;
	return {
		juntadas,
		filas: ordenar(filas.map((f) => ({ ...f, puntos: f.fue }))).map(({ puntos: _, ...f }) => {
			const dijo = f.fue - f.sorpresas + f.falto;
			return { ...f, palabra: dijo ? Math.round(((f.fue - f.sorpresas) / dijo) * 100) : null };
		}),
	};
}

/** Años con juntadas, del más nuevo al más viejo. */
export const aniosConJuntadas = (db: Db): number[] =>
	db.prepare('SELECT DISTINCT CAST(substr(fecha, 1, 4) AS INTEGER) FROM juntadas ORDER BY 1 DESC').pluck().all() as number[];
