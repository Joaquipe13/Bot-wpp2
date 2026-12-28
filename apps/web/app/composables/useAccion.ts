/**
 * Para los botones que guardan algo: evita el doble clic y deja a mano qué pasó.
 * `despues` corre siempre, también si falló, para volver a mostrar lo que está guardado.
 */
export function useAccion(despues?: () => Promise<unknown>) {
	const ocupado = ref(false);
	const error = ref('');
	const aviso = ref('');

	/** Lo que devuelva `accion` es el mensaje a mostrar. Devuelve si salió bien. */
	async function ejecutar(accion: () => Promise<string | void>): Promise<boolean> {
		error.value = '';
		aviso.value = '';
		ocupado.value = true;
		try {
			const mensaje = await accion();
			await despues?.();
			aviso.value = mensaje ?? '';
			return true;
		} catch (e) {
			error.value = mensajeDeError(e);
			await despues?.();
			return false;
		} finally {
			ocupado.value = false;
		}
	}
	return { ocupado, error, aviso, ejecutar };
}
