/**
 * Roles y permisos, definidos una sola vez para el bot y la web. Los endpoints y
 * comandos piden un permiso, nunca un rol: así cambiar qué puede hacer cada rol se
 * hace solo acá.
 */

export const PERMISOS = [
	'bot.usar',
	'top.ver', // tablas, gráficos, campeones y calendario
	'bot.administrar', // guardar y renombrar contenido, cargar tops y finales
	'asistencia.cargar',
	'encuestas.votar',
	'encuestas.definir', // resolver a mano una encuesta empatada
	'calendario.gestionar', // horarios, paros, feriados, mesas y suspensiones falsas
	'archivos.gestionar', // audios, imágenes y stickers desde la web
	'sugerencias.enviar',
	'sugerencias.gestionar', // verlas todas, responderlas, aceptarlas o rechazarlas
	'usuarios.ver',
	'usuarios.gestionar',
	'usuarios.roles',
	'config.ver',
	'config.editar',
] as const;

export type Permiso = (typeof PERMISOS)[number];

export const ROLES = ['owner', 'admin', 'miembro', 'invitado'] as const;
export type Rol = (typeof ROLES)[number];

const INVITADO: Permiso[] = ['bot.usar', 'top.ver', 'sugerencias.enviar'];
const MIEMBRO: Permiso[] = [...INVITADO, 'asistencia.cargar', 'encuestas.votar'];
const ADMIN: Permiso[] = PERMISOS.filter((p) => p !== 'usuarios.roles');

const PERMISOS_POR_ROL: Record<Rol, readonly Permiso[]> = {
	owner: PERMISOS,
	admin: ADMIN,
	miembro: MIEMBRO,
	invitado: INVITADO,
};

export function permisosDe(rol: Rol): readonly Permiso[] {
	return PERMISOS_POR_ROL[rol];
}

export function puede(usuario: { rol: Rol; estado: string }, permiso: Permiso): boolean {
	return usuario.estado === 'activo' && PERMISOS_POR_ROL[usuario.rol].includes(permiso);
}

/** Error que se le puede mostrar tal cual a la persona. */
export class ErrorDeNegocio extends Error {
	constructor(
		message: string,
		readonly status = 400
	) {
		super(message);
	}
}

export function exigir(usuario: { rol: Rol; estado: string }, permiso: Permiso): void {
	if (!puede(usuario, permiso)) throw new ErrorDeNegocio('No tenés permiso para hacer eso.', 403);
}
