import { leerConfig, listarBackups, recursosDelServidor, LIMITE_COPIAS } from '@top/core';

export default endpoint('web:servidor.ver', (_event, { db }) => ({
	...recursosDelServidor(db, carpetaDeDatos()),
	topeCopias: LIMITE_COPIAS,
	backups: listarBackups(carpetaDeDatos()),
	enDrive: leerConfig(db).backupEnDrive,
	hayDrive: useBiblioteca().usaDrive,
}));
