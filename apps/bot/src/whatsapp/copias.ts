import { faltaCopia, guardarCopia, prepararCopia, recortarCopias, tieneCopia, type TipoMensaje } from '@top/core';
import type { proto } from '@whiskeysockets/baileys';
import { createHash } from 'crypto';
import { descargar } from '../comandos/medios';
import { db } from '../db';

/** El bot baja lo que manda la gente solo si entró entre lo más mandado, para mostrarlo en las estadísticas. */

const MAXIMO = 8 * 1024 * 1024;
let cola: Promise<void> = Promise.resolve();

async function bajar(mensaje: proto.IMessage, tipo: TipoMensaje, huella: Buffer): Promise<void> {
	if (!tieneCopia(tipo)) return;
	const media = { sticker: mensaje.stickerMessage, foto: mensaje.imageMessage, audio: mensaje.audioMessage }[tipo];
	// Lo de ver una sola vez no se guarda. Los stickers en formato Lottie no los muestra un navegador.
	if (!media || ('viewOnce' in media && media.viewOnce) || ('isLottie' in media && media.isLottie)) return;
	const id = faltaCopia(db, huella);
	if (id === null) return;
	const origen = await descargar(media, tipo === 'foto' ? 'image' : tipo, MAXIMO);
	if (!origen || !createHash('sha256').update(origen).digest().equals(huella)) return;
	guardarCopia(db, id, await prepararCopia(tipo, origen));
	recortarCopias(db);
}

/** De a uno y sin que nadie lo espere: si falla, se intenta de nuevo la próxima vez que lo manden. */
export function copiarSiEntra(mensaje: proto.IMessage, tipo: TipoMensaje, huella: Buffer): Promise<void> {
	cola = cola.then(() => bajar(mensaje, tipo, huella)).catch((error) => console.error(`⚠️ No se pudo guardar la copia de un ${tipo}:`, error instanceof Error ? error.message : error));
	return cola;
}
