import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

// Relativo al código (no a DB_PATH) para que la autorización se pueda correr en
// la PC aunque el .env tenga la ruta de Docker. En el contenedor es /app/data.
const DATA_DIR = path.resolve(__dirname, '../../data');

export const OAUTH_CLIENT_PATH = path.join(DATA_DIR, 'google-oauth.json');
export const OAUTH_TOKEN_PATH = path.join(DATA_DIR, 'google-token.json');
export const DRIVE_FOLDER_ID = (process.env.DRIVE_FOLDER_ID || '').trim();

const faltantes = [OAUTH_CLIENT_PATH, OAUTH_TOKEN_PATH].filter((f) => !fs.existsSync(f));

/** Sin DRIVE_FOLDER_ID o sin credenciales, el bot trabaja solo con archivos locales. */
export const DRIVE_ENABLED = DRIVE_FOLDER_ID !== '' && faltantes.length === 0;

export function motivoDriveDesactivado(): string {
	if (!DRIVE_FOLDER_ID) return 'falta DRIVE_FOLDER_ID en .env';
	return `falta ${faltantes.map((f) => path.basename(f)).join(' y ')} en data/`;
}

export interface OAuthClient {
	client_id: string;
	client_secret: string;
}

export function leerOAuthClient(): OAuthClient {
	const json = JSON.parse(fs.readFileSync(OAUTH_CLIENT_PATH, 'utf8'));
	if (!json.installed?.client_id || !json.installed?.client_secret) {
		throw new Error('google-oauth.json no es un cliente OAuth de tipo "App de escritorio"');
	}
	return json.installed;
}
