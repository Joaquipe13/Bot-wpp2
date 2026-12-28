import { leerConfig, type Config } from '../base/config';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { buscarUsuario, type Usuario } from '../personas/usuarios';
import { contar, DIA_MS, leerEstado, listarGrupos, type Grupo } from '../whatsapp/estado';
import { calcularRiesgo } from '../whatsapp/riesgo';
import { buscarJuntada, exigirOrganizador, type Juntada, type QuienPide } from './juntadas';
import { cuandoEs, describirJuntada } from './textos';

/**
 * Avisos de juntadas. Es lo único que el bot escribe sin que se lo pidan, y siempre en el grupo:
 * mandarle lo mismo por privado a cada uno es de lo que más termina en baneo.
 *
 * La web deja el aviso acá y el bot lo manda cuando están dadas las condiciones.
 */

export const TIPOS_AVISO = ['invitacion', 'recordatorio', 'cambio', 'suspension'] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];
export type EstadoAviso = 'pendiente' | 'enviado' | 'cancelado' | 'vencido' | 'fallado';

export interface Aviso {
	id: number;
	juntadaId: number;
	juntada: string;
	tipo: TipoAviso;
	grupo: string;
	estado: EstadoAviso;
	/** Quién lo pidió. */
	autor: string;
	/** Milisegundos. */
	creadoEn: number;
	enviadoEn: number | null;
}

/** Sin contar los cancelados: que no se convierta en spam. */
const AVISOS_POR_JUNTADA = 4;
const SEPARACION_AVISOS_MS = 10 * 60_000;

const SELECT = `
	SELECT a.id, a.juntada_id AS juntadaId, j.titulo AS juntada, a.tipo, a.grupo, a.estado, u.nombre AS autor, a.creado_en AS creadoEn, a.enviado_en AS enviadoEn
	FROM avisos a JOIN juntadas j ON j.id = a.juntada_id JOIN usuarios u ON u.id = a.creado_por`;

export const avisosDeJuntada = (db: Db, juntadaId: number): Aviso[] =>
	db.prepare(`${SELECT} WHERE a.juntada_id = ? ORDER BY a.id DESC`).all(juntadaId) as Aviso[];

export const ultimosAvisos = (db: Db, cuantos: number): Aviso[] => db.prepare(`${SELECT} ORDER BY a.id DESC LIMIT ?`).all(cuantos) as Aviso[];

/** El elegido en la configuración o, si no eligieron, donde más se usa el bot. */
export function grupoDeAvisos(db: Db, config: Config = leerConfig(db)): Grupo | null {
	const grupos = listarGrupos(db);
	if (config.grupoAvisos) return grupos.find((g) => g.jid === config.grupoAvisos) ?? null;
	const usos = db.prepare('SELECT COALESCE(SUM(count), 0) FROM comando_usos WHERE group_jid = ?').pluck();
	const conUsos = grupos.map((grupo) => ({ grupo, n: usos.get(grupo.jid) as number }));
	return conUsos.sort((a, b) => b.n - a.n)[0]?.grupo ?? null;
}

