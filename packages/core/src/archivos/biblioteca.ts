import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { type ArchivoDrive, FOLDER_MIME, GoogleDrive } from './drive';

/**
 * Audios, imágenes y stickers. Drive es la fuente de verdad y el disco un espejo que
 * comparten el bot y la web: se lee siempre del disco, y lo que se escribe va primero a
 * Drive y después al disco. Sin Drive configurado funciona solo con el disco.
 *
 * Las rutas son como en Drive: "audios/<carpeta>/<archivo>.ogg" y "memes/<carpeta>/<archivo>".
 * Lo que esté suelto, fuera de una carpeta, no se toma en cuenta.
 * Los stickers y los adjuntos no se espejan: están solo en Drive, cada uno en su carpeta.
 */

const EXTENSIONES = { audios: ['.ogg'], memes: ['.jpg', '.jpeg', '.png', '.webp'] };
type Raiz = keyof typeof EXTENSIONES;
const RAICES: Raiz[] = ['audios', 'memes'];

export interface Archivo {
	nombre: string;
	ruta: string;
	bytes: number;
	modificado: number;
}
export interface Carpeta {
	nombre: string;
	ruta: string;
	archivos: Archivo[];
}
export type Contenido = Record<Raiz, Carpeta[]>;
export interface StickerGuardado {
	nombre: string;
	bytes: number;
	creado: string;
	sonido: boolean;
}

export interface OpcionesBiblioteca {
	db: () => Db;
	/** Donde están la base y el espejo. */
	datos: string;
	/** Donde están google-oauth.json y google-token.json. */
	credenciales: string;
	carpetaDrive: string;
	/** Carpeta de audios cuando no se usa Drive. */
	audiosSinDrive?: string;
}

const esCarpeta = (f: ArchivoDrive) => f.mimeType === FOLDER_MIME;
const padre = (ruta: string) => path.posix.dirname(ruta);
const base = (ruta: string) => path.posix.basename(ruta);

// Los nombres de Drive son libres: descarta los que podrían salirse del espejo.
const esNombreSeguro = (nombre: string) => nombre !== '' && !nombre.startsWith('.') && !/[\\/\0]/.test(nombre);

/** Nombre que se puede escribir en un comando del bot: minúsculas, números, guiones. */
export function nombreParaComando(texto: string): string {
	return texto
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.trim()
		.replace(/\s+/g, '_')
		.replace(/[^a-z0-9_-]/g, '')
		.slice(0, 80);
}

function analizar(ruta: string): 'carpeta' | 'archivo' {
	const [raiz, ...resto] = ruta.split('/');
	if (RAICES.includes(raiz as Raiz) && resto.every(esNombreSeguro)) {
		if (resto.length === 1) return 'carpeta';
		if (resto.length === 2 && EXTENSIONES[raiz as Raiz].includes(path.extname(ruta))) return 'archivo';
	}
	throw new ErrorDeNegocio('Esa ruta no es válida.');
}

/** Qué mostrarle a la persona; el detalle queda en los logs. */
export function errorDeDrive(error: unknown): ErrorDeNegocio {
	if (error instanceof ErrorDeNegocio) return error;
	const vencido = error instanceof Error && error.message.includes('invalid_grant');
	return new ErrorDeNegocio(
		vencido
			? 'El permiso de Google Drive venció. Hay que renovarlo para poder hacer cambios.'
			: 'No se pudo completar en Google Drive. Probá de nuevo en un rato.',
		502
	);
}

export class Biblioteca {
	readonly drive: GoogleDrive;
	readonly usaDrive: boolean;
	readonly audiosDir: string;
	readonly memesDir: string;
	private cola: Promise<unknown> = Promise.resolve();
	private readonly carpetas = new Map<string, Promise<string>>();

	constructor(private readonly opciones: OpcionesBiblioteca) {
		this.drive = new GoogleDrive(opciones.credenciales);
		this.usaDrive = opciones.carpetaDrive !== '' && this.drive.credencialesFaltantes().length === 0;
		this.audiosDir = (!this.usaDrive && opciones.audiosSinDrive) || path.join(opciones.datos, 'audios');
		this.memesDir = path.join(opciones.datos, 'memes');
	}

	private local(ruta: string): string {
		const [raiz, ...resto] = ruta.split('/');
		return path.join(raiz === 'audios' ? this.audiosDir : this.memesDir, ...resto);
	}

