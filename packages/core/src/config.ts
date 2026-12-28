import { auditar, type Db } from './db';
import { ErrorDeNegocio, exigir } from './permisos';
import type { Usuario } from './usuarios';

type Opcion =
	| { tipo: 'booleano'; valor: boolean; titulo: string; ayuda: string }
	| { tipo: 'entero'; valor: number; min: number; max: number; titulo: string; ayuda: string }
	| { tipo: 'hora' | 'telefono' | 'modulos'; valor: string; titulo: string; ayuda: string };

/** Todas las opciones con su valor por defecto. La pantalla de la web se arma con esto. */
export const OPCIONES = {
	soloRegistrados: {
		tipo: 'booleano',
		valor: false,
		titulo: 'Responder solo a usuarios registrados',
		ayuda: 'A los demás el bot no les contesta, salvo para iniciar sesión.',
	},
	telefonoBot: {
		tipo: 'telefono',
		valor: '',
		titulo: 'Teléfono del bot',
		ayuda: 'Solo números, con código de país. Se usa para el link de inicio de sesión.',
	},
	limiteComandos: {
		tipo: 'entero',
		valor: 30,
		min: 0,
		max: 1000,
		titulo: 'Comandos permitidos por ventana',
		ayuda: 'Al superarlos se banea temporalmente. 0 desactiva el control.',
	},
	ventanaMinutos: {
		tipo: 'entero',
		valor: 30,
		min: 1,
		max: 1440,
		titulo: 'Ventana (minutos)',
		ayuda: 'Período en el que se cuentan los comandos.',
	},
	baneoMinutos: {
		tipo: 'entero',
		valor: 60,
		min: 1,
		max: 10080,
		titulo: 'Duración del baneo automático (minutos)',
		ayuda: 'Cuánto dura el baneo por abusar del bot.',
	},
	horaCierreCarga: {
		tipo: 'hora',
		valor: '20:00',
		titulo: 'Cierre de la carga de asistencia',
		ayuda: 'Hora del día siguiente. Quien no cargó figura como que faltó a todo.',
	},
	modulos: {
		tipo: 'modulos',
		// Las del horario de la facultad. La última termina después de medianoche.
		valor:
			'07:15-08:00, 08:00-08:45, 08:45-09:30, 09:45-10:30, 10:30-11:15, 11:20-12:05, 12:05-12:50, 12:50-13:35, ' +
			'13:35-14:10, 14:15-15:00, 15:00-15:45, 16:05-16:50, 16:50-17:35, 17:40-18:25, 18:35-19:15, 19:15-20:00, ' +
			'20:00-20:45, 21:05-21:50, 21:50-22:35, 22:40-23:25, 23:25-00:10',
		titulo: 'Horas cátedra de la facultad',
		ayuda: 'En orden y separadas por coma. Si las cambiás, cada uno tiene que revisar su horario.',
	},
} as const satisfies Record<string, Opcion>;

export type ClaveConfig = keyof typeof OPCIONES;
type Ampliar<T> = T extends boolean ? boolean : T extends number ? number : string;
export type Config = { [K in ClaveConfig]: Ampliar<(typeof OPCIONES)[K]['valor']> };

const CLAVES = Object.keys(OPCIONES) as ClaveConfig[];

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface Modulo {
	inicio: string;
	fin: string;
}

/** "07:15-08:00, 08:00-08:45" → horas cátedra. Solo la última puede pasar la medianoche. */
export function leerModulos(texto: string): Modulo[] {
	const partes = texto.split(',').map((parte) => parte.trim().split(/\s*-\s*/));
	return partes.map(([inicio = '', fin = '', ...resto], i) => {
		const ultimo = i === partes.length - 1;
		const antes = partes[i - 1]?.[1];
		if (resto.length || !HORA.test(inicio) || !HORA.test(fin) || (fin <= inicio && !ultimo) || (antes !== undefined && inicio < antes)) {
			throw new ErrorDeNegocio('Las horas cátedra se escriben en orden y así: 07:15-08:00, 08:00-08:45');
		}
		return { inicio, fin };
	});
}

function esValido(opcion: Opcion, valor: unknown): boolean {
	switch (opcion.tipo) {
		case 'booleano':
			return typeof valor === 'boolean';
		case 'entero':
			return Number.isInteger(valor) && (valor as number) >= opcion.min && (valor as number) <= opcion.max;
		case 'hora':
			return typeof valor === 'string' && HORA.test(valor);
		case 'telefono':
			return typeof valor === 'string' && /^(\d{8,15})?$/.test(valor);
		case 'modulos':
			return typeof valor === 'string' && valor.length <= 600 && leerModulos(valor).length <= 30;
	}
}

export function leerConfig(db: Db): Config {
	const config: Record<string, unknown> = {};
	for (const clave of CLAVES) config[clave] = OPCIONES[clave].valor;
	for (const { clave, valor } of db.prepare('SELECT clave, valor FROM configuracion').all() as Array<{
		clave: string;
		valor: string;
	}>) {
		if (clave in OPCIONES) config[clave] = JSON.parse(valor);
	}
	return config as Config;
}

export function guardarConfig(db: Db, actor: Usuario, cambios: Record<string, unknown>): Config {
	exigir(actor, 'config.editar');
	for (const [clave, valor] of Object.entries(cambios)) {
		if (!Object.hasOwn(OPCIONES, clave)) throw new ErrorDeNegocio(`La opción "${clave}" no existe.`);
		const opcion = OPCIONES[clave as ClaveConfig];
		if (!esValido(opcion, valor)) throw new ErrorDeNegocio(`Valor inválido en "${opcion.titulo}".`);
	}
	db.transaction(() => {
		const guardar = db.prepare(
			'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor'
		);
		for (const [clave, valor] of Object.entries(cambios)) guardar.run(clave, JSON.stringify(valor));
		auditar(db, actor.id, 'config.editar', cambios);
	})();
	return leerConfig(db);
}
