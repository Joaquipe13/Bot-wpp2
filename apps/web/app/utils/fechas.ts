export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const formato = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "2027-03-15" → "lun, 15 mar" */
export const fechaCorta = (fecha: string) => formato.format(new Date(`${fecha}T00:00:00Z`));

const formatoDia = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });

/** Un momento de la base, en UTC: "2027-03-15 23:10:00" → "15 mar 2027" */
export const diaDe = (momento: string) => formatoDia.format(new Date(`${momento.replace(' ', 'T')}Z`));

/** La primera fecha desde `desde` que cae ese día de la semana (1 lunes … 6 sábado). */
export function proximo(dia: number, desde: string): string {
	const d = new Date(`${desde}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + ((dia - d.getUTCDay() + 7) % 7));
	return d.toISOString().slice(0, 10);
}
