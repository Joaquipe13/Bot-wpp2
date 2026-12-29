<script setup lang="ts">
definePageMeta({
	permiso: ['web:top.ver', 'web:campeones.ver'],
	key: 'top', // cambiar de pestaña no recarga la página
	validate: ({ params }) => ['', 'pala', 'graficos', 'numeros', 'campeones'].includes(String(params.seccion ?? '')),
	middleware: (to) => {
		const { puede } = useYo();
		const campeones = to.params.seccion === 'campeones';
		if (campeones && !puede('web:campeones.ver')) return navigateTo('/top');
		if (!campeones && !puede('web:top.ver')) return navigateTo('/top/campeones');
		if (to.params.seccion === 'pala' && !puede('web:finales.ver', 'web:misfinales.ver')) return navigateTo('/top');
	},
});

const SECCIONES = { antipala: 'Antipala', pala: 'Pala', graficos: 'Gráficos', numeros: 'Estadísticas' };
type Seccion = keyof typeof SECCIONES;

const { puede } = useYo();
const route = useRoute();
const parte = computed(() => String((route.params as { seccion?: string }).seccion ?? ''));
const enCampeones = computed(() => parte.value === 'campeones');
const seccion = computed(() => (parte.value || 'antipala') as Seccion);

const pedido = computed(() => ({ anio: route.query.anio, seccion: seccion.value, ...(seccion.value === 'graficos' && { torneo: route.query.torneo }) }));
const pedir = useRequestFetch();
const { data, refresh } = await useAsyncData('top', () => pedir('/api/top', { query: pedido.value }), { immediate: !enCampeones.value });
// Cada pestaña trae lo suyo. Mientras llega se sigue viendo la anterior.
watch([pedido, enCampeones], () => !enCampeones.value && refresh());

const pestanas = computed(() => {
	const { anio } = route.query;
	return [
		...(puede('web:top.ver')
			? Object.entries(SECCIONES)
					.filter(([s]) => s !== 'pala' || puede('web:finales.ver', 'web:misfinales.ver'))
					.map(([s, titulo]) => ({
						titulo,
						a: { path: s === 'antipala' ? '/top' : `/top/${s}`, query: { anio } },
						activa: !enCampeones.value && s === seccion.value,
					}))
			: []),
		...(puede('web:campeones.ver') ? [{ titulo: 'Campeones', a: { path: '/top/campeones', query: { anio } }, activa: enCampeones.value }] : []),
	];
});
</script>

<template>
	<section>
		<h1>{{ enCampeones ? 'Campeones' : `Top ${data?.anio ?? ''}` }}</h1>
		<PestanasPagina :pestanas="pestanas" />
		<TopCampeones v-if="enCampeones" />
		<template v-else-if="data">
			<p v-if="!data.anios.length">Todavía no hay cuatrimestres cargados en el calendario.</p>
			<template v-else>
				<ElegirAnio :anio="data.anio" :anios="data.anios" />
				<TopAntipala v-if="data.seccion === 'antipala'" :top="data" @cambio="refresh()" />
				<TopPala v-else-if="data.pala" :top="data" :pala="data.pala" @cambio="refresh()" />
				<TopGraficos v-else-if="data.evolucion" :top="data" :evolucion="data.evolucion" />
				<TopNumeros v-else-if="data.numeros" :anio="data.anio" :numeros="data.numeros" />
			</template>
		</template>
	</section>
</template>
