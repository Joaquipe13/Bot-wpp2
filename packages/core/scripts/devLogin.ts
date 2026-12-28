import { abrirBase, confirmarLogin } from '../src';

// Solo para desarrollo: hace lo que haría el bot al recibir "/login CODIGO" y te deja como owner.
const ruta = process.env.DB_PATH;
const codigo = process.argv[2];
if (process.env.NODE_ENV === 'production') throw new Error('Este script es solo para desarrollo');
if (!ruta || !codigo) throw new Error('Uso: DB_PATH=/ruta/absoluta/dev.db pnpm dev:login CODIGO');

const db = abrirBase(ruta);
const usuario = confirmarLogin(db, codigo, { jid: 'dev@local', nombre: 'Desarrollo' });
db.prepare("UPDATE usuarios SET rol = 'owner', estado = 'activo' WHERE id = ?").run(usuario.id);
db.close();
console.log('Listo, volvé al navegador.');
