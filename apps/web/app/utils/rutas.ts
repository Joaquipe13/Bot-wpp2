/** La dirección a la que volver después de entrar. Solo de esta web: "//otro.com" también empieza con una barra. */
export const rutaLocal = (valor: unknown): string => (typeof valor === 'string' && /^\/(?![/\\])/.test(valor) ? valor : '/');
