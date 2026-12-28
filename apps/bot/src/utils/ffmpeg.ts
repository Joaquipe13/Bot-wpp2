import { conCarpetaTemporal, correr, enCola, entrada, OPUS } from '@top/core';
import fs from 'fs/promises';
import path from 'path';

// Límites de WhatsApp: 512x512, 100 KB los fijos y 500 KB los animados.
const LADO = 512;
const MAX_FIJO = 100 * 1024;
const MAX_ANIMADO = 500 * 1024;
export const MAX_SEGUNDOS = 6;

export interface Sticker {
	webp: Buffer;
	animado: boolean;
	/** Ogg Opus, si el video tenía audio. */
	sonido?: Buffer;
}

// Entra completo en el cuadrado y rellena con transparencia, sin recortar.
const ENCUADRE =
	`scale=${LADO}:${LADO}:force_original_aspect_ratio=decrease:flags=lanczos,` +
	`format=rgba,pad=${LADO}:${LADO}:(ow-iw)/2:(oh-ih)/2:color=black@0`;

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
				...OPUS, '-y', audio,
			]);
			return { webp, animado: true, sonido: await fs.readFile(audio) };
		})
	);
}
