import { preparar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { diaDeSemana, fechaDe, sumarDias, type Fecha } from '../base/fechas';
import { normalizar } from '../base/texto';
import { huecosDelChat } from './exportado';
import type { TipoMensaje } from './mensajes';
import { CLASES_TERMINO, PALABRAS_VACIAS, sinEstirar, type ClaseTermino } from './texto';

/**
 * Las consultas sobre los mensajes guardados. Las que comparan personas están en podios.ts.
 *
 * Se guardan los de todos, pero solo se muestran los de quien está registrado: para mostrar algo hay
 * que leer de MENSAJES y de CUENTAS, y no de las tablas.
 */

/** De qué usuario es cada número. Se cruza al consultar: al registrarse aparece lo que ya había escrito. */
export const REGISTRADOS = `(
	SELECT n.id AS numero_id, MIN(u.id) AS usuario_id FROM chat_numeros n JOIN usuarios u ON u.telefono = n.telefono OR u.jid = n.jid OR u.jid = n.telefono
	WHERE u.estado <> 'pendiente' AND u.nombre IS NOT u.jid GROUP BY n.id
)`;
// CROSS JOIN: recorre los mensajes en el orden de su índice, y no una vez por persona.
export const MENSAJES = `(SELECT m.*, g.usuario_id FROM chat_mensajes m CROSS JOIN ${REGISTRADOS} g ON g.numero_id = m.numero_id)`;
export const CUENTAS = `(SELECT c.*, g.usuario_id FROM chat_cuentas c CROSS JOIN ${REGISTRADOS} g ON g.numero_id = c.numero_id)`;
const REACCIONES = `(SELECT r.mensaje_id, r.emoji, r.fecha, g.usuario_id FROM chat_reacciones r CROSS JOIN ${REGISTRADOS} g ON g.numero_id = r.numero_id)`;

export interface Rango {
	desde: Fecha;
	hasta: Fecha;
}

/** "siempre", un año ("2027") o un mes ("2027-03"). */
export function rangoDe(periodo: string): Rango {
	if (periodo === 'siempre') return { desde: '0000-01-01', hasta: '9999-12-31' };
	if (/^\d{4}$/.test(periodo)) return { desde: `${periodo}-01-01`, hasta: `${periodo}-12-31` };
	if (/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return { desde: `${periodo}-01`, hasta: `${periodo}-31` };
	throw new ErrorDeNegocio('Ese período no existe.');
}

/** Los meses desde el primer mensaje hasta el último, el más nuevo primero. */
export function mesesDelChat(db: Db): string[] {
	const { primero, ultimo } = preparar(db, `SELECT (SELECT fecha FROM ${MENSAJES} ORDER BY fecha LIMIT 1) AS primero, (SELECT fecha FROM ${MENSAJES} ORDER BY fecha DESC LIMIT 1) AS ultimo`).get() as Record<'primero' | 'ultimo', Fecha | null>;
	if (!primero || !ultimo) return [];
	const meses: string[] = [];
	for (let [anio, mes] = ultimo.split('-').map(Number) as [number, number]; ; mes--) {
		if (mes === 0) [anio, mes] = [anio - 1, 12];
		const este = `${anio}-${String(mes).padStart(2, '0')}`;
		meses.push(este);
		if (este <= primero.slice(0, 7)) return meses;
	}
}

/** Con el nombre de topero, que es como se conocen. Los que se fueron siguen si escribieron algo. */
export function genteDelChat(db: Db): Map<number, string> {
	const filas = preparar(
		db,
		`SELECT u.id, COALESCE(t.name, u.nombre) AS nombre FROM usuarios u LEFT JOIN toperos t ON t.usuario_id = u.id
		WHERE (u.estado = 'activo' AND u.nombre IS NOT u.jid) OR u.id IN (SELECT usuario_id FROM ${REGISTRADOS})
		ORDER BY nombre COLLATE NOCASE`
	).all() as Array<{ id: number; nombre: string }>;
	return new Map(filas.map((f) => [f.id, f.nombre]));
}

/** Por quién se puede filtrar: solo los toperos. */
export function toperosDelChat(db: Db): Array<{ id: number; nombre: string }> {
	const toperos = new Set(preparar(db, 'SELECT usuario_id FROM toperos WHERE usuario_id IS NOT NULL').pluck().all() as number[]);
	return [...genteDelChat(db)].filter(([id]) => toperos.has(id)).map(([id, nombre]) => ({ id, nombre }));
}

export interface Actividad {
	usuarioId: number;
	mensajes: number;
	textos: number;
	palabras: number;
	masLargo: number;
	fotos: number;
	stickers: number;
	videos: number;
	audios: number;
	segundos: number;
	audioMasLargo: number;
	dias: number;
	reenviados: number;
	editados: number;
	borrados: number;
	madrugada: number;
	temprano: number;
}

export const actividadPorPersona = (db: Db, rango: Rango): Actividad[] =>
	preparar(
		db,
		`SELECT usuario_id AS usuarioId, COUNT(*) AS mensajes, SUM(palabras > 0) AS textos, SUM(palabras) AS palabras, MAX(palabras) AS masLargo,
			SUM(tipo = 'foto') AS fotos, SUM(tipo = 'sticker') AS stickers, SUM(tipo IN ('video', 'gif')) AS videos, SUM(tipo = 'audio') AS audios,
			COALESCE(SUM(CASE WHEN tipo = 'audio' THEN segundos END), 0) AS segundos, COALESCE(MAX(CASE WHEN tipo = 'audio' THEN segundos END), 0) AS audioMasLargo,
			COUNT(DISTINCT fecha) AS dias, SUM(reenviado) AS reenviados, SUM(editado) AS editados, SUM(borrado) AS borrados,
			SUM(hora < 5) AS madrugada, SUM(hora BETWEEN 5 AND 8) AS temprano
		FROM ${MENSAJES} WHERE fecha BETWEEN @desde AND @hasta GROUP BY usuario_id ORDER BY mensajes DESC`
	).all(rango) as Actividad[];

/** Mensajes por día si es un mes, y si no por mes. Los que no tuvieron van en cero, y en null los que faltan enteros. */
function evolucion(db: Db, rango: Rango, hoy: Fecha): Array<{ cuando: string; n: number | null }> {
	const porMes = rango.desde.slice(0, 7) !== rango.hasta.slice(0, 7);
	const filas = preparar(db, `SELECT ${porMes ? 'substr(fecha, 1, 7)' : 'fecha'} AS cuando, COUNT(*) AS n FROM ${MENSAJES} WHERE fecha BETWEEN @desde AND @hasta GROUP BY 1`).all(rango) as Array<{ cuando: string; n: number }>;
	const n = new Map(filas.map((f) => [f.cuando, f.n]));
	const huecos = huecosDelChat(db);
	const falta = (desde: Fecha, hasta: Fecha) => huecos.some((h) => h.desde <= desde && h.hasta >= hasta);
	if (porMes) {
		const meses = mesesDelChat(db).filter((m) => m >= rango.desde.slice(0, 7) && m <= rango.hasta.slice(0, 7));
		return meses.reverse().map((cuando) => ({ cuando, n: n.get(cuando) ?? (falta(`${cuando}-01`, `${cuando}-31`) ? null : 0) }));
	}
	const dias: Array<{ cuando: string; n: number | null }> = [];
	for (let dia = rango.desde; dia.slice(0, 7) === rango.desde.slice(0, 7) && dia <= hoy; dia = sumarDias(dia, 1)) dias.push({ cuando: dia, n: n.get(dia) ?? (falta(dia, dia) ? null : 0) });
	return dias;
}

export function resumenDelChat(db: Db, rango: Rango, ahora = new Date()) {
	const gente = genteDelChat(db);
	const actividad = actividadPorPersona(db, rango);
	const recibidas = new Map(
		preparar(
			db,
			`SELECT m.usuario_id, COUNT(*) FROM ${REACCIONES} r JOIN ${MENSAJES} m ON m.id = r.mensaje_id
			WHERE r.fecha BETWEEN @desde AND @hasta GROUP BY 1`
		).raw().all(rango) as Array<[number, number]>
	);
	const sumar = (campo: keyof Actividad) => actividad.reduce((n, a) => n + a[campo], 0);
	const mensajes = sumar('mensajes');
	const personas = actividad.map((a) => ({
		id: a.usuarioId,
		nombre: gente.get(a.usuarioId)!,
		mensajes: a.mensajes,
		porcentaje: Math.round((a.mensajes / mensajes) * 100),
		palabras: a.palabras,
		fotos: a.fotos,
		stickers: a.stickers,
		videos: a.videos,
		audios: a.audios,
		segundos: a.segundos,
		reacciones: recibidas.get(a.usuarioId) ?? 0,
		dias: a.dias,
	}));
	for (const [id, nombre] of gente) {
		if (!personas.some((p) => p.id === id)) personas.push({ id, nombre, mensajes: 0, porcentaje: 0, palabras: 0, fotos: 0, stickers: 0, videos: 0, audios: 0, segundos: 0, reacciones: recibidas.get(id) ?? 0, dias: 0 });
	}
	return {
		total: {
			mensajes,
			palabras: sumar('palabras'),
			fotos: sumar('fotos'),
			stickers: sumar('stickers'),
			videos: sumar('videos'),
			audios: sumar('audios'),
			segundos: sumar('segundos'),
			reacciones: [...recibidas.values()].reduce((a, b) => a + b, 0),
			dias: preparar(db, `SELECT COUNT(DISTINCT fecha) FROM ${MENSAJES} WHERE fecha BETWEEN @desde AND @hasta`).pluck().get(rango) as number,
		},
		personas,
		evolucion: evolucion(db, rango, fechaDe(ahora)),
	};
}

export interface TerminoContado {
	texto: string;
	n: number;
	/** Cuántos la usaron. */
	personas: number;
	/** Quién más. */
	quien: string;
}

const EN_ESOS_MESES = 'c.mes BETWEEN substr(@desde, 1, 7) AND substr(@hasta, 1, 7) AND (@de IS NULL OR c.usuario_id = @de)';
/** Los que hay que saltear. Se buscan una vez, y no se compara el texto de cada fila. */
const SALTEADOS = 'SELECT id FROM chat_terminos WHERE clase = @clase AND valor IN (SELECT value FROM json_each(@sin))';

function masUsados(db: Db, clase: ClaseTermino, rango: Rango, de: number | null, cuantos: number, sin: readonly string[] = []): TerminoContado[] {
	const gente = genteDelChat(db);
	const filas = preparar(
		db,
		`SELECT s.id, t.muestra AS texto, s.n, (SELECT COUNT(DISTINCT c.usuario_id) FROM ${CUENTAS} c WHERE c.termino_id = s.id AND ${EN_ESOS_MESES}) AS personas
		FROM (
			SELECT c.termino_id AS id, SUM(c.n) AS n FROM ${CUENTAS} c
			WHERE c.clase = @clase AND ${EN_ESOS_MESES} AND c.termino_id NOT IN (${SALTEADOS})
			GROUP BY c.termino_id ORDER BY n DESC, c.termino_id LIMIT @cuantos
		) s JOIN chat_terminos t ON t.id = s.id ORDER BY s.n DESC, s.id`
	).all({ ...rango, de, clase: CLASES_TERMINO[clase], cuantos, sin: JSON.stringify(sin) }) as Array<{ id: number; texto: string; n: number; personas: number }>;
	const principal = preparar(
		db,
		`SELECT c.usuario_id FROM ${CUENTAS} c WHERE c.termino_id = @id AND ${EN_ESOS_MESES} GROUP BY c.usuario_id ORDER BY SUM(c.n) DESC, c.usuario_id LIMIT 1`
	).pluck();
	return filas.map(({ id, ...f }) => ({ ...f, quien: gente.get(principal.get({ ...rango, de, id }) as number)! }));
}

/** Las que cada uno usa mucho más que el resto. */
function palabrasTipicas(db: Db, rango: Rango): Array<{ id: number; nombre: string; palabras: Array<{ texto: string; n: number }> }> {
	const filas = preparar(
		db,
		`SELECT c.usuario_id, c.termino_id, SUM(c.n) FROM ${CUENTAS} c
		WHERE c.clase = @clase AND ${EN_ESOS_MESES} AND c.termino_id NOT IN (${SALTEADOS}) GROUP BY c.usuario_id, c.termino_id`
	).raw().all({ ...rango, de: null, clase: CLASES_TERMINO.palabra, sin: JSON.stringify(PALABRAS_VACIAS) }) as Array<[usuario: number, termino: number, n: number]>;
	const sumarA = (cuenta: Map<number, number>, id: number, n: number) => cuenta.set(id, (cuenta.get(id) ?? 0) + n);
	const [porTermino, porUsuario] = [new Map<number, number>(), new Map<number, number>()];
	let total = 0;
	for (const [usuario, termino, n] of filas) {
		sumarA(porTermino, termino, n);
		sumarA(porUsuario, usuario, n);
		total += n;
	}
	const puntajes = new Map<number, Array<{ termino: number; n: number; puntaje: number }>>();
	for (const [usuario, termino, n] of filas) {
		// Con menos, cualquier palabra rara parece típica.
		if (n < 3) continue;
		const puntaje = n * Math.log(n / porUsuario.get(usuario)! / (porTermino.get(termino)! / total));
		if (puntaje <= 0) continue;
		if (!puntajes.has(usuario)) puntajes.set(usuario, []);
		puntajes.get(usuario)!.push({ termino, n, puntaje });
	}
	const texto = preparar(db, 'SELECT muestra FROM chat_terminos WHERE id = ?').pluck();
	return [...genteDelChat(db)].flatMap(([id, nombre]) => {
		const suyas = (puntajes.get(id) ?? []).sort((a, b) => b.puntaje - a.puntaje).slice(0, 5);
		return suyas.length ? [{ id, nombre, palabras: suyas.map((p) => ({ texto: texto.get(p.termino) as string, n: p.n })) }] : [];
	});
}

const recortar = (texto: string | null, letras: number) => (texto && texto.length > letras ? `${texto.slice(0, letras).trimEnd()}…` : texto);

/** `de`: solo lo de esa persona. */
export function palabrasDelChat(db: Db, rango: Rango, de: number | null) {
	const gente = genteDelChat(db);
	const largos = preparar(
		db,
		`SELECT s.usuario_id AS usuarioId, s.fecha, s.palabras, m.texto FROM (
			SELECT id, usuario_id, fecha, palabras FROM ${MENSAJES}
			WHERE fecha BETWEEN @desde AND @hasta AND (@de IS NULL OR usuario_id = @de) AND palabras > 0 ORDER BY palabras DESC, id LIMIT 5
		) s JOIN chat_mensajes m ON m.id = s.id ORDER BY s.palabras DESC, s.id`
	).all({ ...rango, de }) as Array<{ usuarioId: number; fecha: Fecha; palabras: number; texto: string }>;
	return {
		palabras: masUsados(db, 'palabra', rango, de, 30, PALABRAS_VACIAS),
		emojis: masUsados(db, 'emoji', rango, de, 15),
		// Los que son una sola palabra vacía ("sí", "no", "dale") también valen: es el mensaje entero.
		frases: masUsados(db, 'frase', rango, de, 10),
		links: masUsados(db, 'link', rango, de, 10),
		tipicas: palabrasTipicas(db, rango).filter((p) => de === null || p.id === de),
		largos: largos.map((m) => ({ nombre: gente.get(m.usuarioId)!, fecha: m.fecha, palabras: m.palabras, texto: recortar(m.texto, 280)! })),
	};
}

/** Quién dice más una palabra o un emoji. */
export function buscarEnElChat(db: Db, rango: Rango, buscado: string): { buscado: string; total: number; personas: Array<{ nombre: string; n: number }> } {
	const valor = normalizar(sinEstirar(buscado)).replaceAll('\uFE0F', '');
	const gente = genteDelChat(db);
	const filas = preparar(
		db,
		`SELECT c.usuario_id AS id, SUM(c.n) AS n FROM chat_terminos t JOIN ${CUENTAS} c ON c.termino_id = t.id
		WHERE t.clase IN (${CLASES_TERMINO.palabra}, ${CLASES_TERMINO.emoji}) AND t.valor = @valor AND ${EN_ESOS_MESES} GROUP BY 1 ORDER BY n DESC`
	).all({ ...rango, de: null, valor }) as Array<{ id: number; n: number }>;
	return { buscado: buscado.trim(), total: filas.reduce((n, f) => n + f.n, 0), personas: filas.map((f) => ({ nombre: gente.get(f.id)!, n: f.n })) };
}

export interface ArchivoRepetido {
	id: number;
	/** El principio de la huella: es lo que lo distingue de los demás. */
	codigo: string;
	nombre: string | null;
	/** Si se guardó para verlo o escucharlo. */
	copia: boolean;
	n: number;
	personas: number;
	quien: string;
	/** La primera vez que apareció, para buscarlo en el chat. */
	primero: { nombre: string; momento: number };
}

const GRUPOS_DE_ARCHIVOS = {
	stickers: ['sticker'],
	fotos: ['foto'],
	videos: ['video', 'gif'],
	audios: ['audio'],
	archivos: ['archivo'],
} as const satisfies Record<string, readonly TipoMensaje[]>;

/** Los que se muestran de cada tipo. */
export const PUESTOS = 15;

/** Los que se mandaron más de una vez. */
export function archivosDelChat(db: Db, rango: Rango, de: number | null): Record<keyof typeof GRUPOS_DE_ARCHIVOS, { mandados: number; distintos: number; repetidos: ArchivoRepetido[] }> {
	const gente = genteDelChat(db);
	const ENTRE = 'm.archivo_id IS NOT NULL AND m.fecha BETWEEN @desde AND @hasta AND (@de IS NULL OR m.usuario_id = @de)';
	const porTipo = preparar(
		db,
		`SELECT a.tipo, COUNT(*) AS mandados, COUNT(DISTINCT m.archivo_id) AS distintos FROM ${MENSAJES} m JOIN chat_archivos a ON a.id = m.archivo_id WHERE ${ENTRE} GROUP BY a.tipo`
	).all({ ...rango, de }) as Array<{ tipo: TipoMensaje; mandados: number; distintos: number }>;
	const repetidos = preparar(
		db,
		`SELECT a.id, a.tipo, lower(substr(hex(a.huella), 1, 6)) AS codigo, a.nombre, a.adjunto_id IS NOT NULL AS copia, s.n, s.personas FROM (
			SELECT m.archivo_id, COUNT(*) AS n, COUNT(DISTINCT m.usuario_id) AS personas, MAX(m.momento) AS ultimo FROM ${MENSAJES} m WHERE ${ENTRE} GROUP BY m.archivo_id HAVING n > 1
		) s JOIN chat_archivos a ON a.id = s.archivo_id ORDER BY s.n DESC, s.ultimo DESC`
	).all({ ...rango, de }) as Array<Omit<ArchivoRepetido, 'quien' | 'primero' | 'copia'> & { tipo: TipoMensaje; copia: number }>;
	const quien = preparar(db, `SELECT m.usuario_id FROM ${MENSAJES} m WHERE m.archivo_id = @id AND ${ENTRE} GROUP BY 1 ORDER BY COUNT(*) DESC, MIN(m.momento) LIMIT 1`).pluck();
	const primero = preparar(db, `SELECT usuario_id AS usuarioId, momento FROM ${MENSAJES} WHERE archivo_id = ? ORDER BY momento LIMIT 1`);
	const armar = (tipos: readonly TipoMensaje[]) => {
		const suyos = porTipo.filter((t) => tipos.includes(t.tipo));
		return {
			mandados: suyos.reduce((n, t) => n + t.mandados, 0),
			distintos: suyos.reduce((n, t) => n + t.distintos, 0),
			repetidos: repetidos.filter((f) => tipos.includes(f.tipo)).slice(0, PUESTOS).map(({ tipo: _, ...f }) => {
				const p = primero.get(f.id) as { usuarioId: number; momento: number };
				return { ...f, copia: !!f.copia, quien: gente.get(quien.get({ ...rango, de, id: f.id }) as number)!, primero: { nombre: gente.get(p.usuarioId)!, momento: p.momento * 1000 } };
			}),
		};
	};
	return Object.fromEntries(Object.entries(GRUPOS_DE_ARCHIVOS).map(([grupo, tipos]) => [grupo, armar(tipos)])) as ReturnType<typeof archivosDelChat>;
}

export function horariosDelChat(db: Db, rango: Rango, de: number | null) {
	const filas = preparar(
		db,
		`SELECT fecha, hora, COUNT(*) AS n FROM ${MENSAJES} WHERE fecha BETWEEN @desde AND @hasta AND (@de IS NULL OR usuario_id = @de) GROUP BY fecha, hora`
	).all({ ...rango, de }) as Array<{ fecha: Fecha; hora: number; n: number }>;
	/** De lunes a domingo, con sus 24 horas. */
	const grilla = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
	const porDia = new Map<Fecha, number>();
	for (const { fecha, hora, n } of filas) {
		grilla[(diaDeSemana(fecha) + 6) % 7]![hora]! += n;
		porDia.set(fecha, (porDia.get(fecha) ?? 0) + n);
	}
	let silencio: { desde: number; hasta: number } | null = null;
	let anterior: number | null = null;
	const huecos = huecosDelChat(db).map((h) => new Date(`${h.desde}T00:00:00`).getTime() / 1000);
	const conHueco = (desde: number, hasta: number) => huecos.some((h) => h > desde && h <= hasta);
	// Si habló alguien sin registrar tampoco hubo silencio.
	const momentos = preparar(db, `SELECT momento FROM ${de === null ? 'chat_mensajes' : MENSAJES} WHERE fecha BETWEEN @desde AND @hasta ${de === null ? '' : 'AND usuario_id = @de'} ORDER BY fecha, momento`).pluck();
	for (const momento of momentos.iterate({ ...rango, ...(de !== null && { de }) }) as Iterable<number>) {
		if (anterior !== null && (!silencio || momento - anterior > silencio.hasta - silencio.desde) && !conHueco(anterior, momento)) silencio = { desde: anterior, hasta: momento };
		anterior = momento;
	}
	return {
		grilla,
		diasTop: [...porDia].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)).slice(0, 5).map(([fecha, n]) => ({ fecha, n })),
		/** El rato más largo sin que nadie escriba. */
		silencio: silencio && { desde: silencio.desde * 1000, hasta: silencio.hasta * 1000 },
	};
}