/** false si no hacía falta: se suspendió antes de que saliera la invitación. */
export function pedirAviso(db: Db, quien: QuienPide, juntadaId: number, tipo: TipoAviso, ahora = Date.now()): boolean {
	return db.transaction(() => {
		const juntada = exigirOrganizador(db, quien, juntadaId, ahora);
		if (ahora > juntada.empieza && tipo !== 'suspension') throw new ErrorDeNegocio(`${juntada.titulo} ya empezó.`);
		if (tipo === 'suspension' ? juntada.estado !== 'suspendida' : juntada.estado === 'suspendida') {
			throw new ErrorDeNegocio(tipo === 'suspension' ? 'La juntada no está suspendida.' : `${juntada.titulo} está suspendida.`);
		}
		const grupo = grupoDeAvisos(db);
		if (!grupo) throw new ErrorDeNegocio('Todavía no se sabe en qué grupo avisar. Se elige en Configuración.');
		const anteriores = avisosDeJuntada(db, juntadaId).filter((a) => a.estado === 'pendiente' || a.estado === 'enviado');
		if (tipo === 'invitacion' && anteriores.some((a) => a.tipo === 'invitacion')) throw new ErrorDeNegocio('Ya se avisó en el grupo.', 409);
		if (tipo !== 'suspension' && anteriores.length >= AVISOS_POR_JUNTADA) throw new ErrorDeNegocio('Ya se avisó demasiadas veces de esta juntada.', 429);
		// Uno que todavía no salió queda viejo con el nuevo.
		db.prepare("UPDATE avisos SET estado = 'cancelado' WHERE juntada_id = ? AND estado = 'pendiente'").run(juntadaId);
		// Si nunca llegó a avisarse, tampoco hace falta decir que cambió o que se suspendió.
		const yaSalio = anteriores.some((a) => a.estado === 'enviado');
		if (tipo === 'suspension' && !yaSalio) return false;
		db.prepare('INSERT INTO avisos (juntada_id, tipo, grupo, creado_por, creado_en) VALUES (?, ?, ?, ?, ?)').run(
			juntadaId,
			tipo === 'cambio' && !yaSalio ? 'invitacion' : tipo,
			grupo.jid,
			quien.usuario.id,
			ahora
		);
		auditar(db, quien.usuario.id, 'avisos.pedir', { juntadaId, tipo });
		return true;
	}).immediate();
}

/** Cuando se arma desde el grupo, la respuesta del bot ya es la invitación. */
export function anotarInvitacion(db: Db, actor: Usuario, juntadaId: number, grupo: string, mensajeId: string, ahora = Date.now()): void {
	db.prepare(
		"INSERT INTO avisos (juntada_id, tipo, grupo, estado, creado_por, creado_en, enviado_en, mensaje_id) VALUES (?, 'invitacion', ?, 'enviado', ?, ?, ?, ?)"
	).run(juntadaId, grupo, actor.id, ahora, ahora, mensajeId);
}

export function cancelarAviso(db: Db, quien: QuienPide, juntadaId: number): void {
	exigirOrganizador(db, quien, juntadaId);
	const { changes } = db.prepare("UPDATE avisos SET estado = 'cancelado' WHERE juntada_id = ? AND estado = 'pendiente'").run(juntadaId);
	if (!changes) throw new ErrorDeNegocio('No hay ningún aviso esperando.', 409);
}

/** Por qué ahora no puede salir ningún aviso, o null si puede. */
export function esperaDeAvisos(db: Db, ahora = Date.now()): string | null {
	const config = leerConfig(db);
	if (config.avisosPausados) return 'Los avisos están en pausa en la configuración.';
	if (leerEstado(db).conexion.estado !== 'conectada') return 'El bot no está conectado a WhatsApp.';
	const momento = new Date(ahora);
	const hora = `${String(momento.getHours()).padStart(2, '0')}:${String(momento.getMinutes()).padStart(2, '0')}`;
	if (hora < config.avisosDesde || hora >= config.avisosHasta) return `A esta hora no se avisa: sale a las ${config.avisosDesde}.`;
	if (contar(db, ['aviso'], ahora - DIA_MS) >= config.avisosPorDia) return 'Ya salieron todos los avisos permitidos por día.';
	if (contar(db, ['aviso'], ahora - SEPARACION_AVISOS_MS) > 0) return 'Recién salió otro aviso: espera diez minutos.';
	if (calcularRiesgo(db, ahora, config).nivel !== 'verde') return 'El riesgo de baneo no está en verde: espera a que baje.';
	return null;
}

/** El que toca mandar ahora, y de paso da por vencidos los que ya no sirven. */
export function proximoAviso(db: Db, ahora = Date.now()): Aviso | null {
	const pendientes = db.prepare(`${SELECT} WHERE a.estado = 'pendiente' ORDER BY a.id`).all() as Aviso[];
	const vigentes = pendientes.filter((aviso) => {
		const { empieza } = juntadaDe(db, aviso.juntadaId, ahora);
		if (ahora < empieza) return true;
		db.prepare("UPDATE avisos SET estado = 'vencido' WHERE id = ?").run(aviso.id);
		return false;
	});
	return vigentes.length && esperaDeAvisos(db, ahora) === null ? vigentes[0]! : null;
}

