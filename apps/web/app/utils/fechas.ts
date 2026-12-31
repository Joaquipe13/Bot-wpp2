/** Los que puede haber clase. */
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const SEMANA = [...DIAS, 'Domingo'];

const formato = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "2027-03-15" → "lun, 15 mar" */
export const fechaCorta = (fecha: string) => formato.format(new Date(`${fecha}T00:00:00Z`));

const formatoLargo = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** "2027-03-15" → "lunes, 15 de marzo" */
export const fechaLarga = (fecha: string) => formatoLargo.format(new Date(`${fecha}T00:00:00Z`));

const formatoMes = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "2027-03" → "marzo de 2027" */
export const mesLargo = (mes: string) => formatoMes.format(new Date(`${mes}-01T00:00:00Z`));

const formatoMesCorto = new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' });

/** "2027-03" → "mar", o "mar 27" */
export const mesCorto = (mes: string, conAnio = false) => `${formatoMesCorto.format(new Date(`${mes}-01T00:00:00Z`))}${conAnio ? ` ${mes.slice(2, 4)}` : ''}`;

const formatoMomento = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' });

/** Un momento en milisegundos → "15 mar, 21:10" */
export const momentoCorto = (ms: number) => formatoMomento.format(ms);

const formatoDia = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });

/** Un momento de la base, en UTC: "2027-03-15 23:10:00" → "15 mar 2027" */
export const diaDe = (momento: string) => formatoDia.format(new Date(`${momento.replace(' ', 'T')}Z`));

/** La primera fecha desde `desde` que cae ese día de la semana (1 lunes … 6 sábado). */
export function proximo(dia: number, desde: string): string {
	const d = new Date(`${desde}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + ((dia - d.getUTCDay() + 7) % 7));
	return d.toISOString().slice(0, 10);
}

const formatoMomentoLargo = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' });

/** Un momento en milisegundos → "15 mar 2027, 21:10" */
export const momentoLargo = (ms: number) => formatoMomentoLargo.format(ms);

const formatoDiaCorto = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatoDiaLargo = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "2027-03-15" → "15 mar 2027" */
export const diaCorto = (fecha: string) => formatoDiaCorto.format(new Date(`${fecha}T00:00:00Z`));

/** "2027-03-15" → "lunes, 15 de marzo de 2027" */
export const diaLargo = (fecha: string) => formatoDiaLargo.format(new Date(`${fecha}T00:00:00Z`));
