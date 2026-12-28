export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const formato = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "2027-03-15" → "lun, 15 mar" */
export const fechaCorta = (fecha: string) => formato.format(new Date(`${fecha}T00:00:00Z`));

/** La primera fecha desde `desde` que cae ese día de la semana (1 lunes … 6 sábado). */
export function proximo(dia: number, desde: string): string {
	const d = new Date(`${desde}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + ((dia - d.getUTCDay() + 7) % 7));
	return d.toISOString().slice(0, 10);
}
