import { asignarTopero, buscarToperoPorNombre, buscarUsuario, crearTopero, ErrorDeNegocio, esOwner, estaBaneado, modificarUsuario, rolBase, type Usuario } from '@top/core';
import { db } from '../db';
import { capitalizar, nombreDe, usuarioOCrear } from '../personas';
import type { Comando, Pedido } from './comando';

const esAdmin = (usuario: Usuario) => usuario.roles.some((r) => r.clave === 'admin');

function darAdmin(actor: Usuario, jid: string): string {
	const objetivo = usuarioOCrear(jid);
	const nombre = nombreDe(objetivo);
	if (esOwner(objetivo)) throw new ErrorDeNegocio('Ese contacto ya es owner.');
	if (estaBaneado(objetivo)) throw new ErrorDeNegocio(`${nombre} está baneado. Desbaneálo primero con /unban.`);
	if (esAdmin(objetivo)) throw new ErrorDeNegocio(`${nombre} ya es admin.`);
	modificarUsuario(db, actor, objetivo.id, { roles: [...objetivo.roles.map((r) => r.id), rolBase(db, 'admin').id], estado: 'activo' });
	return `✅ ${nombre} ahora es admin.`;
}

function quitarAdmin(actor: Usuario, jid: string): string {
	const objetivo = buscarUsuario(db, { jid });
	if (!objetivo || !esAdmin(objetivo)) throw new ErrorDeNegocio('Ese contacto no es admin.');
	const otros = objetivo.roles.filter((r) => r.clave !== 'admin').map((r) => r.id);
	modificarUsuario(db, actor, objetivo.id, { roles: otros.length ? otros : [rolBase(db, 'miembro').id] });
	return `✅ ${nombreDe(objetivo)} ya no es admin.`;
}

function banear(actor: Usuario, jid: string): string {
	const objetivo = usuarioOCrear(jid);
	const nombre = nombreDe(objetivo);
	if (estaBaneado(objetivo)) throw new ErrorDeNegocio(`${nombre} ya está baneado.`);
	const { roles } = modificarUsuario(db, actor, objetivo.id, { baneado: true });
	const perdidos = objetivo.roles.filter((r) => !roles.some((q) => q.id === r.id)).map((r) => r.nombre.toLowerCase());
	return `🚫 ${nombre} fue baneado.${perdidos.length ? ` Ya no es ${perdidos.join(' ni ')}.` : ''}`;
}

function desbanear(actor: Usuario, jid: string): string {
	const objetivo = buscarUsuario(db, { jid });
	if (!objetivo || !estaBaneado(objetivo)) throw new ErrorDeNegocio('Ese contacto no está baneado.');
	modificarUsuario(db, actor, objetivo.id, { baneado: false });
	return `✅ ${nombreDe(objetivo)} fue desbaneado.`;
}

/** Si falla algo, no queda creado ni el contacto. */
const vincular = db.transaction((nombre: string, jid: string): string => {
	const topero = buscarToperoPorNombre(db, nombre);
	if (!topero) throw new ErrorDeNegocio(`No existe el topero "${nombre}".`);
	const usuario = usuarioOCrear(jid, true);
	if (usuario.topero && usuario.topero.id !== topero.id) throw new ErrorDeNegocio(`Ese contacto ya está vinculado a "${usuario.topero.nombre}".`);
	asignarTopero(db, usuario.id, topero.id);
	return `✅ ${topero.nombre} vinculado correctamente.`;
});

/** Para /crear topero. */
export const nuevoTopero = db.transaction((nombre: string | undefined, jid: string | null): string => {
	if (!nombre || nombre.startsWith('@')) throw new ErrorDeNegocio('Uso: /crear topero [nombre] o /crear topero [nombre] @contacto');
	const usuario = jid ? usuarioOCrear(jid, true) : null;
	if (usuario?.topero) throw new ErrorDeNegocio(`Ese contacto ya está vinculado a "${usuario.topero.nombre}".`);
	const topero = crearTopero(db, capitalizar(nombre));
	if (!usuario) return `✅ Topero "${topero.nombre}" creado.`;
	asignarTopero(db, usuario.id, topero.id);
	return `✅ Topero "${topero.nombre}" creado y vinculado al contacto.`;
});

export const moderacion: Comando[] = [
	{
		nombre: 'ban',
		permisos: ['chat:ban.usar'],
		ayuda: '/ban @contacto — banea a un contacto; no puede usar el bot hasta que lo desbaneen.',
		ejecutar(pedido: Pedido) {
			return banear(pedido.actor(), pedido.contacto(this, 'quién querés banear'));
		},
	},
	{
		nombre: 'unban',
		permisos: ['chat:unban.usar'],
		ayuda: '/unban @contacto — desbanea a un contacto.',
		ejecutar(pedido: Pedido) {
			return desbanear(pedido.actor(), pedido.contacto(this, 'quién querés desbanear'));
		},
	},
	{
		nombre: 'admin',
		permisos: ['chat:admin.usar'],
		ayuda: '/admin @contacto — le suma el rol de admin a un contacto.\n/admin remove @contacto — le quita el rol de admin.',
		ejecutar(pedido: Pedido) {
			const jid = pedido.contacto(this, 'un contacto');
			return pedido.args[0] === 'remove' ? quitarAdmin(pedido.actor(), jid) : darAdmin(pedido.actor(), jid);
		},
	},
	{
		nombre: 'set',
		permisos: ['chat:set.usar'],
		ayuda: '/set [nombre_topero] @contacto — vincula un número de teléfono a un topero que ya existe.',
		ejecutar(pedido: Pedido) {
			const jid = pedido.contacto(this, 'un contacto');
			const [nombre] = pedido.args;
			if (!nombre) throw new ErrorDeNegocio(`Uso:\n${this.ayuda}`);
			return vincular(nombre, jid);
		},
	},
];
