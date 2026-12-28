import type { Db } from '../base/db';
import { diaDeSemana, sumarDias, type Fecha } from '../base/fechas';
import type { TipoEvento } from '../facultad/calendario';

/** Qué pasó cada día: si se cursó, por qué no, y el top. */

export interface DiaCalendario {
	fecha: Fecha;
	/** Por qué no se cursó, o null si hubo clases. */
	motivo: Exclude<TipoEvento, 'cuatrimestre'> | null;
	descripcion: string;
	/** Nombres del primero al último. Vacío: no hubo top, o todavía no se cargó. */
	top: string[];
	nota: string | null;
	pasado: boolean;
}

export interface TopDelDia {
	fecha: Fecha;
	nota: string | null;
	/** Del primero al último. */
	puestos: Array<{ id: number; nombre: string }>;
}

/** Los tops cargados entre dos fechas, del más viejo al más nuevo. */
export function topsEntre(db: Db, desde: Fecha, hasta: Fecha): TopDelDia[] {
	const filas = db
		.prepare(
			`SELECT d.date_top AS fecha, d.nota, t.id, t.name AS nombre FROM top_diarios d
			LEFT JOIN top_diario_toperos p ON p.top_diario_id = d.id LEFT JOIN toperos t ON t.id = p.topero_id
			WHERE d.date_top BETWEEN ? AND ? ORDER BY d.date_top, p.posicion`
		)
		.all(desde, hasta) as Array<{ fecha: Fecha; nota: string | null; id: number | null; nombre: string }>;
	const tops: TopDelDia[] = [];
	for (const { fecha, nota, id, nombre } of filas) {
		if (tops.at(-1)?.fecha !== fecha) tops.push({ fecha, nota, puestos: [] });
		if (id !== null) tops.at(-1)!.puestos.push({ id, nombre });
	}
	return tops;
}

/** Los últimos que se jugaron, del más nuevo al más viejo. */
export function ultimosTops(db: Db, cuantos: number): TopDelDia[] {
	const fechas = db
		.prepare('SELECT date_top FROM top_diarios WHERE id IN (SELECT top_diario_id FROM top_diario_toperos) ORDER BY date_top DESC LIMIT ?')
		.pluck()
		.all(cuantos) as Fecha[];
	return fechas.length ? topsEntre(db, fechas.at(-1)!, fechas[0]!).filter((t) => t.puestos.length).reverse() : [];
}

/** De lunes a viernes, los días de cursada entre esas fechas. */
export function diasDelTorneo(db: Db, { desde, hasta }: { desde: Fecha; hasta: Fecha }, hoy: Fecha): DiaCalendario[] {
	const eventos = db
		.prepare("SELECT tipo, desde, hasta, descripcion FROM calendario WHERE tipo <> 'cuatrimestre' AND desde <= ? AND hasta >= ? ORDER BY id")
		.all(hasta, desde) as Array<{ tipo: Exclude<TipoEvento, 'cuatrimestre'>; desde: Fecha; hasta: Fecha; descripcion: string }>;
	const tops = new Map(topsEntre(db, desde, hasta).map((t) => [t.fecha, t]));
	const dias: DiaCalendario[] = [];
	for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
		const top = tops.get(fecha)?.puestos.map((p) => p.nombre) ?? [];
		const finDeSemana = [0, 6].includes(diaDeSemana(fecha));
		if (finDeSemana && !top.length) continue;
		const evento = eventos.find((e) => e.desde <= fecha && e.hasta >= fecha);
		dias.push({
			fecha,
			motivo: evento?.tipo ?? null,
			descripcion: evento?.descripcion ?? '',
			top,
			nota: tops.get(fecha)?.nota ?? null,
			pasado: fecha < hoy,
		});
	}
	return dias;
}

export interface Conteo {
	/** Días en que se cursó, con o sin top. */
	clase: number;
	/** Días de clase en que no hubo top. */
	sinTop: number;
	paro: number;
	mesa: number;
	feriado: number;
	receso: number;
	restantes: number;
}
export interface Estadisticas {
	total: Conteo;
	/** Lunes a viernes. */
	porDia: Conteo[];
}

const vacio = (): Conteo => ({ clase: 0, sinTop: 0, paro: 0, mesa: 0, feriado: 0, receso: 0, restantes: 0 });

export function estadisticas(dias: DiaCalendario[]): Estadisticas {
	const total = vacio();
	const porDia = [vacio(), vacio(), vacio(), vacio(), vacio()];
	for (const d of dias) {
		const conteos = [total, porDia[diaDeSemana(d.fecha) - 1]].filter((c) => c !== undefined);
		for (const c of conteos) {
			if (d.motivo) c[d.motivo]++;
			else if (d.pasado || d.top.length) {
				c.clase++;
				if (!d.top.length) c.sinTop++;
			} else c.restantes++;
		}
	}
	return { total, porDia };
}
