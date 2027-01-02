import type { Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';

/**
 * Permisos por rol (RBAC). Cada persona tiene uno o más roles y cada rol, permisos sueltos: una
 * acción sobre una pantalla de la web o sobre un comando del chat. Con varios roles valen los
 * permisos de todos. Los endpoints y comandos piden un permiso, nunca un rol. Lo que no está
 * otorgado, está prohibido.
 *
 * Acá se declara qué permisos existen, porque es el código el que los controla. Qué rol tiene
 * cada uno está en la base (rol_permisos) y lo cambia el owner desde la web.
 */

/** Roles que el código necesita encontrar. No se borran; los demás los crea el owner. */
export const ROLES_BASE = ['owner', 'admin', 'miembro', 'invitado'] as const;
export type RolBase = (typeof ROLES_BASE)[number];

interface Accion {
	titulo: string;
	/** Qué abarca, si el título no alcanza. */
	detalle?: string;
	/** Quiénes lo tienen cuando el permiso aparece por primera vez. El owner tiene todos siempre. */
	para: readonly RolBase[];
}
interface Recurso {
	titulo: string;
	/** Está adentro de esa otra pantalla, así que también hace falta poder verla. */
	en?: string;
	/** Si hay una acción `ver`, las demás la necesitan. */
	acciones: Record<string, Accion>;
}

const TODOS = ['admin', 'miembro', 'invitado'] as const;
const MIEMBROS = ['admin', 'miembro'] as const;
const ADMINS = ['admin'] as const;
const NADIE = [] as const;

type Para = readonly RolBase[];
const otra = (titulo: string, para: Para, detalle = ''): Accion => ({ titulo, detalle, para });
// Las cuatro de la web, siempre con el mismo nombre. Va solo la que existe: lo que la web no
// permite hacer no tiene permiso.
const ver = (para: Para, detalle?: string) => otra('Ver', para, detalle);
const crear = (para: Para, detalle?: string) => otra('Crear', para, detalle);
const editar = (para: Para, detalle?: string) => otra('Editar', para, detalle);
const borrar = (para: Para, detalle?: string) => otra('Borrar', para, detalle);

export const CATALOGO = {
	/** Inicio y Mi cuenta las tiene cualquiera que inició sesión, y Permisos solo el owner. */
	web: {
		top: {
			titulo: 'Tops diarios',
			acciones: { ver: ver(TODOS, 'Tablas, gráficos y estadísticas'), crear: crear(ADMINS), editar: editar(ADMINS), borrar: borrar(ADMINS) },
		},
		misfinales: {
			titulo: 'Finales propios',
			en: 'top',
			acciones: {
				ver: ver(MIEMBROS),
				crear: crear(MIEMBROS),
				editar: editar(MIEMBROS),
				borrar: borrar(MIEMBROS),
				sincaptura: otra('Cargar sin captura', NADIE, 'Sin esto hay que adjuntar la del Sysacad. También vale para /final'),
			},
		},
		finales: {
			titulo: 'Finales de todos',
			en: 'top',
			acciones: {
				ver: ver(TODOS, 'También la tabla Pala'),
				crear: crear(ADMINS),
				editar: editar(ADMINS),
				borrar: borrar(ADMINS),
				capturas: otra('Ver las capturas', ADMINS, 'Cada uno ve siempre las suyas'),
			},
		},
		campeones: { titulo: 'Campeones', acciones: { ver: ver(TODOS) } },
		perfiles: { titulo: 'Perfil de cada topero', en: 'top', acciones: { ver: ver(NADIE, 'Su historia en el top, y comparar dos. Lo demás aparece si también se puede ver en su pantalla') } },
		horario: {
			titulo: 'Horario propio',
			acciones: { ver: ver(MIEMBROS), crear: crear(MIEMBROS), editar: editar(MIEMBROS, 'También dejar materias'), borrar: borrar(MIEMBROS) },
		},
		horarios: { titulo: 'Horarios de los demás', en: 'horario', acciones: { ver: ver(MIEMBROS) } },
		asistencia: { titulo: 'Asistencia propia', en: 'horario', acciones: { ver: ver(MIEMBROS), editar: editar(MIEMBROS, 'Marcar a qué clases fue') } },
		asistencias: {
			titulo: 'Faltas de todos',
			en: 'horario',
			acciones: { ver: ver(MIEMBROS, 'Con las pruebas de las clases suspendidas'), editar: editar(ADMINS, 'Corregir la de cualquiera, también fuera de plazo') },
		},
		calendario: {
			titulo: 'Calendario',
			acciones: { ver: ver(TODOS), crear: crear(ADMINS, 'Cuatrimestres, feriados, paros y mesas'), borrar: borrar(ADMINS) },
		},
		juntadas: {
			titulo: 'Juntadas',
			acciones: {
				ver: ver(MIEMBROS, 'Y aparecer en la lista para invitar'),
				crear: crear(MIEMBROS, 'Y aparecer en la lista para organizar'),
				editar: editar(MIEMBROS, 'Las que organiza. También confirmar, suspender y abrir la puerta'),
				borrar: borrar(MIEMBROS, 'Las que organiza'),
				responder: otra('Decir si va y registrar que llegó', MIEMBROS),
				avisar: otra('Avisar en el grupo', MIEMBROS),
			},
		},
		juntadasajenas: {
			titulo: 'Juntadas de los demás',
			en: 'juntadas',
			acciones: { ver: ver(ADMINS, 'También las privadas'), editar: editar(ADMINS), borrar: borrar(ADMINS, 'Aunque ya haya ido gente') },
		},
		awards: {
			titulo: 'Awards',
			acciones: {
				ver: ver(NADIE, 'Con los de los años anteriores'),
				editar: editar(NADIE, 'Abrir la edición de cada año, sus fechas, y qué categorías entran con sus opciones'),
				borrar: borrar(NADIE, 'La edición entera, con sus votos'),
				proponer: otra('Proponer categorías', NADIE),
				votar: otra('Votar', NADIE, 'Las categorías y los ganadores'),
			},
		},
		fim: {
			titulo: 'FIM',
			acciones: {
				ver: ver(NADIE, 'Con los de los años anteriores'),
				editar: editar(NADIE, 'Crearlo, sus criterios, quiénes son jurado y abrir la puntuación'),
				borrar: borrar(NADIE, 'El concurso entero, con sus puntajes'),
				anotar: otra('Anotar gente', NADIE),
				puntuar: otra('Ser jurado', NADIE, 'Aparece para elegirlo en cada concurso'),
			},
		},
		pokemon: {
			titulo: 'Pokémon',
			acciones: {
				ver: ver(NADIE, 'Con los de los años anteriores'),
				editar: editar(NADIE, 'Crearlo, sortear, cambiar cruces y definir un ganador sin jugar'),
				borrar: borrar(NADIE, 'El torneo entero, con sus pruebas'),
				participar: otra('Participar', NADIE, 'Anotarse y cargar los resultados propios'),
				validar: otra('Validar combates', NADIE, 'Los que no juega'),
			},
		},
		chat: {
			titulo: 'Estadísticas del chat',
			acciones: {
				ver: ver(NADIE, 'También algunos mensajes: los más repetidos, los más largos y los que más reacciones tienen'),
				abrir: otra('Ver las fotos y los stickers, y escuchar los audios', NADIE, 'Los más mandados. Sin esto están en la lista igual, con un código'),
				editar: editar(NADIE, 'Ponerle nombre a las fotos y los stickers'),
			},
		},
		sugerencias: { titulo: 'Sugerencias propias', acciones: { ver: ver(TODOS), crear: crear(TODOS) } },
		recibidas: { titulo: 'Sugerencias de todos', acciones: { ver: ver(ADMINS), editar: editar(ADMINS, 'Responder, aceptar y rechazar') } },
		usuarios: {
			titulo: 'Usuarios',
			acciones: {
				ver: ver(ADMINS, 'Con su teléfono'),
				editar: editar(ADMINS, 'El nombre y el topero'),
				estado: otra('Aprobar, activar y desactivar', ADMINS),
				banear: otra('Banear y desbanear', ADMINS),
				roles: otra('Cambiar los roles', NADIE),
			},
		},
		toperos: { titulo: 'Toperos', en: 'usuarios', acciones: { crear: crear(ADMINS) } },
		archivos: {
			titulo: 'Audios e imágenes',
			acciones: {
				ver: ver(ADMINS, 'También descargar'),
				crear: crear(ADMINS, 'Subir y hacer carpetas'),
				editar: editar(ADMINS, 'Renombrar y mover'),
				borrar: borrar(ADMINS),
				sincronizar: otra('Sincronizar con Drive', ADMINS),
			},
		},
		stickers: { titulo: 'Stickers', en: 'archivos', acciones: { ver: ver(ADMINS), borrar: borrar(ADMINS) } },
		chistes: { titulo: 'Chistes', en: 'archivos', acciones: { ver: ver(ADMINS), crear: crear(ADMINS), borrar: borrar(ADMINS) } },
		whatsapp: { titulo: 'WhatsApp', acciones: { ver: ver(ADMINS, 'El riesgo de baneo y los avisos') } },
		configuracion: { titulo: 'Configuración', acciones: { ver: ver(ADMINS), editar: editar(ADMINS) } },
		servidor: { titulo: 'Servidor', acciones: { ver: ver(NADIE, 'Memoria, disco y copias de la base'), copiar: otra('Hacer copias', NADIE, 'En el momento, y elegir si van también a Drive') } },
	},
	/** /help, /login y /register no están: los puede usar cualquiera. */
	chat: {
		top: { titulo: '/top', acciones: { usar: { titulo: 'Ver el ranking', para: TODOS } } },
		topdiario: {
			titulo: '/topdiario',
			acciones: {
				ver: { titulo: 'Ver los últimos tops', para: TODOS },
				cargar: { titulo: 'Cargar el top del día', para: ADMINS },
			},
		},
		resumen: { titulo: '/resumen', acciones: { usar: { titulo: 'Ver el resumen de un mes', detalle: 'El top, los finales y las estadísticas del chat', para: NADIE } } },
		final: { titulo: '/final', acciones: { usar: { titulo: 'Cargar finales', para: ADMINS } } },
		pregunta: { titulo: '/[una pregunta]', acciones: { usar: { titulo: 'Preguntarle a la IA', para: MIEMBROS } } },
		estadisticas: { titulo: '/[nombre de topero]', acciones: { usar: { titulo: 'Ver cuánto usa el bot', para: TODOS } } },
		audio: { titulo: '/audio', acciones: { usar: { titulo: 'Pedir audios', para: TODOS } } },
		imagen: { titulo: '/imagen', acciones: { usar: { titulo: 'Pedir imágenes', para: TODOS } } },
		sticker: { titulo: '/sticker', acciones: { usar: { titulo: 'Crear stickers', para: TODOS } } },
		chiste: { titulo: '/chiste', acciones: { usar: { titulo: 'Pedir chistes', para: TODOS } } },
		guardar: {
			titulo: '/guardar',
			acciones: {
				audio: { titulo: 'Audios', para: ADMINS },
				imagen: { titulo: 'Imágenes', para: ADMINS },
				chiste: { titulo: 'Chistes', para: ADMINS },
			},
		},
		editar: {
			titulo: '/editar',
			acciones: { audio: { titulo: 'Renombrar audios', para: ADMINS }, imagen: { titulo: 'Renombrar imágenes', para: ADMINS } },
		},
		crear: {
			titulo: '/crear',
			acciones: {
				audio: { titulo: 'Carpetas de audios', para: ADMINS },
				imagen: { titulo: 'Carpetas de imágenes', para: ADMINS },
				topero: { titulo: 'Toperos', para: ADMINS },
			},
		},
		juntada: {
			titulo: '/juntada, /voy, /novoy y /llegue',
			acciones: {
				ver: { titulo: 'Ver la próxima y quién fue a más', para: MIEMBROS },
				responder: { titulo: 'Decir si va, también reaccionando, y registrar que llegó', para: MIEMBROS },
				crear: { titulo: 'Organizar', para: MIEMBROS },
				administrar: { titulo: 'Confirmar y suspender las de otros', para: ADMINS },
			},
		},
		sugerir: { titulo: '/sugerir', acciones: { usar: { titulo: 'Mandar sugerencias', para: TODOS } } },
		sugerencias: { titulo: '/sugerencias', acciones: { usar: { titulo: 'Leer las abiertas', para: ADMINS } } },
		set: { titulo: '/set', acciones: { usar: { titulo: 'Vincular un número a un topero', para: ADMINS } } },
		ban: { titulo: '/ban', acciones: { usar: { titulo: 'Banear', para: ADMINS } } },
		unban: { titulo: '/unban', acciones: { usar: { titulo: 'Desbanear', para: ADMINS } } },
		admin: { titulo: '/admin', acciones: { usar: { titulo: 'Dar y quitar el rol de admin', para: NADIE } } },
		repo: { titulo: '/repo', acciones: { usar: { titulo: 'Ver el link al código', para: TODOS } } },
		ping: { titulo: '/ping', acciones: { usar: { titulo: 'Ver si el bot está andando', para: TODOS } } },
	},
} as const satisfies Record<string, Record<string, Recurso>>;

export type Ambito = keyof typeof CATALOGO;
type PermisoDe<A extends Ambito> = {
	[R in keyof (typeof CATALOGO)[A] & string]: (typeof CATALOGO)[A][R] extends { acciones: infer X } ? `${A}:${R}.${keyof X & string}` : never;
}[keyof (typeof CATALOGO)[A] & string];
export type PermisoWeb = PermisoDe<'web'>;
export type PermisoChat = PermisoDe<'chat'>;
export type Permiso = PermisoWeb | PermisoChat;

interface Declarado extends Accion {
	clave: Permiso;
	ambito: Ambito;
	recurso: string;
	accion: string;
	/** El título de la pantalla o del comando. */
	pantalla: string;
	/** El permiso de ver esa pantalla o la que la contiene, si hace falta. */
	requiere: Permiso | null;
}

export const PERMISOS: readonly Declarado[] = Object.entries(CATALOGO as Record<string, Record<string, Recurso>>).flatMap(
	([ambito, recursos]) =>
		Object.entries(recursos).flatMap(([recurso, { titulo, acciones, en }]) =>
			Object.entries(acciones).map(([accion, datos]) => {
				const seVeEn = accion !== 'ver' && 'ver' in acciones ? recurso : en;
				return {
					...datos,
					clave: `${ambito}:${recurso}.${accion}` as Permiso,
					ambito: ambito as Ambito,
					recurso,
					accion,
					pantalla: titulo,
					requiere: seVeEn ? (`${ambito}:${seVeEn}.ver` as Permiso) : null,
				};
			})
		)
);

/**
 * Anota en la base los permisos nuevos del código, con sus roles por defecto. A los que ya
 * estaban no los toca, así una actualización nunca pisa lo que eligió el owner.
 */
export function sincronizarPermisos(db: Db): void {
	const agregar = db.prepare('INSERT OR IGNORE INTO permisos (clave, ambito, recurso, accion) VALUES (?, ?, ?, ?)');
	const otorgar = db.prepare('INSERT INTO rol_permisos (rol_id, permiso) SELECT id, ? FROM roles WHERE clave = ?');
	for (const { clave, ambito, recurso, accion, para } of PERMISOS) {
		if (agregar.run(clave, ambito, recurso, accion).changes === 0) continue;
		for (const rol of para) otorgar.run(clave, rol);
	}
}

interface ConRoles {
	roles: Array<{ id: number; clave: RolBase | null }>;
	estado: string;
}

export const esOwner = (usuario: Pick<ConRoles, 'roles'>): boolean => usuario.roles.some((r) => r.clave === 'owner');

/** Se consulta en la base cada vez: un cambio vale enseguida en la web y en el bot. */
function algunoTiene(db: Db, roles: ConRoles['roles'], permiso: Permiso): boolean {
	if (esOwner({ roles })) return true;
	const consulta = db.prepare('SELECT 1 FROM rol_permisos WHERE rol_id = ? AND permiso = ?');
	return roles.some((rol) => consulta.get(rol.id, permiso) !== undefined);
}

export function puede(db: Db, usuario: ConRoles, permiso: Permiso): boolean {
	return usuario.estado === 'activo' && algunoTiene(db, usuario.roles, permiso);
}

/** Los usuarios activos que lo tienen. */
export const quienesPueden = (db: Db, permiso: Permiso): number[] =>
	db
		.prepare(
			`SELECT DISTINCT ur.usuario_id FROM usuario_roles ur JOIN usuarios u ON u.id = ur.usuario_id JOIN roles r ON r.id = ur.rol_id
			WHERE u.estado = 'activo' AND (r.clave = 'owner' OR EXISTS (SELECT 1 FROM rol_permisos p WHERE p.rol_id = r.id AND p.permiso = ?))`
		)
		.pluck()
		.all(permiso) as number[];

/** Al bot le puede escribir cualquiera: quien no tiene usuario, o espera aprobación, cuenta como invitado. */
export function puedeEnChat(db: Db, usuario: ConRoles | null, permiso: PermisoChat): boolean {
	if (usuario?.estado === 'activo') return algunoTiene(db, usuario.roles, permiso);
	const id = db.prepare("SELECT id FROM roles WHERE clave = 'invitado'").pluck().get() as number;
	return algunoTiene(db, [{ id, clave: 'invitado' }], permiso);
}

/** Todos los que tiene esa persona en la web, para que la página sepa qué mostrar. */
export function permisosWeb(db: Db, usuario: ConRoles): PermisoWeb[] {
	return PERMISOS.filter((p) => p.ambito === 'web' && puede(db, usuario, p.clave)).map((p) => p.clave as PermisoWeb);
}

/** Con varios, alcanza con uno. */
export function exigir(db: Db, usuario: ConRoles, ...permisos: Permiso[]): void {
	if (!permisos.some((p) => puede(db, usuario, p))) throw new ErrorDeNegocio('No tenés permiso para hacer eso.', 403);
}
