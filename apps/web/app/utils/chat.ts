import type { InternalApi } from 'nitropack';

type Respuesta = InternalApi['/api/chat']['get'];
export type SeccionChat = Respuesta['seccion'];
/** Lo que trae cada pestaña de las estadísticas del chat. */
export type DatosChat<S extends SeccionChat> = Extract<Respuesta, { seccion: S }>;

export const enMiles = (n: number) => n.toLocaleString('es-AR');

/** Minutos, u horas si son muchos. */
export function tiempoDeAudio(segundos: number): string {
	const minutos = Math.round(segundos / 60);
	return minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

/** El fondo de una casilla: más fuerte cuanto más cerca del máximo. */
export const intensidad = (n: number, maximo: number) =>
	n ? { background: `color-mix(in oklab, var(--serie-1) ${Math.round(12 + (n / maximo) * 68)}%, var(--panel))` } : {};