export interface Vinculo {
	de: number;
	a: number;
	n: number;
}

export function vinculosDelChat(db: Db, rango: Rango) {
	const gente = genteDelChat(db);
	const leer = (sql: string) => preparar(db, sql).all(rango) as Vinculo[];
	const respuestas = leer(`SELECT m.usuario_id AS de, g.usuario_id AS a, COUNT(*) AS n FROM ${MENSAJES} m JOIN ${REGISTRADOS} g ON g.numero_id = m.responde_a WHERE m.fecha BETWEEN @desde AND @hasta GROUP BY 1, 2`);
	const reacciones = leer(
		`SELECT r.usuario_id AS de, m.usuario_id AS a, COUNT(*) AS n FROM ${REACCIONES} r JOIN ${MENSAJES} m ON m.id = r.mensaje_id WHERE r.fecha BETWEEN @desde AND @hasta GROUP BY 1, 2`
	);
	const menciones = leer(
		`SELECT d.usuario_id AS de, a.usuario_id AS a, COUNT(*) AS n FROM chat_menciones x CROSS JOIN chat_mensajes m ON m.id = x.mensaje_id
		JOIN ${REGISTRADOS} d ON d.numero_id = m.numero_id JOIN ${REGISTRADOS} a ON a.numero_id = x.numero_id
		WHERE m.fecha BETWEEN @desde AND @hasta GROUP BY 1, 2`
	);

	const parejas = new Map<string, { a: number; b: number; n: number }>();
	for (const { de, a, n } of [...respuestas, ...reacciones, ...menciones]) {
		if (de === a) continue;
		const [x, y] = de < a ? [de, a] : [a, de];
		const pareja = parejas.get(`${x}-${y}`) ?? { a: x, b: y, n: 0 };
		pareja.n += n;
		parejas.set(`${x}-${y}`, pareja);
	}
	const destacados = preparar(
		db,
		`SELECT m.usuario_id AS usuarioId, m.fecha, m.tipo, m.texto, COUNT(*) AS n, group_concat(DISTINCT r.emoji) AS emojis
		FROM ${REACCIONES} r JOIN ${MENSAJES} m ON m.id = r.mensaje_id
		WHERE m.fecha BETWEEN @desde AND @hasta AND m.borrado = 0 GROUP BY m.id ORDER BY n DESC, m.id DESC LIMIT 10`
	).all(rango) as Array<{ usuarioId: number; fecha: Fecha; tipo: TipoMensaje; texto: string | null; n: number; emojis: string }>;
	return {
		gente: [...gente].map(([id, nombre]) => ({ id, nombre })),
		respuestas,
		reacciones,
		menciones,
		parejas: [...parejas.values()].sort((x, y) => y.n - x.n).slice(0, 5).map(({ a, b, n }) => ({ nombres: [gente.get(a)!, gente.get(b)!] as const, n })),
		emojis: preparar(
			db,
			`SELECT r.emoji AS texto, COUNT(*) AS n FROM ${REACCIONES} r JOIN ${MENSAJES} m ON m.id = r.mensaje_id WHERE r.fecha BETWEEN @desde AND @hasta GROUP BY r.emoji ORDER BY n DESC, r.emoji LIMIT 10`
		).all(rango) as Array<{ texto: string; n: number }>,
		destacados: destacados.map((m) => ({ nombre: gente.get(m.usuarioId)!, fecha: m.fecha, tipo: m.tipo, texto: recortar(m.texto, 200), n: m.n, emojis: m.emojis.replaceAll(',', ' ') })),
	};
}
