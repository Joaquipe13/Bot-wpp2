import type { Nivel } from '@top/core';

/** Los cortes son los de nivelDe, en @top/core. */
export const CORTES = { amarillo: 50, rojo: 80 };
export const nivelDe = (indice: number): Nivel => (indice >= CORTES.rojo ? 'rojo' : indice >= CORTES.amarillo ? 'amarillo' : 'verde');
/** Con ícono y palabra: el color solo no alcanza. */
export const NIVELES: Record<Nivel, { icono: string; titulo: string; texto: string }> = {
	verde: { icono: '✓', titulo: 'En verde', texto: 'El número está tranquilo. Los avisos salen normalmente.' },
	amarillo: { icono: '!', titulo: 'En amarillo', texto: 'El bot contesta más despacio y no manda avisos hasta volver al verde.' },
	rojo: { icono: '✕', titulo: 'En rojo', texto: 'El bot contesta la mitad de lo permitido y no manda avisos. Mirá qué señal lo causó.' },
};
