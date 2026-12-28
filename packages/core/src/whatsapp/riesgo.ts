import type { Db } from '../base/db';
import { leerConfig, type Config } from '../base/config';
import { fechaDe, type Fecha } from '../base/fechas';
import { contar, DIA_MS, HORA_MS, leerEstado, type EstadoWhatsapp } from './estado';

/**
 * Qué tan cerca está el número de que WhatsApp lo sancione, de 0 a 100.
 *
 * WhatsApp no publica números: solo dice que no permite mensajes masivos ni automáticos y que
 * lo detecta un clasificador. Los pesos de acá son una estimación prudente, armada con las
 * señales que sí informa (restricción, cupo, mensajes rechazados) y con lo que más suele
 * terminar en baneo. El índice es el de la peor señal, no un promedio: con una sola alcanza.
 */

export type Nivel = 'verde' | 'amarillo' | 'rojo';

export interface Senial {
	clave: 'sancion' | 'restriccion' | 'cupo' | 'rechazos' | 'volumen' | 'avisos' | 'desconexiones';
	titulo: string;
	/** De 0 a 100. */
	valor: number;
	detalle: string;
}
export interface Riesgo {
	indice: number;
	nivel: Nivel;
	seniales: Senial[];
}

const AMARILLO = 50;
const ROJO = 80;
export const nivelDe = (indice: number): Nivel => (indice >= ROJO ? 'rojo' : indice >= AMARILLO ? 'amarillo' : 'verde');

const ENVIOS = ['respuesta', 'aviso'] as const;
const AVISOS_DE_CUPO = { ninguno: 0, primero: 60, segundo: 85, agotado: 100 };

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const restriccionActiva = ({ restriccion }: Pick<EstadoWhatsapp, 'restriccion'>, ahora: number): boolean =>
	restriccion !== null && (restriccion.hasta === null || restriccion.hasta > ahora);

export function calcularRiesgo(db: Db, ahora = Date.now(), config: Config = leerConfig(db)): Riesgo {
	const estado = leerEstado(db);
	const ultimaSancion = db.prepare("SELECT MAX(momento) FROM whatsapp_registro WHERE tipo = 'sancion'").pluck().get() as number | null;
	const diasDeSancion = ultimaSancion === null ? null : Math.floor((ahora - ultimaSancion) / DIA_MS);
	const restringida = restriccionActiva(estado, ahora);
	const rechazos = contar(db, ['rechazado'], ahora - DIA_MS);
	const hora = contar(db, ENVIOS, ahora - HORA_MS);
	const dia = contar(db, ENVIOS, ahora - DIA_MS);
	const avisos = contar(db, ['aviso'], ahora - DIA_MS);
	const cortes = contar(db, ['desconexion'], ahora - DIA_MS);
	const { cupo } = estado;

	const seniales: Senial[] = [
		{
			clave: 'sancion',
			titulo: 'Sanciones',
			// Después de una, la cuenta queda más vigilada: va bajando durante un mes.
			valor: diasDeSancion === null ? 0 : diasDeSancion < 1 ? 100 : Math.max(0, 80 - diasDeSancion * 3),
			detalle: diasDeSancion === null ? 'Ninguna en el último mes' : `La última, hace ${plural(diasDeSancion, 'día', 'días')}`,
		},
		{
			clave: 'restriccion',
			titulo: 'Restricción de WhatsApp',
			valor: restringida ? 100 : 0,
			detalle: restringida ? 'WhatsApp no le deja escribir a gente nueva' : 'Sin restricciones',
		},
		{
			clave: 'cupo',
			titulo: 'Chats nuevos del mes',
			valor: cupo ? Math.max(AVISOS_DE_CUPO[cupo.aviso], cupo.total > 0 ? Math.round((cupo.usados / cupo.total) * 70) : 0) : 0,
			detalle: cupo?.total ? `${cupo.usados} de ${cupo.total} que permite WhatsApp` : 'WhatsApp no informó ningún límite',
		},
		{
			clave: 'rechazos',
			titulo: 'Mensajes rechazados',
			valor: Math.min(95, rechazos === 0 ? 0 : 40 + rechazos * 15),
			detalle: rechazos ? `${plural(rechazos, 'mensaje', 'mensajes')} en 24 horas` : 'Ninguno en 24 horas',
		},
		{
			clave: 'volumen',
			titulo: 'Cantidad de mensajes',
			valor: Math.min(75, Math.round(Math.max(hora / config.mensajesPorHora, dia / config.mensajesPorDia) * 70)),
			detalle: `${hora} en la última hora y ${dia} en el último día`,
		},
		{
			clave: 'avisos',
			titulo: 'Avisos sin que los pidan',
			valor: config.avisosPorDia ? Math.min(60, Math.round((avisos / config.avisosPorDia) * 45)) : 0,
			detalle: `${avisos} de ${config.avisosPorDia} por día`,
		},
		{
			clave: 'desconexiones',
			titulo: 'Desconexiones',
			valor: Math.min(80, cortes * 4),
			detalle: cortes ? `${plural(cortes, 'corte', 'cortes')} en 24 horas` : 'Ninguna en 24 horas',
		},
	];
	const indice = Math.max(...seniales.map((s) => s.valor));
	return { indice, nivel: nivelDe(indice), seniales };
}

