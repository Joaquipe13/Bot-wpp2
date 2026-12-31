const MINUTOS = 10;
const LENTO_MS = 200;
const NUEVOS = 100;
const guardados = new Map<string, { vence: number; ultimo: number; datos: unknown }>();

/**
 * Contar años de mensajes puede llevar más de un segundo: lo que tarda queda listo un rato, o hasta que
 * entren unos cuantos más. Lo rápido se calcula siempre. `ultimo`: el id del último mensaje.
 */
export function recordarLento<T>(clave: string, ultimo: number, calcular: () => T): T {
	const ahora = Date.now();
	for (const [vieja, g] of guardados) if (g.vence <= ahora || ultimo - g.ultimo >= NUEVOS) guardados.delete(vieja);
	const guardado = guardados.get(clave);
	if (guardado) return guardado.datos as T;
	const datos = calcular();
	if (Date.now() - ahora >= LENTO_MS) guardados.set(clave, { vence: ahora + MINUTOS * 60_000, ultimo, datos });
	return datos;
}

export const olvidarLentos = () => guardados.clear();
