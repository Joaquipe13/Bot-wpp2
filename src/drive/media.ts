import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { AUDIOS_DIR } from '../utils/audiosDir';
import { MEMES_DIR } from '../utils/memesDir';
import { DB_PATH } from '../db/database';
import { DRIVE_ENABLED, DRIVE_FOLDER_ID, motivoDriveDesactivado } from './config';
import { crearCarpeta, descargar, DriveFile, FOLDER_MIME, listar, renombrar, subir } from './client';

/**
 * Drive es la fuente de verdad y el disco un espejo: los comandos leen siempre
 * del disco, y los que escriben lo hacen primero en Drive y después en local.
 *
 * Las rutas se manejan como en Drive: "audios/<carpeta>/<archivo>.ogg" y
 * "memes/<archivo>".
 */

// Rutas que vinieron de Drive. Solo esas se borran del disco cuando desaparecen
// de Drive; un archivo local que nunca estuvo ahí no se toca.
const MANIFEST_PATH = path.join(path.dirname(DB_PATH), 'drive-manifest.json');

const EXTENSIONES = {
	audios: ['.ogg'],
	memes: ['.jpg', '.jpeg', '.png', '.webp'],
};

const esCarpeta = (f: DriveFile) => f.mimeType === FOLDER_MIME;

// Los nombres de Drive son libres: descarta los que podrían salirse del espejo.
const esNombreSeguro = (nombre: string) => !nombre.startsWith('.') && !/[\\/\0]/.test(nombre);

function rutaLocal(ruta: string): string {
	const [raiz, ...resto] = ruta.split('/');
	return path.join(raiz === 'audios' ? AUDIOS_DIR : MEMES_DIR, ...resto);
}

async function leerManifest(): Promise<string[]> {
	try {
		return JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
	} catch {
		return [];
	}
}

async function guardarManifest(rutas: Iterable<string>): Promise<void> {
	await fs.writeFile(MANIFEST_PATH, JSON.stringify([...rutas], null, 2));
}

async function anotarEnManifest(ruta: string): Promise<void> {
	await guardarManifest(new Set([...(await leerManifest()), ruta]));
}

async function md5Local(filePath: string): Promise<string | null> {
	try {
		return crypto.createHash('md5').update(await fs.readFile(filePath)).digest('hex');
	} catch {
		return null;
	}
}

async function buscarCarpeta(ruta: string): Promise<string> {
	let id = DRIVE_FOLDER_ID;
	for (const nombre of ruta.split('/')) {
		const carpeta = (await listar(id, nombre)).find(esCarpeta);
		if (!carpeta) throw new Error(`No existe la carpeta "${ruta}" en Drive`);
		id = carpeta.id;
	}
	return id;
}

// Se guarda la promesa para que dos stickers simultáneos no creen dos carpetas.
let carpetaStickers: Promise<string> | null = null;

function idCarpetaStickers(): Promise<string> {
	carpetaStickers ??= (async () => {
		if (!(await listar(DRIVE_FOLDER_ID, 'stickers')).some(esCarpeta)) {
			await crearCarpeta(DRIVE_FOLDER_ID, 'stickers');
		}
		return buscarCarpeta('stickers');
	})();
	carpetaStickers.catch(() => (carpetaStickers = null));
	return carpetaStickers;
}

/**
 * Sube el sticker (y su sonido) a Drive. No pasa por el espejo local porque ningún
 * comando los vuelve a leer: se pueden borrar de Drive a mano sin más.
 */
export async function archivarSticker(sticker: { webp: Buffer; sonido?: Buffer }): Promise<void> {
	if (!DRIVE_ENABLED) return;
	const fecha = new Date().toLocaleString('sv-SE').replace(/[: ]/g, '-');
	const nombre = `sticker-${fecha}-${crypto.randomBytes(3).toString('hex')}`;
	try {
		const carpeta = await idCarpetaStickers();
		await subir(carpeta, `${nombre}.webp`, 'image/webp', sticker.webp);
		if (sticker.sonido) await subir(carpeta, `${nombre}.ogg`, 'audio/ogg', sticker.sonido);
	} catch (error) {
		carpetaStickers = null; // por si borraron la carpeta en Drive
		console.error('❌ Drive: no se pudo guardar el sticker:', error);
	}
}

/** Corre una escritura en Drive y traduce cualquier falla a un mensaje para el chat. */
async function escribirEnDrive(ruta: string, operacion: () => Promise<void>): Promise<void> {
	try {
		await operacion();
	} catch (error) {
		console.error(`❌ Drive: falló la escritura de "${ruta}":`, error);
		throw new Error('❌ No se pudo guardar el cambio en Google Drive. Probá de nuevo en un rato.');
	}
	// El cambio ya está en Drive: si falla el manifest no hay que reportar error.
	await anotarEnManifest(ruta).catch((error) => console.error('⚠️ Drive: no se pudo actualizar el manifest:', error));
}

async function verificarLibre(parentId: string, nombre: string): Promise<void> {
	if ((await listar(parentId, nombre)).length > 0) {
		throw new Error(`"${nombre}" ya existe en Drive (reiniciá el bot para sincronizar)`);
	}
}

