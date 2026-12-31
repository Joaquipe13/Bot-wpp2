/**
 * Suma a las estadísticas un chat exportado de WhatsApp. Va en dos pasos, para no subir los archivos:
 *
 * 1. En la PC, con la carpeta del chat: `pnpm chat:leer <carpeta> <salida.json> [numeros.json]`. De
 *    cada archivo anota solo la huella y cuánto dura. Si se exportó desde una cuenta con la gente
 *    agendada, numeros.json dice de quién es cada nombre: `{ "Ana": "5493410000000" }`.
 * 2. Adentro del contenedor: `node apps/bot/dist/chatExportado.js cargar < salida.json`.
 *
 * Para ver lo más mandado hacen falta los archivos: `node apps/bot/dist/chatExportado.js copias <carpeta>`,
 * también en el contenedor, guarda los que estén entre los primeros puestos y saltea los demás.
 *
 * Repetir el mismo no duplica, pero el de otra cuenta sí: de ese hay que cargar solo las fechas que faltan.
 * Los dos tienen mensajes de la gente: ni la carpeta ni el JSON van al repositorio.
 */
import { cargarExportado, copiasQueFaltan, guardarCopia, leerExportado, prepararCopia, recortarCopias, type MensajeExportado } from '@top/core';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { setTimeout as esperar } from 'timers/promises';

const DE_A = 500;
/** Las copias esperan en la base a que el bot las pase a Drive: que no se junten muchas. */
const MAXIMO_EN_ESPERA = 100;

const huellaDe = (datos: Buffer) => createHash('sha256').update(datos).digest('hex');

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
			vistos.set(m.archivo, datos ? { huella: huellaDe(datos), segundos: segundosDe(m.archivo, datos) } : {});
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

async function copias(carpeta: string): Promise<void> {
	const { biblioteca } = await import('./biblioteca');
	const { db } = await import('./db');
	const faltan = copiasQueFaltan(db);
	const enEspera = db.prepare("SELECT COUNT(*) FROM adjuntos WHERE carpeta = 'chat' AND contenido IS NOT NULL").pluck();
	const total = { guardadas: 0, fallidas: 0 };
	for (const nombre of fs.readdirSync(carpeta)) {
		const datos = fs.readFileSync(path.join(carpeta, nombre));
		const huella = huellaDe(datos);
		const archivo = faltan.get(huella);
		if (!archivo) continue;
		faltan.delete(huella);
		try {
			guardarCopia(db, archivo.id, await prepararCopia(archivo.tipo, datos));
			total.guardadas++;
		} catch (error) {
			total.fallidas++;
			console.warn(`⚠️ ${archivo.tipo} ${huella.slice(0, 6)}: ${(error as Error).message}`);
		}
		while (biblioteca.usaDrive && (enEspera.get() as number) >= MAXIMO_EN_ESPERA) await esperar(5_000);
	}
	recortarCopias(db);
	console.log(`✅ ${total.guardadas} copias guardadas, ${total.fallidas} que no se pudieron y ${faltan.size} que no estaban en la carpeta.`);
}

const [paso, ...datos] = process.argv.slice(2);
(async () => {
	if (paso === 'leer' && (datos.length === 2 || datos.length === 3)) leer(datos[0]!, datos[1]!, datos[2]);
	else if (paso === 'cargar') await cargar();
	else if (paso === 'copias' && datos.length === 1) await copias(datos[0]!);
	else throw new Error('Uso: leer <carpeta> <salida.json> [numeros.json], cargar < salida.json, o copias <carpeta>');
})().catch((error: Error) => {
	console.error('❌', error.message);
	process.exit(1);
});
