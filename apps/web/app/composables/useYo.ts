import type { PermisoWeb } from '@top/core';

/** 'owner': solo para el owner, sin importar los permisos. */
export type AccesoPagina = PermisoWeb | 'owner';

/** El usuario de la sesión. `puede` solo decide qué mostrar: el servidor vuelve a controlar todo. */
export function useYo() {
	const pedir = useRequestFetch();
	const yo = useState<Awaited<ReturnType<typeof traer>> | undefined>('yo', () => undefined);
	const traer = () => pedir('/api/yo');
	const tiene = (acceso: AccesoPagina) =>
		acceso === 'owner' ? (yo.value?.roles.some((r) => r.clave === 'owner') ?? false) : (yo.value?.permisos.includes(acceso) ?? false);
	return {
		yo,
		cargar: async () => (yo.value = await traer()),
		/** Con varios, alcanza con uno. */
		puede: (...accesos: AccesoPagina[]) => accesos.some(tiene),
	};
}

export function mensajeDeError(error: unknown): string {
	return (error as { data?: { message?: string } })?.data?.message || 'Algo falló. Probá de nuevo.';
}
