import {
	buscarMaterias, ErrorDeNegocio, esFecha, FALTA_CAPTURA, fechaDe, fechaLegible, guardarFinal, guardarTop, listarToperos, listarTorneos, MAXIMO_ADJUNTO, necesitaCaptura, resumenDelMes, tablaDelTorneo, torneoActual, ultimosTops,
	buscarToperoPorNombre, type Materia,
} from '@top/core';
import { db } from '../db';
import { leerDia } from '../dias';
import { relato } from '../ia';
import { capitalizar } from '../personas';
import type { Comando, Pedido, Respuesta } from './comando';
import { descargar, fotoDe } from './medios';

/** Cuántos días muestra /topdiario. La historia completa está en el calendario de la web. */
const ULTIMOS_TOPS = 10;

/** `periodo`: "2026-1". Sin nada, el torneo en curso o el último que se jugó. */
function verTop(periodo?: string): string {
	const hoy = fechaDe(new Date());
	let torneo = torneoActual(db, hoy);
	if (periodo) {
		const partes = /^(\d{4})-([12])$/.exec(periodo);
		if (!partes) throw new ErrorDeNegocio('Formato inválido. Usá: /top o /top AAAA-C');
		torneo = listarTorneos(db, hoy).filter((t) => t.anio === Number(partes[1]))[Number(partes[2]) - 1] ?? null;
	}
	if (!torneo) throw new ErrorDeNegocio('Ese cuatrimestre no está cargado en el calendario.');
	const titulo = `Top Antipala ${torneo.nombre} ${torneo.anio}`;
	const filas = tablaDelTorneo(db, torneo);
	if (!filas.length) return `📉 Todavía no hay tops en el ${titulo}.`;
	return [`🔝 ${titulo}:`, ...filas.map((f) => `${f.puesto}. ${capitalizar(f.nombre)} (${f.puntos} pts)`)].join('\n');
}

const nombreDelMes = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const miles = (n: number) => n.toLocaleString('es-AR');
const contar = (n: number, uno: string, varios: string) => `${miles(n)} ${n === 1 ? uno : varios}`;

/** "2026-12", "12/2026" o "anterior". Sin nada, este mes. */
function leerMes(texto: string | undefined, hoy: string): string {
	if (!texto) return hoy.slice(0, 7);
	if (texto === 'anterior' || texto === 'pasado') {
		const [anio, mes] = hoy.split('-').map(Number) as [number, number];
		return mes === 1 ? `${anio - 1}-12` : `${anio}-${String(mes - 1).padStart(2, '0')}`;
	}
	const partes = /^(\d{4})-(\d{1,2})$/.exec(texto) ?? /^(\d{1,2})\/(\d{4})$/.exec(texto);
	if (!partes) throw new ErrorDeNegocio('No entendí el mes. Usá: /resumen, /resumen anterior o /resumen mm/aaaa');
	const [a, b] = partes.slice(1) as [string, string];
	return a.length === 4 ? `${a}-${b.padStart(2, '0')}` : `${b}-${a.padStart(2, '0')}`;
}

/** Lo que pasó en un mes, en un solo mensaje. */
function verResumen(cual?: string): string {
	const hoy = fechaDe(new Date());
	const mes = leerMes(cual, hoy);
	const { tops, top, finales, juntadas, chat } = resumenDelMes(db, mes, hoy);
	const titulo = nombreDelMes.format(new Date(`${mes}-01T00:00:00Z`));
	const partes: string[] = [];
	if (top.length) {
		const filas = top.slice(0, 5).map((f) => `${f.puesto}. ${capitalizar(f.nombre)} (${contar(f.puntos, 'punto', 'puntos')}${f.primero ? `, ${contar(f.primero, 'vez', 'veces')} primero` : ''})`);
		partes.push([`🔝 *Top*: ${contar(tops, 'día', 'días')}`, ...filas].join('\n'));
	}
	if (finales.length) {
		const filas = finales.map((f) => `${capitalizar(f.nombre)}: ${f.aprobados ? `aprobó ${f.aprobados} de ${f.rendidos}` : `rindió ${f.rendidos} y no aprobó`}`);
		partes.push(['🎓 *Finales*', ...filas].join('\n'));
	}
	if (juntadas) partes.push(`🍻 *Juntadas*: ${juntadas}`);
	if (chat) {
		const dia = chat.mejorDia && `El día con más mensajes fue el ${fechaLegible(chat.mejorDia.fecha)}: ${miles(chat.mejorDia.n)}.`;
		const dicho = [chat.palabra && `la palabra, «${chat.palabra}»`, chat.emoji && `el emoji, ${chat.emoji}`].filter(Boolean).join('; ');
		partes.push(
			[
				`💬 *Chat*: ${contar(chat.mensajes, 'mensaje', 'mensajes')}, ${contar(chat.stickers, 'sticker', 'stickers')}, ${contar(chat.fotos, 'foto', 'fotos')} y ${contar(chat.audios, 'audio', 'audios')}`,
				`Los que más hablaron: ${chat.hablan.map((h) => `${capitalizar(h.nombre)} (${miles(h.mensajes)})`).join(', ')}.`,
				...(dicho ? [`Lo más usado: ${dicho}.`] : []),
				...(dia ? [dia] : []),
			].join('\n')
		);
	}
	return partes.length ? [`📅 *Resumen de ${titulo}*`, ...partes].join('\n\n') : `📅 No hay nada guardado de ${titulo}.`;
}

export const esTopDelDia = (textoNormalizado: string): boolean => textoNormalizado.startsWith('top antipala del dia');

