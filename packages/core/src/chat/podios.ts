import { leerConfig, leerModulos } from '../base/config';
import { preparar, type Db } from '../base/db';
import { fechaDe, type Fecha } from '../base/fechas';
import { motivoSinTop } from '../facultad/calendario';
import { clasesDelDia } from '../facultad/horarios';
import { actividadPorPersona, CUENTAS, genteDelChat, HORAS, MENSAJES, vinculosDelChat, type Actividad, type Rango, type Vinculo } from './estadisticas';
import { huecosDelChat, type Hueco } from './exportado';
import { CLASES_TERMINO, PUTEADAS, type ClaseTermino, type Rasgo } from './texto';

/** Quién más hace cada cosa. Cada podio trae a todos los que tienen algo, de mayor a menor. */

export interface Podio {
	titulo: string;
	ayuda?: string;
	filas: Array<{ nombre: string; detalle: string }>;
}
export interface GrupoDePodios {
	titulo: string;
	podios: Podio[];
}

type Conteo = Map<number, number>;

/** Sin nadie escribiendo por este rato, se da por terminada la charla. */
const HORAS_DE_SILENCIO = 3;
/** Para sacar un promedio o un porcentaje sin que gane alguien que escribió dos veces. */
const TEXTOS_MINIMOS = 10;

const numero = (n: number) => n.toLocaleString('es-AR');
const cuenta = (uno: string, varios: string) => (n: number) => `${numero(n)} ${n === 1 ? uno : varios}`;
const mensajes = cuenta('mensaje', 'mensajes');
const veces = cuenta('vez', 'veces');
const dias = cuenta('día', 'días');

/** 75 → "1 min 15 s" */
export function duracion(segundos: number): string {
	const [h, m, s] = [Math.floor(segundos / 3600), Math.floor((segundos % 3600) / 60), Math.round(segundos % 60)];
	if (h) return m ? `${h} h ${m} min` : `${h} h`;
	if (m) return s ? `${m} min ${s} s` : `${m} min`;
	return `${s} s`;
}

/** Cuánto usó cada uno los términos de esa clase, o solo esos. */
function usos(db: Db, rango: Rango, clase: ClaseTermino, cuales?: readonly string[]): Conteo {
	const solo = cuales ? 'AND termino_id IN (SELECT id FROM chat_terminos WHERE clase = @clase AND valor IN (SELECT value FROM json_each(@cuales)))' : '';
	return leerConteo(db, rango, `SELECT usuario_id, SUM(n) FROM ${CUENTAS} WHERE clase = @clase AND ${EN_ESOS_MESES} ${solo} GROUP BY 1`, {
		clase: CLASES_TERMINO[clase],
		...(cuales && { cuales: JSON.stringify(cuales) }),
	});
}

const leerConteo = (db: Db, rango: Rango, sql: string, datos: Record<string, string | number> = {}): Conteo => new Map(preparar(db, sql).raw().all({ ...rango, ...datos }) as Array<[number, number]>);
const EN_ESOS_MESES = 'mes BETWEEN substr(@desde, 1, 7) AND substr(@hasta, 1, 7)';
const conRasgo = (db: Db, rango: Rango, rasgo: Rasgo): Conteo => usos(db, rango, 'rasgo', [rasgo]);

/** Más que cualquier momento en segundos: deja poner quién y cuándo en un solo número. */
const LUGAR = 100_000_000_000;

