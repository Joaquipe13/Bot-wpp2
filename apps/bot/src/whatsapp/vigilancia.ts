import { anotarEstado, anotarRiesgo, armarAviso, cerrarAwards, limpiarRegistro, marcarAviso, proximoAviso, type Nivel } from '@top/core';
import { hacerBackups, pasarAdjuntos } from '../biblioteca';
import { db } from '../db';
import { WEB } from '../entorno';
import type { Conexion } from './conexion';
import type { Emisor } from './emisor';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** Lo que el bot hace solo: señal de vida, medir el riesgo, mandar los avisos que dejó la web, pasar los adjuntos a Drive, cerrar votaciones y copiar la base. */
export function vigilar(conexion: Conexion, emisor: Emisor): void {
	let nivel: Nivel = 'verde';
	const minuto = () => {
		anotarEstado(db, 'latido', Date.now());
		anotarEstado(db, 'memoria', process.memoryUsage.rss());
		const riesgo = anotarRiesgo(db);
		if (riesgo.nivel !== nivel) {
			const peor = riesgo.seniales.reduce((a, b) => (b.valor > a.valor ? b : a));
			console.warn(`🚦 Riesgo de baneo: ${riesgo.nivel} (${riesgo.indice}/100). ${peor.titulo}: ${peor.detalle}.`);
			nivel = riesgo.nivel;
		}
	};
	const cada = (ms: number, tarea: () => unknown) =>
		setInterval(async () => {
			try {
				await tarea();
			} catch (error) {
				console.error('⚠️ Falló una tarea de vigilancia:', error);
			}
		}, ms);
	minuto();
	limpiarRegistro(db);
	cada(MINUTO, minuto);
	cada(MINUTO / 2, () => mandarAviso(conexion, emisor));
	cada(MINUTO, pasarAdjuntos);
	cada(MINUTO, () => cerrarAwards(db));
	cada(HORA, hacerBackups);
	cada(6 * HORA, () => conexion.revisarLimites());
	cada(24 * HORA, () => limpiarRegistro(db));
}

export async function mandarAviso(conexion: Pick<Conexion, 'mencionables'>, emisor: Emisor): Promise<void> {
	const aviso = proximoAviso(db);
	if (!aviso) return;
	const { texto, mencionar } = armarAviso(db, aviso, WEB);
	marcarAviso(db, aviso.id, 'enviado');
	try {
		const mentions = await conexion.mencionables(aviso.grupo, mencionar);
		const mensajeId = await emisor.mandar('aviso', aviso.grupo, { text: texto, mentions });
		marcarAviso(db, aviso.id, mensajeId ? 'enviado' : 'fallado', { mensajeId });
		console.log(`📣 Aviso ${mensajeId ? 'mandado' : 'sin mandar'}: ${aviso.tipo} de "${aviso.juntada}"`);
	} catch (error) {
		marcarAviso(db, aviso.id, 'fallado');
		console.error('⚠️ No se pudo mandar el aviso:', error);
	}
}