	/** Los cambios van de a uno, para que dos subidas con el mismo nombre no se pisen. */
	private enOrden<T>(tarea: () => Promise<T>): Promise<T> {
		const resultado = this.cola.then(tarea);
		this.cola = resultado.catch(() => {});
		return resultado;
	}

	private async escribirEnDrive(ruta: string, operacion: () => Promise<void>): Promise<void> {
		if (!this.usaDrive) return;
		try {
			await operacion();
		} catch (error) {
			if (error instanceof ErrorDeNegocio) throw error;
			console.error(`❌ Drive: falló el cambio en "${ruta}":`, error);
			throw errorDeDrive(error);
		}
	}

	private async idDeCarpeta(ruta: string): Promise<string> {
		let id = this.opciones.carpetaDrive;
		for (const nombre of ruta.split('/')) {
			const carpeta = (await this.drive.listar(id, nombre)).find(esCarpeta);
			if (!carpeta) throw new Error(`No existe la carpeta "${ruta}" en Drive`);
			id = carpeta.id;
		}
		return id;
	}

	private async exigirLibreEnDrive(carpetaId: string, nombre: string): Promise<void> {
		if ((await this.drive.listar(carpetaId, nombre)).length > 0) {
			throw new ErrorDeNegocio(`"${nombre}" ya existe en Drive. Sincronizá para verlo.`);
		}
	}

	private async existe(ruta: string): Promise<boolean> {
		return fs.access(this.local(ruta)).then(() => true, () => false);
	}

	private async exigirExistente(ruta: string): Promise<void> {
		if (!(await this.existe(ruta))) throw new ErrorDeNegocio(`"${base(ruta)}" ya no existe.`, 404);
	}

	private async exigirLibre(ruta: string, ignorar?: string): Promise<void> {
		const esImagen = ruta.startsWith('memes/') && analizar(ruta) === 'archivo';
		const nombre = esImagen ? path.parse(ruta).name : base(ruta);
		// Las imágenes se piden sin extensión: no puede haber hola.jpg y hola.png en una carpeta.
		const ocupado = esImagen
			? (await fs.readdir(this.local(padre(ruta)))).some((f) => path.parse(f).name === nombre && `${padre(ruta)}/${f}` !== ignorar)
			: await this.existe(ruta);
		if (ocupado) throw new ErrorDeNegocio(`Ya existe "${nombre}". Elegí otro nombre.`);
	}

	/** Se escribe aparte y se renombra, para que el bot nunca mande un archivo a medio copiar. */
	private async escribirLocal(ruta: string, contenido: Buffer): Promise<void> {
		const temporal = path.join(path.dirname(this.local(ruta)), `.${crypto.randomBytes(6).toString('hex')}.tmp`);
		try {
			await fs.writeFile(temporal, contenido);
			await fs.rename(temporal, this.local(ruta));
		} catch (error) {
			await fs.rm(temporal, { force: true });
			throw error;
		}
	}

	// Lo que vino de Drive queda anotado en la base. Solo eso se borra del disco cuando
	// desaparece de Drive; un archivo local que nunca estuvo ahí no se toca.
	private anotar(ruta: string): void {
		if (this.usaDrive) this.opciones.db().prepare('INSERT OR IGNORE INTO archivos_drive (ruta) VALUES (?)').run(ruta);
	}

	private olvidar(ruta: string): void {
		this.opciones.db().prepare("DELETE FROM archivos_drive WHERE ruta = ? OR substr(ruta, 1, ?) = ?").run(ruta, ruta.length + 1, `${ruta}/`);
	}

	private async prepararCarpetas(): Promise<void> {
		await fs.mkdir(this.audiosDir, { recursive: true });
		await fs.mkdir(this.memesDir, { recursive: true });
	}

	private async archivosDe(ruta: string, extensiones: string[]): Promise<Archivo[]> {
		const nombres = (await fs.readdir(this.local(ruta))).filter((n) => esNombreSeguro(n) && extensiones.includes(path.extname(n)));
		const archivos = await Promise.all(
			nombres.map(async (nombre) => {
				const datos = await fs.stat(path.join(this.local(ruta), nombre)).catch(() => null);
				return datos && { nombre, ruta: `${ruta}/${nombre}`, bytes: datos.size, modificado: Math.floor(datos.mtimeMs) };
			})
		);
		return archivos.filter((a) => a !== null).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
	}

	async listar(): Promise<Contenido> {
		await this.prepararCarpetas();
		const [audios, memes] = await Promise.all([this.carpetasDe('audios'), this.carpetasDe('memes')]);
		return { audios, memes };
	}

