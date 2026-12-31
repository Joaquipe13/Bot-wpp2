import { anotarEstado, completarTelefonoBot, guardarGrupos, leerEstado, registrarWhatsapp, type EstadoWhatsapp } from '@top/core';
import makeWASocket, {
	fetchLatestBaileysVersion,
	makeCacheableSignalKeyStore,
	NewChatMessageCappingStatusType,
	WAMessageStatus,
	type GroupMetadata,
	type NewChatMessageCapInfo,
	type ReachoutTimelockState,
	type WAMessage,
	type WAMessageUpdate,
	type WASocket,
	type WAVersion,
} from '@whiskeysockets/baileys';
import fs from 'fs/promises';
import path from 'path';
import P from 'pino';
import QRCode from 'qrcode';
import qrTerminal from 'qrcode-terminal';
import { db } from '../db';
import { DATOS } from '../entorno';
import { quienEs, soloId } from './mensaje';
import { decidir, MOTIVOS } from './reconexion';
import { abrirSesion } from './sesion';

const RUTA_QR = path.join(DATOS, 'qr.png');
/** Si la conexión duró esto, los cortes anteriores ya no cuentan. */
const ESTABLE_MS = 60_000;
const silencio = P({ level: 'silent' });

export interface Manejadores {
	/** Con el socket ya listo para mandar, o null cuando se cortó. */
	conexion(sock: WASocket | null): void;
	mensaje(sock: WASocket, mensaje: WAMessage): void;
	reaccion(mensajeId: string, autor: ReturnType<typeof quienEs>, emoji: string | null): void;
	/** Cada mensaje de otro, también los que llegaron con el bot apagado. */
	llego(mensaje: WAMessage): void;
	/** Alguien editó o borró uno. */
	cambio(cambio: WAMessageUpdate): void;
}

export class Conexion {
	private sock: WASocket | null = null;
	private version: WAVersion | null = null;
	private intentos = 0;
	private abiertaDesde = 0;
	private terminada = false;
	/** Sin esto, Baileys le pregunta a WhatsApp quiénes están en el grupo antes de cada mensaje. */
	private readonly grupos = new Map<string, GroupMetadata>();

	constructor(private readonly manejadores: Manejadores) {}

