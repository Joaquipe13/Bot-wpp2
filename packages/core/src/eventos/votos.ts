import crypto from 'crypto';

/**
 * El voto secreto de los awards y cómo se cuenta. La clave y el método se guardan en la base, en
 * cada edición: el cifrado es para que nadie los vea sin querer antes de la premiación, y quien
 * entre a la base los puede abrir a propósito.
 */

export const METODO =
	'AES-256-GCM. La clave está en base64 (32 bytes). Cada voto está en base64: los primeros 12 bytes son el iv, los últimos 16 el tag y el medio es el texto cifrado. ' +
	'Descifrado es una lista JSON de ids, del primer puesto al último: de usuarios si la categoría es de tipo "persona", y si no de award_opciones.';

export const claveNueva = (): string => crypto.randomBytes(32).toString('base64');

export function cifrarVoto(clave: string, elegidos: number[]): string {
	const iv = crypto.randomBytes(12);
	const cifrador = crypto.createCipheriv('aes-256-gcm', Buffer.from(clave, 'base64'), iv);
	return Buffer.concat([iv, cifrador.update(JSON.stringify(elegidos)), cifrador.final(), cifrador.getAuthTag()]).toString('base64');
}

export function descifrarVoto(clave: string, voto: string): number[] {
	const datos = Buffer.from(voto, 'base64');
	const descifrador = crypto.createDecipheriv('aes-256-gcm', Buffer.from(clave, 'base64'), datos.subarray(0, 12), { authTagLength: 16 });
	descifrador.setAuthTag(datos.subarray(-16));
	return JSON.parse(Buffer.concat([descifrador.update(datos.subarray(12, -16)), descifrador.final()]).toString());
}

export interface Conteo {
	id: number;
	puntos: number;
}

/** Con 3 votos valen 3, 2 y 1; con 2, 2 y 1; con uno solo, 1. De más a menos puntos. */
export function contarVotos(votos: number[][], pedidos: number): Conteo[] {
	const puntos = new Map<number, number>();
	for (const elegidos of votos) elegidos.forEach((id, i) => puntos.set(id, (puntos.get(id) ?? 0) + pedidos - i));
	return [...puntos].map(([id, p]) => ({ id, puntos: p })).sort((a, b) => b.puntos - a.puntos || a.id - b.id);
}

const TERNA = 3;
const MAXIMO_TERNADOS = 5;

/**
 * Son tres. Si hay empate en el tercer puesto entran todos, hasta cinco. Si serían más, quedan solo
 * los que están arriba del empate, salvo que quede menos de dos: ahí entran todos.
 */
export function ternar(conteo: Conteo[]): Array<Conteo & { gano: boolean }> {
	const corte = conteo[TERNA - 1]?.puntos ?? 0;
	const entran = conteo.filter((c) => c.puntos >= corte);
	const arriba = conteo.filter((c) => c.puntos > corte);
	const ternados = entran.length > MAXIMO_TERNADOS && arriba.length >= 2 ? arriba : entran;
	return ternados.map((t) => ({ ...t, gano: t.puntos === ternados[0]!.puntos }));
}
