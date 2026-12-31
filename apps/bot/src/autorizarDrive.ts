/**
 * Autoriza al bot a usar tu Google Drive. Se corre una sola vez, en una PC con
 * navegador: `pnpm drive:auth`. Deja el permiso en data/google-token.json.
 */
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import { AddressInfo } from 'net';
import path from 'path';
import { GoogleDrive } from '@top/core';
import { CARPETA_DRIVE, RAIZ } from './entorno';

// Sin ./biblioteca, que abre la base: en la PC, la ruta del .env es la de Docker y no existe.
const drive = new GoogleDrive(path.join(RAIZ, 'data'));

function abrirNavegador(url: string): void {
	const [cmd, args] =
		process.platform === 'win32'
			? ['rundll32', ['url.dll,FileProtocolHandler', url]]
			: [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
	spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true })
		.on('error', () => {})
		.unref();
}

async function main() {
	if (!CARPETA_DRIVE) throw new Error('Falta DRIVE_FOLDER_ID en .env');
	const { client_id } = drive.leerCliente();
	const state = crypto.randomBytes(16).toString('hex');
	const verifier = crypto.randomBytes(32).toString('base64url');

	const server = http.createServer();
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const redirect_uri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

	const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
		client_id,
		redirect_uri,
		response_type: 'code',
		scope: 'https://www.googleapis.com/auth/drive',
		access_type: 'offline',
		prompt: 'consent',
		state,
		code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256',
	})}`;

	const codePromise = new Promise<string>((resolve, reject) => {
		server.on('request', (req, res) => {
			const params = new URL(req.url || '/', redirect_uri).searchParams;
			if (params.get('state') !== state) {
				res.writeHead(404).end();
				return;
			}
			const code = params.get('code');
			res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
			res.end(code ? 'Listo, ya podés cerrar esta pestaña y volver a la terminal.' : 'Autorización cancelada.');
			if (code) resolve(code);
			else reject(new Error(`Google no dio el permiso: ${params.get('error')}`));
		});
	});

	console.log(`Abriendo el navegador. Si no se abre, entrá a:\n\n${url}\n`);
	abrirNavegador(url);

	const code = await codePromise.finally(() => server.close());
	const { refresh_token } = await drive.pedirToken({
		grant_type: 'authorization_code',
		code,
		redirect_uri,
		code_verifier: verifier,
	});
	if (!refresh_token) throw new Error('Google no devolvió un refresh token');
	fs.writeFileSync(drive.rutaToken, JSON.stringify({ refresh_token }, null, 2), { mode: 0o600 });
	console.log('✅ Permiso guardado en data/google-token.json');

	const carpetas = (await drive.listar(CARPETA_DRIVE)).map((f) => f.name);
	if (!carpetas.includes('audios') || !carpetas.includes('memes')) {
		throw new Error('La cuenta autorizada no ve "audios" y "memes" en la carpeta de DRIVE_FOLDER_ID');
	}
	console.log('✅ El bot puede ver las carpetas audios y memes');
}

main().catch((error) => {
	console.error('❌', error.message);
	process.exit(1);
});
