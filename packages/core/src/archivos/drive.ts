import fs from 'fs';
import path from 'path';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 30_000;

export const FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface ArchivoDrive {
	id: string;
	name: string;
	mimeType: string;
	createdTime: string;
	/** Estos dos solo los tienen los archivos binarios (no carpetas ni documentos de Google). */
	md5Checksum?: string;
	size?: string;
}

/** API de Google Drive con la cuenta que autorizó `pnpm drive:auth`. */
export class GoogleDrive {
	readonly rutaCliente: string;
	readonly rutaToken: string;
	private token: { value: string; expiresAt: number } | null = null;

	constructor(credenciales: string) {
		this.rutaCliente = path.join(credenciales, 'google-oauth.json');
		this.rutaToken = path.join(credenciales, 'google-token.json');
	}

	credencialesFaltantes(): string[] {
		return [this.rutaCliente, this.rutaToken].filter((f) => !fs.existsSync(f)).map((f) => path.basename(f));
	}

	leerCliente(): { client_id: string; client_secret: string } {
		const json = JSON.parse(fs.readFileSync(this.rutaCliente, 'utf8'));
		if (!json.installed?.client_id || !json.installed?.client_secret) {
			throw new Error('google-oauth.json no es un cliente OAuth de tipo "App de escritorio"');
		}
		return json.installed;
	}

	async pedirToken(params: Record<string, string>): Promise<any> {
		const { client_id, client_secret } = this.leerCliente();
		const res = await fetch(TOKEN_URL, {
			method: 'POST',
			body: new URLSearchParams({ client_id, client_secret, ...params }),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		const json: any = await res.json().catch(() => ({}));
		if (!res.ok) {
			const ayuda = json.error === 'invalid_grant' ? '. El permiso venció o fue revocado: corré "pnpm drive:auth"' : '';
			throw new Error(`Google OAuth ${res.status}: ${json.error || 'error desconocido'}${ayuda}`);
		}
		return json;
	}

	private async accessToken(): Promise<string> {
		if (this.token && Date.now() < this.token.expiresAt) return this.token.value;
		const { refresh_token } = JSON.parse(fs.readFileSync(this.rutaToken, 'utf8'));
		const json = await this.pedirToken({ grant_type: 'refresh_token', refresh_token });
		this.token = { value: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
		return this.token.value;
	}

	private async request(
		url: string,
		init: { method?: string; headers?: Record<string, string>; body?: string | Buffer } = {}
	): Promise<Response> {
		const res = await fetch(url, {
			...init,
			body: typeof init.body === 'object' ? new Uint8Array(init.body) : init.body,
			headers: { ...init.headers, Authorization: `Bearer ${await this.accessToken()}` },
			// Un backup pesa decenas de MB: se espera más según lo que se manda.
			signal: AbortSignal.timeout(TIMEOUT_MS + (init.body?.length ?? 0) / 100),
		});
		if (!res.ok) {
			const json: any = await res.json().catch(() => ({}));
			throw new Error(`Google Drive ${res.status}: ${json.error?.message || res.statusText}`);
		}
		return res;
	}

	async listar(parentId: string, nombre?: string): Promise<ArchivoDrive[]> {
		const escapar = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
		let q = `'${escapar(parentId)}' in parents and trashed = false`;
		if (nombre !== undefined) q += ` and name = '${escapar(nombre)}'`;

		const files: ArchivoDrive[] = [];
		let pageToken: string | undefined;
		do {
			const params = new URLSearchParams({
				q,
				fields: 'nextPageToken,files(id,name,mimeType,createdTime,md5Checksum,size)',
				orderBy: 'createdTime',
				pageSize: '1000',
				...(pageToken ? { pageToken } : {}),
			});
			const json: any = await (await this.request(`${API}?${params}`)).json();
			files.push(...json.files);
			pageToken = json.nextPageToken;
		} while (pageToken);
		// Google busca sin distinguir mayúsculas.
		return nombre === undefined ? files : files.filter((f) => f.name === nombre);
	}

	async descargar(id: string): Promise<Buffer> {
		const res = await this.request(`${API}/${encodeURIComponent(id)}?alt=media`);
		return Buffer.from(await res.arrayBuffer());
	}

	/** Devuelve el id con que quedó en Drive. */
	async subir(parentId: string, name: string, mimeType: string, buffer: Buffer): Promise<string> {
		const boundary = `bot-wpp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
		const metadata = JSON.stringify({ name, parents: [parentId] });
		const res = await this.request(`${UPLOAD_API}?uploadType=multipart`, {
			method: 'POST',
			headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
			body: Buffer.concat([
				Buffer.from(
					`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
						`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`
				),
				buffer,
				Buffer.from(`\r\n--${boundary}--`),
			]),
		});
		return ((await res.json()) as { id: string }).id;
	}

	async crearCarpeta(parentId: string, name: string): Promise<void> {
		await this.request(API, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
		});
	}

	private async modificar(id: string, cambios: object, params = ''): Promise<void> {
		await this.request(`${API}/${encodeURIComponent(id)}${params}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(cambios),
		});
	}

	/** Renombra y, si cambia la carpeta, también lo pasa de una a otra. */
	async mover(id: string, name: string, origen: string, destino: string): Promise<void> {
		const params = origen === destino ? '' : `?${new URLSearchParams({ addParents: destino, removeParents: origen })}`;
		await this.modificar(id, { name }, params);
	}

	async aPapelera(id: string): Promise<void> {
		await this.modificar(id, { trashed: true });
	}
}
