declare module '#app' {
	interface PageMeta {
		/** Con varios, alcanza con uno. */
		permiso?: AccesoPagina | AccesoPagina[];
	}
}

export default defineNuxtRouteMiddleware(async (to) => {
	const { yo, cargar, puede } = useYo();
	if (yo.value === undefined) await cargar();
	if (to.path === '/login' || to.path === '/registro') return yo.value ? navigateTo(rutaLocal(to.query.volver)) : undefined;
	if (!yo.value) return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { volver: to.fullPath } });
	if (to.meta.permiso && !puede(...[to.meta.permiso as AccesoPagina | AccesoPagina[]].flat())) return navigateTo('/');
});
