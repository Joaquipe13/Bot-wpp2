import { createHmac, timingSafeEqual } from 'crypto';
import type { Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { normalizar } from '../base/texto';
import { anotarLlegada, buscarJuntada, exigirOrganizador, exigirPuertaAbierta, type Juntada, type QuienPide } from './juntadas';
import { carnet, frase, type Carnet } from './textos';

/**
 * La puerta: una pantalla que muestra quien organiza, con un QR y una frase que cambian solos.
 * Los dos salen del secreto de la juntada y de la hora, así no hay nada que guardar.
 */

/** Cada cuánto cambia. Se acepta también el anterior: hay que llegar a entrar a la cuenta. */
export const DURACION_PUERTA_MS = 3 * 60_000;

const turno = (ahora: number) => Math.floor(ahora / DURACION_PUERTA_MS);
const firmar = (secreto: string, que: string) => createHmac('sha256', secreto).update(que).digest();

const secretoDe = (db: Db, id: number) => db.prepare('SELECT secreto FROM juntadas WHERE id = ?').pluck().get(id) as string;
const codigoDe = (secreto: string, t: number) => firmar(secreto, `qr:${t}`).toString('hex').slice(0, 20);
const fraseDe = (secreto: string, t: number) => frase(firmar(secreto, `frase:${t}`));

export interface Puerta {
	codigo: string;
	frase: string;
	/** Milisegundos hasta que cambien. */
	cambiaEn: number;
}

/** Quien la abre está en la puerta: también llegó. */
export function abrirPuerta(db: Db, quien: QuienPide, id: number, ahora = Date.now()): Puerta {
	const juntada = exigirOrganizador(db, quien, id, ahora);
	exigirPuertaAbierta(juntada, ahora);
	if (juntada.invitados.some((i) => i.id === quien.usuario.id)) anotarLlegada(db, id, quien.usuario.id, 'organizador', ahora);
	const secreto = secretoDe(db, id);
	return { codigo: codigoDe(secreto, turno(ahora)), frase: fraseDe(secreto, turno(ahora)), cambiaEn: DURACION_PUERTA_MS - (ahora % DURACION_PUERTA_MS) };
}

const iguales = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export interface Llegada {
	juntada: Juntada;
	carnet: Carnet;
	/** Ya se había registrado antes. */
	repetida: boolean;
}

function llegar(db: Db, quien: QuienPide, id: number, metodo: 'qr' | 'frase', ahora: number): Llegada {
	return db.transaction(() => {
		const repetida = !anotarLlegada(db, id, quien.usuario.id, metodo, ahora);
		const juntada = buscarJuntada(db, quien, id, ahora);
		return { juntada, carnet: carnet(juntada, quien.usuario.id)!, repetida };
	}).immediate();
}

/** Con el QR, que trae de qué juntada es. */
export function llegarConQr(db: Db, quien: QuienPide, id: number, codigo: string, ahora = Date.now()): Llegada {
	const juntada = buscarJuntada(db, quien, id, ahora);
	exigirPuertaAbierta(juntada, ahora);
	const secreto = secretoDe(db, id);
	if (![turno(ahora), turno(ahora) - 1].some((t) => iguales(codigo, codigoDe(secreto, t)))) {
		throw new ErrorDeNegocio('Ese QR ya cambió. Escaneá el que se ve ahora en la puerta.', 410);
	}
	return llegar(db, quien, id, 'qr', ahora);
}

const comparable = (texto: string) => normalizar(texto).replace(/[^a-z0-9ñ ]/g, '');

/** Con la frase. En el chat no se dice de cuál es: se busca entre las que tienen la puerta abierta. */
export function llegarConFrase(db: Db, quien: QuienPide, juntadas: Array<{ id: number }>, texto: string, ahora = Date.now()): Llegada {
	const buscada = comparable(texto);
	for (const { id } of juntadas) {
		const secreto = secretoDe(db, id);
		if ([turno(ahora), turno(ahora) - 1].some((t) => comparable(fraseDe(secreto, t)) === buscada)) {
			exigirPuertaAbierta(buscarJuntada(db, quien, id, ahora), ahora);
			return llegar(db, quien, id, 'frase', ahora);
		}
	}
	throw new ErrorDeNegocio('Esa no es la frase. Mirá la que está ahora en la puerta: cambia cada tres minutos.');
}
