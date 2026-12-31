const MINUTOS = 10;
const LENTO_MS = 200;
const guardados = new Map<string, { vence: number; datos: unknown }>();

/** Contar años de mensajes puede llevar más de un segundo: lo que tarda queda listo un rato. Lo rápido se calcula siempre. */
export function recordarLento<T>(clave: string, calcular: () => T): T {
	const ahora = Date.now();
	for (const [vieja, { vence }] of guardados) if (vence <= ahora) guardados.delete(vieja);
	const guardado = guardados.get(clave);
	if (guardado) return guardado.datos as T;
	const datos = calcular();
	if (Date.now() - ahora >= LENTO_MS) guardados.set(clave, { vence: ahora + MINUTOS * 60_000, datos });
	return datos;
}

export const olvidarLentos = () => guardados.clear();
