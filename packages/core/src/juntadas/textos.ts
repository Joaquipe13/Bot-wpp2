import { fechaLegible } from '../base/fechas';
import type { Juntada } from './juntadas';

/** La parte divertida: la frase de la puerta y el carnet de quien llegó. */

const COSAS = [
	'fernet', 'choripán', 'truco', 'asado', 'mate', 'parcial', 'recursante', 'alfajor', 'vacío', 'carbón', 'colectivo', 'apunte',
	'profesor', 'sánguche', 'hielo', 'vaso', 'parlante', 'tupper', 'sifón', 'bizcochito', 'chimichurri', 'pingüino', 'final', 'ñoqui',
];
const COMO = [
	'sin gas', 'con culpa', 'en cuotas', 'del campo', 'a la parrilla', 'fuera de término', 'con hielo', 'sin correlativas', 'de madrugada',
	'en oferta', 'con doble queso', 'promocionado', 'vencido', 'de contrabando', 'sin señal', 'recién bañado', 'con prórroga', 'al vacío',
	'de dudosa calidad', 'en la nube', 'con acoplado', 'de segunda mano', 'mal estacionado', 'libre de humo',
];

/** Dos bytes cualesquiera eligen una de 576. Es un chiste, no una contraseña. */
export const frase = (bytes: Uint8Array): string => `${COSAS[bytes[0]! % COSAS.length]} ${COMO[bytes[1]! % COMO.length]}`;

const CONSIGNAS = [
	'Brindá con quien haya llegado antes que vos.',
	'Contá la peor nota de tu carrera.',
	'Elegí un tema para el parlante. Uno solo.',
	'Decí quién va a quedar primero en el próximo top.',
	'Prometé un final con fecha, y que alguien lo anote.',
	'Hacete cargo del hielo durante diez minutos.',
	'Imitá a un profesor hasta que lo adivinen.',
	'Contá un chiste. Si nadie se ríe, contá otro.',
	'Preguntale a quien organiza cuánto se debe.',
	'Sacá la foto grupal: ya estás acá.',
	'Decile algo lindo a quien está último en el top.',
	'Explicá qué es un puntero sin usar la palabra "dirección".',
	'Pasá la gorra para la próxima.',
	'Servile algo a la persona que tengas a la derecha.',
	'Jurá por tu libreta que no te vas a ir temprano.',
	'Nombrá tres materias que ya olvidaste.',
];

const MINUTO = 60_000;

/** Según cuánto antes o después de la hora llegó. */
export function tituloDeLlegada(empieza: number, llegoEn: number): string {
	const minutos = Math.round((llegoEn - empieza) / MINUTO);
	if (minutos < -20) return '🪑 Llegó a acomodar las sillas';
	if (minutos <= 10) return '🎩 Puntualidad inglesa';
	if (minutos <= 40) return '🧉 Horario argentino';
	if (minutos <= 90) return '🛵 "Ya estoy saliendo"';
	if (minutos <= 180) return '🍮 Llegó para el postre';
	return '🧹 Llegó para lavar los platos';
}

export interface Carnet {
	nombre: string;
	/** En qué orden llegó. */
	numero: number;
	titulo: string;
	/** Dijo que no iba, o no había contestado. */
	sorpresa: boolean;
	consigna: string;
}

export function carnet(juntada: Juntada, usuarioId: number): Carnet | null {
	const llegados = juntada.invitados.filter((i) => i.llegoEn !== null);
	const numero = llegados.findIndex((i) => i.id === usuarioId) + 1;
	const yo = llegados[numero - 1];
	if (!yo) return null;
	return {
		nombre: yo.nombre,
		numero,
		titulo: yo.metodo === 'organizador' && juntada.pasada ? '📋 Lo anotó quien organiza' : tituloDeLlegada(juntada.empieza, yo.llegoEn!),
		sorpresa: yo.respuesta !== 'va',
		consigna: CONSIGNAS[(juntada.id * 7 + usuarioId * 3) % CONSIGNAS.length]!,
	};
}

/** "viernes 8 de enero, 21:00" */
export const cuandoEs = (juntada: Pick<Juntada, 'fecha' | 'hora'>): string => `${fechaLegible(juntada.fecha)}, ${juntada.hora}`;

const nombres = (lista: Array<{ nombre: string }>) => lista.map((p) => p.nombre).join(', ');

/** Lo que se ve en el chat, tanto al pedirla como en el aviso. */
export function describirJuntada(juntada: Juntada): string {
	const van = juntada.invitados.filter((i) => i.respuesta === 'va');
	const no = juntada.invitados.filter((i) => i.respuesta === 'no');
	return [
		`🍻 *${juntada.titulo}*`,
		...(juntada.estado === 'confirmada' ? ['✅ Confirmada: se hace'] : []),
		...(juntada.estado === 'suspendida' ? [`🚫 Suspendida${juntada.motivo ? `: ${juntada.motivo}` : ''}`] : []),
		`📅 ${cuandoEs(juntada)}`,
		...(juntada.lugar ? [`📍 ${juntada.lugar}`] : []),
		...(juntada.detalle ? [juntada.detalle] : []),
		`👤 Organiza: ${nombres(juntada.organizadores)}`,
		...(van.length ? [`🙋 Van ${van.length}: ${nombres(van)}`] : []),
		...(no.length ? [`🙅 No van: ${nombres(no)}`] : []),
	].join('\n');
}
