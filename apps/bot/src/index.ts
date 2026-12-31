import { importarChistes } from '@top/core';
import path from 'path';
import { sincronizarDrive } from './biblioteca';
import { db } from './db';
import { DATOS } from './entorno';
import { asegurarOwners } from './personas';
import { recibir, recibirReaccion } from './recibir';
import { Conexion } from './whatsapp/conexion';
import { Emisor } from './whatsapp/emisor';
import { anotarCambio, anotarMensaje, anotarReaccionDelChat } from './whatsapp/estadisticas';
import { vigilar } from './whatsapp/vigilancia';

process.on('unhandledRejection', (motivo) => {
	console.error('⚠️ unhandledRejection (el bot sigue corriendo):', motivo);
});
process.on('uncaughtException', (error) => {
	console.error('⚠️ uncaughtException (el bot sigue corriendo):', error);
});

async function main() {
	asegurarOwners();
	const chistes = importarChistes(db, path.join(DATOS, 'chistes.json'));
	if (chistes) console.log(`✅ ${chistes} chistes pasados del archivo a la base`);
	void sincronizarDrive();

	const emisor = new Emisor(db);
	const conexion = new Conexion({
		conexion: (sock) => emisor.conectar(sock),
		mensaje: (sock, mensaje) => {
			recibir(mensaje, [sock.user?.id, sock.user?.lid], emisor).catch((error) => console.error('💥 Error no capturado:', error));
		},
		reaccion: (mensajeId, autor, emoji) => {
			anotarReaccionDelChat(mensajeId, autor, emoji);
			recibirReaccion(mensajeId, autor.jid, emoji);
		},
		llego: anotarMensaje,
		cambio: anotarCambio,
	});
	vigilar(conexion, emisor);

	const apagar = () => {
		conexion.cerrar();
		db.close();
		process.exit(0);
	};
	process.once('SIGTERM', apagar);
	process.once('SIGINT', apagar);
	await conexion.abrir();
}

main().catch((error) => {
	console.error('❌ Error al iniciar:', error);
	process.exit(1);
});
