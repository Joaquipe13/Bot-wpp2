import { createHash } from 'crypto';
import type { Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import type { Fecha } from '../base/fechas';
import { grupoDeAvisos } from '../juntadas/avisos';
import { borrarMensaje, editarMensaje, guardarMensaje, type TipoMensaje } from './mensajes';

/**
 * Los mensajes de antes del bot, desde el chat que exporta WhatsApp en Android y en español. No trae
 * reacciones, a quién se contesta ni qué se reenvió. Repetirlo no duplica: sirve para sumar los de
 * alguien que se registró después.
 */

/** Con qué empieza el id de los que salieron de ahí. */
const VIEJO = 'viejo-';

export interface MensajeExportado {
	id: string;
	/** Su número, solo los dígitos. */
	autor: string;
	/** Segundos. */
	momento: number;
	tipo: TipoMensaje;
	texto: string | null;
	/** Cómo se llama en la carpeta exportada. */
	archivo?: string;
	/** En hexadecimal: es la misma que manda WhatsApp con el mensaje. */
	huella?: string;
	segundos?: number;
	editado?: boolean;
	borrado?: boolean;
}

const RENGLON = /^(\d{1,2})\/(\d{1,2})\/(\d{4}), (\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)? - (.*)$/;
const ADJUNTO = /^(.+\.(\w{2,5})) \(archivo adjunto\)$/;
const EDITADO = '<Se editó este mensaje.>';
const MENCION = /@\u2068\s*~?\s*([^\u2069]*)\u2069/g;
const TIPO_DE: Record<string, TipoMensaje> = {
	jpg: 'foto', jpeg: 'foto', png: 'foto', webp: 'sticker', was: 'sticker', mp4: 'video', '3gp': 'video',
	opus: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio', amr: 'audio', mp3: 'audio', vcf: 'otro',
};

/** null si no se sabe qué era: un encabezado de álbum, una foto de ver una vez, uno que no llegó. */
function contenidoDe(crudo: string): Pick<MensajeExportado, 'tipo' | 'texto' | 'archivo' | 'editado' | 'borrado'> | null {
	const editado = crudo.endsWith(EDITADO);
	const entero = (editado ? crudo.slice(0, -EDITADO.length) : crudo).trim();
	const corte = entero.indexOf('\n');
	const [primero, abajo] = corte < 0 ? [entero, ''] : [entero.slice(0, corte).trim(), entero.slice(corte + 1).trim()];
	if (!entero || entero.startsWith('Esperando este mensaje')) return null;
	if (entero === 'Se eliminó este mensaje.') return { tipo: 'otro', texto: null, borrado: true };
	if (primero === 'ENCUESTA:') return { tipo: 'encuesta', texto: null };
	if (/^ubicación.*: https:\/\/maps/i.test(primero)) return { tipo: 'otro', texto: null };
	const marca = editado ? { editado } : {};
	if (primero === '<Multimedia omitido>') return { tipo: 'otro', texto: abajo || null, ...marca };
	if (primero === '<Video note omitted>') return { tipo: 'video', texto: abajo || null, ...marca };
	const [, archivo, extension] = ADJUNTO.exec(primero) ?? [];
	if (!archivo) return { tipo: 'texto', texto: entero, ...marca };
	const tipo = TIPO_DE[extension!.toLowerCase()] ?? 'archivo';
	return { tipo, texto: abajo || null, ...(tipo === 'otro' ? {} : { archivo }), ...marca };
}

/** Solo los que figuran con el número: con la gente agendada, WhatsApp pone el nombre del contacto. */
export function leerExportado(todo: string): MensajeExportado[] {
	const crudos: Array<{ minuto: number; autor: string; texto: string }> = [];
	let actual: (typeof crudos)[number] | null = null;
	for (const renglon of todo.replace(/[\u200e\u200f\ufeff\r]/g, '').split('\n')) {
		const m = RENGLON.exec(renglon);
		if (!m) {
			if (actual) actual.texto += `\n${renglon}`;
			continue;
		}
		const [, dia, mes, anio, hora, minuto, mitad, resto] = m;
		const h = mitad ? (Number(hora) % 12) + (mitad === 'p' ? 12 : 0) : Number(hora);
		const [, autor, texto] = /^(\+[\d\s()-]{6,30}): ?([^]*)$/.exec(resto!) ?? [];
		actual = autor ? { minuto: new Date(Number(anio), Number(mes) - 1, Number(dia), h, Number(minuto)).getTime() / 1000, autor: autor.replace(/\D/g, ''), texto: texto! } : null;
		if (actual) crudos.push(actual);
	}
	// Los de antes de sumar un celular vienen mezclados con los del momento en que se sumó.
	crudos.sort((a, b) => a.minuto - b.minuto);

	const enEseMinuto = new Map<number, number>();
	for (const { minuto } of crudos) enEseMinuto.set(minuto, (enEseMinuto.get(minuto) ?? 0) + 1);
	const [iguales, puestos] = [new Map<string, number>(), new Map<number, number>()];
	return crudos.flatMap(({ minuto, autor, texto }) => {
		const puesto = puestos.get(minuto) ?? 0;
		puestos.set(minuto, puesto + 1);
		const clave = createHash('sha256').update(`${minuto}|${autor}|${texto}`).digest('hex').slice(0, 16);
		const vez = iguales.get(clave) ?? 0;
		iguales.set(clave, vez + 1);
		const contenido = contenidoDe(texto);
		// No dice los segundos: se reparten en el minuto para que quede en qué orden hablaron.
		return contenido ? [{ id: `${VIEJO}${clave}-${vez}`, autor, momento: minuto + Math.floor((puesto * 60) / enEseMinuto.get(minuto)!), ...contenido }] : [];
	});
}

/** Cuántos se guardaron, cuántos ya estaban y cuántos son de alguien sin registrar. */
export function cargarExportado(db: Db, mensajes: MensajeExportado[]): { nuevos: number; estaban: number; sinRegistrar: number } {
	const grupo = grupoDeAvisos(db)?.jid;
	if (!grupo) throw new ErrorDeNegocio('El bot todavía no tiene un grupo donde avisar.');
	const gente = db.prepare("SELECT id, nombre, jid, telefono FROM usuarios WHERE estado = 'activo' AND nombre IS NOT jid").all() as Array<{ id: number; nombre: string; jid: string | null; telefono: string | null }>;
	const porNumero = new Map(gente.flatMap((u) => [u.jid, u.telefono].filter(Boolean).map((n) => [n!, u.id] as const)));
	const porNombre = new Map(gente.map((u) => [u.nombre, u.jid ?? u.telefono]));
	// Desde el primero que guardó el bot, los de esa persona ya están.
	const desde = new Map(db.prepare(`SELECT usuario_id, MIN(momento) FROM chat_mensajes WHERE wa_id NOT LIKE '${VIEJO}%' GROUP BY usuario_id`).raw().all() as Array<[number, number]>);
	const enEseMinuto = db.prepare(`SELECT 1 FROM chat_mensajes WHERE usuario_id = ? AND momento BETWEEN ? AND ? AND texto IS ? AND wa_id NOT LIKE '${VIEJO}%'`);

	const cuenta = { nuevos: 0, estaban: 0, sinRegistrar: 0 };
	db.transaction(() => {
		for (const m of mensajes) {
			const usuarioId = porNumero.get(m.autor);
			if (usuarioId === undefined) {
				cuenta.sinRegistrar++;
				continue;
			}
			const menciona: string[] = [];
			const texto = m.texto?.replace(MENCION, (_, nombre: string) => {
				const id = porNombre.get(nombre.trim());
				if (id) menciona.push(id);
				return id ? `@${id}` : nombre.trim() === 'todos' ? '@todos' : '';
			}).trim() || null;
			const [minuto, primero] = [m.momento - (m.momento % 60), desde.get(usuarioId) ?? Infinity];
			const esta = minuto > primero || (minuto + 59 >= primero && enEseMinuto.get(usuarioId, minuto, minuto + 59, texto) !== undefined);
			const archivo = m.huella ? { huella: Buffer.from(m.huella, 'hex'), nombre: m.tipo === 'archivo' ? (m.archivo ?? null) : null } : null;
			if (esta || !guardarMensaje(db, { waId: m.id, grupo, autor: [m.autor], momento: m.momento, tipo: m.tipo, texto, archivo, segundos: m.segundos ?? null, menciona })) {
				cuenta.estaban++;
				continue;
			}
			if (m.editado) editarMensaje(db, m.id, texto);
			if (m.borrado) borrarMensaje(db, m.id);
			cuenta.nuevos++;
		}
	}).immediate();
	return cuenta;
}

/** Desde qué día hay reacciones, respuestas y reenviados, si se cargó un chat exportado. */
export function completoDesde(db: Db): Fecha | null {
	if (!db.prepare(`SELECT 1 FROM chat_mensajes WHERE wa_id LIKE '${VIEJO}%' LIMIT 1`).get()) return null;
	return db.prepare(`SELECT MIN(fecha) FROM chat_mensajes WHERE wa_id NOT LIKE '${VIEJO}%'`).pluck().get() as Fecha | null;
}