export type PermisoDeEnvio = { ok: true; esperaMs: number } | { ok: false; motivo: string };

/** Entre un mensaje y el siguiente. Con el índice en amarillo o rojo, el doble. */
const SEPARACION_MS = 1000;

/**
 * Por acá pasa todo lo que el bot quiere mandar. Lo que se pasa de los límites no se guarda para
 * después: contestar un comando media hora tarde no sirve y suma volumen.
 */
export function permisoParaResponder(db: Db, ahora = Date.now()): PermisoDeEnvio {
	const config = leerConfig(db);
	if (restriccionActiva(leerEstado(db), ahora)) return { ok: false, motivo: 'WhatsApp restringió la cuenta' };
	const { nivel } = calcularRiesgo(db, ahora, config);
	const parte = nivel === 'rojo' ? 0.5 : 1;
	const topes = [
		[60_000, config.mensajesPorMinuto, 'minuto'],
		[HORA_MS, config.mensajesPorHora, 'hora'],
		[DIA_MS, config.mensajesPorDia, 'día'],
	] as const;
	for (const [ventana, tope, nombre] of topes) {
		if (contar(db, ENVIOS, ahora - ventana) >= Math.ceil(tope * parte)) return { ok: false, motivo: `Se llegó al máximo de mensajes por ${nombre}` };
	}
	return { ok: true, esperaMs: nivel === 'verde' ? SEPARACION_MS : SEPARACION_MS * 2 };
}

/** La llama el bot cada tanto: así queda el pico de cada día. */
export function anotarRiesgo(db: Db, ahora = Date.now()): Riesgo {
	const riesgo = calcularRiesgo(db, ahora);
	db.prepare('INSERT INTO whatsapp_riesgo (fecha, indice) VALUES (?, ?) ON CONFLICT(fecha) DO UPDATE SET indice = MAX(indice, excluded.indice)').run(
		fechaDe(new Date(ahora)),
		riesgo.indice
	);
	return riesgo;
}

export interface DiaDeWhatsapp {
	fecha: Fecha;
	/** El más alto del día, o null si el bot estuvo apagado. */
	indice: number | null;
	mensajes: number;
	descartados: number;
	rechazados: number;
	desconexiones: number;
}

export function historialDeWhatsapp(db: Db, dias: number, ahora = Date.now()): DiaDeWhatsapp[] {
	const fechas = Array.from({ length: dias }, (_, i) => fechaDe(new Date(ahora - (dias - 1 - i) * DIA_MS)));
	const registro = db
		.prepare("SELECT date(momento / 1000, 'unixepoch', 'localtime') AS fecha, tipo, COUNT(*) AS n FROM whatsapp_registro GROUP BY 1, 2")
		.all() as Array<{ fecha: Fecha; tipo: string; n: number }>;
	const indices = new Map(
		(db.prepare('SELECT fecha, indice FROM whatsapp_riesgo').all() as Array<{ fecha: Fecha; indice: number }>).map((f) => [f.fecha, f.indice])
	);
	const de = (fecha: Fecha, ...tipos: string[]) => registro.filter((r) => r.fecha === fecha && tipos.includes(r.tipo)).reduce((n, r) => n + r.n, 0);
	return fechas.map((fecha) => ({
		fecha,
		indice: indices.get(fecha) ?? null,
		mensajes: de(fecha, ...ENVIOS),
		descartados: de(fecha, 'descartado'),
		rechazados: de(fecha, 'rechazado'),
		desconexiones: de(fecha, 'desconexion'),
	}));
}

