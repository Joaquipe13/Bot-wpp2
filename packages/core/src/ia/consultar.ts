import Anthropic from '@anthropic-ai/sdk';
import type { Db } from '../base/db';
import { anotarUsoDeIa, enOrdenDeUso, type ModeloConClave, type Proveedor } from './modelos';

/** Lo único que habla con las IA. Cada proveedor tiene su formato; de acá para afuera es texto. */

/** El mensaje lo lee el owner en la web. Nunca lleva lo que contestó el proveedor: puede repetir la clave. */
export class ErrorDeIa extends Error {}

export interface Consulta {
	/** Quién es y qué reglas sigue. */
	sistema: string;
	mensaje: string;
}

/** Si tarda más, se pasa a la próxima. */
const ESPERA_MS = 15_000;
/** Entre todas: en un chat, contestar más tarde ya no sirve. */
const ESPERA_TOTAL_MS = 45_000;
/** Lo que piensa el modelo también puede contar, por eso es bastante más de lo que ocupa la respuesta. */
const MAX_TOKENS = 2000;
const MAX_LETRAS = 1500;

function errorDeEstado(estado: number | undefined): ErrorDeIa {
	switch (estado) {
		case 400:
		case 422:
			return new ErrorDeIa('No aceptó el pedido. Revisá la clave y el nombre del modelo.');
		case 401:
		case 403:
			return new ErrorDeIa('La clave no es válida o no tiene permiso para ese modelo.');
		case 402:
			return new ErrorDeIa('La cuenta no tiene saldo.');
		case 404:
			return new ErrorDeIa('Ese modelo no existe o esa cuenta no lo puede usar.');
		case 429:
			return new ErrorDeIa('Llegó a su límite de uso.');
		default:
			return new ErrorDeIa(`El proveedor tuvo un problema (${estado ?? 'sin conexión'}).`);
	}
}

async function postear(url: string, clave: string, cuerpo: object): Promise<any> {
	try {
		const respuesta = await fetch(url, {
			method: 'POST',
			headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
			body: JSON.stringify(cuerpo),
			signal: AbortSignal.timeout(ESPERA_MS),
		});
		if (!respuesta.ok) throw errorDeEstado(respuesta.status);
		return await respuesta.json();
	} catch (error) {
		throw error instanceof ErrorDeIa ? error : new ErrorDeIa('No contestó a tiempo o no se pudo conectar.');
	}
}

type Llamar = (modelo: ModeloConClave, consulta: Consulta) => Promise<string | undefined>;

const turnos = ({ sistema, mensaje }: Consulta) => [
	{ role: 'system', content: sistema },
	{ role: 'user', content: mensaje },
];

/** El formato que inventó OpenAI y usan casi todos. */
const chat =
	(url: string, extra: (modelo: string) => object): Llamar =>
	async ({ modelo, clave }, consulta) =>
		(await postear(url, clave, { model: modelo, messages: turnos(consulta), ...extra(modelo) }))?.choices?.[0]?.message?.content;

const LLAMAR: Record<Proveedor, Llamar> = {
	groq: chat('https://api.groq.com/openai/v1/chat/completions', (modelo) => ({
		max_completion_tokens: MAX_TOKENS,
		// Los demás rechazan el pedido si se les manda.
		...(/^openai\/gpt-oss-\d+b$/.test(modelo) && { reasoning_effort: 'low' }),
	})),
	gemini: chat('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', () => ({ reasoning_effort: 'low' })),
	async grok({ modelo, clave }, consulta) {
		// store: si no, guarda cada conversación 30 días.
		const cuerpo = { model: modelo, input: turnos(consulta), max_output_tokens: MAX_TOKENS, store: false };
		const { output } = (await postear('https://api.grok.com/v1/responses', clave, cuerpo)) ?? {};
		const partes = (Array.isArray(output) ? output : []).filter((o) => o?.type === 'message').flatMap((o) => o.content ?? []);
		return partes.filter((p) => p?.type === 'output_text').map((p) => p.text).join('');
	},
	async claude({ modelo, clave }, { sistema, mensaje }) {
		const cliente = new Anthropic({ apiKey: clave, authToken: null, timeout: ESPERA_MS, maxRetries: 0 });
		try {
			const respuesta = await cliente.messages.create({
				model: modelo,
				max_tokens: 16_000,
				output_config: { effort: 'low' },
				system: sistema,
				messages: [{ role: 'user', content: mensaje }],
			});
			if (respuesta.stop_reason === 'refusal') throw new ErrorDeIa('No quiso contestar.');
			return respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
		} catch (error) {
			if (error instanceof ErrorDeIa) throw error;
			if (error instanceof Anthropic.APIConnectionError) throw new ErrorDeIa('No contestó a tiempo o no se pudo conectar.');
			throw errorDeEstado(error instanceof Anthropic.APIError ? error.status : undefined);
		}
	},
};

/** Como se escribe en WhatsApp, y sin lo que algunos modelos dejan de su razonamiento. */
function limpiar(texto: string): string {
	const limpio = texto
		.replace(/<think>[^]*?(<\/think>|$)/g, '')
		.replace(/\*\*(.+?)\*\*/g, '*$1*')
		.replace(/^#+\s+/gm, '')
		.trim();
	return limpio.length > MAX_LETRAS ? `${limpio.slice(0, MAX_LETRAS).replace(/\s+\S*$/, '')}…` : limpio;
}

/** Le pregunta a una sola y anota cómo salió. Tira ErrorDeIa si no contestó. */
export async function consultarModelo(db: Db, modelo: ModeloConClave, consulta: Consulta, quien: string | null = null): Promise<string> {
	try {
		const texto = await LLAMAR[modelo.proveedor](modelo, consulta);
		const limpio = typeof texto === 'string' ? limpiar(texto) : '';
		if (!limpio) throw new ErrorDeIa('Contestó vacío.');
		anotarUsoDeIa(db, modelo.id, quien, null);
		return limpio;
	} catch (error) {
		if (!(error instanceof ErrorDeIa)) throw error;
		anotarUsoDeIa(db, modelo.id, quien, error.message);
		throw error;
	}
}

/** Prueba en orden hasta que una conteste. Null si no pudo ninguna. */
export async function consultar(db: Db, consulta: Consulta, quien: string | null = null): Promise<string | null> {
	const limite = Date.now() + ESPERA_TOTAL_MS;
	for (const modelo of enOrdenDeUso(db)) {
		if (Date.now() > limite) break;
		try {
			return await consultarModelo(db, modelo, consulta, quien);
		} catch (error) {
			if (!(error instanceof ErrorDeIa)) throw error;
			console.warn(`🎙️ ${modelo.proveedor} (${modelo.modelo}): ${error.message}`);
		}
	}
	return null;
}
