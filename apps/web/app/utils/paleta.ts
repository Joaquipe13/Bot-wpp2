/**
 * Los ocho colores de estilos.css (--serie-1 a --serie-8) son los que se distinguen bien entre sí.
 * Del noveno en adelante se repiten con la línea cortada, y después punteada.
 */
const COLORES = 8;
const TRAZOS = [
	{ guiones: 'none', clase: '' },
	{ guiones: '8 4', clase: 'cortada' },
	{ guiones: '2 4', clase: 'punteada' },
];
const color = (lugar: number) => `var(--serie-${(lugar % COLORES) + 1})`;
const trazo = (lugar: number) => TRAZOS[Math.floor(lugar / COLORES) % TRAZOS.length]!;

export const linea = (lugar: number) => ({ stroke: color(lugar), strokeDasharray: trazo(lugar).guiones });

/** La misma línea, para la referencia. Sin lugar queda gris. */
export const muestra = (lugar?: number) => (lugar === undefined ? {} : { class: trazo(lugar).clase, style: { '--serie': color(lugar) } });
