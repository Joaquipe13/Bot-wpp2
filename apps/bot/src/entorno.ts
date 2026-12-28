import path from 'path';
import dotenv from 'dotenv';

/** Raíz del repo (en Docker, /app): ahí están .env, data/ y audios/. */
export const RAIZ = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(RAIZ, '.env') });

export const RUTA_BASE = process.env.DB_PATH || path.join(RAIZ, 'data', 'data.db');
/** Donde están la base, el espejo de Drive y el QR. */
export const DATOS = path.dirname(RUTA_BASE);

/** "https://…", o null si la web no está publicada. */
export const WEB = process.env.WEB_DOMINIO ? `https://${process.env.WEB_DOMINIO}` : null;
export const CARPETA_DRIVE = (process.env.DRIVE_FOLDER_ID || '').trim();
