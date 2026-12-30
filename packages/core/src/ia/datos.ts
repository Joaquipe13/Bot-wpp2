import type { Db } from '../base/db';
import { fechaLegible, type Fecha } from '../base/fechas';
import { campeones } from '../top/campeones';
import { diasDelTorneo, estadisticas, topsEntre, type TopDelDia } from '../top/dias';
import { filasAntipala, ordenar, tablaDelTorneo, tablasPala, type FilaAntipala } from '../top/tablas';
import { torneoActual, torneosDelAnio, tramoAnual, type Torneo } from '../top/torneos';

/**
 * Lo que se le cuenta a la IA sobre el top, en texto. Las rachas, los regresos y la tendencia se
 * calculan acá: a un modelo le salen mal, y así solo tiene que redactar.
 */

/** Los tops que se comparan para la tendencia. */
const TRAMO = 5;
const RACHA_DE_TOPS = 3;
const RACHA_DE_PRIMERO = 2;
const AUSENCIA = 4;

const puntos = (n: number) => `${n} ${n === 1 ? 'punto' : 'puntos'}`;
const nombres = (top: TopDelDia) => top.puestos.map((p) => p.nombre);
const puntosEn = (top: TopDelDia, nombre: string) => {
	const lugar = nombres(top).indexOf(nombre);
	return lugar < 0 ? 0 : top.puestos.length - lugar;
};
/** Cuántos de los últimos seguidos cumplen. */
const seguidos = (tops: TopDelDia[], cumple: (top: TopDelDia) => boolean) => {
	let cuantos = 0;
	while (cuantos < tops.length && cumple(tops[tops.length - 1 - cuantos]!)) cuantos++;
	return cuantos;
};
const jugados = (db: Db, { desde }: Torneo, hasta: Fecha) => topsEntre(db, desde, hasta).filter((t) => t.puestos.length);

const enLinea = (top: TopDelDia) => nombres(top).map((n, i) => `${i + 1} ${n}`).join(', ');
const lineaDeTabla = (f: FilaAntipala) =>
	`${f.puesto}. ${f.nombre}: ${puntos(f.puntos)} (${f.diasEnTop === 1 ? 'una vez' : `${f.diasEnTop} veces`} en el top, ${f.vecesPrimero} primero${f.puntosPala ? `, los finales le restaron ${f.puntosPala}` : ''})`;

function tendencia(tops: TopDelDia[], tabla: FilaAntipala[]): string[] {
	if (tops.length < TRAMO * 2) return [];
	const suma = (lista: TopDelDia[], nombre: string) => lista.reduce((n, t) => n + puntosEn(t, nombre), 0);
	return tabla
		.map(({ nombre }) => ({ nombre, ahora: suma(tops.slice(-TRAMO), nombre), antes: suma(tops.slice(-TRAMO * 2, -TRAMO), nombre) }))
		.filter((x) => x.ahora || x.antes)
		.sort((a, b) => b.ahora - b.antes - (a.ahora - a.antes))
		.map((x) => `${x.nombre}: ${puntos(x.ahora)} en los últimos ${TRAMO} tops y ${x.antes} en los ${TRAMO} anteriores (${x.ahora > x.antes ? 'sube' : x.ahora < x.antes ? 'baja' : 'igual'})`);
}

function novedades(top: TopDelDia, tops: TopDelDia[], tabla: FilaAntipala[]): string[] {
	const lineas: string[] = [];
	const anteriores = tops.slice(0, -1);
	const antes = ordenar(tabla.map((f) => ({ nombre: f.nombre, puntos: f.puntos - puntosEn(top, f.nombre) })));
	nombres(top).forEach((nombre, i) => {
		const primero = i === 0 ? seguidos(tops, (t) => nombres(t)[0] === nombre) : 0;
		const racha = seguidos(tops, (t) => nombres(t).includes(nombre));
		const faltaba = seguidos(anteriores, (t) => !nombres(t).includes(nombre));
		if (primero >= RACHA_DE_PRIMERO) lineas.push(`${nombre} sale primero por ${primero}.ª vez seguida.`);
		if (racha >= RACHA_DE_TOPS) lineas.push(`${nombre} lleva ${racha} tops seguidos adentro${racha > primero ? ', en cualquier puesto' : ''}.`);
		if (faltaba === anteriores.length && anteriores.length) lineas.push(`Es el primer top de ${nombre} en el torneo.`);
		else if (faltaba >= AUSENCIA) lineas.push(`${nombre} vuelve después de ${faltaba} tops afuera.`);
	});
	for (const { nombre, puesto } of tabla) {
		const era = antes.find((a) => a.nombre === nombre)!.puesto;
		if (puesto < era) lineas.push(`${nombre} sube del puesto ${era} al ${puesto} en la tabla.`);
	}
	const lideres = (filas: Array<{ puesto: number; nombre: string }>) => filas.filter((f) => f.puesto === 1).map((f) => f.nombre);
	if (anteriores.length && lideres(antes).join() !== lideres(tabla).join()) lineas.push(`Cambió la punta: antes ${lideres(antes).join(' y ')}, ahora ${lideres(tabla).join(' y ')}.`);
	return lineas;
}

