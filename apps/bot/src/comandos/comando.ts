import { ErrorDeNegocio, puedeEnChat, type PermisoChat, type Usuario } from '@top/core';
import type { proto } from '@whiskeysockets/baileys';
import { db } from '../db';
import type { Sticker } from '../sticker';
import type { Citado } from '../whatsapp/mensaje';

/** Todo lo que un comando necesita saber del mensaje. Se arma una vez y el usuario no se vuelve a buscar. */
export class Pedido {
	/** Lo que sigue al comando, en minúsculas y separado por espacios. */
	readonly args: string[];

	constructor(
		readonly datos: {
			/** Id de WhatsApp de quien lo mandó. */
			jid: string;
			telefono: string | null;
			/** El que tiene puesto en WhatsApp. */
			apodo: string | null;
			usuario: Usuario | null;
			chat: string;
			texto: string;
			mencionado: string | null;
			mensaje: proto.IMessage;
			citado: Citado | null;
			/** El mensaje citado lo mandó el bot. */
			citadoDelBot: boolean;
		}
	) {
		this.args = datos.texto.toLowerCase().split(/\s+/).slice(1);
	}

	/** El texto como lo escribieron, sin las primeras palabras (el comando es la primera). */
	sinPalabras(cuantas: number): string {
		return this.datos.texto.replace(new RegExp(`^(\\S+\\s*){${cuantas}}`), '').trim();
	}

	puede(permiso: PermisoChat): boolean {
		return puedeEnChat(db, this.datos.usuario, permiso);
	}

	/** Para lo que no es un comando entero: una parte de /guardar, cargar el top del día… */
	exigir(permiso: PermisoChat): void {
		if (!this.puede(permiso)) throw new ErrorDeNegocio('No tenés permiso para hacer eso.', 403);
	}

	/** Quien lo manda, cuando hace falta tener usuario. */
	actor(): Usuario {
		if (!this.datos.usuario) throw new ErrorDeNegocio('No tenés permiso para hacer eso.', 403);
		return this.datos.usuario;
	}

	contacto(comando: Comando, para: string): string {
		if (!this.datos.mencionado) throw new ErrorDeNegocio(`Mencioná (@) a ${para}.\n\n${comando.ayuda}`);
		return this.datos.mencionado;
	}
}

export type Respuesta =
	| string
	| { audio: Buffer }
	| { imagen: Buffer; mimetype: string }
	| { sticker: Sticker }
	| {
			texto: string;
			/** Con el id que le puso WhatsApp al mensaje, una vez mandado. */
			alMandar?: (mensajeId: string) => void;
			/** Otro mensaje, para lo que tarda: el primero no lo espera. Null: no había nada más. */
			despues?: () => Promise<string | null>;
	  };

export interface Comando {
	nombre: string;
	alias?: string;
	/** Alcanza con tener uno. Sin nada, lo puede usar cualquiera. Quién tiene cada uno se elige en la web. */
	permisos: PermisoChat[];
	/** Para entrar o registrarse: funciona aunque el bot conteste solo a registrados. */
	sinUsuario?: boolean;
	/** Se muestra en /help [comando] y cuando está mal escrito. */
	ayuda: string;
	ejecutar(pedido: Pedido): Respuesta | Promise<Respuesta>;
}
