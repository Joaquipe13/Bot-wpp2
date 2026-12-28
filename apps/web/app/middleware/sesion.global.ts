declare module '#app' {
	interface PageMeta {
		permiso?: AccesoPagina;
	}
}

export default defineNuxtRouteMiddleware(async (to) => {
	const { yo, cargar, puede } = useYo();
	if (yo.value === undefined) await cargar();
	if (to.path === '/login' || to.path === '/registro') return yo.value ? navigateTo('/') : undefined;
	if (!yo.value) return navigateTo('/login');
	if (to.meta.permiso && !puede(to.meta.permiso as AccesoPagina)) return navigateTo('/');
});
