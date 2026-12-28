import { confirmarLogin } from '@top/core';
import DatabaseManager from '../db/database';

export function loginCommand(
	codigo: string | undefined,
	quien: { jid: string; telefono: string | null; nombre?: string | null }
): string {
	if (!codigo || !/^\d{6}$/.test(codigo)) {
		throw new Error('❌ Uso: /login [código]. El código de 6 números te lo muestra la web.');
	}
	const usuario = confirmarLogin(DatabaseManager.getInstance().getDB(), codigo, quien);
	return usuario.estado === 'pendiente'
		? '✅ Listo, volvé a la web. Tu usuario queda pendiente hasta que lo apruebe un admin.'
		: `✅ Hola ${usuario.nombre}, ya podés volver a la web.`;
}
