import { createHash } from 'crypto';
import { normalizar } from '../base/texto';

/** Desarma un mensaje en lo que después se cuenta. No toca la base. */

/** Con el número que llevan en la base. */
export const CLASES_TERMINO = { palabra: 1, emoji: 2, frase: 3, link: 4, rasgo: 5 } as const;
export type ClaseTermino = keyof typeof CLASES_TERMINO;
export type Rasgo = 'risa' | 'pregunta' | 'grito' | 'comando';

export interface Termino {
	clase: ClaseTermino;
	/** Con lo que se compara: sin tildes ni mayúsculas. */
	valor: string;
	/** Como se escribió, para mostrarlo. */
	muestra: string;
}

const LINK = /\b(?:https?:\/\/|www\.)[^\s]+/gi;
const MENCION = /@\d{5,}/g;
const PALABRA = /\p{L}[\p{L}\p{M}]*/gu;
// La opción v no está en el target de TypeScript, por eso va como texto.
const EMOJI = new RegExp('\\p{RGI_Emoji}|[\\p{Extended_Pictographic}--[©®™]]', 'gv');
const TONO = /[\u{1F3FB}-\u{1F3FF}]/gu;
const FRASE_MAXIMA = 60;

/** "holaaaa" es "hola". Dos letras iguales pueden estar bien escritas. */
export const sinEstirar = (palabra: string) => palabra.replace(/(\p{L})\1{2,}/gu, '$1');

/** jajaja, jejeje, ajajaj, jsjsjs, kjkj, xd, lol. */
export const esRisa = (palabra: string): boolean =>
	(/^[jaeiouhsk]{4,}$/.test(palabra) && /j.*j/.test(palabra)) || /^(x+d+|lo+l|lmao)$/.test(palabra);

const DOMINIOS: Record<string, string> = { 'youtu.be': 'youtube.com', 'x.com': 'twitter.com', 'fb.watch': 'facebook.com', 'redd.it': 'reddit.com' };
function dominioDe(link: string): string | null {
	const sitio = /^(?:https?:\/\/)?([^/?#:\s]+)/i.exec(link)?.[1]?.toLowerCase().replace(/^(www|m|vm|vt|open|es|es-la)\./, '');
	return sitio?.includes('.') ? (DOMINIOS[sitio] ?? sitio) : null;
}

/** Cuántas palabras tiene, con todas las repetidas. Un comando no cuenta. */
export function contarPalabras(texto: string | null): number {
	if (!texto || texto.startsWith('/')) return 0;
	return texto.replace(LINK, ' ').replace(MENCION, ' ').match(PALABRA)?.length ?? 0;
}

/** Lo que tiene ese mensaje, cada cosa una sola vez: veinte 😂 seguidos valen uno. */
export function desarmar(texto: string | null): Termino[] {
	if (!texto) return [];
	const terminos = new Map<string, Termino>();
	const sumar = (clase: ClaseTermino, valor: string, muestra = valor) => {
		if (valor && !terminos.has(`${clase} ${valor}`)) terminos.set(`${clase} ${valor}`, { clase, valor, muestra });
	};
	if (texto.startsWith('/')) {
		sumar('rasgo', 'comando' satisfies Rasgo);
		return [...terminos.values()];
	}
	const links = texto.match(LINK) ?? [];
	for (const link of links) sumar('link', dominioDe(link) ?? '');
	const limpio = texto.replace(LINK, ' ').replace(MENCION, ' ').normalize('NFC');

	for (const emoji of limpio.match(EMOJI) ?? []) {
		const sinTono = emoji.replace(TONO, '');
		sumar('emoji', sinTono.replaceAll('\uFE0F', ''), sinTono);
	}
	const palabras = limpio.match(PALABRA) ?? [];
	let risas = /[😂🤣😹]/u.test(limpio) ? 1 : 0;
	let sueltas = 0;
	for (const palabra of palabras) {
		const muestra = sinEstirar(palabra.toLowerCase());
		const valor = normalizar(muestra);
		if (esRisa(normalizar(palabra))) risas++;
		else {
			sueltas++;
			if (valor.length > 1) sumar('palabra', valor, muestra);
		}
	}
	if (risas) sumar('rasgo', 'risa' satisfies Rasgo);
	if (limpio.includes('?')) sumar('rasgo', 'pregunta' satisfies Rasgo);
	const letras = palabras.join('');
	if (letras.length >= 6 && letras === letras.toUpperCase() && !esRisa(normalizar(letras))) sumar('rasgo', 'grito' satisfies Rasgo);

	// Un "jaja" solo no es una frase: tiene su propia cuenta. Y con un link, lo que importa es el link.
	if (sueltas && !links.length) {
		const frase = sinEstirar(limpio.replace(EMOJI, ' ').trim().replace(/\s+/g, ' ')).replace(/[\s.,;:!¡]+$/u, '').replace(/^[\s.,;:!¡]+/u, '');
		if (frase.length <= FRASE_MAXIMA) sumar('frase', normalizar(frase), frase);
	}
	return [...terminos.values()];
}

/** Un número que entra justo en los de JavaScript. Dos frases con el mismo serían muchísima casualidad. */
export const huellaDeFrase = (valor: string): number => parseInt(createHash('sha1').update(valor).digest('hex').slice(0, 13), 16);

/** Las que no dicen nada de quien las usa. Se descartan al consultar, así se pueden cambiar sin volver a contar. */
export const PALABRAS_VACIAS: readonly string[] = `
a al algo alguien algun alguna algunas alguno algunos alla alli ante antes aca ahi ahora aqui asi aun aunque bien bueno cada casi como con contra cual cuales cuando cuanto cuantos de del desde despues donde dos
e el ella ellas ellos en entonces entre era eran es esa esas ese eso esos esta estaba estabas estaban estan estar estas estamos este esto estos estoy fue fueron fui ha hace hacer haces hago han has hasta hay he hoy
iba ir la las le les lo los mas me mi mis mientras mismo misma mucho muchos mucha muchas muy nada nadie ni no nos nosotros o otra otras otro otros para parece pero poco por porque pq xq pues puede pueden puedo podes que quien quienes q k
re se sea ser si siempre sin sino sobre solo son soy su sus tal tambien tmb tb tan tanto te tenes tenia tengo tiene tienen tener ti todavia todo toda todos todas tu tus un una unas uno unos usted va van vas vamos ver vez veces vos voy y ya yo
sos sido hacia fuera decir dice digo dijo creo queda quedo nomas igual menos mal algo cosa cosas da dale dar di x d xd ah eh oh uh aja mm hmm osea sea tipo che ok
`.trim().split(/\s+/);

export const PUTEADAS: readonly string[] = `
boludo boluda boludos boludas boludez boludeces pelotudo pelotuda pelotudos pelotudas pelotudez gil giles forro forra forros sorete soretes mierda mierdas carajo cagada cagadas cagon cagones
puto puta putos putas putear hdp hijodeputa ortiva culiado culiados conchudo conchuda concha pija verga choto chota chotos chotada garca garcas imbecil imbeciles idiota idiotas tarado tarada tarados salame salames
bobo boba bobos joder jodas cojudo pajero pajeros pajera paja ojete orto lpm lptm lcdtm ptm
`.trim().split(/\s+/);
