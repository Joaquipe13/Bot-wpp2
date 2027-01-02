import { randomBytes } from 'crypto';
import { HORA } from '../base/config';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { exigirFecha, fechaDe, sumarDias, type Fecha } from '../base/fechas';
import { quienesPueden, type PermisoWeb } from '../personas/permisos';
import type { Usuario } from '../personas/usuarios';

/**
 * Juntadas. Quien organiza (uno o varios) la edita, la confirma o la suspende. Quienes pueden
 * administrar todas hacen lo mismo con las ajenas: eso lo decide quien llama, porque el permiso
 * es distinto en la web y en el chat.
 */

export const ESTADOS_JUNTADA = ['abierta', 'confirmada', 'suspendida'] as const;
export type EstadoJuntada = (typeof ESTADOS_JUNTADA)[number];
export type Respuesta = 'va' | 'no';
export type MetodoLlegada = 'qr' | 'frase' | 'organizador';

export interface DatosJuntada {
	titulo: string;
	fecha: Fecha;
	/** "21:00" */
	hora: string;
	lugar: string;
	detalle: string;
	/** Si no, solo los de `invitados`. */
	paraTodos: boolean;
	organizadores: number[];
	invitados: number[];
}
export interface ResumenJuntada {
	id: number;
	titulo: string;
	fecha: Fecha;
	hora: string;
	lugar: string;
	estado: EstadoJuntada;
	/** Cuando es suspendida. */
	motivo: string | null;
	paraTodos: boolean;
	/** Milisegundos. */
	empieza: number;
	/** Ya terminó, la hayan hecho o no. */
	pasada: boolean;
	organizadores: Array<{ id: number; nombre: string }>;
	van: number;
	llegaron: number;
	/** Lo que contestó quien la mira. */
	respuesta: Respuesta | null;
	llegue: boolean;
}
export interface Invitado {
	id: number;
	nombre: string;
	respuesta: Respuesta | null;
	/** Milisegundos. */
	llegoEn: number | null;
	metodo: MetodoLlegada | null;
}
export interface Juntada extends ResumenJuntada {
	detalle: string;
	/** Con `paraTodos`, todos los que pueden ir; si no, los elegidos. */
	invitados: Invitado[];
}

const HORA_MS = 60 * 60_000;
/** Desde cuánto antes se puede registrar la llegada, y hasta cuánto después. */
const ABRE_ANTES_MS = 2 * HORA_MS;
const CIERRA_DESPUES_MS = 12 * HORA_MS;

/** En la hora local del proceso, como las fechas. */
const momentoDe = (fecha: Fecha, hora: string): number => new Date(`${fecha}T${hora}:00`).getTime();

/** Quiénes pueden ir a una juntada de todos: los activos que ya pusieron su nombre. */
const GENTE = "SELECT id, nombre FROM usuarios WHERE estado = 'activo' AND nombre <> COALESCE(jid, '') AND baneado_hasta IS NULL";

/** Lo que tiene que poder hacer alguien en la web para que lo elijan. */
const PARA_ORGANIZAR: PermisoWeb = 'web:juntadas.crear';
const PARA_INVITAR: PermisoWeb = 'web:juntadas.ver';

interface Persona {
	id: number;
	nombre: string;
}

/** A quiénes se puede elegir al armar una. */
export function genteParaJuntadas(db: Db): { organizan: Persona[]; invitables: Persona[] } {
	const gente = db.prepare(`${GENTE} ORDER BY nombre COLLATE NOCASE`).all() as Persona[];
	const con = (permiso: PermisoWeb) => {
		const pueden = new Set(quienesPueden(db, permiso));
		return gente.filter((g) => pueden.has(g.id));
	};
	return { organizan: con(PARA_ORGANIZAR), invitables: con(PARA_INVITAR) };
}

