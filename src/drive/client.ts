import fs from 'fs';
import { leerOAuthClient, OAUTH_TOKEN_PATH } from './config';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 30_000;

export const FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface DriveFile {
	id: string;
	name: string;
	mimeType: string;
	/** Solo lo tienen los archivos binarios (no carpetas ni documentos de Google). */
	md5Checksum?: string;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

export async function pedirToken(params: Record<string, string>): Promise<any> {
	const { client_id, client_secret } = leerOAuthClient();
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

async function accessToken(): Promise<string> {
	if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
	const { refresh_token } = JSON.parse(fs.readFileSync(OAUTH_TOKEN_PATH, 'utf8'));
	const json = await pedirToken({ grant_type: 'refresh_token', refresh_token });
	cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
	return cachedToken.value;
}

async function request(
	url: string,
	init: { method?: string; headers?: Record<string, string>; body?: string | Buffer } = {}
): Promise<Response> {
	const res = await fetch(url, {
		...init,
		body: typeof init.body === 'object' ? new Uint8Array(init.body) : init.body,
		headers: { ...init.headers, Authorization: `Bearer ${await accessToken()}` },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		const json: any = await res.json().catch(() => ({}));
		throw new Error(`Google Drive ${res.status}: ${json.error?.message || res.statusText}`);
	}
	return res;
}

export async function listar(parentId: string, nombre?: string): Promise<DriveFile[]> {
	const escapar = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
	let q = `'${escapar(parentId)}' in parents and trashed = false`;
	if (nombre !== undefined) q += ` and name = '${escapar(nombre)}'`;

	const files: DriveFile[] = [];
	let pageToken: string | undefined;
	do {
		const params = new URLSearchParams({
			q,
			fields: 'nextPageToken,files(id,name,mimeType,md5Checksum)',
			orderBy: 'createdTime',
			pageSize: '1000',
			...(pageToken ? { pageToken } : {}),
		});
		const json: any = await (await request(`${API}?${params}`)).json();
		files.push(...json.files);
		pageToken = json.nextPageToken;
	} while (pageToken);
	return files;
}

export async function descargar(id: string): Promise<Buffer> {
	const res = await request(`${API}/${encodeURIComponent(id)}?alt=media`);
	return Buffer.from(await res.arrayBuffer());
}

export async function subir(parentId: string, name: string, mimeType: string, buffer: Buffer): Promise<void> {
	const boundary = `bot-wpp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	const metadata = JSON.stringify({ name, parents: [parentId] });
	await request(`${UPLOAD_API}?uploadType=multipart`, {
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
}

export async function crearCarpeta(parentId: string, name: string): Promise<void> {
	await request(API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
	});
}

export async function renombrar(id: string, name: string): Promise<void> {
	await request(`${API}/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name }),
	});
}