export async function guardarMedia(ruta: string, buffer: Buffer, mimetype: string): Promise<void> {
	if (DRIVE_ENABLED) {
		await escribirEnDrive(ruta, async () => {
			const parentId = await buscarCarpeta(path.posix.dirname(ruta));
			await verificarLibre(parentId, path.posix.basename(ruta));
			await subir(parentId, path.posix.basename(ruta), mimetype, buffer);
		});
	}
	await fs.writeFile(rutaLocal(ruta), buffer);
}

export async function crearCarpetaMedia(ruta: string): Promise<void> {
	if (DRIVE_ENABLED) {
		await escribirEnDrive(ruta, async () => {
			const parentId = await buscarCarpeta(path.posix.dirname(ruta));
			await verificarLibre(parentId, path.posix.basename(ruta));
			await crearCarpeta(parentId, path.posix.basename(ruta));
		});
	}
	await fs.mkdir(rutaLocal(ruta));
}

export async function renombrarMedia(ruta: string, nombreNuevo: string): Promise<void> {
	const carpeta = path.posix.dirname(ruta);
	const rutaNueva = `${carpeta}/${nombreNuevo}`;
	if (DRIVE_ENABLED) {
		await escribirEnDrive(rutaNueva, async () => {
			const parentId = await buscarCarpeta(carpeta);
			const archivo = (await listar(parentId, path.posix.basename(ruta)))[0];
			if (!archivo) throw new Error(`No existe "${ruta}" en Drive`);
			await verificarLibre(parentId, nombreNuevo);
			await renombrar(archivo.id, nombreNuevo);
		});
	}
	await fs.rename(rutaLocal(ruta), rutaLocal(rutaNueva));
}

async function sincronizar(): Promise<void> {
	const carpetas: string[] = [];
	const archivos = new Map<string, DriveFile>();

	const agregarArchivos = (ruta: string, files: DriveFile[], extensiones: string[]) => {
		for (const file of files) {
			if (!file.md5Checksum || !esNombreSeguro(file.name)) continue;
			if (!extensiones.includes(path.extname(file.name))) continue;
			const rutaArchivo = `${ruta}/${file.name}`;
			if (archivos.has(rutaArchivo)) {
				console.warn(`⚠️ Drive: "${rutaArchivo}" está repetido, se usa el más antiguo`);
				continue;
			}
			archivos.set(rutaArchivo, file);
		}
	};

	// Primero se lista todo: si algo falla acá, no se tocó nada del disco.
	const audiosId = await buscarCarpeta('audios');
	for (const carpeta of (await listar(audiosId)).filter(esCarpeta)) {
		if (!esNombreSeguro(carpeta.name)) continue;
		const ruta = `audios/${carpeta.name}`;
		if (!carpetas.includes(ruta)) carpetas.push(ruta);
		agregarArchivos(ruta, await listar(carpeta.id), EXTENSIONES.audios);
	}
	agregarArchivos('memes', await listar(await buscarCarpeta('memes')), EXTENSIONES.memes);

	for (const carpeta of carpetas) {
		await fs.mkdir(rutaLocal(carpeta), { recursive: true });
	}

	let descargados = 0;
	let fallidos = 0;
	for (const [ruta, file] of archivos) {
		const destino = rutaLocal(ruta);
		if ((await md5Local(destino)) === file.md5Checksum) continue;
		try {
			await fs.writeFile(destino, await descargar(file.id));
			descargados++;
		} catch (error) {
			fallidos++;
			console.error(`❌ Drive: no se pudo descargar "${ruta}":`, error);
		}
	}

	const vigentes = new Set([...carpetas, ...archivos.keys()]);
	// De la ruta más larga a la más corta: los archivos antes que su carpeta.
	const sobrantes = (await leerManifest()).filter((r) => !vigentes.has(r)).sort((a, b) => b.length - a.length);
	let borrados = 0;
	for (const ruta of sobrantes) {
		const esArchivo = ruta.startsWith('memes/') || ruta.split('/').length === 3;
		try {
			await (esArchivo ? fs.unlink(rutaLocal(ruta)) : fs.rmdir(rutaLocal(ruta)));
			borrados++;
		} catch (error: any) {
			if (error.code !== 'ENOENT') console.warn(`⚠️ Drive: no se pudo borrar "${ruta}" del espejo:`, error.message);
		}
	}
	await guardarManifest(vigentes);

	console.log(
		`✅ Drive sincronizado: ${archivos.size} archivos (${descargados} descargados, ${borrados} borrados, ${fallidos} con error)`
	);
}

/** Se llama al arrancar. Si Drive no responde, el bot sigue con lo que ya tiene en disco. */
export async function sincronizarDrive(): Promise<void> {
	await fs.mkdir(AUDIOS_DIR, { recursive: true });
	await fs.mkdir(MEMES_DIR, { recursive: true });

	if (!DRIVE_ENABLED) {
		console.log(`ℹ️ Google Drive desactivado (${motivoDriveDesactivado()}): se usan solo archivos locales`);
		return;
	}
	try {
		await sincronizar();
	} catch (error) {
		console.error('❌ No se pudo sincronizar con Google Drive, sigo con los archivos locales:', error);
	}
}
