import { abrirBase, buscarUsuario, crearUsuario, hashearClave, ponerRoles, rolBase } from '../src';

// Solo para desarrollo: crea un owner con contraseña, para entrar a la web sin el bot.
const ruta = process.env.DB_PATH;
if (process.env.NODE_ENV === 'production') throw new Error('Este script es solo para desarrollo');
if (!ruta) throw new Error('Uso: DB_PATH=/ruta/absoluta/dev.db pnpm dev:login');

const db = abrirBase(ruta);
const CLAVE = 'desarrollo';
hashearClave(CLAVE).then((hash) => {
	const usuario = buscarUsuario(db, { jid: 'dev' }) ?? crearUsuario(db, { jid: 'dev', nombre: 'Desarrollo' });
	ponerRoles(db, usuario.id, [rolBase(db, 'owner').id]);
	db.prepare("UPDATE usuarios SET estado = 'activo', clave_hash = ? WHERE id = ?").run(hash, usuario.id);
	db.close();
	console.log(`Listo. Nombre: ${usuario.nombre}, contraseña: ${CLAVE}`);
});