/** Lo que sale de leer los mensajes en orden. Son cientos de miles: de cada uno se trae un solo número. */
function ritmo(db: Db, rango: Rango) {
	const [mata, revive, monologo] = [new Map(), new Map(), new Map()] as [Conteo, Conteo, Conteo];
	const sumar = (conteo: Conteo, id: number) => conteo.set(id, (conteo.get(id) ?? 0) + 1);
	let [anterior, ultimo, seguidos] = [0, 0, 0];
	for (const fila of preparar(db, `SELECT usuario_id * ${LUGAR} + momento FROM ${MENSAJES} WHERE fecha BETWEEN @desde AND @hasta ORDER BY fecha, momento`).pluck().all(rango) as number[]) {
		const momento = fila % LUGAR;
		const id = (fila - momento) / LUGAR;
		if (anterior && momento - ultimo >= HORAS_DE_SILENCIO * 3600) {
			sumar(mata, anterior);
			sumar(revive, id);
		}
		seguidos = anterior === id ? seguidos + 1 : 1;
		if (seguidos > (monologo.get(id) ?? 0)) monologo.set(id, seguidos);
		[anterior, ultimo] = [id, momento];
	}
	// Lo de la madrugada es del día anterior.
	const abre = leerConteo(
		db,
		rango,
		`SELECT quien, COUNT(*) FROM (
			SELECT (SELECT usuario_id FROM ${MENSAJES} WHERE fecha = d.fecha AND hora >= 5 ORDER BY momento LIMIT 1) AS quien FROM (SELECT DISTINCT fecha FROM chat_horas WHERE fecha BETWEEN @desde AND @hasta) d
		) WHERE quien IS NOT NULL GROUP BY 1`
	);
	const suyos = new Map<number, Fecha[]>();
	for (const [id, fecha] of preparar(db, `SELECT DISTINCT usuario_id, fecha FROM ${HORAS} WHERE fecha BETWEEN @desde AND @hasta ORDER BY fecha`).raw().all(rango) as Array<[number, Fecha]>) {
		if (!suyos.has(id)) suyos.set(id, []);
		suyos.get(id)!.push(fecha);
	}
	return { mata, revive, abre, monologo, suyos };
}

const DIA_MS = 86_400_000;
const entre = (a: Fecha, b: Fecha) => Math.round((Date.parse(b) - Date.parse(a)) / DIA_MS);

/** La mayor cantidad de días seguidos escribiendo, y sin escribir hasta que volvió o hasta hoy. Los días que faltan no cuentan. */
function rachas(suyos: Map<number, Fecha[]>, hasta: Fecha, huecos: Hueco[]): { seguidos: Conteo; ausente: Conteo } {
	const faltan = (a: Fecha, b: Fecha) => huecos.reduce((n, h) => n + (h.desde > a && h.hasta <= b ? entre(h.desde, h.hasta) + 1 : 0), 0);
	const [seguidos, ausente] = [new Map(), new Map()] as [Conteo, Conteo];
	for (const [id, fechas] of suyos) {
		let [racha, mejor, hueco] = [1, 1, Math.max(0, entre(fechas.at(-1)!, hasta) - faltan(fechas.at(-1)!, hasta))];
		for (let i = 1; i < fechas.length; i++) {
			const salto = entre(fechas[i - 1]!, fechas[i]!);
			racha = salto === 1 ? racha + 1 : 1;
			mejor = Math.max(mejor, racha);
			if (salto - 1 > hueco) hueco = Math.max(hueco, salto - 1 - faltan(fechas[i - 1]!, fechas[i]!));
		}
		seguidos.set(id, mejor);
		ausente.set(id, hueco);
	}
	return { seguidos, ausente };
}

/** Los mensajes que cada uno mandó mientras tenía clase, según su horario y el calendario. */
function enClase(db: Db, rango: Rango): Conteo {
	const modulos = leerModulos(leerConfig(db).modulos);
	const dias = preparar(
		db,
		`SELECT DISTINCT h.fecha, h.usuario_id, t.id FROM ${HORAS} h JOIN toperos t ON t.usuario_id = h.usuario_id
		WHERE h.fecha BETWEEN @desde AND @hasta AND t.id IN (SELECT topero_id FROM horarios)`
	).raw().all(rango) as Array<[fecha: Fecha, usuario: number, topero: number]>;
	const seCursa = new Map<Fecha, boolean>();
	const segundos = (fecha: Fecha, hora: string) => new Date(`${fecha}T${hora}:00`).getTime() / 1000;
	const tramos = dias.flatMap(([fecha, usuario, topero]) => {
		if (!seCursa.has(fecha)) seCursa.set(fecha, motivoSinTop(db, fecha) === null);
		if (!seCursa.get(fecha)) return [];
		return clasesDelDia(db, topero, fecha).map((c) => {
			const primero = modulos.findIndex((x) => x.inicio === c.inicio);
			const fin = modulos[primero + c.modulos - 1]?.fin ?? c.inicio;
			// La última termina después de medianoche.
			return { usuario, fecha, desde: segundos(fecha, c.inicio), hasta: segundos(fecha, fin < c.inicio ? '24:00' : fin) };
		});
	});
	// Busca en cada clase por el índice, y no recorre todo lo que escribió cada uno.
	return leerConteo(
		db,
		rango,
		`SELECT m.usuario_id, COUNT(*) FROM json_each(@tramos) t CROSS JOIN ${MENSAJES} m
		ON m.fecha = t.value ->> 'fecha' AND m.momento >= t.value ->> 'desde' AND m.momento < t.value ->> 'hasta' AND m.usuario_id = t.value ->> 'usuario' GROUP BY 1`,
		{ tramos: JSON.stringify(tramos) }
	);
}

