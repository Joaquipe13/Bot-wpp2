import {
	asignarTopero,
	buscarToperoPorNombre,
	buscarUsuario,
	crearTopero,
	crearUsuario,
	ErrorDeNegocio,
	PermisoChat,
	ponerRoles,
	puedeEnChat,
	rolBase,
	Usuario,
} from "@top/core";
import DatabaseManager from "../db/database";
import { toTitleCase } from "../utils/toTitleCase";

export class Commands {
	private static instance: Commands;
	// Qué permisos usa cada comando; alcanza con tener uno para poder llamarlo. Los que hacen
	// varias cosas (/guardar, /editar, /crear) controlan el de cada una en handleCommand. Vacío:
	// lo puede usar cualquiera. Qué rol tiene cada permiso se elige en la web.
	private static readonly commands: Record<string, PermisoChat[]> = {
		help: [],
		login: [],
		register: [],
		ping: ["chat:ping.usar"],
		repo: ["chat:repo.usar"],
		sugerir: ["chat:sugerir.usar"],
		sugerencias: ["chat:sugerencias.usar"],
		chiste: ["chat:chiste.usar"],
		topdiario: ["chat:topdiario.ver"],
		audio: ["chat:audio.usar"],
		guardar: ["chat:guardar.audio", "chat:guardar.imagen", "chat:guardar.chiste"],
		imagen: ["chat:imagen.usar"],
		sticker: ["chat:sticker.usar"],
		editar: ["chat:editar.audio", "chat:editar.imagen"],
		crear: ["chat:crear.audio", "chat:crear.imagen", "chat:crear.topero"],
		final: ["chat:final.usar"],
		top: ["chat:top.usar"],
		ban: ["chat:ban.usar"],
		unban: ["chat:unban.usar"],
		admin: ["chat:admin.usar"],
		set: ["chat:set.usar"],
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
		sugerencias: "/sugerencias — lista las sugerencias abiertas, de WhatsApp y de la web. Se responden desde la web.",
		chiste: "/chiste — manda un chiste al azar.\n/guardar chiste [texto] — agrega un chiste nuevo.",
		topdiario: "/topdiario — muestra los últimos 10 tops diarios.",
		audio: "/audio [carpeta] [nombre] — manda un audio.\nSin nada: uno al azar. Con carpeta: al azar de esa carpeta. Con carpeta y nombre: ese audio puntual.\nUsá /help audio para ver las carpetas.",
		guardar:
			"/guardar [carpeta] [nombre] — respondiendo un audio, lo guarda.\n" +
			"/guardar [carpeta] [nombre] — respondiendo una imagen, la guarda (nombre opcional).\n" +
			"/guardar chiste [texto] — guarda un chiste nuevo.",
		imagen: "/imagen [carpeta] [nombre] — manda una imagen.\nSin nada: una al azar. Con carpeta: al azar de esa carpeta. Con carpeta y nombre: esa imagen puntual.\nUsá /help imagen para ver las carpetas.",
		sticker:
			"/s — respondiendo una foto o un video (o como texto al mandarlo), lo convierte en sticker.\n" +
			"Los videos se cortan a los 6 segundos y conservan el sonido.",
		editar:
			"/editar audio [carpeta] [nombre_viejo] [nombre_nuevo] — renombra un audio.\n" +
			"/editar imagen [carpeta] [nombre_viejo] [nombre_nuevo] — renombra una imagen.",
		crear:
			"/crear audio [nombre_carpeta] — crea una carpeta de audios.\n" +
			"/crear imagen [nombre_carpeta] — crea una carpeta de imágenes.\n" +
			"/crear topero [nombre] [@contacto opcional] — crea un topero, opcionalmente vinculado a un número.",
		final: "/final [nombre] materia:[texto] nota:[número] fecha:dd/mm/aaaa — carga un final rendido.",
		top: "/top [AAAA-C] — muestra el ranking del Top Antipala.\nSin nada: el período actual. Ejemplo: /top 2026-1",
		ban: "/ban @contacto — banea a un contacto; no puede usar el bot hasta que lo desbaneen.",
		unban: "/unban @contacto — desbanea a un contacto.",
		admin: "/admin @contacto — le suma el rol de admin a un contacto.\n/admin remove @contacto — le quita el rol de admin.",
		set: "/set [nombre_topero] @contacto — vincula un número de teléfono a un topero que ya existe.",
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
		return Object.entries(Commands.aliases).find(([corto]) => corto === cmd)?.[1] ?? cmd;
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
			ponerRoles(db, usuario.id, [rolBase(db, "owner").id]);
			db.prepare("UPDATE usuarios SET estado = 'activo', baneado_hasta = NULL WHERE id = ?").run(usuario.id);
			if (usuario.topero) continue;
			const topero = buscarToperoPorNombre(db, nombre) ?? crearTopero(db, nombre);
			if (topero.usuarioId === null) asignarTopero(db, usuario.id, topero.id);
		}
	}

	public static getUsage(cmd: string): string {
		return Commands.usage[cmd] || `No hay ayuda específica para '/${cmd}'.`;
	}

	public static isRegistered(cmd: string): boolean {
		return Object.keys(Commands.commands).includes(cmd);
	}

	public static exists(cmd: string): boolean {
		if (Commands.isRegistered(cmd)) return true;
		throw new Error(`El comando '/${cmd}' no existe.\n\nUse '/help' para ver la lista de comandos disponibles.`);
	}

	public static tienePermiso(userId: string, permiso: PermisoChat): boolean {
		return puedeEnChat(Commands.db(), Commands.usuario(userId), permiso);
	}

	/** Para lo que no es un comando entero: una parte de /guardar, cargar el top del día… */
	public static exigir(userId: string, permiso: PermisoChat): void {
		if (!Commands.tienePermiso(userId, permiso)) throw new Error("❌ No tenés permiso para hacer eso.");
	}

	private static puedeUsar(userId: string, cmd: string): boolean {
		const permisos = Commands.commands[cmd];
		return permisos.length === 0 || permisos.some((permiso) => Commands.tienePermiso(userId, permiso));
	}

	public static exigirComando(userId: string, cmd: string): void {
		if (!Commands.puedeUsar(userId, cmd)) {
			throw new Error(`No tenés permiso para usar /${cmd}.\n\nUsá /help para ver los comandos que tenés disponibles.`);
		}
	}

	public help(userId: string): string {
		return (
			"Comandos disponibles:\n\n" +
			Object.keys(Commands.commands)
				.filter((cmd) => Commands.puedeUsar(userId, cmd))
				.map((cmd) => `/${cmd}`)
				.join(", ")
		);
	}

	public getAll(): string[] {
		return Object.keys(Commands.commands);
	}
}