const SELECT = `
	SELECT j.*, m.respuesta AS mia, m.llego_en AS mi_llegada, m.usuario_id IS NOT NULL AS estoy,
		(SELECT json_group_array(json_object('id', u.id, 'nombre', u.nombre)) FROM juntada_organizadores o JOIN usuarios u ON u.id = o.usuario_id WHERE o.juntada_id = j.id) AS organizadores,
		(SELECT COUNT(*) FROM juntada_invitados i WHERE i.juntada_id = j.id AND i.respuesta = 'va') AS van,
		(SELECT COUNT(*) FROM juntada_invitados i WHERE i.juntada_id = j.id AND i.llego_en IS NOT NULL) AS llegaron
	FROM juntadas j LEFT JOIN juntada_invitados m ON m.juntada_id = j.id AND m.usuario_id = @yo`;

function desdeFila(fila: any, ahora: number): ResumenJuntada {
	const empieza = momentoDe(fila.fecha, fila.hora);
	return {
		id: fila.id,
		titulo: fila.titulo,
		fecha: fila.fecha,
		hora: fila.hora,
		lugar: fila.lugar,
		estado: fila.estado,
		motivo: fila.motivo,
		paraTodos: fila.para_todos === 1,
		empieza,
		pasada: ahora > empieza + CIERRA_DESPUES_MS,
		organizadores: JSON.parse(fila.organizadores),
		van: fila.van,
		llegaron: fila.llegaron,
		respuesta: fila.mia,
		llegue: fila.mi_llegada !== null,
	};
}

export const esOrganizador = (juntada: Pick<ResumenJuntada, 'organizadores'>, usuario: Pick<Usuario, 'id'>): boolean =>
	juntada.organizadores.some((o) => o.id === usuario.id);

/** Una privada solo la ven los invitados, quienes la organizan y quien administra. */
const esDeLaPartida = (fila: any, juntada: ResumenJuntada, usuario: Usuario) => juntada.paraTodos || fila.estoy === 1 || esOrganizador(juntada, usuario);

export interface QuienPide {
	usuario: Usuario;
	/** Tiene permiso sobre las juntadas de los demás. */
	administra: boolean;
}

/** Entre esas fechas, de la más cercana en el tiempo a la más lejana. */
export function listarJuntadas(db: Db, { usuario, administra }: QuienPide, desde: Fecha, hasta: Fecha, ahora = Date.now()): ResumenJuntada[] {
	const filas = db.prepare(`${SELECT} WHERE j.fecha BETWEEN @desde AND @hasta ORDER BY j.fecha, j.hora, j.id`).all({ yo: usuario.id, desde, hasta });
	return filas.flatMap((fila) => {
		const juntada = desdeFila(fila, ahora);
		return administra || esDeLaPartida(fila, juntada, usuario) ? [juntada] : [];
	});
}

/** Las que vienen o se están haciendo ahora. */
export function proximasJuntadas(db: Db, quien: QuienPide, ahora = Date.now()): ResumenJuntada[] {
	return listarJuntadas(db, quien, sumarDias(fechaDe(new Date(ahora)), -1), '9999-12-31', ahora).filter((j) => !j.pasada);
}

export function buscarJuntada(db: Db, { usuario, administra }: QuienPide, id: number, ahora = Date.now()): Juntada {
	const fila = db.prepare(`${SELECT} WHERE j.id = @id`).get({ yo: usuario.id, id }) as any;
	const juntada = fila && desdeFila(fila, ahora);
	if (!juntada || !(administra || esDeLaPartida(fila, juntada, usuario))) throw new ErrorDeNegocio('Esa juntada no existe.', 404);
	const invitados = db
		.prepare(
			`SELECT u.id, u.nombre, i.respuesta, i.llego_en AS llegoEn, i.metodo FROM usuarios u
			LEFT JOIN juntada_invitados i ON i.usuario_id = u.id AND i.juntada_id = @id
			WHERE i.usuario_id IS NOT NULL OR (@todos = 1 AND u.id IN (SELECT id FROM (${GENTE})))
			ORDER BY i.llego_en IS NULL, i.llego_en, u.nombre COLLATE NOCASE`
		)
		.all({ id, todos: fila.para_todos }) as Invitado[];
	return { ...juntada, detalle: fila.detalle, invitados };
}

