/**
 * Suma a las estadísticas un chat exportado de WhatsApp. Va en dos pasos, para no subir los archivos:
 *
 * 1. En la PC, con la carpeta del chat: `pnpm chat:leer <carpeta> <salida.json> [numeros.json]`. De
 *    cada archivo anota solo la huella y cuánto dura. Si se exportó desde una cuenta con la gente
 *    agendada, numeros.json dice de quién es cada nombre: `{ "Ana": "5493410000000" }`.
 * 2. Adentro del contenedor: `node apps/bot/dist/chatExportado.js cargar < salida.json`.
 *
 * Repetir el mismo no duplica, pero el de otra cuenta sí: de ese hay que cargar solo las fechas que faltan.
 * Los dos tienen mensajes de la gente: ni la carpeta ni el JSON van al repositorio.
 */
import { cargarExportado, leerExportado, type MensajeExportado } from '@top/core';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { setTimeout as esperar } from 'timers/promises';

const DE_A = 500;

/** De un audio .opus o un video .mp4. En los demás no se sabe. */
function segundosDe(nombre: string, datos: Buffer): number | undefined {
	let segundos = 0;
	if (nombre.endsWith('.opus')) {
		const [cabecera, ultima] = [datos.indexOf('OpusHead'), datos.lastIndexOf('OggS')];
		if (cabecera >= 0 && ultima >= 0) segundos = (Number(datos.readBigInt64LE(ultima + 6)) - datos.readUInt16LE(cabecera + 10)) / 48_000;
	} else if (nombre.endsWith('.mp4')) {
		const mvhd = datos.indexOf('mvhd');
		if (mvhd >= 0) segundos = datos[mvhd + 4] === 1 ? Number(datos.readBigUInt64BE(mvhd + 28)) / datos.readUInt32BE(mvhd + 24) : datos.readUInt32BE(mvhd + 20) / datos.readUInt32BE(mvhd + 16);
	}
	return segundos > 0 && Number.isFinite(segundos) ? Math.max(1, Math.round(segundos)) : undefined;
}

function leer(carpeta: string, salida: string, numeros?: string): void {
	const texto = fs.readdirSync(carpeta).find((f) => f.endsWith('.txt') && f.startsWith('Chat de WhatsApp'));
	if (!texto) throw new Error('En esa carpeta no está el "Chat de WhatsApp con… .txt".');
	const vistos = new Map<string, Pick<MensajeExportado, 'huella' | 'segundos'>>();
	let faltan = 0;
	const deQuien = new Map(Object.entries(numeros ? (JSON.parse(fs.readFileSync(numeros, 'utf8')) as Record<string, string>) : {}));
	const leido = leerExportado(fs.readFileSync(path.join(carpeta, texto), 'utf8'), deQuien);
	const mensajes = leido.mensajes.map((m) => {
		if (!m.archivo) return m;
		if (!vistos.has(m.archivo)) {
			// El nombre sale del chat: que no apunte afuera de la carpeta.
			const ruta = path.join(carpeta, path.basename(m.archivo));
			const datos = fs.existsSync(ruta) ? fs.readFileSync(ruta) : null;
			if (!datos) faltan++;
			vistos.set(m.archivo, datos ? { huella: createHash('sha256').update(datos).digest('hex'), segundos: segundosDe(m.archivo, datos) } : {});
		}
		return { ...m, ...vistos.get(m.archivo) };
	});
	fs.writeFileSync(salida, JSON.stringify(mensajes));
	console.log(`✅ ${mensajes.length} mensajes y ${vistos.size} archivos${faltan ? ` (${faltan} no estaban en la carpeta)` : ''}.`);
	if (leido.sinNumero.size) console.log(`⚠️ Sin número, no van: ${[...leido.sinNumero].map(([nombre, n]) => `${nombre} (${n})`).join(', ')}.`);
}

async function cargar(): Promise<void> {
	const mensajes = JSON.parse(fs.readFileSync(0, 'utf8')) as MensajeExportado[];
	const { db } = await import('./db');
	const total = { nuevos: 0, estaban: 0 };
	for (let i = 0; i < mensajes.length; i += DE_A) {
		const parte = cargarExportado(db, mensajes.slice(i, i + DE_A));
		for (const k of ['nuevos', 'estaban'] as const) total[k] += parte[k];
		await esperar(50); // deja escribir al bot y a la web
	}
	console.log(`✅ ${total.nuevos} mensajes nuevos y ${total.estaban} que ya estaban.`);
}

const [paso, ...datos] = process.argv.slice(2);
(async () => {
	if (paso === 'leer' && (datos.length === 2 || datos.length === 3)) leer(datos[0]!, datos[1]!, datos[2]);
	else if (paso === 'cargar') await cargar();
	else throw new Error('Uso: leer <carpeta> <salida.json> [numeros.json], o cargar < salida.json');
})().catch((error: Error) => {
	console.error('❌', error.message);
	process.exit(1);
});
