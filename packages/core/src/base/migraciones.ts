import { tipoDeImagen } from '../archivos/biblioteca';
import { CLASES_TERMINO, desarmar, huellaDeFrase } from '../chat/texto';
import { cargarPlan } from '../facultad/planDeEstudios';
import type { Db } from './db';

/**
 * Cada migración corre una sola vez y en orden (PRAGMA user_version). Nunca se edita
 * una que ya se desplegó: se agrega otra al final.
 */
export const MIGRACIONES: Array<string | ((db: Db) => void)> = [
	// 1: esquema original del bot. Las bases que ya existían pasan por acá sin cambios.
	`
	CREATE TABLE IF NOT EXISTS top_diarios (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		date_top TEXT NOT NULL UNIQUE
	);
	CREATE UNIQUE INDEX IF NOT EXISTS idx_top_diarios_date_top ON top_diarios(date_top);
	CREATE TABLE IF NOT EXISTS toperos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL UNIQUE,
		jid TEXT UNIQUE,
		role TEXT NOT NULL DEFAULT 'common',
		banned INTEGER NOT NULL DEFAULT 0
	);
	CREATE TABLE IF NOT EXISTS top_diario_toperos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		top_diario_id INTEGER NOT NULL REFERENCES top_diarios(id),
		topero_id INTEGER NOT NULL REFERENCES toperos(id),
		posicion INTEGER NOT NULL,
		points INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS finales (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		topero_id INTEGER NOT NULL REFERENCES toperos(id),
		date_top TEXT NOT NULL,
		nota INTEGER NOT NULL,
		materia TEXT NOT NULL,
		points INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS faltas (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		absence_date TEXT NOT NULL,
		absences_hours INTEGER NOT NULL,
		absences_classes INTEGER NOT NULL,
		topero_id INTEGER NOT NULL REFERENCES toperos(id)
	);
	CREATE TABLE IF NOT EXISTS auth_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
	CREATE TABLE IF NOT EXISTS sugerencias (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		user_id TEXT NOT NULL,
		texto TEXT NOT NULL,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE TABLE IF NOT EXISTS comando_usos (
		jid TEXT NOT NULL,
		group_jid TEXT NOT NULL,
		command TEXT NOT NULL,
		count INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (jid, group_jid, command)
	);
	DROP TABLE IF EXISTS reconexion;
	DROP TABLE IF EXISTS reconexiones;
	`,
	// 2: las primeras bases tenían toperos solo con id y nombre.
	(db) => {
		const columnas = db.prepare("SELECT name FROM pragma_table_info('toperos')").pluck().all();
		const faltantes = { jid: 'TEXT', role: "TEXT NOT NULL DEFAULT 'common'", banned: 'INTEGER NOT NULL DEFAULT 0' };
		for (const [nombre, tipo] of Object.entries(faltantes)) {
			if (!columnas.includes(nombre)) db.exec(`ALTER TABLE toperos ADD COLUMN ${nombre} ${tipo}`);
		}
	},
	// 3: usuarios separados de toperos. Un usuario es quien entra a la web o usa el bot;
	// un topero es quien compite, y puede estar asignado a un usuario. Las columnas jid,
	// role y banned de toperos quedan sin uso desde acá.
	`
	CREATE TABLE usuarios (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		nombre TEXT NOT NULL,
		jid TEXT UNIQUE,
		telefono TEXT UNIQUE,
		rol TEXT NOT NULL DEFAULT 'miembro' CHECK (rol IN ('owner', 'admin', 'miembro', 'invitado')),
		estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'activo', 'inactivo')),
		-- NULL: no está baneado. 'siempre' o fecha ISO hasta la que dura.
		baneado_hasta TEXT,
		creado_en TEXT NOT NULL DEFAULT (datetime('now'))
	);
	ALTER TABLE toperos ADD COLUMN usuario_id INTEGER REFERENCES usuarios(id);
	CREATE UNIQUE INDEX idx_toperos_usuario ON toperos(usuario_id);
	INSERT INTO usuarios (nombre, jid, rol, estado, baneado_hasta)
		SELECT name, jid, CASE role WHEN 'admin' THEN 'admin' ELSE 'miembro' END, 'activo',
			CASE banned WHEN 1 THEN 'siempre' END
		FROM toperos WHERE jid IS NOT NULL;
	UPDATE toperos SET usuario_id = (SELECT u.id FROM usuarios u WHERE u.jid = toperos.jid)
		WHERE jid IS NOT NULL;
	-- /ban y /admin creaban un topero con el jid como nombre solo para guardar el rol, y
	-- aparecía en el ranking. Se quitan los que nunca compitieron.
	DELETE FROM toperos WHERE name = jid
		AND id NOT IN (SELECT topero_id FROM top_diario_toperos)
		AND id NOT IN (SELECT topero_id FROM finales)
		AND id NOT IN (SELECT topero_id FROM faltas);

	CREATE TABLE sesiones (
		token_hash TEXT PRIMARY KEY,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
		expira INTEGER NOT NULL
	);
	CREATE TABLE codigos_login (
		secreto_hash TEXT PRIMARY KEY,
		codigo TEXT NOT NULL UNIQUE,
		usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
		expira INTEGER NOT NULL
	);
	CREATE TABLE configuracion (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
	CREATE TABLE auditoria (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		usuario_id INTEGER REFERENCES usuarios(id),
		accion TEXT NOT NULL,
		detalle TEXT NOT NULL,
		fecha TEXT NOT NULL DEFAULT (datetime('now'))
	);
	`,
	// 4: horarios semanales y calendario anual. Las fechas son AAAA-MM-DD.
	`
	CREATE TABLE materias (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL UNIQUE);
	-- Una versión por cada día en que se cambió; vale desde esa fecha hasta la siguiente.
	CREATE TABLE horarios (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		topero_id INTEGER NOT NULL REFERENCES toperos(id),
		desde TEXT NOT NULL,
		UNIQUE (topero_id, desde)
	);
	CREATE TABLE clases (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		horario_id INTEGER NOT NULL REFERENCES horarios(id) ON DELETE CASCADE,
		materia_id INTEGER NOT NULL REFERENCES materias(id),
		dia INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 6),
		inicio TEXT NOT NULL,
		modulos INTEGER NOT NULL CHECK (modulos > 0)
	);
	CREATE INDEX idx_clases_horario ON clases(horario_id);
	CREATE TABLE materias_dejadas (
		topero_id INTEGER NOT NULL REFERENCES toperos(id),
		materia_id INTEGER NOT NULL REFERENCES materias(id),
		fecha TEXT NOT NULL,
		PRIMARY KEY (topero_id, materia_id, fecha)
	);
	CREATE TABLE calendario (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		tipo TEXT NOT NULL,
		desde TEXT NOT NULL,
		hasta TEXT NOT NULL CHECK (hasta >= desde),
		descripcion TEXT NOT NULL
	);
	`,
	// 5: contraseña, y quién confirmó cada código (puede no tener usuario todavía).
	`
	ALTER TABLE usuarios ADD COLUMN clave_hash TEXT;
	ALTER TABLE codigos_login ADD COLUMN jid TEXT;
	ALTER TABLE codigos_login ADD COLUMN telefono TEXT;
	ALTER TABLE codigos_login ADD COLUMN nombre TEXT;
	`,
	// 6: rutas del espejo local que vinieron de Drive (antes, drive-manifest.json).
	`
	CREATE TABLE archivos_drive (ruta TEXT PRIMARY KEY);
	`,
	// 7: respuesta a las sugerencias (user_id es el jid de quien la mandó), y hasta cuándo una
	// sesión que entró por WhatsApp puede cambiar la contraseña sin poner la actual.
	`
	ALTER TABLE sugerencias ADD COLUMN anonima INTEGER NOT NULL DEFAULT 0;
	ALTER TABLE sugerencias ADD COLUMN estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptada', 'rechazada'));
	ALTER TABLE sugerencias ADD COLUMN respuesta TEXT;
	ALTER TABLE sugerencias ADD COLUMN respondida_por INTEGER REFERENCES usuarios(id);
	ALTER TABLE sugerencias ADD COLUMN respondida_en TEXT;
	ALTER TABLE sesiones ADD COLUMN sin_clave_hasta INTEGER NOT NULL DEFAULT 0;
	`,
	// 8: de quien manda una sugerencia por WhatsApp sin tener usuario, para saber quién es.
	`
	ALTER TABLE sugerencias ADD COLUMN telefono TEXT;
	`,
	// 9: historial de los Excel. Hay finales sin nota, materia o día exacto, días con una
	// aclaración, y títulos de torneos de los que no quedaron los tops.
	`
	CREATE TABLE finales_nueva (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		topero_id INTEGER NOT NULL REFERENCES toperos(id),
		date_top TEXT NOT NULL,
		nota INTEGER,
		materia TEXT,
		points INTEGER NOT NULL,
		fecha_estimada INTEGER NOT NULL DEFAULT 0
	);
	INSERT INTO finales_nueva (id, topero_id, date_top, nota, materia, points)
		SELECT id, topero_id, date_top, nota, materia, points FROM finales;
	DROP TABLE finales;
	ALTER TABLE finales_nueva RENAME TO finales;
	ALTER TABLE top_diarios ADD COLUMN nota TEXT;
	CREATE TABLE titulos_viejos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		anio INTEGER NOT NULL,
		torneo TEXT NOT NULL,
		topero_id INTEGER NOT NULL REFERENCES toperos(id)
	);
	`,
	// 10: roles y permisos en la base. `clave` identifica a los roles que usa el código, así se
	// pueden renombrar. La tabla permisos la completa sincronizarPermisos().
	`
	CREATE TABLE roles (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		clave TEXT UNIQUE,
		nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
		orden INTEGER NOT NULL
	);
	INSERT INTO roles (clave, nombre, orden)
		VALUES ('owner', 'Owner', 0), ('admin', 'Admin', 1), ('miembro', 'Miembro', 2), ('invitado', 'Invitado', 3);
	CREATE TABLE permisos (
		clave TEXT PRIMARY KEY,
		ambito TEXT NOT NULL CHECK (ambito IN ('web', 'chat')),
		recurso TEXT NOT NULL,
		accion TEXT NOT NULL,
		UNIQUE (ambito, recurso, accion)
	);
	CREATE TABLE rol_permisos (
		rol_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
		permiso TEXT NOT NULL REFERENCES permisos(clave) ON DELETE CASCADE,
		PRIMARY KEY (rol_id, permiso)
	) WITHOUT ROWID;
	ALTER TABLE usuarios ADD COLUMN rol_id INTEGER REFERENCES roles(id);
	UPDATE usuarios SET rol_id = (SELECT r.id FROM roles r WHERE r.clave = usuarios.rol);
	ALTER TABLE usuarios DROP COLUMN rol;
	CREATE INDEX idx_usuarios_rol ON usuarios(rol_id);
	`,
	// 11: materias del plan de estudios, con su año. Cada clase dice si es de un cuatrimestre o
	// anual, y los finales apuntan a la materia en vez de tener el nombre escrito.
	(db) => {
		db.exec(`
			ALTER TABLE materias ADD COLUMN anio INTEGER;
			ALTER TABLE materias ADD COLUMN tipo TEXT NOT NULL DEFAULT 'obligatoria' CHECK (tipo IN ('obligatoria', 'electiva', 'analista'));
			ALTER TABLE clases ADD COLUMN periodo TEXT NOT NULL DEFAULT 'anual' CHECK (periodo IN ('1C', '2C', 'anual'));
			ALTER TABLE finales ADD COLUMN materia_id INTEGER REFERENCES materias(id);
		`);
		cargarPlan(db);
		db.exec('ALTER TABLE finales DROP COLUMN materia');
	},
	// 12: una persona puede tener varios roles.
	`
	CREATE TABLE usuario_roles (
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
		rol_id INTEGER NOT NULL REFERENCES roles(id),
		PRIMARY KEY (usuario_id, rol_id)
	) WITHOUT ROWID;
	CREATE INDEX idx_usuario_roles_rol ON usuario_roles(rol_id);
	INSERT INTO usuario_roles (usuario_id, rol_id) SELECT id, rol_id FROM usuarios;
	DROP INDEX idx_usuarios_rol;
	ALTER TABLE usuarios DROP COLUMN rol_id;
	`,
	// 13: limpieza. Lo que quedó sin uso, un top que no puede repetir persona ni puesto, y los
	// chistes, que estaban en un archivo que solo veía el bot.
	(db) => {
		db.exec(`
			CREATE TABLE toperos_nueva (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				name TEXT NOT NULL UNIQUE COLLATE NOCASE,
				usuario_id INTEGER UNIQUE REFERENCES usuarios(id)
			);
			INSERT INTO toperos_nueva (id, name, usuario_id) SELECT id, name, usuario_id FROM toperos;
			DROP TABLE toperos;
			ALTER TABLE toperos_nueva RENAME TO toperos;

			CREATE TABLE top_diario_toperos_nueva (
				top_diario_id INTEGER NOT NULL REFERENCES top_diarios(id) ON DELETE CASCADE,
				topero_id INTEGER NOT NULL REFERENCES toperos(id),
				posicion INTEGER NOT NULL,
				points INTEGER NOT NULL,
				PRIMARY KEY (top_diario_id, posicion),
				UNIQUE (top_diario_id, topero_id)
			) WITHOUT ROWID;
			INSERT INTO top_diario_toperos_nueva SELECT top_diario_id, topero_id, posicion, points FROM top_diario_toperos;
			DROP TABLE top_diario_toperos;
			ALTER TABLE top_diario_toperos_nueva RENAME TO top_diario_toperos;
			-- date_top ya es UNIQUE, que es otro índice igual.
			DROP INDEX IF EXISTS idx_top_diarios_date_top;

			CREATE TABLE chistes (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				texto TEXT NOT NULL UNIQUE,
				creado_por INTEGER REFERENCES usuarios(id),
				creado_en TEXT NOT NULL DEFAULT (datetime('now'))
			);
		`);
		// La reemplazan los horarios. Si alguien llegó a cargar algo, se queda.
		if (!db.prepare('SELECT 1 FROM faltas LIMIT 1').get()) db.exec('DROP TABLE faltas');
	},
	// 14: qué hace el bot en WhatsApp, para medir el riesgo de baneo. La web no le habla al bot:
	// deja el aviso en `avisos` y él lo manda cuando corresponde. Los momentos son milisegundos.
	`
	CREATE TABLE whatsapp_registro (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		momento INTEGER NOT NULL,
		tipo TEXT NOT NULL,
		chat TEXT,
		detalle TEXT
	);
	CREATE INDEX idx_whatsapp_registro ON whatsapp_registro(tipo, momento);
	CREATE TABLE whatsapp_estado (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
	CREATE TABLE whatsapp_riesgo (fecha TEXT PRIMARY KEY, indice INTEGER NOT NULL);
	CREATE TABLE grupos (jid TEXT PRIMARY KEY, nombre TEXT NOT NULL, personas INTEGER NOT NULL);
	`,
	// 15: juntadas. Con para_todos no hace falta invitar: la fila de juntada_invitados aparece
	// cuando la persona contesta o llega.
	`
	CREATE TABLE juntadas (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		titulo TEXT NOT NULL,
		fecha TEXT NOT NULL,
		hora TEXT NOT NULL,
		lugar TEXT NOT NULL,
		detalle TEXT NOT NULL,
		para_todos INTEGER NOT NULL,
		estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'confirmada', 'suspendida')),
		motivo TEXT,
		-- Con esto se arman el QR y la frase de la puerta.
		secreto TEXT NOT NULL,
		creada_por INTEGER NOT NULL REFERENCES usuarios(id)
	);
	CREATE INDEX idx_juntadas_fecha ON juntadas(fecha);
	CREATE TABLE juntada_organizadores (
		juntada_id INTEGER NOT NULL REFERENCES juntadas(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		PRIMARY KEY (juntada_id, usuario_id)
	) WITHOUT ROWID;
	CREATE TABLE juntada_invitados (
		juntada_id INTEGER NOT NULL REFERENCES juntadas(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		-- NULL: no contestó.
		respuesta TEXT CHECK (respuesta IN ('va', 'no')),
		llego_en INTEGER,
		metodo TEXT CHECK (metodo IN ('qr', 'frase', 'organizador')),
		PRIMARY KEY (juntada_id, usuario_id)
	) WITHOUT ROWID;
	CREATE TABLE avisos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		juntada_id INTEGER NOT NULL REFERENCES juntadas(id) ON DELETE CASCADE,
		tipo TEXT NOT NULL CHECK (tipo IN ('invitacion', 'recordatorio', 'cambio', 'suspension')),
		grupo TEXT NOT NULL,
		estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'enviado', 'cancelado', 'vencido', 'fallado')),
		creado_por INTEGER NOT NULL REFERENCES usuarios(id),
		creado_en INTEGER NOT NULL,
		enviado_en INTEGER,
		-- El de WhatsApp, para reconocer las reacciones.
		mensaje_id TEXT UNIQUE
	);
	`,
	// 16: los permisos de la web, separados en ver, crear, editar y borrar. Cada rol sigue pudiendo
	// lo mismo que antes. En una base nueva todavía no hay ninguno y no hace nada.
	(db) => {
		const PARTIDOS: Record<string, string[]> = {
			'top.ver': ['top.ver', 'finales.ver'],
			'top.cargar': ['top.crear', 'top.editar', 'top.borrar'],
			'top.finales': ['finales.crear', 'finales.editar', 'finales.borrar'],
			// Lo nuevo, los finales propios, es para quien compite: el que carga su horario.
			'horario.editar': ['horario.crear', 'horario.editar', 'horario.borrar', 'misfinales.ver', 'misfinales.crear', 'misfinales.editar', 'misfinales.borrar'],
			'horario.otros': ['horarios.ver'],
			'juntadas.crear': ['juntadas.crear', 'juntadas.editar', 'juntadas.borrar'],
			'juntadas.administrar': ['juntadasajenas.ver', 'juntadasajenas.editar', 'juntadasajenas.borrar'],
			'sugerencias.enviar': ['sugerencias.ver', 'sugerencias.crear'],
			'recibidas.responder': ['recibidas.editar'],
			'usuarios.toperos': ['toperos.crear'],
			'archivos.ver': ['archivos.ver', 'stickers.ver'],
			'archivos.subir': ['archivos.crear'],
			'archivos.borrar': ['archivos.borrar', 'stickers.borrar'],
			'archivos.chistes': ['chistes.ver', 'chistes.crear', 'chistes.borrar'],
		};
		const existe = db.prepare('SELECT 1 FROM permisos WHERE clave = ?');
		const declarar = db.prepare("INSERT OR IGNORE INTO permisos (clave, ambito, recurso, accion) VALUES (?, 'web', ?, ?)");
		const pasar = db.prepare('INSERT OR IGNORE INTO rol_permisos (rol_id, permiso) SELECT rol_id, ? FROM rol_permisos WHERE permiso = ?');
		for (const [viejo, nuevos] of Object.entries(PARTIDOS)) {
			if (!existe.get(`web:${viejo}`)) continue;
			for (const nuevo of nuevos) {
				const [recurso, accion] = nuevo.split('.');
				declarar.run(`web:${nuevo}`, recurso, accion);
				pasar.run(`web:${nuevo}`, `web:${viejo}`);
			}
			if (nuevos.includes(viejo)) continue;
			db.prepare('DELETE FROM rol_permisos WHERE permiso = ?').run(`web:${viejo}`);
			db.prepare('DELETE FROM permisos WHERE clave = ?').run(`web:${viejo}`);
		}
		// Los finales están adentro del top: sin verlo, no sirven.
		db.exec(`DELETE FROM rol_permisos WHERE permiso LIKE 'web:misfinales.%'
			AND rol_id NOT IN (SELECT rol_id FROM rol_permisos WHERE permiso = 'web:top.ver')`);
	},
	// 17: la captura del Sysacad de cada final. La imagen va última: así se puede leer el resto de
	// la fila sin recorrerla.
	`
	CREATE TABLE final_capturas (
		final_id INTEGER PRIMARY KEY REFERENCES finales(id) ON DELETE CASCADE,
		subida_por INTEGER NOT NULL REFERENCES usuarios(id),
		subida_en TEXT NOT NULL DEFAULT (datetime('now')),
		imagen BLOB NOT NULL
	);
	`,
	// 18: las IA que usa el bot, con sus claves, y cuánto se usó cada una. `momento` en milisegundos.
	`
	CREATE TABLE ia_modelos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		proveedor TEXT NOT NULL CHECK (proveedor IN ('groq', 'gemini', 'claude', 'grok')),
		modelo TEXT NOT NULL,
		clave TEXT NOT NULL,
		orden INTEGER NOT NULL,
		UNIQUE (proveedor, modelo)
	);
	CREATE TABLE ia_usos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		momento INTEGER NOT NULL,
		modelo_id INTEGER NOT NULL REFERENCES ia_modelos(id) ON DELETE CASCADE,
		quien TEXT,
		-- NULL: contestó bien.
		error TEXT
	);
	CREATE INDEX idx_ia_usos_modelo ON ia_usos(modelo_id, momento);
	CREATE INDEX idx_ia_usos_quien ON ia_usos(quien, momento);
	`,
	// 19: varias claves para el mismo modelo.
	`
	CREATE TABLE ia_modelos_nueva (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		proveedor TEXT NOT NULL CHECK (proveedor IN ('groq', 'gemini', 'claude', 'grok')),
		modelo TEXT NOT NULL,
		clave TEXT NOT NULL,
		orden INTEGER NOT NULL,
		UNIQUE (proveedor, modelo, clave)
	);
	INSERT INTO ia_modelos_nueva (id, proveedor, modelo, clave, orden) SELECT id, proveedor, modelo, clave, orden FROM ia_modelos;
	DROP TABLE ia_modelos;
	ALTER TABLE ia_modelos_nueva RENAME TO ia_modelos;
	`,
	// 20: a qué clases fue cada uno, y las pruebas de las que se suspendieron.
	`
	CREATE TABLE asistencias (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		topero_id INTEGER NOT NULL REFERENCES toperos(id),
		fecha TEXT NOT NULL,
		-- Con la fecha dice qué clase es. No apunta a clases(id): cada cambio de horario las crea de nuevo.
		inicio TEXT NOT NULL,
		materia_id INTEGER NOT NULL REFERENCES materias(id),
		estado TEXT NOT NULL CHECK (estado IN ('asistida', 'faltada', 'suspendida')),
		cargada_por INTEGER NOT NULL REFERENCES usuarios(id),
		cargada_en TEXT NOT NULL DEFAULT (datetime('now')),
		UNIQUE (topero_id, fecha, inicio)
	);
	CREATE TABLE asistencia_pruebas (
		asistencia_id INTEGER PRIMARY KEY REFERENCES asistencias(id) ON DELETE CASCADE,
		imagen BLOB NOT NULL
	);
	`,
	// 21: lo que sube la gente va a Drive. Mientras el bot no lo haya pasado, queda acá en `contenido`.
	(db) => {
		db.exec(`
			CREATE TABLE adjuntos (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				carpeta TEXT NOT NULL CHECK (carpeta IN ('finales', 'clases', 'pokemon')),
				nombre TEXT NOT NULL,
				mimetype TEXT NOT NULL,
				subido_por INTEGER NOT NULL REFERENCES usuarios(id),
				subido_en TEXT NOT NULL DEFAULT (datetime('now')),
				-- El archivo en Drive. NULL: todavía no se subió.
				drive_id TEXT,
				contenido BLOB,
				CHECK (drive_id IS NOT NULL OR contenido IS NOT NULL)
			);
			CREATE TABLE final_capturas_nueva (
				final_id INTEGER PRIMARY KEY REFERENCES finales(id) ON DELETE CASCADE,
				adjunto_id INTEGER NOT NULL UNIQUE REFERENCES adjuntos(id)
			);
			CREATE TABLE asistencia_pruebas_nueva (
				asistencia_id INTEGER PRIMARY KEY REFERENCES asistencias(id) ON DELETE CASCADE,
				adjunto_id INTEGER NOT NULL UNIQUE REFERENCES adjuntos(id)
			);
		`);
		const VIEJAS = {
			final_capturas: {
				carpeta: 'finales',
				columna: 'final_id',
				sql: `SELECT c.final_id AS id, c.subida_por AS quien, c.subida_en AS momento, c.imagen, f.date_top || ' ' || t.name || ' - ' || COALESCE(m.nombre, 'final') AS nombre
					FROM final_capturas c JOIN finales f ON f.id = c.final_id JOIN toperos t ON t.id = f.topero_id LEFT JOIN materias m ON m.id = f.materia_id`,
			},
			asistencia_pruebas: {
				carpeta: 'clases',
				columna: 'asistencia_id',
				sql: `SELECT p.asistencia_id AS id, a.cargada_por AS quien, a.cargada_en AS momento, p.imagen, a.fecha || ' ' || t.name || ' - ' || m.nombre AS nombre
					FROM asistencia_pruebas p JOIN asistencias a ON a.id = p.asistencia_id JOIN toperos t ON t.id = a.topero_id JOIN materias m ON m.id = a.materia_id`,
			},
		};
		const agregar = db.prepare('INSERT INTO adjuntos (carpeta, nombre, mimetype, subido_por, subido_en, contenido) VALUES (?, ?, ?, ?, ?, ?)');
		for (const [tabla, { carpeta, columna, sql }] of Object.entries(VIEJAS)) {
			for (const v of db.prepare(sql).all() as Array<{ id: number; quien: number; momento: string; imagen: Buffer; nombre: string }>) {
				const { lastInsertRowid } = agregar.run(carpeta, v.nombre, tipoDeImagen(v.imagen).mimetype, v.quien, v.momento, v.imagen);
				db.prepare(`INSERT INTO ${tabla}_nueva (${columna}, adjunto_id) VALUES (?, ?)`).run(v.id, lastInsertRowid);
			}
			db.exec(`DROP TABLE ${tabla}; ALTER TABLE ${tabla}_nueva RENAME TO ${tabla};`);
		}
	},
	// 22: los eventos del grupo. En awards los votos están cifrados, con la clave y el método en la
	// misma base: es para que nadie los vea sin querer, no para que sea imposible.
	`
	CREATE TABLE awards (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		anio INTEGER NOT NULL UNIQUE,
		-- Las cuatro fechas son inclusive.
		proponer_hasta TEXT NOT NULL,
		categorias_hasta TEXT NOT NULL,
		votar_desde TEXT NOT NULL,
		votar_hasta TEXT NOT NULL,
		premiacion TEXT,
		clave TEXT NOT NULL,
		metodo TEXT NOT NULL,
		-- Desde acá los votos ya no dicen de quién son.
		cerrada_en TEXT,
		votaron INTEGER,
		publicada_en TEXT
	);
	CREATE TABLE award_categorias (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		award_id INTEGER NOT NULL REFERENCES awards(id) ON DELETE CASCADE,
		nombre TEXT NOT NULL,
		detalle TEXT NOT NULL,
		tipo TEXT NOT NULL CHECK (tipo IN ('persona', 'grupo', 'otra')),
		votos INTEGER NOT NULL DEFAULT 3 CHECK (votos BETWEEN 1 AND 3),
		estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'aceptada', 'rechazada')),
		propuesta_por INTEGER NOT NULL REFERENCES usuarios(id)
	);
	CREATE INDEX idx_award_categorias ON award_categorias(award_id);
	CREATE TABLE award_apoyos (
		categoria_id INTEGER NOT NULL REFERENCES award_categorias(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		a_favor INTEGER NOT NULL CHECK (a_favor IN (0, 1)),
		PRIMARY KEY (categoria_id, usuario_id)
	) WITHOUT ROWID;
	-- Las de las categorías que no son de una persona. Un grupo dice quiénes lo forman.
	CREATE TABLE award_opciones (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		categoria_id INTEGER NOT NULL REFERENCES award_categorias(id) ON DELETE CASCADE,
		nombre TEXT NOT NULL
	);
	CREATE INDEX idx_award_opciones ON award_opciones(categoria_id);
	CREATE TABLE award_opcion_miembros (
		opcion_id INTEGER NOT NULL REFERENCES award_opciones(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		PRIMARY KEY (opcion_id, usuario_id)
	) WITHOUT ROWID;
	CREATE TABLE award_votos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		categoria_id INTEGER NOT NULL REFERENCES award_categorias(id) ON DELETE CASCADE,
		-- NULL: la votación cerró.
		votante_id INTEGER REFERENCES usuarios(id),
		voto TEXT NOT NULL,
		UNIQUE (categoria_id, votante_id)
	);
	-- Los ternados de cada categoría, desde que se publican. usuario_id u opcion_id, según el tipo.
	CREATE TABLE award_ternados (
		categoria_id INTEGER NOT NULL REFERENCES award_categorias(id) ON DELETE CASCADE,
		orden INTEGER NOT NULL,
		usuario_id INTEGER REFERENCES usuarios(id),
		opcion_id INTEGER REFERENCES award_opciones(id) ON DELETE CASCADE,
		puntos INTEGER NOT NULL,
		gano INTEGER NOT NULL,
		PRIMARY KEY (categoria_id, orden)
	) WITHOUT ROWID;

	CREATE TABLE fims (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		nombre TEXT NOT NULL,
		fecha TEXT NOT NULL,
		estado TEXT NOT NULL DEFAULT 'armado' CHECK (estado IN ('armado', 'puntuacion', 'revelado')),
		-- Con cuántos jurados se sacan la nota más alta y la más baja de cada criterio. NULL: nunca.
		recorte_desde INTEGER,
		-- Si hubo empate y se pudo resolver, qué se eligió: 1 desempatar, 0 dejar el empate.
		desempata INTEGER
	);
	CREATE TABLE fim_grupos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		fim_id INTEGER NOT NULL REFERENCES fims(id) ON DELETE CASCADE,
		nombre TEXT NOT NULL,
		-- Por ciento del total. El de cada criterio, del grupo.
		peso INTEGER NOT NULL
	);
	CREATE INDEX idx_fim_grupos ON fim_grupos(fim_id);
	CREATE TABLE fim_criterios (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		grupo_id INTEGER NOT NULL REFERENCES fim_grupos(id) ON DELETE CASCADE,
		nombre TEXT NOT NULL,
		peso INTEGER NOT NULL,
		minimo INTEGER NOT NULL,
		maximo INTEGER NOT NULL
	);
	CREATE INDEX idx_fim_criterios ON fim_criterios(grupo_id);
	CREATE TABLE fim_gente (
		fim_id INTEGER NOT NULL REFERENCES fims(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		-- Uno solo por persona: un jurado no puede competir.
		papel TEXT NOT NULL CHECK (papel IN ('compite', 'jurado')),
		PRIMARY KEY (fim_id, usuario_id)
	) WITHOUT ROWID;
	CREATE TABLE fim_puntajes (
		criterio_id INTEGER NOT NULL REFERENCES fim_criterios(id) ON DELETE CASCADE,
		competidor_id INTEGER NOT NULL REFERENCES usuarios(id),
		jurado_id INTEGER NOT NULL REFERENCES usuarios(id),
		puntaje INTEGER NOT NULL,
		PRIMARY KEY (criterio_id, competidor_id, jurado_id)
	) WITHOUT ROWID;

	CREATE TABLE pokemon_torneos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		nombre TEXT NOT NULL,
		fecha TEXT NOT NULL,
		reglas TEXT NOT NULL,
		estado TEXT NOT NULL DEFAULT 'inscripcion' CHECK (estado IN ('inscripcion', 'armado', 'jugando', 'terminado')),
		tercer_puesto INTEGER NOT NULL
	);
	CREATE TABLE pokemon_inscriptos (
		torneo_id INTEGER NOT NULL REFERENCES pokemon_torneos(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		PRIMARY KEY (torneo_id, usuario_id)
	) WITHOUT ROWID;
	-- El ganador del combate n pasa al n/2 de la ronda siguiente. La ronda 0 es el tercer puesto.
	CREATE TABLE pokemon_combates (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		torneo_id INTEGER NOT NULL REFERENCES pokemon_torneos(id) ON DELETE CASCADE,
		ronda INTEGER NOT NULL,
		lugar INTEGER NOT NULL,
		mejor_de INTEGER NOT NULL DEFAULT 3 CHECK (mejor_de IN (1, 3, 5, 7)),
		-- En la primera ronda, sin el segundo el primero pasa directo.
		jugador1 INTEGER REFERENCES usuarios(id),
		jugador2 INTEGER REFERENCES usuarios(id),
		ganados1 INTEGER,
		ganados2 INTEGER,
		-- Cada jugador confirma el resultado, y lo valida alguien que no jugó.
		ok1 INTEGER NOT NULL DEFAULT 0,
		ok2 INTEGER NOT NULL DEFAULT 0,
		validador INTEGER REFERENCES usuarios(id),
		-- NULL: no terminó.
		ganador INTEGER REFERENCES usuarios(id),
		UNIQUE (torneo_id, ronda, lugar)
	);
	-- Un link a la repetición o un archivo.
	CREATE TABLE pokemon_pruebas (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		combate_id INTEGER NOT NULL REFERENCES pokemon_combates(id) ON DELETE CASCADE,
		subida_por INTEGER NOT NULL REFERENCES usuarios(id),
		link TEXT,
		adjunto_id INTEGER UNIQUE REFERENCES adjuntos(id),
		CHECK ((link IS NULL) <> (adjunto_id IS NULL))
	);
	CREATE INDEX idx_pokemon_pruebas ON pokemon_pruebas(combate_id);
	`,
	// 23: el histórico está adentro de cada competencia, y lo ve quien la puede ver.
	`
	DELETE FROM rol_permisos WHERE permiso = 'web:historico.ver';
	DELETE FROM permisos WHERE clave = 'web:historico.ver';
	`,
	// 24: los mensajes del grupo, para sacar estadísticas.
	`
	-- Una foto, un sticker o un audio, por su huella: el archivo no se guarda. Reenviado es el mismo.
	CREATE TABLE chat_archivos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		huella BLOB NOT NULL UNIQUE,
		tipo TEXT NOT NULL,
		-- El del documento, o el que le ponen en la web: las fotos y los stickers llegan sin nombre.
		nombre TEXT
	);
	CREATE TABLE chat_mensajes (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		wa_id TEXT NOT NULL UNIQUE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		-- En segundos. La fecha y la hora son las de acá, para no calcularlas en cada consulta.
		momento INTEGER NOT NULL,
		fecha TEXT NOT NULL,
		hora INTEGER NOT NULL,
		tipo TEXT NOT NULL,
		-- NULL: no tenía, o lo borraron.
		texto TEXT,
		palabras INTEGER NOT NULL DEFAULT 0,
		archivo_id INTEGER REFERENCES chat_archivos(id),
		-- Lo que dura un audio o un video.
		segundos INTEGER,
		-- De quién era el mensaje citado, si está registrado.
		responde_a INTEGER REFERENCES usuarios(id),
		reenviado INTEGER NOT NULL DEFAULT 0,
		editado INTEGER NOT NULL DEFAULT 0,
		borrado INTEGER NOT NULL DEFAULT 0
	);
	-- Con todo lo que se cuenta por día y por persona: esas consultas no leen los textos.
	CREATE INDEX idx_chat_mensajes ON chat_mensajes(fecha, momento, usuario_id, tipo, hora);
	CREATE INDEX idx_chat_mensajes_archivo ON chat_mensajes(archivo_id, fecha) WHERE archivo_id IS NOT NULL;
	CREATE TABLE chat_menciones (
		mensaje_id INTEGER NOT NULL REFERENCES chat_mensajes(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		PRIMARY KEY (mensaje_id, usuario_id)
	) WITHOUT ROWID;
	-- Una por persona: si cambia de emoji, queda el último.
	CREATE TABLE chat_reacciones (
		mensaje_id INTEGER NOT NULL REFERENCES chat_mensajes(id) ON DELETE CASCADE,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		emoji TEXT NOT NULL,
		fecha TEXT NOT NULL,
		PRIMARY KEY (mensaje_id, usuario_id)
	) WITHOUT ROWID;
	CREATE INDEX idx_chat_reacciones ON chat_reacciones(fecha);
	-- Palabras, emojis, frases, links y rasgos (se ríe, pregunta, grita). Se cuentan al llegar cada
	-- mensaje, en cuántos aparecen: leer todos los textos en cada consulta sería lento.
	CREATE TABLE chat_terminos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		-- El número que le da CLASES_TERMINO.
		clase INTEGER NOT NULL,
		-- Sin tildes ni mayúsculas, para que se junten las distintas formas de escribirlo.
		valor TEXT NOT NULL,
		muestra TEXT NOT NULL,
		UNIQUE (clase, valor)
	);
	CREATE TABLE chat_cuentas (
		-- La misma del término: así contar emojis no pasa por las palabras.
		clase INTEGER NOT NULL,
		mes TEXT NOT NULL,
		usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
		termino_id INTEGER NOT NULL REFERENCES chat_terminos(id),
		n INTEGER NOT NULL,
		PRIMARY KEY (clase, mes, usuario_id, termino_id)
	) WITHOUT ROWID;
	CREATE INDEX idx_chat_cuentas ON chat_cuentas(termino_id);
	`,
	// 25: los mensajes cuelgan del número y no del usuario. Se guardan los de todos, y los de alguien
	// se ven cuando se registra con ese número.
	`
	CREATE TABLE chat_numeros (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		telefono TEXT UNIQUE,
		-- El otro id con que lo nombra WhatsApp (LID). A veces llega solo ese.
		jid TEXT,
		-- El nombre que se puso en WhatsApp: con ese figura en las menciones de un chat exportado.
		apodo TEXT
	);
	CREATE INDEX idx_chat_numeros_jid ON chat_numeros(jid);
	-- Con el id de su usuario, así lo que ya hay se copia tal cual.
	INSERT INTO chat_numeros (id, telefono, jid) SELECT id, telefono, CASE WHEN jid IS NOT telefono THEN jid END FROM usuarios
		WHERE id IN (SELECT usuario_id FROM chat_mensajes UNION SELECT responde_a FROM chat_mensajes UNION SELECT usuario_id FROM chat_menciones UNION SELECT usuario_id FROM chat_reacciones);

	CREATE TABLE chat_mensajes_nueva (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		wa_id TEXT NOT NULL UNIQUE,
		numero_id INTEGER NOT NULL REFERENCES chat_numeros(id),
		-- En segundos. La fecha y la hora son las de acá, para no calcularlas en cada consulta.
		momento INTEGER NOT NULL,
		fecha TEXT NOT NULL,
		hora INTEGER NOT NULL,
		tipo TEXT NOT NULL,
		-- NULL: no tenía, o lo borraron.
		texto TEXT,
		palabras INTEGER NOT NULL DEFAULT 0,
		archivo_id INTEGER REFERENCES chat_archivos(id),
		-- Lo que dura un audio o un video.
		segundos INTEGER,
		-- De quién era el mensaje citado.
		responde_a INTEGER REFERENCES chat_numeros(id),
		reenviado INTEGER NOT NULL DEFAULT 0,
		editado INTEGER NOT NULL DEFAULT 0,
		borrado INTEGER NOT NULL DEFAULT 0
	);
	INSERT INTO chat_mensajes_nueva (id, wa_id, numero_id, momento, fecha, hora, tipo, texto, palabras, archivo_id, segundos, responde_a, reenviado, editado, borrado)
		SELECT id, wa_id, usuario_id, momento, fecha, hora, tipo, texto, palabras, archivo_id, segundos, responde_a, reenviado, editado, borrado FROM chat_mensajes;
	DROP TABLE chat_mensajes;
	ALTER TABLE chat_mensajes_nueva RENAME TO chat_mensajes;
	CREATE INDEX idx_chat_mensajes ON chat_mensajes(fecha, momento, numero_id, tipo, hora);
	CREATE INDEX idx_chat_mensajes_archivo ON chat_mensajes(archivo_id, fecha) WHERE archivo_id IS NOT NULL;

	CREATE TABLE chat_menciones_nueva (
		mensaje_id INTEGER NOT NULL REFERENCES chat_mensajes(id) ON DELETE CASCADE,
		numero_id INTEGER NOT NULL REFERENCES chat_numeros(id),
		PRIMARY KEY (mensaje_id, numero_id)
	) WITHOUT ROWID;
	INSERT INTO chat_menciones_nueva SELECT mensaje_id, usuario_id FROM chat_menciones;
	DROP TABLE chat_menciones;
	ALTER TABLE chat_menciones_nueva RENAME TO chat_menciones;

	CREATE TABLE chat_reacciones_nueva (
		mensaje_id INTEGER NOT NULL REFERENCES chat_mensajes(id) ON DELETE CASCADE,
		numero_id INTEGER NOT NULL REFERENCES chat_numeros(id),
		emoji TEXT NOT NULL,
		fecha TEXT NOT NULL,
		PRIMARY KEY (mensaje_id, numero_id)
	) WITHOUT ROWID;
	INSERT INTO chat_reacciones_nueva SELECT mensaje_id, usuario_id, emoji, fecha FROM chat_reacciones;
	DROP TABLE chat_reacciones;
	ALTER TABLE chat_reacciones_nueva RENAME TO chat_reacciones;
	CREATE INDEX idx_chat_reacciones ON chat_reacciones(fecha);

	CREATE TABLE chat_cuentas_nueva (
		clase INTEGER NOT NULL,
		mes TEXT NOT NULL,
		numero_id INTEGER NOT NULL REFERENCES chat_numeros(id),
		termino_id INTEGER NOT NULL REFERENCES chat_terminos(id),
		n INTEGER NOT NULL,
		PRIMARY KEY (clase, mes, numero_id, termino_id)
	) WITHOUT ROWID;
	INSERT INTO chat_cuentas_nueva SELECT clase, mes, usuario_id, termino_id, n FROM chat_cuentas;
	DROP TABLE chat_cuentas;
	ALTER TABLE chat_cuentas_nueva RENAME TO chat_cuentas;
	CREATE INDEX idx_chat_cuentas ON chat_cuentas(termino_id);
	`,
	// 26: con años de mensajes, contar por persona leía todos los textos. Ahora sale del índice.
	`
	DROP INDEX idx_chat_mensajes;
	CREATE INDEX idx_chat_mensajes ON chat_mensajes(fecha, momento, numero_id, tipo, hora, palabras, segundos, responde_a, reenviado, editado, borrado);
	`,
	// 27: copia de lo más mandado en el chat. La guarda el bot: no la subió nadie.
	`
	CREATE TABLE adjuntos_nueva (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		carpeta TEXT NOT NULL CHECK (carpeta IN ('finales', 'clases', 'pokemon', 'chat')),
		nombre TEXT NOT NULL,
		mimetype TEXT NOT NULL,
		-- NULL: el bot.
		subido_por INTEGER REFERENCES usuarios(id),
		subido_en TEXT NOT NULL DEFAULT (datetime('now')),
		-- El archivo en Drive. NULL: todavía no se subió.
		drive_id TEXT,
		contenido BLOB,
		CHECK (drive_id IS NOT NULL OR contenido IS NOT NULL)
	);
	INSERT INTO adjuntos_nueva SELECT * FROM adjuntos;
	-- El id va en el nombre del archivo en Drive: que siga la cuenta, para que no se repita.
	DELETE FROM sqlite_sequence WHERE name = 'adjuntos_nueva';
	UPDATE sqlite_sequence SET name = 'adjuntos_nueva' WHERE name = 'adjuntos';
	DROP TABLE adjuntos;
	ALTER TABLE adjuntos_nueva RENAME TO adjuntos;

	ALTER TABLE chat_archivos ADD COLUMN adjunto_id INTEGER REFERENCES adjuntos(id);
	-- Lo que pesa la copia.
	ALTER TABLE chat_archivos ADD COLUMN bytes INTEGER;
	CREATE UNIQUE INDEX idx_chat_archivos_adjunto ON chat_archivos(adjunto_id) WHERE adjunto_id IS NOT NULL;
	`,
	// 28: con años de mensajes, cada pantalla los recorría todos. Ahora se leen ya sumados por persona y
	// hora, y de las frases que se dijeron una sola vez no se guarda el texto otra vez.
	(db) => {
		const SUMAS = `COUNT(*), SUM(palabras > 0), SUM(palabras), MAX(palabras), SUM(tipo = 'foto'), SUM(tipo = 'sticker'), SUM(tipo IN ('video', 'gif')), SUM(tipo = 'audio'),
			SUM(CASE WHEN tipo = 'audio' THEN COALESCE(segundos, 0) ELSE 0 END), MAX(CASE WHEN tipo = 'audio' THEN COALESCE(segundos, 0) ELSE 0 END), SUM(reenviado), SUM(editado), SUM(borrado)`;
		// Se rehace esa hora entera. No se usa OR REPLACE: dentro de un trigger manda el OR de afuera.
		const rehacer = (fila: 'NEW' | 'OLD') => `BEGIN
			DELETE FROM chat_horas WHERE fecha = ${fila}.fecha AND numero_id = ${fila}.numero_id AND hora = ${fila}.hora;
			INSERT INTO chat_horas SELECT fecha, numero_id, hora, ${SUMAS} FROM chat_mensajes
				WHERE fecha = ${fila}.fecha AND numero_id = ${fila}.numero_id AND hora = ${fila}.hora GROUP BY fecha, numero_id, hora;
		END;`;
		db.exec(`
			DROP INDEX idx_chat_mensajes;
			CREATE INDEX idx_chat_mensajes ON chat_mensajes(fecha, momento, numero_id, hora);
			CREATE INDEX idx_chat_respuestas ON chat_mensajes(fecha, numero_id, responde_a) WHERE responde_a IS NOT NULL;
			CREATE TABLE chat_horas (
				fecha TEXT NOT NULL,
				numero_id INTEGER NOT NULL REFERENCES chat_numeros(id),
				hora INTEGER NOT NULL,
				mensajes INTEGER NOT NULL,
				textos INTEGER NOT NULL,
				palabras INTEGER NOT NULL,
				mas_largo INTEGER NOT NULL,
				fotos INTEGER NOT NULL,
				stickers INTEGER NOT NULL,
				videos INTEGER NOT NULL,
				audios INTEGER NOT NULL,
				segundos INTEGER NOT NULL,
				audio_mas_largo INTEGER NOT NULL,
				reenviados INTEGER NOT NULL,
				editados INTEGER NOT NULL,
				borrados INTEGER NOT NULL,
				PRIMARY KEY (fecha, numero_id, hora)
			) WITHOUT ROWID;
			INSERT INTO chat_horas SELECT fecha, numero_id, hora, ${SUMAS} FROM chat_mensajes GROUP BY fecha, numero_id, hora;
			CREATE TRIGGER chat_horas_guardar AFTER INSERT ON chat_mensajes ${rehacer('NEW')}
			CREATE TRIGGER chat_horas_cambiar AFTER UPDATE OF tipo, palabras, segundos, reenviado, editado, borrado ON chat_mensajes ${rehacer('NEW')}
			CREATE TRIGGER chat_horas_borrar AFTER DELETE ON chat_mensajes ${rehacer('OLD')}

			-- Las frases que por ahora se dijeron una sola vez. Sin REFERENCES: si el mensaje no está, se pisa.
			CREATE TABLE chat_frases (huella INTEGER PRIMARY KEY, mensaje_id INTEGER NOT NULL);
		`);
		const FRASE = CLASES_TERMINO.frase;
		const unicas = new Set(db.prepare('SELECT valor FROM chat_terminos WHERE clase = ? AND id IN (SELECT termino_id FROM chat_cuentas WHERE clase = ? GROUP BY termino_id HAVING SUM(n) = 1)').pluck().all(FRASE, FRASE) as string[]);
		const anotar = db.prepare('INSERT OR REPLACE INTO chat_frases (huella, mensaje_id) VALUES (?, ?)');
		const halladas: Array<[valor: string, mensaje: number]> = [];
		if (unicas.size) {
			for (const [id, texto] of db.prepare('SELECT id, texto FROM chat_mensajes WHERE texto IS NOT NULL').raw().iterate() as Iterable<[number, string]>) {
				const valor = desarmar(texto).find((t) => t.clase === 'frase')?.valor;
				if (valor !== undefined && unicas.has(valor)) halladas.push([valor, id]);
			}
		}
		for (const [valor, id] of halladas) anotar.run(huellaDeFrase(valor), id);
		db.exec(`
			DELETE FROM chat_cuentas WHERE clase = ${FRASE} AND termino_id IN (SELECT termino_id FROM chat_cuentas WHERE clase = ${FRASE} GROUP BY termino_id HAVING SUM(n) = 1);
			DELETE FROM chat_terminos WHERE clase = ${FRASE} AND id NOT IN (SELECT termino_id FROM chat_cuentas WHERE clase = ${FRASE});
		`);
	},
];