	private async carpetasDe(raiz: Raiz): Promise<Carpeta[]> {
		const nombres = (await fs.readdir(this.local(raiz), { withFileTypes: true }))
			.filter((d) => d.isDirectory() && esNombreSeguro(d.name))
			.map((d) => d.name)
			.sort((a, b) => a.localeCompare(b, 'es'));
		return Promise.all(
			nombres.map(async (nombre) => ({
				nombre,
				ruta: `${raiz}/${nombre}`,
				archivos: await this.archivosDe(`${raiz}/${nombre}`, EXTENSIONES[raiz]),
			}))
		);
	}

	async leer(ruta: string): Promise<Buffer> {
		if (analizar(ruta) !== 'archivo') throw new ErrorDeNegocio('Esa ruta no es válida.');
		await this.exigirExistente(ruta);
		return fs.readFile(this.local(ruta));
	}

	guardar(ruta: string, contenido: Buffer, mimetype: string): Promise<void> {
		return this.enOrden(async () => {
			if (analizar(ruta) !== 'archivo') throw new ErrorDeNegocio('Esa ruta no es válida.');
			await this.prepararCarpetas();
			await this.exigirExistente(padre(ruta));
			await this.exigirLibre(ruta);
			await this.escribirEnDrive(ruta, async () => {
				const carpeta = await this.idDeCarpeta(padre(ruta));
				await this.exigirLibreEnDrive(carpeta, base(ruta));
				await this.drive.subir(carpeta, base(ruta), mimetype, contenido);
			});
			this.anotar(ruta);
			await this.escribirLocal(ruta, contenido);
		});
	}

	crearCarpeta(ruta: string): Promise<void> {
		return this.enOrden(async () => {
			if (analizar(ruta) !== 'carpeta') throw new ErrorDeNegocio('Esa ruta no es válida.');
			await this.prepararCarpetas();
			await this.exigirLibre(ruta);
			await this.escribirEnDrive(ruta, async () => {
				const carpeta = await this.idDeCarpeta(padre(ruta));
				await this.exigirLibreEnDrive(carpeta, base(ruta));
				await this.drive.crearCarpeta(carpeta, base(ruta));
			});
			this.anotar(ruta);
			await fs.mkdir(this.local(ruta));
		});
	}

	/** Renombra un archivo o carpeta, o pasa un archivo a otra carpeta. */
	mover(ruta: string, nueva: string): Promise<void> {
		return this.enOrden(async () => {
			const mismoTipo = analizar(ruta) === analizar(nueva) && ruta.split('/')[0] === nueva.split('/')[0];
			if (!mismoTipo || path.extname(ruta) !== path.extname(nueva)) throw new ErrorDeNegocio('Esa ruta no es válida.');
			if (ruta === nueva) return;
			await this.exigirExistente(ruta);
			await this.exigirExistente(padre(nueva));
			await this.exigirLibre(nueva, ruta);
			await this.escribirEnDrive(nueva, async () => {
				const origen = await this.idDeCarpeta(padre(ruta));
				const destino = padre(ruta) === padre(nueva) ? origen : await this.idDeCarpeta(padre(nueva));
				const archivo = (await this.drive.listar(origen, base(ruta)))[0];
				if (!archivo) throw new ErrorDeNegocio(`"${base(ruta)}" ya no está en Drive. Sincronizá para actualizar la lista.`, 404);
				await this.exigirLibreEnDrive(destino, base(nueva));
				await this.drive.mover(archivo.id, base(nueva), origen, destino);
			});
			await fs.rename(this.local(ruta), this.local(nueva));
			this.olvidar(ruta);
			this.anotar(nueva);
			if (analizar(nueva) === 'carpeta') {
				for (const archivo of await this.archivosDe(nueva, EXTENSIONES[nueva.split('/')[0] as Raiz])) this.anotar(archivo.ruta);
			}
		});
	}

	/** En Drive va a la papelera, de donde se puede recuperar por 30 días. */
	borrar(ruta: string): Promise<void> {
		return this.enOrden(async () => {
			analizar(ruta);
			await this.exigirExistente(ruta);
			await this.escribirEnDrive(ruta, async () => {
				const carpeta = await this.idDeCarpeta(padre(ruta));
				// Todos los que se llamen así: si quedara uno, volvería al sincronizar.
				for (const { id } of await this.drive.listar(carpeta, base(ruta))) await this.drive.aPapelera(id);
			});
			await fs.rm(this.local(ruta), { recursive: true, force: true });
			this.olvidar(ruta);
		});
	}

