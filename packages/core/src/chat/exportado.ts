import { createHash } from 'crypto';
import { preparar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { sumarDias, type Fecha } from '../base/fechas';
import { grupoDeAvisos } from '../juntadas/avisos';
import { borrarMensaje, completarArchivo, editarMensaje, guardarMenciones, guardarMensaje, numeroDe, type Quien, type TipoMensaje } from './mensajes';

/**
 * Los mensajes de antes del bot, desde el chat que exporta WhatsApp en Android y en español. No trae
 * reacciones, a quién se contesta ni qué se reenvió. Repetirlo no duplica.
 */

/** Con qué empieza el id de los que salieron de ahí. */
const VIEJO = 'viejo-';
/** Los que guardó el bot. Escrito así usa el índice, y no recorre los cientos de miles de viejos. */
const EN_VIVO = "(wa_id < 'viejo-' OR wa_id >= 'viejo.')";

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
const TELEFONO = /^\+[\d\s()-]{6,30}$/;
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
	if (/^(Se eliminó|Eliminaste) este mensaje\.$/.test(entero)) return { tipo: 'otro', texto: null, borrado: true };
	if (primero === 'ENCUESTA:') return { tipo: 'encuesta', texto: null };
	if (/^ubicación.*: https:\/\/maps/i.test(primero) || primero === 'ubicación en tiempo real compartida' || primero.startsWith('EVENTO: ')) return { tipo: 'otro', texto: null };
	const marca = editado ? { editado } : {};
	if (primero === '<Multimedia omitido>') return { tipo: 'otro', texto: abajo || null, ...marca };
	if (primero === '<Video note omitted>') return { tipo: 'video', texto: abajo || null, ...marca };
	if (primero.startsWith('<Se omitió el mensaje de voz')) return { tipo: 'audio', texto: null };
	const [, archivo, extension] = ADJUNTO.exec(primero) ?? [];
	if (!archivo) return { tipo: 'texto', texto: entero, ...marca };
	const tipo = TIPO_DE[extension!.toLowerCase()] ?? 'archivo';
	return { tipo, texto: abajo || null, ...(tipo === 'otro' ? {} : { archivo }), ...marca };
}

/**
 * A quien está agendado, WhatsApp lo pone con el nombre del contacto: `numeros` dice de qué número es
 * cada nombre. Los de quien no figura ahí ni con su número no se leen, y van contados en `sinNumero`.
 */
export function leerExportado(todo: string, numeros: ReadonlyMap<string, string> = new Map()): { mensajes: MensajeExportado[]; sinNumero: Map<string, number> } {
	const numeroDeNombre = (nombre: string) => numeros.get(nombre.trim()) ?? (TELEFONO.test(nombre.trim()) ? nombre.replace(/\D/g, '') : undefined);
	const sinNumero = new Map<string, number>();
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
		// Los avisos del grupo no tienen los dos puntos.
		const [, nombre, texto] = /^([^:]{1,60}): ?([^]*)$/.exec(resto!) ?? [];
		const autor = nombre && numeroDeNombre(nombre);
		if (nombre && !autor) sinNumero.set(nombre, (sinNumero.get(nombre) ?? 0) + 1);
		actual = autor ? { minuto: new Date(Number(anio), Number(mes) - 1, Number(dia), h, Number(minuto)).getTime() / 1000, autor, texto: texto! } : null;
		if (actual) crudos.push(actual);
	}
	// Los de antes de sumar un celular vienen mezclados con los del momento en que se sumó.
	crudos.sort((a, b) => a.minuto - b.minuto);

	const enEseMinuto = new Map<number, number>();
	for (const { minuto } of crudos) enEseMinuto.set(minuto, (enEseMinuto.get(minuto) ?? 0) + 1);
	const [iguales, puestos] = [new Map<string, number>(), new Map<number, number>()];
	const mensajes = crudos.flatMap(({ minuto, autor, texto }) => {
		const puesto = puestos.get(minuto) ?? 0;
		puestos.set(minuto, puesto + 1);
		const clave = createHash('sha256').update(`${minuto}|${autor}|${texto}`).digest('hex').slice(0, 16);
		const vez = iguales.get(clave) ?? 0;
		iguales.set(clave, vez + 1);
		const contenido = contenidoDe(texto.replace(MENCION, (entera, nombre: string) => (numeroDeNombre(nombre) ? `@\u2068${numeroDeNombre(nombre)}\u2069` : entera)));
		// No dice los segundos: se reparten en el minuto para que quede en qué orden hablaron.
		return contenido ? [{ id: `${VIEJO}${clave}-${vez}`, autor, momento: minuto + Math.floor((puesto * 60) / enEseMinuto.get(minuto)!), ...contenido }] : [];
	});
	return { mensajes, sinNumero };
}