/** La misma, si además la puede cambiar. */
export function exigirOrganizador(db: Db, quien: QuienPide, id: number, ahora = Date.now()): Juntada {
	const juntada = buscarJuntada(db, quien, id, ahora);
	if (!quien.administra && !esOrganizador(juntada, quien.usuario)) throw new ErrorDeNegocio('Solo la puede cambiar quien la organiza.', 403);
	return juntada;
}

/** `estaban`: los que ya eran parte. Se quedan aunque no tengan el permiso, así cambiar la hora no echa a nadie. */
function limpiar(db: Db, datos: DatosJuntada, estaban: Pick<DatosJuntada, 'organizadores' | 'invitados'>): DatosJuntada {
	exigirFecha(datos.fecha);
	if (!HORA.test(datos.hora)) throw new ErrorDeNegocio('La hora no es válida.');
	const titulo = datos.titulo.trim().replace(/\s+/g, ' ');
	const lugar = datos.lugar.trim().replace(/\s+/g, ' ');
	const detalle = datos.detalle.trim();
	if (!titulo || titulo.length > 80) throw new ErrorDeNegocio('El título tiene que tener entre 1 y 80 letras.');
	if (lugar.length > 120) throw new ErrorDeNegocio('El lugar puede tener hasta 120 letras.');
	if (detalle.length > 1000) throw new ErrorDeNegocio('El detalle puede tener hasta 1000 letras.');
	const organizadores = [...new Set(datos.organizadores)];
	const invitados = datos.paraTodos ? [] : [...new Set(datos.invitados)];
	if (!organizadores.length) throw new ErrorDeNegocio('Tiene que organizarla al menos una persona.');
	const existe = db.prepare("SELECT 1 FROM usuarios WHERE id = ? AND estado = 'activo'");
	if ([...organizadores, ...invitados].some((id) => !existe.get(id))) throw new ErrorDeNegocio('Una de las personas ya no es un usuario activo.');
	const falta = (ids: number[], permiso: PermisoWeb, ya: number[]) => {
		const pueden = new Set([...quienesPueden(db, permiso), ...ya]);
		return ids.some((id) => !pueden.has(id));
	};
	if (falta(organizadores, PARA_ORGANIZAR, estaban.organizadores)) throw new ErrorDeNegocio('Solo puede organizar quien tiene permiso para crear juntadas.');
	if (falta(invitados, PARA_INVITAR, estaban.invitados)) throw new ErrorDeNegocio('Solo se puede invitar a quien tiene permiso para ver las juntadas.');
	return { titulo, lugar, detalle, organizadores, invitados, fecha: datos.fecha, hora: datos.hora, paraTodos: datos.paraTodos };
}

function ponerGente(db: Db, id: number, { paraTodos, organizadores, invitados }: DatosJuntada): void {
	db.prepare('DELETE FROM juntada_organizadores WHERE juntada_id = ?').run(id);
	const organiza = db.prepare('INSERT INTO juntada_organizadores (juntada_id, usuario_id) VALUES (?, ?)');
	for (const usuarioId of organizadores) organiza.run(id, usuarioId);

	const quedan = new Set(paraTodos ? [] : [...invitados, ...organizadores]);
	const invitar = db.prepare('INSERT OR IGNORE INTO juntada_invitados (juntada_id, usuario_id) VALUES (?, ?)');
	for (const usuarioId of quedan) invitar.run(id, usuarioId);
	if (paraTodos) return;
	// Quien ya llegó no se borra: fue.
	const actuales = db.prepare('SELECT usuario_id FROM juntada_invitados WHERE juntada_id = ? AND llego_en IS NULL').pluck().all(id) as number[];
	const quitar = db.prepare('DELETE FROM juntada_invitados WHERE juntada_id = ? AND usuario_id = ?');
	for (const usuarioId of actuales) if (!quedan.has(usuarioId)) quitar.run(id, usuarioId);
}

