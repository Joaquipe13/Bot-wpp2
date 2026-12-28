import {
	asignarTopero,
	buscarToperoPorNombre,
	buscarUsuario,
	crearTopero,
	crearUsuario,
	ErrorDeNegocio,
	Permiso,
	puede,
	Usuario,
} from "@top/core";
import DatabaseManager from "../db/database";
import { toTitleCase } from "../utils/toTitleCase";

export class Commands {
	private static instance: Commands;
	// Qué permiso pide cada comando. Los roles que lo tienen están en @top/core.
	private static readonly commands: Record<string, Permiso> = {
		help: "bot.usar",
		login: "bot.usar",
		register: "bot.usar",
		ping: "bot.usar",
		repo: "bot.usar",
		sugerir: "bot.usar",
		sugerencias: "sugerencias.gestionar",
		chiste: "bot.usar",
		topdiario: "bot.usar",
		audio: "bot.usar",
		guardar: "bot.administrar",
		imagen: "bot.usar",
		sticker: "bot.usar",
		editar: "bot.administrar",
		crear: "bot.administrar",
		final: "bot.administrar",
		top: "bot.usar",
		ban: "usuarios.gestionar",
		unban: "usuarios.gestionar",
		admin: "usuarios.roles",
		set: "usuarios.gestionar",
	};
	private static readonly aliases: Record<string, string> = {
		a: "audio",
		i: "imagen",
		s: "sticker",
		e: "editar",
		g: "guardar",
		h: "help",
		c: "crear",
	};
	// Se usa tanto para los errores de "uso incorrecto" como para /help [comando],
	// así el texto vive en un solo lugar y no se desincroniza entre los dos.
	private static readonly usage: Record<string, string> = {
		help: "/help [comando] — muestra cómo usar ese comando.\n/help audio [carpeta] — lista las carpetas o los audios disponibles.\n/help imagen [carpeta] — lo mismo con las imágenes.",
		login: "/login [código] — entra a la web con el código que te muestra, sin contraseña.",
		register: "/register — te manda el link para crear tu usuario en la web.\n/register [código] — confirma tu número con el código que muestra la web.",
		ping: "/ping — revisa si el bot está vivo.",
		repo: "/repo — muestra el link al repositorio del bot y cómo contribuir.",
		sugerir: "/sugerir [sugerencia] — mandá una idea o sugerencia. La respuesta se ve en la web, en Sugerencias.",
		sugerencias: "/sugerencias — (admin) lista las sugerencias abiertas, de WhatsApp y de la web. Se responden desde la web.",
		chiste: "/chiste — manda un chiste al azar.\n/guardar chiste [texto] — (admin) agrega un chiste nuevo.",
		topdiario: "/topdiario — muestra el historial completo de tops diarios cargados.",
		audio: "/audio [carpeta] [nombre] — manda un audio.\nSin nada: uno al azar. Con carpeta: al azar de esa carpeta. Con carpeta y nombre: ese audio puntual.\nUsá /help audio para ver las carpetas.",
		guardar:
			"/guardar [carpeta] [nombre] — (admin) respondiendo un audio, lo guarda.\n" +
			"/guardar [carpeta] [nombre] — (admin) respondiendo una imagen, la guarda (nombre opcional).\n" +
			"/guardar chiste [texto] — (admin) guarda un chiste nuevo.",
		imagen: "/imagen [carpeta] [nombre] — manda una imagen.\nSin nada: una al azar. Con carpeta: al azar de esa carpeta. Con carpeta y nombre: esa imagen puntual.\nUsá /help imagen para ver las carpetas.",
		sticker:
			"/s — respondiendo una foto o un video (o como texto al mandarlo), lo convierte en sticker.\n" +
			"Los videos se cortan a los 6 segundos y conservan el sonido.",
		editar:
			"/editar audio [carpeta] [nombre_viejo] [nombre_nuevo] — (admin) renombra un audio.\n" +
			"/editar imagen [carpeta] [nombre_viejo] [nombre_nuevo] — (admin) renombra una imagen.",
		crear:
			"/crear audio [nombre_carpeta] — (admin) crea una carpeta de audios.\n" +
			"/crear imagen [nombre_carpeta] — (admin) crea una carpeta de imágenes.\n" +
			"/crear topero [nombre] [@contacto opcional] — (admin) crea un topero, opcionalmente vinculado a un número.",
		final: "/final [nombre] materia:[texto] nota:[número] fecha:dd/mm/aaaa — (admin) carga un final rendido.",
		top: "/top [AAAA-C] — muestra el ranking del Top Antipala.\nSin nada: el período actual. Ejemplo: /top 2026-1",
		ban: "/ban @contacto — (admin) banea a un contacto; no puede usar el bot hasta que lo desbaneen.",
		unban: "/unban @contacto — (admin) desbanea a un contacto.",
		admin: "/admin @contacto — (owner) da rol de admin a un contacto.\n/admin remove @contacto — (owner) le quita el rol de admin.",
		set: "/set [nombre_topero] @contacto — (admin) vincula un número de teléfono a un topero que ya existe.",
	};
	// Dueños fijos del bot, definidos en código para que siempre haya alguien capaz
	// de otorgar el primer admin aunque la base esté vacía.
	private static readonly owners: Record<string, string> = {
		"222359231398085": "Joaquin",
	};
	private constructor() {}

