import {
	anotarInvitacion, buscarJuntada, cambiarEstadoJuntada, crearJuntada, describirJuntada, ErrorDeNegocio, fechaDe, llegarConFrase, proximasJuntadas,
	recuentoJuntadas, responderJuntada, sumarDias, tieneNombre, type PermisoChat, type QuienPide, type ResumenJuntada, type Usuario,
} from '@top/core';
import { db } from '../db';
import { leerDia, leerHora } from '../dias';
import { WEB } from '../entorno';
import { esGrupo } from '../whatsapp/mensaje';
import type { Comando, Pedido, Respuesta } from './comando';

/** Lo principal de las juntadas desde el chat. Los detalles se cargan en la web. */

function quienEs(pedido: Pedido): QuienPide {
	const { usuario } = pedido.datos;
	if (usuario?.estado !== 'activo' || !tieneNombre(usuario)) {
		throw new ErrorDeNegocio('Para las juntadas necesitás tener usuario. Mandame /register por privado y esperá a que te aprueben.', 403);
	}
	return { usuario, administra: pedido.puede('chat:juntada.administrar') };
}

const verLink = (id: number) => (WEB ? `\n🔗 ${WEB}/juntadas/${id}` : '');

/** La próxima, o la del número que pongan cuando hay varias. */
function laQueViene(quien: QuienPide, numero?: string): ResumenJuntada {
	const proximas = proximasJuntadas(db, quien).filter((j) => j.estado !== 'suspendida');
	const elegida = numero && /^#?\d+$/.test(numero) ? proximas.find((j) => j.id === Number(numero.replace('#', ''))) : proximas[0];
	if (!elegida) throw new ErrorDeNegocio(numero ? `No hay ninguna juntada #${numero.replace('#', '')} por venir.` : 'No hay ninguna juntada a la vista. Armá una con /juntada crear.');
	return elegida;
}

