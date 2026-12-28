import { permisoParaResponder, registrarWhatsapp, type Db } from '@top/core';
import type { AnyMessageContent, MiscMessageGenerationOptions, WASocket } from '@whiskeysockets/baileys';

type Socket = Pick<WASocket, 'sendMessage'>;

/** Con más que esto esperando, contestar llegaría tarde. */
const COLA_MAXIMA = 15;

interface Opciones {
	dormir?: (ms: number) => Promise<void>;
}

/**
 * Lo único que manda mensajes. Salen de a uno, separados, y dentro de los límites que evitan un
 * baneo (ver whatsapp/riesgo en packages/core). El bot nunca le escribe por privado a quien no le
 * escribió antes: solo contesta, o avisa en el grupo.
 */
export class Emisor {
	private socket: Socket | null = null;
	private cola: Promise<unknown> = Promise.resolve();
	private esperando = 0;
	private ultimo = 0;
	private readonly dormir: (ms: number) => Promise<void>;

	constructor(
		private readonly db: Db,
		{ dormir = (ms) => new Promise((r) => setTimeout(r, ms)) }: Opciones = {}
	) {
		this.dormir = dormir;
	}

	/** Con cada conexión hay un socket nuevo. null: desconectado. */
	conectar(socket: Socket | null): void {
		this.socket = socket;
	}

	/** Devuelve el id del mensaje, o null si no salió. */
	mandar(tipo: 'respuesta' | 'aviso', chat: string, contenido: AnyMessageContent, opciones?: MiscMessageGenerationOptions): Promise<string | null> {
		if (this.esperando >= COLA_MAXIMA) return Promise.resolve(this.descartar(chat, 'Demasiados mensajes en espera'));
		this.esperando++;
		const turno = this.cola.then(async () => {
			try {
				return await this.enTurno(tipo, chat, contenido, opciones);
			} finally {
				this.esperando--;
			}
		});
		// Que uno falle no frena a los que siguen.
		this.cola = turno.catch(() => {});
		return turno;
	}

	private async enTurno(tipo: 'respuesta' | 'aviso', chat: string, contenido: AnyMessageContent, opciones?: MiscMessageGenerationOptions): Promise<string | null> {
		const permiso = permisoParaResponder(this.db);
		if (!permiso.ok) return this.descartar(chat, permiso.motivo);
		const falta = this.ultimo + permiso.esperaMs - Date.now();
		if (falta > 0) await this.dormir(falta);
		if (!this.socket) return this.descartar(chat, 'Sin conexión');
		this.ultimo = Date.now();
		// Se cuenta antes: si falla a mitad de camino, igual pudo haber salido.
		registrarWhatsapp(this.db, tipo, { chat });
		const enviado = await this.socket.sendMessage(chat, contenido, opciones);
		return enviado?.key.id ?? null;
	}

	private descartar(chat: string, motivo: string): null {
		console.warn(`🤐 No se mandó un mensaje: ${motivo}`);
		registrarWhatsapp(this.db, 'descartado', { chat, detalle: motivo });
		return null;
	}
}
