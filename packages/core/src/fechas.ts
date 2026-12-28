import { ErrorDeNegocio } from './permisos';

/** Las fechas son texto AAAA-MM-DD, en la hora local del proceso (TZ del contenedor). */
export type Fecha = string;

const dos = (n: number) => String(n).padStart(2, '0');

export function fechaDe(momento: Date): Fecha {
	return `${momento.getFullYear()}-${dos(momento.getMonth() + 1)}-${dos(momento.getDate())}`;
}

/** UTC para que sumar días no dependa de cambios de hora. */
const aUtc = (fecha: Fecha) => new Date(`${fecha}T00:00:00Z`);

export function esFecha(valor: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(valor) && !isNaN(aUtc(valor).getTime()) && aUtc(valor).toISOString().startsWith(valor);
}

export function exigirFecha(valor: string): void {
	if (!esFecha(valor)) throw new ErrorDeNegocio('La fecha no es válida.');
}

export function sumarDias(fecha: Fecha, dias: number): Fecha {
	const d = aUtc(fecha);
	d.setUTCDate(d.getUTCDate() + dias);
	return d.toISOString().slice(0, 10);
}

/** 0 domingo, 1 lunes … 6 sábado. */
export function diaDeSemana(fecha: Fecha): number {
	return aUtc(fecha).getUTCDay();
}

export function aMinutos(hora: string): number {
	const [h, m] = hora.split(':').map(Number);
	return h! * 60 + m!;
}

export function aHora(minutos: number): string {
	return `${dos(Math.floor(minutos / 60))}:${dos(minutos % 60)}`;
}
