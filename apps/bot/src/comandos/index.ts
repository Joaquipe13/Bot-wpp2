import { buscarToperoPorNombre, buscarUsuario, ErrorDeNegocio, usosDe } from '@top/core';
import { db } from '../db';
import { capitalizar } from '../personas';
import type { Comando, Pedido } from './comando';
import { cuentas } from './cuenta';
import { juntadas } from './juntadas';
import { listarMedios, medios } from './medios';
import { moderacion } from './moderacion';
import { tops } from './top';
import { varios } from './varios';

const puedeUsar = (pedido: Pedido, { permisos }: Comando) => permisos.length === 0 || permisos.some((p) => pedido.puede(p));

const ayuda: Comando = {
	nombre: 'help',
	alias: 'h',
	permisos: [],
	ayuda:
		'/help [comando] — muestra cómo usar ese comando.\n/help audio [carpeta] — lista las carpetas o los audios disponibles.\n/help imagen [carpeta] — lo mismo con las imágenes.',
	ejecutar(pedido) {
		const [cual, carpeta] = pedido.args;
		if (!cual) {
			const suyos = COMANDOS.filter((c) => puedeUsar(pedido, c)).map((c) => `/${c.nombre}`);
			return `Comandos disponibles:\n\n${suyos.join(', ')}\n\nPara ver cómo se usa uno: /help [comando]`;
		}
		const comando = buscarComando(cual.replace(/^\//, ''));
		if (!comando) throw noExiste(cual);
		if (comando.nombre === 'audio' || comando.nombre === 'imagen') {
			exigirComando(pedido, comando);
			return listarMedios(comando.nombre, carpeta);
		}
		return comando.ayuda;
	},
};

/** En el orden en que los muestra /help. */
export const COMANDOS: Comando[] = [ayuda, ...cuentas, ...tops, ...juntadas, ...medios, ...varios, ...moderacion];

export const buscarComando = (palabra: string): Comando | undefined => COMANDOS.find((c) => c.nombre === palabra || c.alias === palabra);

const noExiste = (palabra: string) => new ErrorDeNegocio(`El comando '/${palabra}' no existe.\n\nUsá /help para ver los que hay.`, 404);

export function exigirComando(pedido: Pedido, comando: Comando): void {
	if (!puedeUsar(pedido, comando)) throw new ErrorDeNegocio(`No tenés permiso para usar /${comando.nombre}.\n\nUsá /help para ver los que tenés disponibles.`, 403);
}

/** Lo que no es un comando puede ser el nombre de un topero: /choco muestra cuánto usa el bot en ese chat. */
export function verUsos(pedido: Pedido, palabra: string): string {
	const topero = buscarToperoPorNombre(db, palabra);
	if (!topero) throw noExiste(palabra);
	pedido.exigir('chat:estadisticas.usar');
	const nombre = capitalizar(topero.nombre);
	const jid = topero.usuarioId && buscarUsuario(db, { id: topero.usuarioId })?.jid;
	if (!jid) return `📊 ${nombre} todavía no está vinculado a ningún número (usá /set ${nombre} @contacto), así que no hay estadísticas para mostrar.`;
	const { total, masUsado } = usosDe(db, jid, pedido.datos.chat);
	if (!masUsado) return `📊 ${nombre} todavía no usó ningún comando en este grupo.`;
	return (
		`📊 Estadísticas de ${nombre} en este grupo:\nComandos usados: ${total}\n` +
		`Comando más usado: /${masUsado.comando} (${masUsado.veces} ${masUsado.veces === 1 ? 'vez' : 'veces'})`
	);
}