	public static getInstance(): Commands {
		if (!Commands.instance) {
			Commands.instance = new Commands();
		}
		return Commands.instance;
	}

	public static resolveAlias(cmd: string): string {
		return Commands.aliases[cmd] || cmd;
	}

	private static db() {
		return DatabaseManager.getInstance().getDB();
	}

	public static usuario(jid: string): Usuario | null {
		return buscarUsuario(Commands.db(), { jid });
	}

	/** El usuario que ejecuta un comando que exige estar registrado. */
	public static actor(jid: string): Usuario {
		const usuario = Commands.usuario(jid);
		if (!usuario) throw new ErrorDeNegocio("No tenés permiso para hacer eso.", 403);
		return usuario;
	}

	// Para comandos sobre un contacto que quizás nunca usó el bot. Solo queda
	// registrado (activo) si `activo`; si no, pendiente de aprobación.
	public static usuarioOCrear(jid: string, activo = false): Usuario {
		return (
			Commands.usuario(jid) ??
			crearUsuario(Commands.db(), {
				jid,
				nombre: jid,
				rol: activo ? "miembro" : "invitado",
				estado: activo ? "activo" : "pendiente",
			})
		);
	}

	public static nombreDe(usuario: Usuario): string {
		return toTitleCase(usuario.topero?.nombre ?? usuario.nombre);
	}

	// Se corre al iniciar el bot: cada owner tiene que existir con su rol y su topero.
	public static ensureOwners(): void {
		const db = Commands.db();
		for (const [jid, nombre] of Object.entries(Commands.owners)) {
			const usuario = Commands.usuario(jid) ?? crearUsuario(db, { jid, nombre, rol: "owner", estado: "activo" });
			db.prepare("UPDATE usuarios SET rol = 'owner', estado = 'activo', baneado_hasta = NULL WHERE id = ?").run(usuario.id);
			if (usuario.topero) continue;
			const topero = buscarToperoPorNombre(db, nombre) ?? crearTopero(db, nombre);
			if (topero.usuarioId === null) asignarTopero(db, usuario.id, topero.id);
		}
	}

	public static getUsage(cmd: string): string {
		return Commands.usage[cmd] || `No hay ayuda específica para '/${cmd}'.`;
	}

	public static isRegistered(cmd: string): boolean {
		return cmd in Commands.commands;
	}

	public static exists(cmd: string): boolean {
		if (Commands.isRegistered(cmd)) return true;
		throw new Error(`El comando '/${cmd}' no existe.\n\nUse '/help' para ver la lista de comandos disponibles.`);
	}

	// Quien no está registrado (o espera aprobación) solo tiene lo básico; si ni
	// siquiera eso, events.ts no le responde.
	private static tienePermiso(userId: string, permiso: Permiso): boolean {
		const usuario = Commands.usuario(userId);
		return permiso === "bot.usar" || (usuario !== null && puede(usuario, permiso));
	}

	public static exigirPermiso(userId: string, cmd: string): void {
		if (!Commands.tienePermiso(userId, Commands.commands[cmd])) {
			throw new Error(`No tienes permisos para ejecutar el comando ${cmd}.\n\nUse '/help' para ver la lista de comandos disponibles.`);
		}
	}

	public static exigirCargarTop(userId: string): void {
		if (!Commands.tienePermiso(userId, "bot.administrar")) {
			throw new Error("No tenés permisos para cargar el top del día.");
		}
	}

	public help(userId: string): string {
		return (
			"Comandos disponibles:\n\n" +
			Object.entries(Commands.commands)
				.filter(([, permiso]) => Commands.tienePermiso(userId, permiso))
				.map(([cmd]) => `/${cmd}`)
				.join(", ")
		);
	}

	public getAll(): string[] {
		return Object.keys(Commands.commands);
	}
}