/** El mensaje que empieza con "Top antipala del día", con un nombre por línea. */
export function cargarTop(pedido: Pedido): Respuesta {
	pedido.exigir('chat:topdiario.cargar');
	const [primera = '', ...renglones] = pedido.datos.texto.split('\n').map((r) => r.trim());
	const hoy = fechaDe(new Date());
	const fecha = leerDia(primera.replace(/^top\s+antipala\s+del\s+d[ií]a/i, ''), hoy, 'atras');
	const nombres = renglones.map((r) => r.replace(/^\d+[.)-]?\s+/, '').trim()).filter(Boolean);
	if (!nombres.length) throw new ErrorDeNegocio('No ha nadie en el top gil.');

	// "Munné", "munne" y "MUNNE" son la misma persona; "ñ" no es "n".
	const clave = (n: string) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u0302\u0304-\u036f]/g, '');
	const toperos = listarToperos(db);
	const buscados = nombres.map((n) => ({ nombre: n, topero: toperos.find((t) => clave(t.nombre) === clave(n)) }));
	const faltan = buscados.filter((b) => !b.topero).map((b) => b.nombre);
	if (faltan.length) throw new ErrorDeNegocio(`Flasheaste cualquiera con: ${faltan.join(', ')}.\nEscribi bien mogolico.`);

	guardarTop(db, pedido.actor(), { fecha, toperoIds: buscados.map((b) => b.topero!.id) }, hoy);
	return { texto: verTop(), despues: () => relato(fecha) };
}

function buscarMateria(texto: string): Materia {
	const materias = buscarMaterias(db, texto);
	if (materias.length === 1) return materias[0]!;
	if (!materias.length) throw new ErrorDeNegocio(`No encontré la materia "${texto.trim()}". Escribila como en el plan de estudios, o su sigla.`);
	throw new ErrorDeNegocio(`"${texto.trim()}" puede ser más de una materia. Escribila completa:\n${materias.slice(0, 8).map((m) => `• ${m.nombre}`).join('\n')}`);
}

async function capturaDe(pedido: Pedido, toperoId: number): Promise<Buffer | null> {
	const foto = fotoDe(pedido);
	if (!foto) {
		if (!necesitaCaptura(db, pedido.actor(), toperoId)) return null;
		throw new ErrorDeNegocio(`${FALTA_CAPTURA}\n\nMandá la captura con el comando como texto, o respondé a la captura con el comando.`);
	}
	if (foto.viewOnce) throw new ErrorDeNegocio('La captura no puede ser una foto de una sola vez.');
	const captura = await descargar(foto, 'image', MAXIMO_ADJUNTO);
	if (!captura) throw new ErrorDeNegocio('La captura es muy pesada (máximo 5 MB).');
	return captura;
}

async function cargarFinal(pedido: Pedido): Promise<string> {
	const partes = /^\S+\s+(\S+)\s+materia:\s*(.+?)\s+nota:\s*(\d+)\s+fecha:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})$/is.exec(pedido.datos.texto);
	if (!partes) throw new ErrorDeNegocio('Formato inválido. Usá:\n/final <nombre> materia:<texto> nota:<número> fecha:dd/mm/aaaa');
	const [, nombre = '', textoMateria = '', textoNota, d = '', m = '', anio] = partes;
	const fecha = `${anio}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
	if (!esFecha(fecha)) throw new ErrorDeNegocio('Esa fecha no existe. Usá dd/mm/aaaa.');
	const topero = buscarToperoPorNombre(db, nombre);
	if (!topero) throw new ErrorDeNegocio(`No se encontró el topero ${nombre}.`);
	const materia = buscarMateria(textoMateria);
	const nota = Number(textoNota);
	const captura = await capturaDe(pedido, topero.id);
	guardarFinal(db, pedido.actor(), { toperoId: topero.id, materiaId: materia.id, nota, fecha, captura }, fechaDe(new Date()));
	const quien = capitalizar(topero.nombre);
	const saludo = nota < 6 ? `Lo siento ${quien}, la proxima sera, a estudiar 💪.` : `Felicidades ${quien} por aprobar ${materia.nombre} 🥳.`;
	return `${saludo}\n${verTop()}`;
}

export const tops: Comando[] = [
	{
		nombre: 'top',
		permisos: ['chat:top.usar'],
		ayuda: '/top [AAAA-C] — muestra el ranking del Top Antipala.\nSin nada: el período actual. Ejemplo: /top 2026-1',
		ejecutar: ({ args }) => verTop(args[0]),
	},
	{
		nombre: 'topdiario',
		permisos: ['chat:topdiario.ver'],
		ayuda:
			'/topdiario — muestra los últimos 10 tops diarios.\n\nPara cargar uno, sin la barra:\nTop antipala del día [ayer, viernes o dd/mm]\n1 nombre\n2 nombre\n3 nombre',
		ejecutar: () => {
			const tops = ultimosTops(db, ULTIMOS_TOPS);
			if (!tops.length) throw new ErrorDeNegocio('Todavía no hay ningún top cargado.');
			return tops.map((t) => `Top antipala del dia ${t.fecha}:\n${t.puestos.map((p, i) => `${i + 1} ${capitalizar(p.nombre)}`).join('\n')}`).join('\n\n');
		},
	},
	{
		nombre: 'resumen',
		permisos: ['chat:resumen.usar'],
		ayuda: '/resumen [mm/aaaa] — el top, los finales, las juntadas y el chat de un mes.\nSin nada: este mes. También /resumen anterior.',
		ejecutar: ({ args }) => verResumen(args[0]),
	},
	{
		nombre: 'final',
		permisos: ['chat:final.usar'],
		ayuda: '/final [nombre] materia:[texto] nota:[número] fecha:dd/mm/aaaa — carga un final rendido.\nSi es tuyo, mandalo como texto de la captura del Sysacad, o respondiendo a la captura.',
		ejecutar: cargarFinal,
	},
];