/** Cuántos se guardaron y cuántos ya estaban. */
export function cargarExportado(db: Db, mensajes: MensajeExportado[]): { nuevos: number; estaban: number } {
	const grupo = grupoDeAvisos(db)?.jid;
	if (!grupo) throw new ErrorDeNegocio('El bot todavía no tiene un grupo donde avisar.');
	// Las menciones traen el nombre de WhatsApp. El del usuario suele ser el mismo.
	const nombrados = db
		.prepare('SELECT nombre, jid, telefono FROM usuarios WHERE nombre IS NOT jid UNION ALL SELECT apodo, jid, telefono FROM chat_numeros WHERE apodo IS NOT NULL')
		.all() as Array<{ nombre: string; jid: string | null; telefono: string | null }>;
	const porNombre = new Map<string, Quien>(nombrados.map(({ nombre, jid, telefono }) => [nombre.trim(), { jid, telefono }]));
	// El chat trae solo el teléfono, y el bot puede haber visto a esa persona solo por el otro id.
	const jidDe = new Map(nombrados.map(({ jid, telefono }) => [telefono, jid]));
	// Desde el primero que guardó el bot, los de esa persona ya están.
	const desde = new Map(db.prepare(`SELECT numero_id, MIN(momento) FROM chat_mensajes WHERE ${EN_VIVO} GROUP BY numero_id`).raw().all() as Array<[number, number]>);
	const enEseMinuto = db.prepare(`SELECT 1 FROM chat_mensajes WHERE numero_id = ? AND momento BETWEEN ? AND ? AND texto IS ? AND ${EN_VIVO}`);

	const cuenta = { nuevos: 0, estaban: 0 };
	db.transaction(() => {
		for (const m of mensajes) {
			const autor = { telefono: m.autor, jid: jidDe.get(m.autor) };
			const numeroId = numeroDe(db, autor);
			const menciona: Quien[] = [];
			const texto = m.texto?.replace(MENCION, (_, nombre: string) => {
				const quien = porNombre.get(nombre.trim()) ?? (/^\d{7,}$/.test(nombre) ? { telefono: nombre, jid: jidDe.get(nombre) } : undefined);
				if (quien) menciona.push(quien);
				return quien ? `@${quien.jid ?? quien.telefono}` : nombre.trim() === 'todos' ? '@todos' : '';
			}).trim() || null;
			const [minuto, primero] = [m.momento - (m.momento % 60), desde.get(numeroId) ?? Infinity];
			const esta = minuto > primero || (minuto + 59 >= primero && enEseMinuto.get(numeroId, minuto, minuto + 59, texto) !== undefined);
			const archivo = m.huella ? { huella: Buffer.from(m.huella, 'hex'), nombre: m.tipo === 'archivo' ? (m.archivo ?? null) : null } : null;
			if (esta || !guardarMensaje(db, { waId: m.id, grupo, autor, momento: m.momento, tipo: m.tipo, texto, archivo, segundos: m.segundos ?? null, menciona })) {
				// La vez anterior podía no saberse de quién era un nombre, o faltar el archivo.
				guardarMenciones(db, m.id, menciona);
				if (archivo) completarArchivo(db, m.id, m.tipo, archivo, m.segundos ?? null);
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
	if (!preparar(db, "SELECT 1 FROM chat_mensajes WHERE wa_id >= 'viejo-' AND wa_id < 'viejo.' LIMIT 1").get()) return null;
	// El primero que se guardó en vivo. Los exportados se cargan después, y quedan atrás.
	return (preparar(db, `SELECT fecha FROM chat_mensajes WHERE wa_id NOT LIKE '${VIEJO}%' ORDER BY id LIMIT 1`).pluck().get() as Fecha | undefined) ?? null;
}

/** Menos que esto puede ser un silencio de verdad. */
const DIAS_VACIOS = 2;

export interface Hueco {
	desde: Fecha;
	hasta: Fecha;
}

/**
 * Los días sin ningún mensaje porque el teléfono del que salió el chat exportado no los tenía. No son
 * un silencio del grupo ni una ausencia. En lo que guardó el bot no hay: si no escribió nadie, es cierto.
 */
export function huecosDelChat(db: Db): Hueco[] {
	const completo = completoDesde(db);
	if (!completo) return [];
	// Salta de un día al siguiente por el índice, sin recorrer los mensajes.
	const dias = preparar(
		db,
		`WITH RECURSIVE dias (dia) AS (
			SELECT MIN(fecha) FROM chat_mensajes
			UNION ALL SELECT (SELECT MIN(fecha) FROM chat_mensajes WHERE fecha > dia) FROM dias WHERE dia < @completo
		) SELECT dia FROM dias WHERE dia IS NOT NULL`
	).pluck().all({ completo }) as Fecha[];
	return dias.slice(1).flatMap((dia, i) => (sumarDias(dias[i]!, DIAS_VACIOS) < dia ? [{ desde: sumarDias(dias[i]!, 1), hasta: sumarDias(dia, -1) }] : []));
}