/** Quien la crea organiza, junto con los que haya elegido, y ya cuenta como que va. */
export function crearJuntada(db: Db, actor: Usuario, datos: DatosJuntada): number {
	return db.transaction(() => {
		const organizadores = datos.organizadores.length ? datos.organizadores : [actor.id];
		// Quien la crea puede tener el permiso solo en el chat.
		const limpios = limpiar(db, { ...datos, organizadores }, { organizadores: [actor.id], invitados: [] });
		const { titulo, fecha, hora, lugar, detalle, paraTodos } = limpios;
		const { lastInsertRowid } = db
			.prepare('INSERT INTO juntadas (titulo, fecha, hora, lugar, detalle, para_todos, secreto, creada_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
			.run(titulo, fecha, hora, lugar, detalle, paraTodos ? 1 : 0, randomBytes(16).toString('hex'), actor.id);
		const id = Number(lastInsertRowid);
		ponerGente(db, id, limpios);
		for (const usuarioId of limpios.organizadores) anotarRespuesta(db, id, usuarioId, 'va');
		auditar(db, actor.id, 'juntadas.crear', { id, ...limpios });
		return id;
	}).immediate();
}

export function editarJuntada(db: Db, quien: QuienPide, id: number, datos: DatosJuntada): void {
	db.transaction(() => {
		const antes = exigirOrganizador(db, quien, id);
		const invitados = db.prepare('SELECT usuario_id FROM juntada_invitados WHERE juntada_id = ?').pluck().all(id) as number[];
		const limpios = limpiar(db, datos, { organizadores: antes.organizadores.map((o) => o.id), invitados });
		const { titulo, fecha, hora, lugar, detalle, paraTodos } = limpios;
		db.prepare('UPDATE juntadas SET titulo = ?, fecha = ?, hora = ?, lugar = ?, detalle = ?, para_todos = ? WHERE id = ?').run(
			titulo,
			fecha,
			hora,
			lugar,
			detalle,
			paraTodos ? 1 : 0,
			id
		);
		ponerGente(db, id, limpios);
		auditar(db, quien.usuario.id, 'juntadas.editar', { id, ...limpios });
	}).immediate();
}

/** Se hace, se suspende, o vuelve a quedar abierta. */
export function cambiarEstadoJuntada(db: Db, quien: QuienPide, id: number, estado: EstadoJuntada, motivo = ''): void {
	const limpio = motivo.trim().replace(/\s+/g, ' ');
	if (limpio.length > 200) throw new ErrorDeNegocio('El motivo puede tener hasta 200 letras.');
	db.transaction(() => {
		const juntada = exigirOrganizador(db, quien, id);
		if (juntada.estado === estado) throw new ErrorDeNegocio(`${juntada.titulo} ya está ${estado}.`);
		if (estado === 'suspendida' && juntada.llegaron > 0) throw new ErrorDeNegocio('Ya llegó gente: no se puede suspender.');
		db.prepare('UPDATE juntadas SET estado = ?, motivo = ? WHERE id = ?').run(estado, estado === 'suspendida' ? limpio || null : null, id);
		auditar(db, quien.usuario.id, 'juntadas.estado', { id, antes: juntada.estado, estado, motivo: limpio });
	}).immediate();
}

/** Con gente que ya fue solo la borra quien administra, porque cambia el recuento de todos. */
export function borrarJuntada(db: Db, quien: QuienPide, id: number): void {
	db.transaction(() => {
		const juntada = exigirOrganizador(db, quien, id);
		if (juntada.llegaron > 0 && !quien.administra) throw new ErrorDeNegocio('Ya fue gente: solo la puede borrar un admin.', 403);
		db.prepare('DELETE FROM juntadas WHERE id = ?').run(id);
		auditar(db, quien.usuario.id, 'juntadas.borrar', juntada);
	}).immediate();
}

function anotarRespuesta(db: Db, id: number, usuarioId: number, respuesta: Respuesta | null): void {
	db.prepare(
		`INSERT INTO juntada_invitados (juntada_id, usuario_id, respuesta) VALUES (?, ?, ?)
		ON CONFLICT(juntada_id, usuario_id) DO UPDATE SET respuesta = excluded.respuesta`
	).run(id, usuarioId, respuesta);
}

/** null vuelve atrás, como si no hubiera contestado. */
export function responderJuntada(db: Db, quien: QuienPide, id: number, respuesta: Respuesta | null, ahora = Date.now()): ResumenJuntada {
	return db.transaction(() => {
		const juntada = buscarJuntada(db, quien, id, ahora);
		if (juntada.estado === 'suspendida') throw new ErrorDeNegocio(`${juntada.titulo} está suspendida.`);
		if (juntada.pasada) throw new ErrorDeNegocio(`${juntada.titulo} ya pasó.`);
		anotarRespuesta(db, id, quien.usuario.id, respuesta);
		return buscarJuntada(db, quien, id, ahora);
	}).immediate();
}

/** Si ahora se puede registrar la llegada. */
export function puertaAbierta(juntada: Pick<ResumenJuntada, 'empieza' | 'estado'>, ahora = Date.now()): boolean {
	return juntada.estado !== 'suspendida' && ahora >= juntada.empieza - ABRE_ANTES_MS && ahora <= juntada.empieza + CIERRA_DESPUES_MS;
}

export function exigirPuertaAbierta(juntada: ResumenJuntada, ahora: number): void {
	if (puertaAbierta(juntada, ahora)) return;
	if (juntada.estado === 'suspendida') throw new ErrorDeNegocio(`${juntada.titulo} está suspendida.`);
	throw new ErrorDeNegocio(juntada.pasada ? `${juntada.titulo} ya pasó.` : 'Todavía es temprano: se puede registrar la llegada desde dos horas antes.');
}

/** No pisa una llegada anterior: vale la primera. */
export function anotarLlegada(db: Db, id: number, usuarioId: number, metodo: MetodoLlegada, momento: number): boolean {
	const { changes } = db
		.prepare(
			`INSERT INTO juntada_invitados (juntada_id, usuario_id, llego_en, metodo) VALUES (@id, @usuarioId, @momento, @metodo)
			ON CONFLICT(juntada_id, usuario_id) DO UPDATE SET llego_en = excluded.llego_en, metodo = excluded.metodo WHERE llego_en IS NULL`
		)
		.run({ id, usuarioId, momento, metodo });
	return changes > 0;
}

/**
 * La tilda quien organiza, también días después: el QR es para jugar, esto es para corregir.
 * Si la juntada ya terminó no se sabe a qué hora llegó, y queda la del comienzo.
 */
export function marcarLlegada(db: Db, quien: QuienPide, id: number, usuarioId: number, llego: boolean, ahora = Date.now()): void {
	db.transaction(() => {
		const juntada = exigirOrganizador(db, quien, id, ahora);
		if (juntada.estado === 'suspendida') throw new ErrorDeNegocio(`${juntada.titulo} está suspendida.`);
		if (ahora < juntada.empieza - ABRE_ANTES_MS) throw new ErrorDeNegocio('Todavía es temprano para marcar quién llegó.');
		if (!juntada.invitados.some((i) => i.id === usuarioId)) throw new ErrorDeNegocio('Esa persona no está invitada.', 404);
		if (llego) anotarLlegada(db, id, usuarioId, 'organizador', juntada.pasada ? juntada.empieza : ahora);
		else db.prepare('UPDATE juntada_invitados SET llego_en = NULL, metodo = NULL WHERE juntada_id = ? AND usuario_id = ?').run(id, usuarioId);
		auditar(db, quien.usuario.id, 'juntadas.llegada', { id, usuarioId, llego });
	}).immediate();
}