	/** Una carpeta que está solo en Drive. Si falta, la crea. */
	private idPropia(nombre: string): Promise<string> {
		// Se guarda la promesa para que dos archivos simultáneos no creen dos carpetas.
		const id =
			this.carpetas.get(nombre) ??
			(async () => {
				const { carpetaDrive } = this.opciones;
				if (!(await this.drive.listar(carpetaDrive, nombre)).some(esCarpeta)) await this.drive.crearCarpeta(carpetaDrive, nombre);
				return this.idDeCarpeta(nombre);
			})();
		this.carpetas.set(nombre, id);
		id.catch(() => this.carpetas.delete(nombre));
		return id;
	}

	async listarPropia(nombre: string): Promise<ArchivoDrive[]> {
		return this.drive.listar(await this.idPropia(nombre));
	}

	/** Si ya había uno con ese nombre no lo repite: el pase anterior se cortó a la mitad. */
	async subirAdjunto(carpeta: string, nombre: string, mimetype: string, contenido: Buffer): Promise<string> {
		try {
			const id = await this.idPropia(carpeta);
			return (await this.drive.listar(id, nombre))[0]?.id ?? (await this.drive.subir(id, nombre, mimetype, contenido));
		} catch (error) {
			this.carpetas.delete(carpeta); // por si borraron la carpeta en Drive
			throw error;
		}
	}

	/** No falla: el sticker ya se mandó y archivarlo es secundario. */
	async archivarSticker(sticker: { webp: Buffer; sonido?: Buffer }): Promise<void> {
		if (!this.usaDrive) return;
		const fecha = new Date().toLocaleString('sv-SE').replace(/[: ]/g, '-');
		const nombre = `sticker-${fecha}-${crypto.randomBytes(3).toString('hex')}`;
		try {
			const carpeta = await this.idPropia('stickers');
			await this.drive.subir(carpeta, `${nombre}.webp`, 'image/webp', sticker.webp);
			if (sticker.sonido) await this.drive.subir(carpeta, `${nombre}.ogg`, 'audio/ogg', sticker.sonido);
		} catch (error) {
			this.carpetas.delete('stickers'); // por si borraron la carpeta en Drive
			console.error('❌ Drive: no se pudo guardar el sticker:', error);
		}
	}

	private async enStickers<T>(operacion: (carpeta: string) => Promise<T>): Promise<T> {
		if (!this.usaDrive) throw new ErrorDeNegocio('Los stickers se guardan en Google Drive, que no está configurado.', 503);
		try {
			return await operacion(await this.idPropia('stickers'));
		} catch (error) {
			if (error instanceof ErrorDeNegocio) throw error;
			this.carpetas.delete('stickers');
			console.error('❌ Drive: falló el acceso a los stickers:', error);
			throw errorDeDrive(error);
		}
	}

	/** Del más nuevo al más viejo. */
	listarStickers(): Promise<StickerGuardado[]> {
		return this.enStickers(async (carpeta) => {
			const archivos = await this.drive.listar(carpeta);
			const sonidos = new Set(archivos.filter((a) => a.name.endsWith('.ogg')).map((a) => path.parse(a.name).name));
			return archivos
				.filter((a) => a.name.endsWith('.webp'))
				.map((a) => ({
					nombre: path.parse(a.name).name,
					bytes: Number(a.size ?? 0),
					creado: a.createdTime,
					sonido: sonidos.has(path.parse(a.name).name),
				}))
				.reverse();
		});
	}

	leerSticker(nombre: string): Promise<Buffer> {
		return this.enStickers(async (carpeta) => {
			const archivo = (await this.drive.listar(carpeta, `${nombre}.webp`))[0];
			if (!archivo) throw new ErrorDeNegocio('Ese sticker ya no existe.', 404);
			return this.drive.descargar(archivo.id);
		});
	}

	borrarSticker(nombre: string): Promise<void> {
		return this.enStickers(async (carpeta) => {
			for (const extension of ['webp', 'ogg']) {
				for (const { id } of await this.drive.listar(carpeta, `${nombre}.${extension}`)) await this.drive.aPapelera(id);
			}
		});
	}

