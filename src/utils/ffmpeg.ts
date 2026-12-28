import { spawn } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

// Límites de WhatsApp: 512x512, 100 KB los fijos y 500 KB los animados.
const LADO = 512;
const MAX_FIJO = 100 * 1024;
const MAX_ANIMADO = 500 * 1024;
export const MAX_SEGUNDOS = 6;
const TIMEOUT_MS = 60_000;

export interface Sticker {
	webp: Buffer;
	animado: boolean;
	/** Ogg Opus, si el video tenía audio. */
	sonido?: Buffer;
}

function correr(programa: 'ffmpeg' | 'ffprobe', args: string[]): Promise<string> {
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

// De a una conversión por vez, para que varios /s juntos no saturen el servidor.
let cola: Promise<unknown> = Promise.resolve();
function enCola<T>(tarea: () => Promise<T>): Promise<T> {
	const resultado = cola.then(tarea);
	cola = resultado.catch(() => {});
	return resultado;
}

async function conCarpetaTemporal<T>(tarea: (dir: string) => Promise<T>): Promise<T> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sticker-'));
	try {
		return await tarea(dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

// Entra completo en el cuadrado y rellena con transparencia, sin recortar.
const ENCUADRE =
	`scale=${LADO}:${LADO}:force_original_aspect_ratio=decrease:flags=lanczos,` +
	`format=rgba,pad=${LADO}:${LADO}:(ow-iw)/2:(oh-ih)/2:color=black@0`;

// El formato se fuerza (-f) en vez de dejar que ffmpeg lo adivine: el archivo lo
// manda cualquiera, y una playlist disfrazada podría hacerle leer otros archivos.
const entrada = (formato: string, archivo: string) => [
	'-v', 'error', '-nostdin', '-protocol_whitelist', 'file', '-f', formato, '-i', archivo,
];

async function primerIntentoQueEntre(
	intentos: Array<{ salida: string; args: string[] }>,
	maximo: number
): Promise<Buffer> {
	for (const { salida, args } of intentos) {
		await correr('ffmpeg', [...args, '-y', salida]);
		const webp = await fs.readFile(salida);
		if (webp.length > 0 && webp.length <= maximo) return webp;
	}
	throw new Error('El resultado supera el tamaño máximo de un sticker');
}

export function imagenASticker(imagen: Buffer, mimetype?: string | null): Promise<Sticker> {
	return enCola(() =>
		conCarpetaTemporal(async (dir) => {
			const origen = path.join(dir, 'origen');
			const salida = path.join(dir, 'sticker.webp');
			await fs.writeFile(origen, imagen);
			const tipo = mimetype?.includes('png') ? 'png' : mimetype?.includes('webp') ? 'webp' : 'jpeg';
			const webp = await primerIntentoQueEntre(
				[80, 60, 40, 20, 5].map((calidad) => ({
					salida,
					args: [
						...entrada(`${tipo}_pipe`, origen),
						'-vf', ENCUADRE, '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(calidad),
					],
				})),
				MAX_FIJO
			);
			return { webp, animado: false };
		})
	);
}

export function videoASticker(video: Buffer): Promise<Sticker> {
	return enCola(() =>
		conCarpetaTemporal(async (dir) => {
			const origen = path.join(dir, 'origen');
			const salida = path.join(dir, 'sticker.webp');
			await fs.writeFile(origen, video);

			const webp = await primerIntentoQueEntre(
				[
					{ fps: 15, calidad: 50 },
					{ fps: 12, calidad: 30 },
					{ fps: 10, calidad: 12 },
					{ fps: 8, calidad: 3 },
					{ fps: 5, calidad: 0 },
				].map(({ fps, calidad }) => ({
					salida,
					args: [
						...entrada('mov', origen),
						'-t', String(MAX_SEGUNDOS), '-an', '-vf', `fps=${fps},${ENCUADRE}`,
						'-c:v', 'libwebp_anim', '-loop', '0', '-quality', String(calidad),
					],
				})),
				MAX_ANIMADO
			);

			const pistas = await correr('ffprobe', [
				'-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov',
				'-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', origen,
			]);
			if (!pistas.trim()) return { webp, animado: true };

			const audio = path.join(dir, 'sonido.ogg');
			await correr('ffmpeg', [
				...entrada('mov', origen),
				'-t', String(MAX_SEGUNDOS), '-vn', '-map', '0:a:0',
				'-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000', '-y', audio,
			]);
			return { webp, animado: true, sonido: await fs.readFile(audio) };
		})
	);
}
