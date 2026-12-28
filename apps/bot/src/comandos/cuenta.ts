import { buscarUsuario, confirmarLogin, crearEnlaceDeRegistro, ErrorDeNegocio, leerConfig, tieneNombre } from '@top/core';
import { db } from '../db';
import { WEB } from '../entorno';
import { esGrupo } from '../whatsapp/mensaje';
import type { Comando, Pedido } from './comando';

/**
 * /register y /login hacen lo mismo. Con el código que muestra la web confirman el número; sin
 * código, dan el link para crear el usuario. Como el link es personal, desde un grupo hay que
 * pedirlo por privado: el bot no le escribe primero a nadie, para no arriesgar el número.
 */
function cuenta({ args, datos }: Pedido): string {
	const quien = { jid: datos.jid, telefono: datos.telefono, nombre: datos.apodo };
	const [codigo] = args;
	if (codigo) {
		if (!/^\d{6}$/.test(codigo)) throw new ErrorDeNegocio('El código tiene 6 números. Te lo muestra la web.');
		const usuario = confirmarLogin(db, codigo, quien);
		return usuario?.tieneClave
			? `✅ Ya tenés usuario: ${usuario.nombre}. Volvé a la web, que entra sola.`
			: '✅ Número confirmado. Volvé a la web para elegir tu nombre y contraseña.';
	}

	if (!WEB) throw new ErrorDeNegocio('La web todavía no está disponible.');
	const usuario = buscarUsuario(db, { jid: datos.jid });
	if (usuario?.tieneClave) return `Ya tenés usuario: ${usuario.nombre}. Entrá acá: ${WEB}/login\n\nSi te olvidaste la contraseña, elegí "Entrar con WhatsApp".`;
	if (esGrupo(datos.chat)) {
		const { telefonoBot } = leerConfig(db);
		return telefonoBot
			? `📩 El link es personal, pedímelo por privado: https://wa.me/${telefonoBot}?text=/register`
			: '📩 El link es personal: escribime /register por privado.';
	}
	const secreto = crearEnlaceDeRegistro(db, quien);
	const pedido = usuario && tieneNombre(usuario) ? `Ya tenés usuario: ${usuario.nombre}. Solo te falta la contraseña, elegila acá:` : 'Creá tu usuario acá:';
	return `${pedido}\n${WEB}/registro#${secreto}\n\nEl link es solo para vos, no lo compartas. Vence en 20 minutos.`;
}

export const cuentas: Comando[] = [
	{
		nombre: 'login',
		permisos: [],
		sinUsuario: true,
		ayuda: '/login [código] — entra a la web con el código que te muestra, sin contraseña.',
		ejecutar: cuenta,
	},
	{
		nombre: 'register',
		permisos: [],
		sinUsuario: true,
		ayuda: '/register — por privado, te da el link para crear tu usuario en la web.\n/register [código] — confirma tu número con el código que muestra la web.',
		ejecutar: cuenta,
	},
];