	async abrir(): Promise<void> {
		if (this.terminada) return;
		const sesion = abrirSesion(db);
		this.version ??= (await fetchLatestBaileysVersion()).version;
		const sock = makeWASocket({
			version: this.version,
			auth: { creds: sesion.auth.creds, keys: makeCacheableSignalKeyStore(sesion.auth.keys, silencio) },
			logger: silencio,
			browser: ['Bot-wpp', 'Chrome', '1.0.0'],
			// El bot no necesita figurar en línea todo el día ni bajar el historial.
			markOnlineOnConnect: false,
			syncFullHistory: false,
			cachedGroupMetadata: async (jid) => this.grupos.get(jid),
		});
		this.sock = sock;

		sock.ev.on('creds.update', sesion.guardar);
		sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr, reachoutTimeLock }) => {
			if (reachoutTimeLock) anotarRestriccion(reachoutTimeLock);
			if (qr) await mostrarQr(qr);
			if (connection === 'open') await this.alAbrir(sock);
			if (connection === 'close') this.alCerrar((lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode, sesion);
		});
		sock.ev.on('message-capping.update', anotarCupo);
		sock.ev.on('messages.upsert', ({ messages, type }) => {
			for (const m of messages) {
				if (!m.message || m.key.fromMe) continue;
				this.manejadores.llego(m);
				// Los que llegaron mientras estaba apagado no se contestan: serían muchos juntos y tarde.
				if (type === 'notify') this.manejadores.mensaje(sock, m);
			}
		});
		sock.ev.on('messages.reaction', (reacciones) => {
			for (const { key, reaction } of reacciones) {
				if (key.id && !reaction.key?.fromMe) {
					this.manejadores.reaccion(key.id, quienEs(reaction.key?.participant || reaction.key?.remoteJid), reaction.text || null);
				}
			}
		});
		sock.ev.on('messages.update', (cambios) => {
			for (const { key, update } of cambios) {
				this.manejadores.cambio({ key, update });
				if (!key.fromMe || update.status !== WAMessageStatus.ERROR) continue;
				const codigo = update.messageStubParameters?.[0] ?? null;
				console.warn(`⚠️ WhatsApp rechazó un mensaje (código: ${codigo})`);
				registrarWhatsapp(db, 'rechazado', { chat: key.remoteJid, detalle: codigo });
			}
		});
		const releer = (jid?: string) => {
			if (!jid) return;
			this.grupos.delete(jid);
			// Si falla, es que ya no está en ese grupo.
			void sock.groupMetadata(jid).then((g) => this.grupos.set(jid, g)).catch(() => {}).then(() => this.anotarGrupos());
		};
		sock.ev.on('groups.upsert', (grupos) => {
			for (const g of grupos) this.grupos.set(g.id, g);
			this.anotarGrupos();
		});
		sock.ev.on('groups.update', (grupos) => grupos.forEach((g) => releer(g.id)));
		sock.ev.on('group-participants.update', ({ id }) => releer(id));
	}

	/** Al apagar el bot, para que WhatsApp no lo cuente como un corte. */
	cerrar(): void {
		this.terminada = true;
		this.sock?.end(undefined);
	}

	private async alAbrir(sock: WASocket): Promise<void> {
		console.log('🔐 Autenticado con éxito. Bot listo.');
		this.abiertaDesde = Date.now();
		anotarConexion('conectada');
		this.manejadores.conexion(sock);
		await fs.unlink(RUTA_QR).catch(() => {});
		completarTelefonoBot(db, soloId(sock.user?.id));
		try {
			this.grupos.clear();
			for (const [jid, grupo] of Object.entries(await sock.groupFetchAllParticipating())) this.grupos.set(jid, grupo);
			this.anotarGrupos();
		} catch (error) {
			console.warn('⚠️ No se pudo leer la lista de grupos:', error);
		}
		await consultarLimites(sock);
	}

	/** Para elegir en la web dónde avisar. */
	private anotarGrupos(): void {
		guardarGrupos(db, [...this.grupos.values()].map((g) => ({ jid: g.id, nombre: g.subject, personas: g.participants.length })));
	}

	private alCerrar(codigo: number | undefined, sesion: ReturnType<typeof abrirSesion>): void {
		this.sock = null;
		this.manejadores.conexion(null);
		if (this.terminada) return;
		const conSesion = sesion.auth.creds.me !== undefined;
		const estable = this.abiertaDesde > 0 && Date.now() - this.abiertaDesde > ESTABLE_MS;
		this.intentos = estable ? 0 : this.intentos + 1;
		this.abiertaDesde = 0;
		if (codigo === 405) this.version = null;

		const motivo = MOTIVOS[codigo ?? 0] ?? `Código ${codigo ?? 'desconocido'}`;
		const decision = decidir(codigo, this.intentos, { conSesion });
		if (decision.accion === 'detener') {
			console.error(`🛑 ${motivo}. El bot no va a insistir: revisá el teléfono y después reinicialo.`);
			registrarWhatsapp(db, decision.sancion ? 'sancion' : 'desconexion', { detalle: String(codigo) });
			anotarConexion('detenida', motivo);
			return;
		}
		// Mientras se espera el QR, y al vincular, los cortes son parte del proceso.
		if (conSesion && codigo !== 515) registrarWhatsapp(db, 'desconexion', { detalle: String(codigo ?? '') });
		if (decision.accion === 'pedir-qr') sesion.borrar();
		anotarConexion(decision.accion === 'pedir-qr' || !conSesion ? 'esperando-qr' : 'conectando', motivo);
		console.warn(`⚠️ ${motivo}. Reintento en ${Math.round(decision.esperaMs / 1000)} s.`);
		this.reintentar(decision.esperaMs);
	}

	private reintentar(esperaMs: number): void {
		setTimeout(() => {
			this.abrir().catch((error) => {
				console.error('❌ No se pudo abrir la conexión:', error);
				this.intentos++;
				const decision = decidir(undefined, this.intentos);
				if (decision.accion === 'reconectar') this.reintentar(decision.esperaMs);
			});
		}, esperaMs);
	}

	/** Los que hay que mencionar. `ids` null: todo el grupo. */
	async mencionables(grupo: string, ids: string[] | null): Promise<string[]> {
		const datos = this.grupos.get(grupo) ?? (await this.sock?.groupMetadata(grupo));
		const yo = [soloId(this.sock?.user?.id), soloId(this.sock?.user?.lid)];
		return (datos?.participants ?? [])
			.filter((p) => {
				const suyos = [p.id, p.lid, p.phoneNumber].map(soloId);
				return !suyos.some((id) => id && yo.includes(id)) && (ids === null || suyos.some((id) => id && ids.includes(id)));
			})
			.map((p) => p.id);
	}

	/** Cada tanto, por si WhatsApp no avisó un cambio. */
	async revisarLimites(): Promise<void> {
		if (this.sock && this.abiertaDesde) await consultarLimites(this.sock);
	}
}

