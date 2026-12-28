import { buscarUsuario, confirmarLogin, crearEnlaceDeRegistro, tieneNombre, type Contacto } from '@top/core';
import DatabaseManager from '../db/database';

/** `privado`: tiene un link personal, no se puede mandar a un grupo. */
export interface RespuestaCuenta {
	texto: string;
	privado: boolean;
}

/**
 * /register y /login hacen lo mismo. Con el código que muestra la web confirman el número;
 * sin código, mandan el link para crear el usuario.
 */
export function cuentaCommand(codigo: string | undefined, quien: Contacto): RespuestaCuenta {
	const db = DatabaseManager.getInstance().getDB();
	if (codigo) {
		if (!/^\d{6}$/.test(codigo)) throw new Error('❌ El código tiene 6 números. Te lo muestra la web.');
		const usuario = confirmarLogin(db, codigo, quien);
		return {
			texto: usuario?.tieneClave
				? `✅ Ya tenés usuario: ${usuario.nombre}. Volvé a la web, que entra sola.`
				: '✅ Número confirmado. Volvé a la web para elegir tu nombre y contraseña.',
			privado: false,
		};
	}

	if (!process.env.WEB_DOMINIO) throw new Error('❌ La web todavía no está disponible.');
	const web = `https://${process.env.WEB_DOMINIO}`;
	const secreto = crearEnlaceDeRegistro(db, quien);
	const usuario = buscarUsuario(db, { jid: quien.jid });
	if (secreto === null) {
		return {
			texto: `Ya tenés usuario: ${usuario?.nombre}. Entrá acá: ${web}/login\n\nSi te olvidaste la contraseña, elegí "Entrar con WhatsApp".`,
			privado: false,
		};
	}
	const pedido =
		usuario && tieneNombre(usuario)
			? `Ya tenés usuario: ${usuario.nombre}. Solo te falta la contraseña, elegila acá:`
			: 'Creá tu usuario acá:';
	return {
		texto: `${pedido}\n${web}/registro#${secreto}\n\nEl link es solo para vos, no lo compartas. Vence en 20 minutos.`,
		privado: true,
	};
}