function estadoDelTorneo(db: Db, torneo: Torneo, hoy: Fecha): string {
	const titulo = `Torneo: ${torneo.nombre} ${torneo.anio}`;
	if (torneo.hasta < hoy) return `${titulo}. Ya terminó la cursada; hasta el próximo cuatrimestre solo cambia con los finales.`;
	return `${titulo}. Quedan ${estadisticas(diasDelTorneo(db, torneo, hoy)).total.restantes} días de cursada.`;
}

const seccion = (titulo: string, lineas: string[]) => (lineas.length ? `${titulo}:\n${lineas.join('\n')}` : '');
const juntar = (...partes: string[]) => partes.filter(Boolean).join('\n\n');

/** Para relatar el top de ese día. Null si no hay. */
export function datosDelDia(db: Db, fecha: Fecha, hoy: Fecha): string | null {
	const torneo = torneoActual(db, fecha);
	const tops = torneo ? jugados(db, torneo, fecha) : [];
	const top = tops.at(-1);
	if (!torneo || top?.fecha !== fecha) return null;
	const tabla = tablaDelTorneo(db, torneo);
	return juntar(
		estadoDelTorneo(db, torneo, hoy),
		`Top del ${fechaLegible(fecha)}, del primero al último, con los puntos que suma cada uno:\n${nombres(top).map((n) => `${n} +${puntosEn(top, n)}`).join(', ')}`,
		seccion('Novedades', novedades(top, tops, tabla)),
		seccion('Tabla con este top incluido', tabla.map(lineaDeTabla)),
		seccion('Tendencia', tendencia(tops, tabla))
	);
}

/** Para contestar preguntas. Los finales de cada uno van solo si quien pregunta los puede ver. */
export function datosDelTop(db: Db, hoy: Fecha, { finales }: { finales: boolean }): string {
	const torneo = torneoActual(db, hoy);
	if (!torneo) return 'Todavía no se jugó ningún torneo.';
	const tops = jugados(db, torneo, hoy);
	const tabla = tablaDelTorneo(db, torneo);
	const delAnio = torneosDelAnio(db, torneo.anio, hoy).filter((t) => t.desde <= hoy);
	const { titulos, historica } = campeones(db, hoy);
	return juntar(
		estadoDelTorneo(db, torneo, hoy),
		seccion('Tabla del torneo', tabla.map(lineaDeTabla)),
		seccion('Tendencia', tendencia(tops, tabla)),
		seccion('Últimos tops, el más nuevo primero', tops.slice(-TRAMO).reverse().map((t) => `${fechaLegible(t.fecha)}: ${enLinea(t)}`)),
		delAnio.length > 1 ? `Tabla del año ${torneo.anio}: ${filasAntipala(db, tramoAnual(delAnio)!).map((f) => `${f.puesto} ${f.nombre} ${f.puntos}`).join(', ')}` : '',
		finales ? seccion(`Finales rendidos en ${torneo.anio}`, tablasPala(db, torneo.anio, hoy).Anual.filter((f) => f.rendidos).map((f) => `${f.nombre}: rindió ${f.rendidos} y aprobó ${f.seisSiete + f.ochoNueve + f.diez}`)) : '',
		seccion('Últimos campeones', titulos.filter((t) => t.campeones.length).slice(-6).map((t) => `${t.torneo}: ${t.campeones.join(' y ')}`)),
		`Títulos en la historia: ${historica.filter((h) => h.titulos).map((h) => `${h.nombre} ${h.titulos}`).join(', ') || 'ninguno'}`
	);
}