	/** Hasta la versión anterior lo que vino de Drive se anotaba en un archivo. */
	private async importarManifest(): Promise<void> {
		const viejo = path.join(this.opciones.datos, 'drive-manifest.json');
		const rutas = await fs.readFile(viejo, 'utf8').then((t) => JSON.parse(t) as string[], () => null);
		if (!rutas) return;
		rutas.forEach((r) => this.anotar(r));
		await fs.unlink(viejo);
	}

	/** Trae al disco lo que cambió en Drive y borra lo que se sacó de ahí. */
	sincronizar(): Promise<{ archivos: number; descargados: number; borrados: number; fallidos: number }> {
		return this.enOrden(async () => {
			await this.prepararCarpetas();
			await this.importarManifest();
			// Antes de listar Drive: lo que el otro proceso agregue mientras tanto no se borra.
			const anotados = this.opciones.db().prepare('SELECT ruta FROM archivos_drive').pluck().all() as string[];

			const carpetas = new Set<string>();
			const archivos = new Map<string, ArchivoDrive>();
			const agregar = (ruta: string, lista: ArchivoDrive[], extensiones: string[]) => {
				for (const archivo of lista) {
					if (!archivo.md5Checksum || !esNombreSeguro(archivo.name) || !extensiones.includes(path.extname(archivo.name))) continue;
					const rutaArchivo = `${ruta}/${archivo.name}`;
					if (archivos.has(rutaArchivo)) console.warn(`⚠️ Drive: "${rutaArchivo}" está repetido, se usa el más antiguo`);
					else archivos.set(rutaArchivo, archivo);
				}
			};

			// Primero se lista todo: si algo falla acá, no se tocó nada del disco.
			for (const raiz of RAICES) {
				for (const carpeta of (await this.drive.listar(await this.idDeCarpeta(raiz))).filter(esCarpeta)) {
					if (!esNombreSeguro(carpeta.name)) continue;
					carpetas.add(`${raiz}/${carpeta.name}`);
					agregar(`${raiz}/${carpeta.name}`, await this.drive.listar(carpeta.id), EXTENSIONES[raiz]);
				}
			}

			for (const carpeta of carpetas) await fs.mkdir(this.local(carpeta), { recursive: true });
			let descargados = 0;
			let fallidos = 0;
			for (const [ruta, archivo] of archivos) {
				const actual = await fs.readFile(this.local(ruta)).catch(() => null);
				if (actual && crypto.createHash('md5').update(actual).digest('hex') === archivo.md5Checksum) continue;
				try {
					await this.escribirLocal(ruta, await this.drive.descargar(archivo.id));
					descargados++;
				} catch (error) {
					fallidos++;
					console.error(`❌ Drive: no se pudo descargar "${ruta}":`, error);
				}
			}

			let borrados = 0;
			// De la ruta más larga a la más corta: los archivos antes que su carpeta.
			for (const ruta of anotados.sort((a, b) => b.length - a.length)) {
				if (carpetas.has(ruta) || archivos.has(ruta)) continue;
				try {
					// Se mira el disco: antes las imágenes estaban sueltas en "memes".
					const esDirectorio = (await fs.stat(this.local(ruta))).isDirectory();
					await (esDirectorio ? fs.rmdir(this.local(ruta)) : fs.unlink(this.local(ruta)));
					borrados++;
				} catch (error: any) {
					if (error.code !== 'ENOENT') console.warn(`⚠️ Drive: no se pudo borrar "${ruta}" del espejo:`, error.message);
				}
				this.opciones.db().prepare('DELETE FROM archivos_drive WHERE ruta = ?').run(ruta);
			}
			for (const ruta of [...carpetas, ...archivos.keys()]) this.anotar(ruta);
			return { archivos: archivos.size, descargados, borrados, fallidos };
		});
	}
}

const FIRMAS: Array<{ extension: string; mimetype: string; coincide: (b: Buffer) => boolean }> = [
	{ extension: 'jpg', mimetype: 'image/jpeg', coincide: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
	{ extension: 'png', mimetype: 'image/png', coincide: (b) => b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n' },
	{
		extension: 'webp',
		mimetype: 'image/webp',
		coincide: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
	},
];

/** Tipo de imagen según su contenido. El nombre y lo que diga el navegador no son confiables. */
export function tipoDeImagen(contenido: Buffer): { extension: string; mimetype: string } {
	const tipo = FIRMAS.find((f) => f.coincide(contenido));
	if (!tipo) throw new ErrorDeNegocio('Ese archivo no es una imagen jpg, png o webp.');
	return { extension: tipo.extension, mimetype: tipo.mimetype };
}
