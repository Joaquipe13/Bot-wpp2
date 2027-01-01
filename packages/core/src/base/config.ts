import { auditar, type Db } from './db';
import { ErrorDeNegocio } from './errores';
import type { Usuario } from '../personas/usuarios';

type Opcion = { titulo: string; ayuda: string; seccion: Seccion } & (
	| { tipo: 'booleano'; valor: boolean }
	| { tipo: 'entero'; valor: number; min: number; max: number }
	| { tipo: 'hora' | 'telefono' | 'modulos' | 'grupo'; valor: string }
);

/** En el orden en que se muestran. */
export const SECCIONES = {
	bot: 'El bot',
	ia: 'Inteligencia artificial',
	avisos: 'Avisos en el grupo',
	chat: 'Estadísticas del chat',
	limites: 'Límites para que no baneen el número',
	facultad: 'Facultad',
	servidor: 'Servidor',
} as const;
export type Seccion = keyof typeof SECCIONES;

/** Todas las opciones con su valor por defecto. La pantalla de la web se arma con esto. */
export const OPCIONES = {
	soloRegistrados: {
		seccion: 'bot',
		tipo: 'booleano',
		valor: false,
		titulo: 'Responder solo a usuarios registrados',
		ayuda: 'A los demás el bot no les contesta, salvo para iniciar sesión.',
	},
	telefonoBot: {
		seccion: 'bot',
		tipo: 'telefono',
		valor: '',
		titulo: 'Teléfono del bot',
		ayuda: 'Solo números, con código de país. Se completa solo cuando el bot se conecta.',
	},
	limiteComandos: {
		seccion: 'bot',
		tipo: 'entero',
		valor: 30,
		min: 0,
		max: 1000,
		titulo: 'Comandos permitidos por persona',
		ayuda: 'En la ventana de abajo. Al superarlos queda baneada un rato. 0 desactiva el control.',
	},
	ventanaMinutos: {
		seccion: 'bot',
		tipo: 'entero',
		valor: 30,
		min: 1,
		max: 1440,
		titulo: 'Ventana (minutos)',
		ayuda: 'Período en el que se cuentan los comandos.',
	},
	baneoMinutos: {
		seccion: 'bot',
		tipo: 'entero',
		valor: 60,
		min: 1,
		max: 10080,
		titulo: 'Duración del baneo automático (minutos)',
		ayuda: 'Cuánto dura el baneo por abusar del bot.',
	},
	iaRelato: {
		seccion: 'ia',
		tipo: 'booleano',
		valor: true,
		titulo: 'Relatar el top',
		ayuda: 'Al cargar el top del día en el chat, el bot manda la tabla y después el relato. Sin ninguna clave cargada no hace nada.',
	},
	iaPreguntas: {
		seccion: 'ia',
		tipo: 'booleano',
		valor: true,
		titulo: 'Contestar preguntas',
		ayuda: 'Lo que empieza con la barra y no es un comando.',
	},
	iaPorPersona: {
		seccion: 'ia',
		tipo: 'entero',
		valor: 10,
		min: 1,
		max: 200,
		titulo: 'Preguntas por persona',
		ayuda: 'En 24 horas. El owner no tiene límite.',
	},
	avisosPausados: {
		seccion: 'avisos',
		tipo: 'booleano',
		valor: false,
		titulo: 'Pausar los avisos',
		ayuda: 'El bot no escribe nada por su cuenta. Sigue contestando comandos.',
	},
	grupoAvisos: {
		seccion: 'avisos',
		tipo: 'grupo',
		valor: '',
		titulo: 'Grupo donde avisa',
		ayuda: 'Ahí van las invitaciones a las juntadas.',
	},
	avisosPorDia: {
		seccion: 'avisos',
		tipo: 'entero',
		valor: 3,
		min: 0,
		max: 10,
		titulo: 'Avisos por día',
		ayuda: 'Como máximo. Los que no entran salen al día siguiente, si todavía sirven.',
	},
	avisosDesde: {
		seccion: 'avisos',
		tipo: 'hora',
		valor: '09:00',
		titulo: 'Avisar desde',
		ayuda: 'Antes de esta hora los avisos esperan.',
	},
	avisosHasta: {
		seccion: 'avisos',
		tipo: 'hora',
		valor: '23:00',
		titulo: 'Avisar hasta',
		ayuda: 'Después de esta hora los avisos esperan al otro día.',
	},
	guardarChat: {
		seccion: 'chat',
		tipo: 'booleano',
		valor: true,
		titulo: 'Guardar los mensajes del grupo',
		ayuda: 'Los de todos, en el grupo donde avisa. Las estadísticas son solo de los que tienen un topero. De las fotos, los stickers y los audios guarda un código, y una copia solo de los más mandados.',
	},
	mensajesPorMinuto: {
		seccion: 'limites',
		tipo: 'entero',
		valor: 15,
		min: 1,
		max: 30,
		titulo: 'Mensajes por minuto',
		ayuda: 'Al pasarse, el bot deja de contestar hasta que baje. Lo mismo con los dos de abajo.',
	},
	mensajesPorHora: {
		seccion: 'limites',
		tipo: 'entero',
		valor: 200,
		min: 10,
		max: 500,
		titulo: 'Mensajes por hora',
		ayuda: 'Entre todos los chats.',
	},
	mensajesPorDia: {
		seccion: 'limites',
		tipo: 'entero',
		valor: 800,
		min: 50,
		max: 2000,
		titulo: 'Mensajes por día',
		ayuda: 'WhatsApp no publica ningún número: estos son prudentes para un grupo de amigos.',
	},
	horaCierreCarga: {
		seccion: 'facultad',
		tipo: 'hora',
		valor: '20:00',
		titulo: 'Cierre de la carga de asistencia',
		ayuda: 'Hora del día siguiente. Quien no cargó figura como que faltó a todo.',
	},
	modulos: {
		seccion: 'facultad',
		tipo: 'modulos',
		// Las del horario de la facultad. La última termina después de medianoche.
		valor:
			'07:15-08:00, 08:00-08:45, 08:45-09:30, 09:45-10:30, 10:30-11:15, 11:20-12:05, 12:05-12:50, 12:50-13:35, ' +
			'13:35-14:10, 14:15-15:00, 15:00-15:45, 16:05-16:50, 16:50-17:35, 17:40-18:25, 18:35-19:15, 19:15-20:00, ' +
			'20:00-20:45, 21:05-21:50, 21:50-22:35, 22:40-23:25, 23:25-00:10',
		titulo: 'Horas cátedra',
		ayuda: 'En orden y separadas por coma. Si las cambiás, cada uno tiene que revisar su horario.',
	},
	// Esta sección no está en Configuración: se cambia en la pantalla Servidor, que tiene su permiso.
	backupEnDrive: {
		seccion: 'servidor',
		tipo: 'booleano',
		valor: false,
		titulo: 'Guardar también una copia en Drive',
		ayuda: 'Una por semana, en la carpeta backups. Lleva los mensajes del grupo, y no las sesiones ni las API keys.',
	},
} as const satisfies Record<string, Opcion>;

export type ClaveConfig = keyof typeof OPCIONES;
type Ampliar<T> = T extends boolean ? boolean : T extends number ? number : string;
export type Config = { [K in ClaveConfig]: Ampliar<(typeof OPCIONES)[K]['valor']> };

const CLAVES = Object.keys(OPCIONES) as ClaveConfig[];

export const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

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
		case 'grupo':
			return typeof valor === 'string' && /^(\d[\d-]*@g\.us)?$/.test(valor);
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

/** El bot sabe su propio número: lo completa si nadie lo cargó. */
export function completarTelefonoBot(db: Db, telefono: string): void {
	if (leerConfig(db).telefonoBot || !esValido(OPCIONES.telefonoBot, telefono)) return;
	db.prepare("INSERT INTO configuracion (clave, valor) VALUES ('telefonoBot', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(
		JSON.stringify(telefono)
	);
}
