import type { Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import type { Usuario } from '../personas/usuarios';
import { type Biblioteca, errorDeDrive, tipoDeImagen } from './biblioteca';

/**
 * Lo que adjunta la gente: capturas de finales, pruebas de clases suspendidas y de combates. También
 * las copias de lo más mandado en el chat, que guarda el bot. Va a Drive. Entra primero a la base, junto con aquello de lo que es prueba, y el bot lo pasa
 * en menos de un minuto: así, si Drive no responde, no se pierde nada. Sin Drive configurado queda
 * en la base.
 */

export const MAXIMO_ADJUNTO = 5 * 1024 * 1024;
export type CarpetaAdjuntos = 'finales' | 'clases' | 'pokemon' | 'chat';

const REPETICION = { extension: 'html', mimetype: 'text/html' };
/** La que se descarga de Pokémon Showdown es una página con la partida adentro. */
const esRepeticion = (contenido: Buffer) => contenido.includes('name="replayid"') && contenido.includes('battle-log-data');

/** Quien llama guarda el id en la tabla de aquello de lo que es prueba, en la misma transacción. */
export function agregarAdjunto(db: Db, { carpeta, nombre, mimetype, contenido }: Adjunto & { carpeta: CarpetaAdjuntos }, subidoPor: number | null = null): number {
	const { lastInsertRowid } = db.prepare('INSERT INTO adjuntos (carpeta, nombre, mimetype, subido_por, contenido) VALUES (?, ?, ?, ?, ?)').run(carpeta, nombre, mimetype, subidoPor, contenido);
	return Number(lastInsertRowid);
}

export function adjuntar(db: Db, actor: Usuario, { carpeta, nombre, contenido }: { carpeta: CarpetaAdjuntos; nombre: string; contenido: Buffer }): number {
	if (contenido.length > MAXIMO_ADJUNTO) throw new ErrorDeNegocio('El archivo es muy pesado (máximo 5 MB).', 413);
	const tipo = carpeta === 'pokemon' && esRepeticion(contenido) ? REPETICION : tipoDeImagen(contenido);
	return agregarAdjunto(db, { carpeta, nombre, mimetype: tipo.mimetype, contenido }, actor.id);
}

interface Fila {
	id: number;
	carpeta: CarpetaAdjuntos;
	nombre: string;
	mimetype: string;
	drive_id: string | null;
	contenido: Buffer | null;
}
export interface Adjunto {
	nombre: string;
	mimetype: string;
	contenido: Buffer;
}

const extensionDe = (mimetype: string) => (mimetype === 'image/jpeg' ? 'jpg' : mimetype.split('/')[1]!);
/** Con el id, para que no haya dos iguales. */
const nombreDe = (fila: Pick<Fila, 'id' | 'nombre' | 'mimetype'>) => `${fila.nombre} (${fila.id}).${extensionDe(fila.mimetype)}`;

/** Quien llama ya controló que esa persona lo pueda ver. */
export async function leerAdjunto(db: Db, biblioteca: Biblioteca, id: number): Promise<Adjunto> {
	const fila = db.prepare('SELECT * FROM adjuntos WHERE id = ?').get(id) as Fila | undefined;
	if (!fila) throw new ErrorDeNegocio('Ese archivo ya no existe.', 404);
	const { mimetype } = fila;
	if (fila.contenido) return { nombre: nombreDe(fila), mimetype, contenido: fila.contenido };
	try {
		return { nombre: nombreDe(fila), mimetype, contenido: await biblioteca.drive.descargar(fila.drive_id!) };
	} catch (error) {
		console.error(`❌ Drive: no se pudo leer el adjunto ${id}:`, error);
		throw errorDeDrive(error);
	}
}

const SUELTOS = ['final_capturas', 'asistencia_pruebas', 'pokemon_pruebas', 'chat_archivos'].map((t) => `NOT EXISTS (SELECT 1 FROM ${t} WHERE adjunto_id = a.id)`).join(' AND ');
const yaNoEsta = (error: unknown) => error instanceof Error && error.message.startsWith('Google Drive 404');

/**
 * Pasa a Drive lo que está en la base y manda a la papelera lo que ya no es prueba de nada. Lo hace
 * solo el bot, para que no lo hagan dos a la vez.
 */
export async function pasarAdjuntosADrive(db: Db, biblioteca: Biblioteca): Promise<{ subidos: number; borrados: number }> {
	let [subidos, borrados] = [0, 0];
	for (const { id, drive_id } of db.prepare(`SELECT id, drive_id FROM adjuntos a WHERE ${SUELTOS}`).all() as Fila[]) {
		if (drive_id) {
			if (!biblioteca.usaDrive) continue;
			await biblioteca.drive.aPapelera(drive_id).catch((error) => {
				if (!yaNoEsta(error)) throw error;
			});
		}
		db.prepare('DELETE FROM adjuntos WHERE id = ?').run(id);
		borrados++;
	}
	if (!biblioteca.usaDrive) return { subidos, borrados };
	// De a uno: así no están todos en memoria.
	for (const id of db.prepare('SELECT id FROM adjuntos WHERE contenido IS NOT NULL').pluck().all() as number[]) {
		const fila = db.prepare('SELECT * FROM adjuntos WHERE id = ?').get(id) as Fila;
		const driveId = await biblioteca.subirAdjunto(fila.carpeta, nombreDe(fila), fila.mimetype, fila.contenido!);
		db.prepare('UPDATE adjuntos SET drive_id = ?, contenido = NULL WHERE id = ?').run(driveId, id);
		subidos++;
	}
	return { subidos, borrados };
}
