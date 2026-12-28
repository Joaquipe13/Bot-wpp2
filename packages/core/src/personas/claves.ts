import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'crypto';
import { ErrorDeNegocio } from '../base/errores';

const COSTO = 2 ** 15;
const LARGO = 32;

function derivar(clave: string, sal: Buffer, N: number): Promise<Buffer> {
	const opciones: ScryptOptions = { N, r: 8, p: 1, maxmem: 256 * N * 8 };
	return new Promise((listo, fallo) =>
		scrypt(clave.normalize('NFC'), sal, LARGO, opciones, (error, hash) => (error ? fallo(error) : listo(hash)))
	);
}

/** A pedido, el largo es la única condición. Contra quien prueba a adivinar está el límite de intentos. */
export const LARGO_MINIMO_CLAVE = 5;

export function exigirClaveValida(clave: string): void {
	if (clave.length < LARGO_MINIMO_CLAVE || clave.length > 128) {
		throw new ErrorDeNegocio(`La contraseña tiene que tener entre ${LARGO_MINIMO_CLAVE} y 128 caracteres.`);
	}
}

/** Guarda el costo junto al hash para poder subirlo sin invalidar las que ya existen. */
export async function hashearClave(clave: string): Promise<string> {
	exigirClaveValida(clave);
	const sal = randomBytes(16);
	return ['scrypt', COSTO, sal.toString('base64url'), (await derivar(clave, sal, COSTO)).toString('base64url')].join('$');
}

/** Sin hash (el usuario no existe) tarda lo mismo, para no revelar qué nombres están registrados. */
export async function verificarClave(clave: string, guardado: string | null): Promise<boolean> {
	const [, costo, sal, hash] = (guardado ?? '').split('$');
	const calculado = await derivar(clave.slice(0, 128), Buffer.from(sal ?? 'x', 'base64url'), Number(costo) || COSTO);
	return hash !== undefined && timingSafeEqual(calculado, Buffer.from(hash, 'base64url'));
}
