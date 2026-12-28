import type { Permiso } from '@top/core';

/** El usuario de la sesión. `puede` solo decide qué mostrar: el servidor vuelve a controlar todo. */
export function useYo() {
	const pedir = useRequestFetch();
	const yo = useState<Awaited<ReturnType<typeof traer>> | undefined>('yo', () => undefined);
	const traer = () => pedir('/api/yo');
	return {
		yo,
		cargar: async () => (yo.value = await traer()),
		puede: (permiso: Permiso) => yo.value?.permisos.includes(permiso) ?? false,
	};
}

export function mensajeDeError(error: unknown): string {
	return (error as { data?: { message?: string } })?.data?.message || 'Algo falló. Probá de nuevo.';
}