function verProximas(quien: QuienPide): string {
	const proximas = proximasJuntadas(db, quien);
	if (!proximas.length) return '🏜️ No hay ninguna juntada a la vista. Armá una:\n/juntada crear viernes 21:00 Asado en lo de Seba';
	const varias = proximas.length > 1;
	const detalles = proximas.slice(0, 3).map(({ id }) => `${describirJuntada(buscarJuntada(db, quien, id))}${varias ? `\n#️⃣ ${id}` : ''}${verLink(id)}`);
	return `${detalles.join('\n\n')}\n\n¿Vas? ${varias ? '/voy [número] o /novoy [número]' : '/voy o /novoy'}`;
}

function crear(pedido: Pedido, quien: QuienPide): Respuesta {
	pedido.exigir('chat:juntada.crear');
	const [, dia = '', textoHora = ''] = pedido.args;
	const hora = leerHora(textoHora);
	const titulo = pedido.sinPalabras(4);
	if (!hora || !titulo) throw new ErrorDeNegocio('Uso: /juntada crear [día] [hora] [qué es]\nEjemplo: /juntada crear viernes 21:00 Asado en lo de Seba');
	const hoy = fechaDe(new Date());
	let fecha = leerDia(dia, hoy, 'adelante');
	// "viernes" un viernes a la noche, para una hora que ya pasó, es el que viene.
	if (fecha === hoy && !/^(hoy)?$/.test(dia) && !dia.includes('/') && new Date(`${fecha}T${hora}:00`) < new Date()) fecha = sumarDias(fecha, 7);
	if (new Date(`${fecha}T${hora}:00`) < new Date()) throw new ErrorDeNegocio('Esa fecha ya pasó.');
	const id = crearJuntada(db, quien.usuario, { titulo, fecha, hora, lugar: '', detalle: '', paraTodos: true, organizadores: [], invitados: [] });
	const { chat } = pedido.datos;
	const texto =
		`${describirJuntada(buscarJuntada(db, quien, id))}\n\nReaccioná a este mensaje con 👍 si vas o con 👎 si no, o usá /voy y /novoy.` +
		(WEB ? `\n\nEl lugar, los demás organizadores y a quién invitar, en la web:${verLink(id)}` : '');
	// Este mensaje ya es la invitación: las reacciones cuentan y no hace falta avisar otra vez.
	return esGrupo(chat) ? { texto, alMandar: (mensajeId) => anotarInvitacion(db, quien.usuario, id, chat, mensajeId) } : texto;
}

function ranking(): string {
	const anio = new Date().getFullYear();
	const { juntadas, filas } = recuentoJuntadas(db, anio);
	if (!filas.length) return `📉 Todavía no hay juntadas con asistencia en ${anio}.`;
	return [
		`🍻 Juntadas ${anio} (${juntadas}):`,
		...filas.map((f) => `${f.puesto}. ${f.nombre}: ${f.fue}${f.falto ? ` · 👻 ${f.falto}` : ''}${f.organizo ? ` · 👤 ${f.organizo}` : ''}`),
		'',
		'👻 dijo que iba y no fue · 👤 organizó',
	].join('\n');
}

function responder(pedido: Pedido, respuesta: 'va' | 'no'): string {
	const quien = quienEs(pedido);
	const { titulo, id } = laQueViene(quien, pedido.args[0]);
	const { van } = responderJuntada(db, quien, id, respuesta);
	const cuantos = van === 1 ? 'Va 1 persona' : `Van ${van}`;
	return respuesta === 'va' ? `🙋 Anotado: vas a *${titulo}*. ${cuantos}.` : `🙅 Anotado: no vas a *${titulo}*. ${cuantos}.`;
}

/** Las reacciones a la invitación. No se contesta nada: ya se ve el emoji. */
export function anotarReaccion(usuario: Usuario, juntadaId: number, respuesta: 'va' | 'no' | null): void {
	responderJuntada(db, { usuario, administra: false }, juntadaId, respuesta);
}

const RESPONDER: PermisoChat[] = ['chat:juntada.responder'];

export const juntadas: Comando[] = [
	{
		nombre: 'juntada',
		alias: 'j',
		permisos: ['chat:juntada.ver'],
		ayuda:
			'/juntada — la próxima: cuándo, dónde y quiénes van.\n' +
			'/juntada crear [día] [hora] [qué es] — arma una. Ejemplo: /juntada crear viernes 21:00 Asado\n' +
			'/juntada confirmar — avisa que se hace.\n' +
			'/juntada suspender [motivo] — la suspende.\n' +
			'/juntada ranking — a cuántas fue cada uno este año.\n' +
			'Y para contestar: /voy, /novoy y, al llegar, /llegue [frase].',
		ejecutar(pedido: Pedido) {
			const quien = quienEs(pedido);
			const [accion] = pedido.args;
			switch (accion) {
				case undefined:
					return verProximas(quien);
				case 'crear':
					return crear(pedido, quien);
				case 'ranking':
					return ranking();
				case 'confirmar': {
					const { id, titulo } = laQueViene(quien, pedido.args[1]);
					cambiarEstadoJuntada(db, quien, id, 'confirmada');
					return `✅ Se hace *${titulo}*.\n\n${describirJuntada(buscarJuntada(db, quien, id))}`;
				}
				case 'suspender': {
					const numero = /^#?\d+$/.test(pedido.args[1] ?? '') ? pedido.args[1] : undefined;
					const { id, titulo } = laQueViene(quien, numero);
					const motivo = pedido.sinPalabras(numero ? 3 : 2);
					cambiarEstadoJuntada(db, quien, id, 'suspendida', motivo);
					return `🚫 Se suspende *${titulo}*.${motivo ? `\n${motivo}` : ''}`;
				}
				default:
					throw new ErrorDeNegocio(`Uso:\n${this.ayuda}`);
			}
		},
	},
	{ nombre: 'voy', permisos: RESPONDER, ayuda: '/voy [número] — te anota en la próxima juntada, o en la de ese número.', ejecutar: (pedido) => responder(pedido, 'va') },
	{ nombre: 'novoy', permisos: RESPONDER, ayuda: '/novoy [número] — avisa que no vas a la próxima juntada, o a la de ese número.', ejecutar: (pedido) => responder(pedido, 'no') },
	{
		nombre: 'llegue',
		permisos: RESPONDER,
		ayuda: '/llegue [frase] — registra que llegaste, con la frase que se ve en la puerta. También se puede escaneando el QR.',
		ejecutar(pedido: Pedido) {
			const quien = quienEs(pedido);
			const frase = pedido.sinPalabras(1);
			if (!frase) throw new ErrorDeNegocio(`Falta la frase. Pedísela a quien organiza: está en la puerta.\n\n${this.ayuda}`);
			const { carnet, juntada, repetida } = llegarConFrase(db, quien, proximasJuntadas(db, quien), frase);
			if (repetida) return `Ya estabas adentro de *${juntada.titulo}*, llegaste en el puesto ${carnet.numero}.`;
			return `🎟️ *${carnet.nombre}* entró a *${juntada.titulo}*\nLlegó en el puesto ${carnet.numero} · ${carnet.titulo}${carnet.sorpresa ? '\n🎁 Y ni había avisado' : ''}\n\n📜 ${carnet.consigna}`;
		},
	},
];
