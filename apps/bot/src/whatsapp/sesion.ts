import type { Db } from '@top/core';
import { BufferJSON, initAuthCreds, proto, type AuthenticationState } from '@whiskeysockets/baileys';

/**
 * La sesión de WhatsApp en la base en vez de archivos sueltos: sobrevive a que se rehaga el
 * contenedor y entra en el mismo backup.
 */
export function abrirSesion(db: Db): { auth: AuthenticationState; guardar: () => void; borrar: () => void } {
	const leerFila = db.prepare('SELECT value FROM auth_state WHERE key = ?').pluck();
	const poner = db.prepare('INSERT INTO auth_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
	const quitar = db.prepare('DELETE FROM auth_state WHERE key = ?');

	const leer = (clave: string) => {
		const valor = leerFila.get(clave) as string | undefined;
		return valor === undefined ? null : JSON.parse(valor, BufferJSON.reviver);
	};
	const escribir = (clave: string, valor: unknown) => poner.run(clave, JSON.stringify(valor, BufferJSON.replacer));
	// Cada mensaje cambia varias claves a la vez: juntas se escriben a disco una sola vez.
	const cambiar = db.transaction((datos: Record<string, Record<string, unknown> | undefined>) => {
		for (const [tipo, porId] of Object.entries(datos)) {
			for (const [id, valor] of Object.entries(porId ?? {})) {
				if (valor) escribir(`${tipo}-${id}`, valor);
				else quitar.run(`${tipo}-${id}`);
			}
		}
	});

	const creds: AuthenticationState['creds'] = leer('creds') ?? initAuthCreds();
	return {
		auth: {
			creds,
			keys: {
				get: async (tipo, ids) =>
					Object.fromEntries(
						ids.map((id) => {
							const valor = leer(`${tipo}-${id}`);
							return [id, tipo === 'app-state-sync-key' && valor ? proto.Message.AppStateSyncKeyData.fromObject(valor) : valor];
						})
					),
				set: async (datos) => cambiar(datos as Record<string, Record<string, unknown> | undefined>),
			},
		},
		guardar: () => void escribir('creds', creds),
		borrar: () => void db.prepare('DELETE FROM auth_state').run(),
	};
}
