import { spawn } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { ErrorDeNegocio } from '../base/errores';
import { tipoDeImagen } from './biblioteca';

const TIMEOUT_MS = 60_000;

export function correr(programa: 'ffmpeg' | 'ffprobe', args: string[]): Promise<string> {
	return new Promise((resolve, reject) => {
		const proc = spawn(programa, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
		let stdout = '';
		let stderr = '';
		proc.stdout.on('data', (d) => (stdout += d));
		proc.stderr.on('data', (d) => (stderr = (stderr + d).slice(-2000)));
		proc.on('error', reject);
		proc.on('close', (code, signal) => {
			if (code === 0) resolve(stdout);
			else reject(new Error(`${programa} terminó con ${signal || code}: ${stderr.trim()}`));
		});
	});
}

// De a una conversión por vez, para que varias juntas no saturen el servidor.
let cola: Promise<unknown> = Promise.resolve();
export function enCola<T>(tarea: () => Promise<T>): Promise<T> {
	const resultado = cola.then(tarea);
	cola = resultado.catch(() => {});
	return resultado;
}

export async function conCarpetaTemporal<T>(tarea: (dir: string) => Promise<T>): Promise<T> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ffmpeg-'));
	try {
		return await tarea(dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

// El formato se fuerza (-f) en vez de dejar que ffmpeg lo adivine: el archivo lo
// manda cualquiera, y una playlist disfrazada podría hacerle leer otros archivos.
export const entrada = (formato: string, archivo: string) => [
	'-v', 'error', '-nostdin', '-protocol_whitelist', 'file', '-f', formato, '-i', archivo,
];

export const OPUS = ['-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000'];

/** Para verla en la web: hasta 800 píxeles de lado, en webp. */
export async function fotoChica(origen: Buffer): Promise<Buffer> {
	const { extension } = tipoDeImagen(origen);
	return enCola(() =>
		conCarpetaTemporal(async (dir) => {
			const [antes, despues] = [path.join(dir, 'origen'), path.join(dir, 'salida.webp')];
			await fs.writeFile(antes, origen);
			await correr('ffmpeg', [
				...entrada(`${extension === 'jpg' ? 'jpeg' : extension}_pipe`, antes),
				'-vf', "scale='min(800,iw)':'min(800,ih)':force_original_aspect_ratio=decrease", '-frames:v', '1', '-map_metadata', '-1', '-c:v', 'libwebp', '-quality', '75', '-y', despues,
			]);
			return fs.readFile(despues);
		})
	);
}

/** Formato según los primeros bytes; el nombre del archivo no es confiable. */
function formatoDeAudio(b: Buffer): string | null {
	const texto = (desde: number, hasta: number) => b.toString('latin1', desde, hasta);
	if (texto(0, 4) === 'OggS') return 'ogg';
	if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WAVE') return 'wav';
	if (texto(0, 4) === 'fLaC') return 'flac';
	if (texto(4, 8) === 'ftyp') return 'mov'; // m4a, mp4
	if (b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3) return 'matroska'; // webm
	if (texto(0, 3) === 'ID3') return 'mp3';
	if (b[0] === 0xff && (b[1]! & 0xf6) === 0xf0) return 'aac';
	if (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0) return 'mp3';
	return null;
}

/** Convierte cualquier audio (o el sonido de un video) al formato de nota de voz de WhatsApp. */
export async function audioAOgg(origen: Buffer): Promise<Buffer> {
	const formato = formatoDeAudio(origen);
	if (!formato) throw new ErrorDeNegocio('Ese archivo no es un audio que pueda convertir. Probá con mp3, m4a, ogg o wav.');
	return enCola(() =>
		conCarpetaTemporal(async (dir) => {
			const salida = path.join(dir, 'salida.ogg');
			await fs.writeFile(path.join(dir, 'origen'), origen);
			try {
				await correr('ffmpeg', [
					...entrada(formato, path.join(dir, 'origen')),
					'-vn', '-map', '0:a:0', '-map_metadata', '-1', '-t', '600', ...OPUS, '-y', salida,
				]);
			} catch (error) {
				console.error('❌ Falló la conversión de audio:', error);
				throw new ErrorDeNegocio('No pude convertir ese audio. Puede estar dañado o no tener sonido.');
			}
			return fs.readFile(salida);
		})
	);
}
