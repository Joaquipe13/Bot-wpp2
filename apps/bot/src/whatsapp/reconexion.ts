/**
 * Qué hacer cuando se corta la conexión. Reconectar al instante y sin parar es de las cosas que
 * más llaman la atención de WhatsApp, y seguir insistiendo con la cuenta sancionada puede
 * convertir un baneo temporal en uno definitivo.
 */

export type Decision =
	| { accion: 'reconectar'; esperaMs: number }
	/** WhatsApp cerró la sesión: hay que escanear el QR de nuevo. */
	| { accion: 'pedir-qr'; esperaMs: number }
	/** No insistir. Queda así hasta que alguien lo mire y lo reinicie. */
	| { accion: 'detener'; sancion: boolean };

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const ESPERA_MAXIMA = 5 * MINUTO;

export const MOTIVOS: Record<number, string> = {
	401: 'WhatsApp cerró la sesión: hay que escanear el QR de nuevo',
	402: 'WhatsApp baneó el número por un tiempo',
	403: 'WhatsApp bloqueó el número',
	405: 'La versión de WhatsApp Web quedó vieja',
	406: 'WhatsApp baneó el número',
	408: 'Se perdió la conexión',
	411: 'El teléfono necesita activar varios dispositivos',
	428: 'Se cerró la conexión',
	440: 'La sesión se abrió en otro lado',
	500: 'Error de WhatsApp',
	503: 'WhatsApp no está disponible',
	515: 'WhatsApp pidió reiniciar la conexión',
};

/** `intento`: cuántas veces seguidas ya falló. `azar`, entre 0 y 1, para no volver siempre en el mismo segundo. */
export function decidir(codigo: number | undefined, intento: number, { conSesion = true, azar = Math.random() }: { conSesion?: boolean; azar?: number } = {}): Decision {
	switch (codigo) {
		case 402:
		case 403:
		case 406:
			return { accion: 'detener', sancion: true };
		case 411:
			return { accion: 'detener', sancion: false };
		case 401:
			return { accion: 'pedir-qr', esperaMs: 5 * SEGUNDO };
		// Es parte normal de vincular el teléfono.
		case 515:
			return { accion: 'reconectar', esperaMs: SEGUNDO };
		// Dos procesos con la misma sesión se echarían uno al otro sin parar.
		case 440:
			return { accion: 'reconectar', esperaMs: 10 * MINUTO };
	}
	// Todavía no se escaneó: el QR vence y se pide otro.
	if (!conSesion) return { accion: 'reconectar', esperaMs: 10 * SEGUNDO };
	const espera = Math.min(ESPERA_MAXIMA, 2 * SEGUNDO * 2 ** intento);
	return { accion: 'reconectar', esperaMs: Math.round(espera * (0.8 + azar * 0.4)) };
}
