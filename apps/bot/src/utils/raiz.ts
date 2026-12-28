import path from 'path';
import dotenv from 'dotenv';

/** Raíz del repo (en Docker, /app): ahí están .env, data/ y audios/. */
export const RAIZ = path.resolve(__dirname, '../../../..');

dotenv.config({ path: path.join(RAIZ, '.env') });