/** Vista por el sistema, que puede ver todas. */
function juntadaDe(db: Db, id: number, ahora = Date.now()): Juntada {
	const creador = db.prepare('SELECT creada_por FROM juntadas WHERE id = ?').pluck().get(id) as number;
	return buscarJuntada(db, { usuario: buscarUsuario(db, { id: creador })!, administra: true }, id, ahora);
}

export interface TextoDeAviso {
	texto: string;
	/** Ids de WhatsApp de a quién mencionar. null: a todo el grupo. */
	mencionar: string[] | null;
}

export function armarAviso(db: Db, aviso: Aviso, web: string | null): TextoDeAviso {
	const juntada = juntadaDe(db, aviso.juntadaId);
	const jids = (ids: number[]) => ids.flatMap((id) => buscarUsuario(db, { id })?.jid ?? []);
	const invitados = juntada.paraTodos ? null : jids(juntada.invitados.map((i) => i.id));
	const link = web ? `\n🔗 ${web}/juntadas/${juntada.id}` : '';
	const COMO_RESPONDER = 'Reaccioná a este mensaje con 👍 si vas o con 👎 si no.';
	const SIN_USUARIO = '¿No tenés usuario? Pedilo con /register, así te cuento.';
	const arroba = juntada.paraTodos ? '\n\n@todos' : '';
	switch (aviso.tipo) {
		case 'invitacion':
			return { texto: `${describirJuntada(juntada)}${link}\n\n${COMO_RESPONDER}\n${SIN_USUARIO}${arroba}`, mencionar: invitados };
		case 'cambio':
			return { texto: `🔄 Cambió la juntada\n\n${describirJuntada(juntada)}${link}\n\n${COMO_RESPONDER}${arroba}`, mencionar: invitados };
		case 'suspension':
			return {
				texto: `🚫 Se suspende *${juntada.titulo}*, la del ${cuandoEs(juntada)}.${juntada.motivo ? `\n${juntada.motivo}` : ''}${arroba}`,
				mencionar: invitados,
			};
		case 'recordatorio': {
			const faltan = juntada.invitados.filter((i) => i.respuesta === null);
			return {
				texto:
					`⏰ Se viene *${juntada.titulo}*: ${cuandoEs(juntada)}${juntada.lugar ? `, ${juntada.lugar}` : ''}.\n🙋 Van ${juntada.van}.` +
					(faltan.length ? `\n\nFaltan contestar: ${faltan.map((i) => i.nombre).join(', ')}. ${COMO_RESPONDER}` : ''),
				// Solo a quienes no contestaron: los demás ya saben.
				mencionar: jids(faltan.map((i) => i.id)),
			};
		}
	}
}

/** El bot lo marca enviado antes de mandarlo: si se corta en el medio, es preferible perder un aviso que repetirlo. */
export function marcarAviso(db: Db, id: number, estado: 'enviado' | 'fallado', { mensajeId = null, ahora = Date.now() }: { mensajeId?: string | null; ahora?: number } = {}): void {
	db.prepare('UPDATE avisos SET estado = ?, mensaje_id = ?, enviado_en = ? WHERE id = ?').run(estado, mensajeId, estado === 'enviado' ? ahora : null, id);
}

/** A qué juntada corresponde un mensaje del bot, para anotar las reacciones. */
export const juntadaDelMensaje = (db: Db, mensajeId: string): number | null =>
	(db.prepare('SELECT juntada_id FROM avisos WHERE mensaje_id = ?').pluck().get(mensajeId) as number | undefined) ?? null;

const VAN = ['👍', '✅', '🙋', '🙌', '❤', '🔥', '💪', '🍻', '🍺', '👌', '🥳', '🎉', '🥩', '😍'];
const NO_VAN = ['👎', '❌', '🙅', '😢', '😭', '💔', '🚫'];

/** 'va', 'no', null si la sacó, o undefined si esa reacción no dice nada. */
export function leerReaccion(emoji: string | null | undefined): 'va' | 'no' | null | undefined {
	if (!emoji) return null;
	if (VAN.some((e) => emoji.startsWith(e))) return 'va';
	if (NO_VAN.some((e) => emoji.startsWith(e))) return 'no';
	return undefined;
}

