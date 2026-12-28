import fs from 'fs';
import os from 'os';
import path from 'path';

// Antes de importar el bot: que nada toque la base, los archivos ni el Drive de verdad.
export const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-'));
process.env.DB_PATH = path.join(carpeta, 'data.db');
process.env.DRIVE_FOLDER_ID = '';
process.env.WEB_DOMINIO = 'web.prueba';
process.on('exit', () => {
	try {
		fs.rmSync(carpeta, { recursive: true, force: true });
	} catch {
		// En Windows la base sigue abierta; la carpeta temporal la limpia el sistema.
	}
});