function anotarConexion(estado: EstadoWhatsapp['conexion']['estado'], motivo: string | null = null): void {
	anotarEstado(db, 'conexion', { estado, desde: Date.now(), motivo });
}

async function mostrarQr(qr: string): Promise<void> {
	anotarConexion('esperando-qr', 'Falta escanear el QR');
	qrTerminal.generate(qr, { small: true });
	try {
		await QRCode.toFile(RUTA_QR, qr);
		console.log(`📷 QR también guardado como imagen en: ${RUTA_QR}`);
	} catch (error) {
		console.error('⚠️ No se pudo guardar el QR como imagen:', error);
	}
}

/** Lo que WhatsApp dice de la cuenta. Si no lo quiere informar, se sigue sin eso. */
async function consultarLimites(sock: WASocket): Promise<void> {
	const [restriccion, cupo] = await Promise.allSettled([sock.fetchAccountReachoutTimelock(), sock.fetchNewChatMessageCap()]);
	if (restriccion.status === 'fulfilled') anotarRestriccion(restriccion.value);
	if (cupo.status === 'fulfilled') anotarCupo(cupo.value);
}

export function anotarRestriccion({ isActive, timeEnforcementEnds, enforcementType }: ReachoutTimelockState): void {
	const antes = leerEstado(db).restriccion;
	if (isActive && !antes) registrarWhatsapp(db, 'sancion', { detalle: enforcementType ?? 'restricción' });
	const hasta = timeEnforcementEnds ? new Date(timeEnforcementEnds).getTime() : null;
	anotarEstado(db, 'restriccion', isActive ? { hasta: Number.isFinite(hasta) ? hasta : null, tipo: enforcementType ?? '' } : null);
}

const AVISOS_DE_CUPO = {
	[NewChatMessageCappingStatusType.NONE]: 'ninguno',
	[NewChatMessageCappingStatusType.FIRST_WARNING]: 'primero',
	[NewChatMessageCappingStatusType.SECOND_WARNING]: 'segundo',
	[NewChatMessageCappingStatusType.CAPPED]: 'agotado',
} as const;

export function anotarCupo({ total_quota = 0, used_quota = 0, capping_status }: NewChatMessageCapInfo): void {
	const aviso = AVISOS_DE_CUPO[capping_status ?? NewChatMessageCappingStatusType.NONE] ?? 'ninguno';
	// Sin límite, WhatsApp manda números negativos.
	anotarEstado(db, 'cupo', total_quota > 0 || aviso !== 'ninguno' ? { usados: Math.max(0, used_quota), total: Math.max(0, total_quota), aviso } : null);
}
