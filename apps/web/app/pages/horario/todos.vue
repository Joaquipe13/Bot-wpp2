<script setup lang="ts">
definePageMeta({ permiso: 'web:horario.otros' });

const route = useRoute();
// El año, el cuatrimestre y la persona están en la dirección, para que recargar no los pierda.
const { data } = await useFetch('/api/horario/todos', {
	query: { anio: computed(() => route.query.anio), cuatri: computed(() => route.query.cuatri), de: computed(() => route.query.de) },
});
</script>

<template>
	<section v-if="data">
		<h1>Horarios {{ data.anio }}</h1>
		<PestanasHorario />
		<ElegirAnio :anio="data.anio" :anios="data.anios" />
		<p v-if="!data.elegido">Todavía nadie cargó su horario {{ data.anio }}.</p>
		<template v-else>
			<nav class="linea filtros" aria-label="Horario de cada uno">
				<NuxtLink v-for="t in data.toperos" :key="t.id" :to="{ query: { ...route.query, de: t.id } }" :aria-current="t.id === data.elegido.id ? 'page' : undefined">{{ t.nombre }}</NuxtLink>
			</nav>
			<ElegirCuatrimestre :cuatrimestre="data.cuatrimestre" />
			<GrillaHorario v-if="data.clases.length" :modulos="data.modulos" :clases="data.clases" />
			<p v-else>{{ data.elegido.nombre }} no cursó nada en este cuatrimestre.</p>
		</template>
	</section>
</template>