export function podiosDelChat(db: Db, rango: Rango, ahora = new Date()): GrupoDePodios[] {
	const gente = genteDelChat(db);
	const actividad = new Map(actividadPorPersona(db, rango).map((a) => [a.usuarioId, a]));
	const hoy = fechaDe(ahora);
	const { mata, revive, abre, monologo, suyos } = ritmo(db, rango);
	const { seguidos, ausente } = rachas(suyos, rango.hasta < hoy ? rango.hasta : hoy, huecosDelChat(db));
	const { respuestas, reacciones, menciones } = vinculosDelChat(db, rango);

	const podio = (titulo: string, conteo: Conteo, detalle: (n: number, id: number) => string, ayuda?: string): Podio => ({
		titulo,
		ayuda,
		filas: [...conteo].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || gente.get(a[0])!.localeCompare(gente.get(b[0])!)).map(([id, n]) => ({ nombre: gente.get(id)!, detalle: detalle(n, id) })),
	});
	const de = (sacar: (a: Actividad) => number): Conteo => new Map([...actividad].map(([id, a]) => [id, sacar(a)]));
	const agrupar = (lista: Vinculo[], lado: 'de' | 'a', cuales = (v: Vinculo) => v.de !== v.a): Conteo => {
		const conteo: Conteo = new Map();
		for (const v of lista) if (cuales(v)) conteo.set(v[lado], (conteo.get(v[lado]) ?? 0) + v.n);
		return conteo;
	};
	const parte = (n: number, id: number) => `${mensajes(n)} (${Math.round((n / (actividad.get(id)?.mensajes || n)) * 100)}%)`;
	const recibidas = agrupar(reacciones, 'a');
	const cada100 = new Map([...recibidas].filter(([id]) => (actividad.get(id)?.mensajes ?? 0) >= TEXTOS_MINIMOS).map(([id, n]) => [id, Math.round((n / actividad.get(id)!.mensajes) * 100)]));
	const callados = [...gente].map(([id, nombre]) => ({ id, nombre, n: actividad.get(id)?.mensajes ?? 0 })).sort((a, b) => a.n - b.n || a.nombre.localeCompare(b.nombre));
	const repetidos = leerConteo(
		db,
		rango,
		`SELECT usuario_id, SUM(n - 1) FROM (
			SELECT usuario_id, COUNT(*) AS n FROM ${MENSAJES} WHERE archivo_id IS NOT NULL AND fecha BETWEEN @desde AND @hasta GROUP BY usuario_id, archivo_id
		) GROUP BY 1`
	);

	const grupos: GrupoDePodios[] = [
		{
			titulo: 'Cuánto hablan',
			podios: [
				podio('El que más habla', de((a) => a.mensajes), mensajes),
				{ titulo: 'El más callado', filas: callados.map(({ nombre, n }) => ({ nombre, detalle: mensajes(n) })) },
				podio('El de los testamentos', de((a) => (a.textos >= TEXTOS_MINIMOS ? a.palabras / a.textos : 0)), (n) => `${n.toLocaleString('es-AR', { maximumFractionDigits: 1 })} palabras`, 'Promedio por mensaje'),
				podio('El mensaje más largo', de((a) => a.masLargo), cuenta('palabra', 'palabras')),
				podio('El monólogo más largo', monologo, mensajes, 'Seguidos, sin que conteste otro topero'),
				podio('El de más vocabulario', leerConteo(db, rango, `SELECT usuario_id, COUNT(DISTINCT termino_id) FROM ${CUENTAS} WHERE clase = ${CLASES_TERMINO.palabra} AND ${EN_ESOS_MESES} GROUP BY 1`), cuenta('palabra distinta', 'palabras distintas')),
				podio('Más días seguidos escribiendo', seguidos, dias),
				podio('El fantasma', ausente, dias, 'Seguidos sin escribir nada'),
			],
		},
		{
			titulo: 'Cómo hablan',
			podios: [
				podio('El que más se ríe', conRasgo(db, rango, 'risa'), parte),
				podio('El más puteador', usos(db, rango, 'palabra', PUTEADAS), cuenta('puteada', 'puteadas')),
				podio('El más preguntón', conRasgo(db, rango, 'pregunta'), parte),
				podio('El que grita', conRasgo(db, rango, 'grito'), mensajes, 'Todo en mayúsculas'),
				podio('El de los emojis', usos(db, rango, 'emoji'), cuenta('emoji', 'emojis')),
				podio('El que más links pasa', usos(db, rango, 'link'), cuenta('link', 'links')),
				podio('El que más edita', de((a) => a.editados), mensajes),
				podio('El que más borra', de((a) => a.borrados), mensajes),
				podio('El que más le habla al bot', conRasgo(db, rango, 'comando'), mensajes),
			],
		},
		{
			titulo: 'Fotos, stickers y audios',
			podios: [
				podio('Stickers', de((a) => a.stickers), cuenta('sticker', 'stickers')),
				podio('Fotos', de((a) => a.fotos), cuenta('foto', 'fotos')),
				podio('Videos y GIF', de((a) => a.videos), cuenta('video', 'videos')),
				podio('Audios', de((a) => a.audios), cuenta('audio', 'audios')),
				podio('El podcast', de((a) => a.segundos), duracion, 'Todos sus audios sumados'),
				podio('El audio más largo', de((a) => a.audioMasLargo), duracion),
				podio('El que más reenvía', de((a) => a.reenviados), mensajes),
				podio('El que se repite', repetidos, veces, 'Mandó un sticker, una foto o un audio que ya había mandado'),
			],
		},
		{
			titulo: 'A qué hora',
			podios: [
				podio('El madrugador', de((a) => a.temprano), mensajes, 'De 5 a 9'),
				podio('El que abre el día', abre, dias, 'El primero en escribir después de las 5'),
				podio('El nocturno', de((a) => a.madrugada), mensajes, 'De 0 a 5'),
				podio('El que escribe en clase', enClase(db, rango), mensajes, 'Mientras estaba cursando, según su horario'),
				podio('El que mata la charla', mata, veces, `Nadie escribió nada por ${HORAS_DE_SILENCIO} horas después de su mensaje`),
				podio('El que la revive', revive, veces, `El primero en escribir después de ${HORAS_DE_SILENCIO} horas de silencio`),
			],
		},
		{
			titulo: 'Entre nosotros',
			podios: [
				podio('Al que más le reaccionan', recibidas, cuenta('reacción', 'reacciones')),
				podio('El que mejor rinde', cada100, (n) => `${numero(n)} cada 100 mensajes`, 'Reacciones que recibe según cuánto escribe'),
				podio('El que más reacciona', agrupar(reacciones, 'de'), cuenta('reacción', 'reacciones')),
				podio('Al que más le contestan', agrupar(respuestas, 'a'), cuenta('respuesta', 'respuestas'), 'Citando su mensaje'),
				podio('El que más contesta', agrupar(respuestas, 'de'), cuenta('respuesta', 'respuestas'), 'Citando el mensaje de otro'),
				podio('El que se contesta solo', agrupar(respuestas, 'de', (v) => v.de === v.a), veces, 'Citó un mensaje suyo'),
				podio('El más mencionado', agrupar(menciones, 'a'), cuenta('mención', 'menciones')),
				podio('El que más menciona', agrupar(menciones, 'de'), cuenta('mención', 'menciones')),
			],
		},
	];
	return grupos.map((g) => ({ ...g, podios: g.podios.filter((p) => p.filas.length) })).filter((g) => g.podios.length);
}
