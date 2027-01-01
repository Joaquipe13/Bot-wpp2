import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import { createGzip } from 'zlib';
import { randomBytes } from 'crypto';
import type { Biblioteca } from '../archivos/biblioteca';
import type { Db } from '../base/db';
import { fechaDe, sumarDias, type Fecha } from '../base/fechas';

/**
 * Copias de la base en data/backups, comprimidas. El bot hace una por día y quedan las últimas siete.
 * Las "auto-" las hace scripts/bot.sh antes de actualizar.
 */

const DIARIAS = 7;
/** Por ese rato no escribe nadie. */
const HORA_DEL_BACKUP = 5;
/** Una por semana, y quedan las últimas cuatro. */
const DIAS_EN_DRIVE = 7;
const QUEDAN_EN_DRIVE = 4;
const DIARIA = /^diario-(\d{4}-\d{2}-\d{2})\.db\.gz$/;

const carpetaDe = (datos: string) => path.join(datos, 'backups');

export interface Backup {
	nombre: string;
	bytes: number;
	hecho: number;
}

/** El más nuevo primero. */
export function listarBackups(datos: string): Backup[] {
	const carpeta = carpetaDe(datos);
	if (!fs.existsSync(carpeta)) return [];
	return fs
		.readdirSync(carpeta)
		.filter((nombre) => /^[^.]+\.db(\.gz)?$/.test(nombre))
		.map((nombre) => {
			const { size, mtimeMs } = fs.statSync(path.join(carpeta, nombre));
			return { nombre, bytes: size, hecho: mtimeMs };
		})
		.sort((a, b) => b.hecho - a.hecho);
}

export const faltaBackup = (datos: string, ahora = new Date()): boolean =>
	ahora.getHours() >= HORA_DEL_BACKUP && !fs.existsSync(path.join(carpetaDe(datos), `diario-${fechaDe(ahora)}.db.gz`));

/** Copia la base sin frenar a quien la esté usando. `cambiar` toca la copia antes de comprimirla. */
async function copiarBase(db: Db, destino: string, cambiar?: (copia: Db) => void): Promise<void> {
	// Con algo propio en el nombre: el bot y la web pueden hacer una a la vez.
	const cruda = `${destino}.${randomBytes(4).toString('hex')}`;
	const comprimida = `${cruda}.gz`;
	try {
		await db.backup(cruda, { progress: () => 1000 });
		if (cambiar) {
			const copia = new Database(cruda);
			try {
				cambiar(copia);
			} finally {
				copia.close();
			}
		}
		await pipeline(fs.createReadStream(cruda), createGzip(), fs.createWriteStream(comprimida, { mode: 0o600 }));
		fs.renameSync(comprimida, destino);
	} finally {
		for (const resto of [cruda, `${cruda}-wal`, `${cruda}-shm`, comprimida]) fs.rmSync(resto, { force: true });
	}
}

export async function hacerBackup(db: Db, datos: string, ahora = new Date()): Promise<Backup> {
	const carpeta = carpetaDe(datos);
	fs.mkdirSync(carpeta, { recursive: true, mode: 0o700 });
	const nombre = `diario-${fechaDe(ahora)}.db.gz`;
	await copiarBase(db, path.join(carpeta, nombre));
	const diarias = fs.readdirSync(carpeta).filter((n) => DIARIA.test(n)).sort().reverse();
	for (const vieja of diarias.slice(DIARIAS)) fs.rmSync(path.join(carpeta, vieja), { force: true });
	return listarBackups(datos).find((b) => b.nombre === nombre)!;
}

/** Lo que alcanza para hacerse pasar por el bot o por alguien no sale del servidor. */
function sinSesiones(copia: Db): void {
	copia.pragma('foreign_keys = OFF');
	copia.exec('DELETE FROM auth_state; DELETE FROM sesiones; DELETE FROM ia_modelos; VACUUM;');
}

/** Sube una copia a la carpeta backups de Drive si la última tiene más de una semana. null si todavía no toca. */
export async function backupEnDrive(db: Db, datos: string, biblioteca: Biblioteca, hoy: Fecha = fechaDe(new Date())): Promise<string | null> {
	if (!biblioteca.usaDrive) return null;
	const hechas = (await biblioteca.listarPropia('backups')).filter((a) => DIARIA.test(a.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
	const ultima = hechas[0] && DIARIA.exec(hechas[0].name)![1]!;
	if (ultima && sumarDias(ultima, DIAS_EN_DRIVE) > hoy) return null;
	const nombre = `diario-${hoy}.db.gz`;
	const archivo = path.join(carpetaDe(datos), `.drive-${nombre}`);
	fs.mkdirSync(carpetaDe(datos), { recursive: true, mode: 0o700 });
	try {
		await copiarBase(db, archivo, sinSesiones);
		await biblioteca.subirAdjunto('backups', nombre, 'application/gzip', fs.readFileSync(archivo));
	} finally {
		fs.rmSync(archivo, { force: true });
	}
	for (const vieja of hechas.slice(QUEDAN_EN_DRIVE - 1)) await biblioteca.drive.aPapelera(vieja.id);
	return nombre;
}
