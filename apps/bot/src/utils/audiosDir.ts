import path from 'path';
import { DB_PATH } from '../db/database';
import { RAIZ } from './raiz';
import { DRIVE_ENABLED } from '../drive/config';

// Con Drive, los audios son un espejo descargado y van en data/. Sin Drive se usa
// la carpeta audios/ del repo.
export const AUDIOS_DIR = DRIVE_ENABLED
	? path.join(path.dirname(DB_PATH), 'audios')
	: path.join(RAIZ, 'audios');
