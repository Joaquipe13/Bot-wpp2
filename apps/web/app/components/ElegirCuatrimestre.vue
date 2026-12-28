<script setup lang="ts">
defineProps<{ cuatrimestre: '1C' | '2C' }>();
const route = useRoute();
const OPCIONES = { '1C': 'Primer cuatrimestre', '2C': 'Segundo cuatrimestre' };
</script>

<template>
	<nav class="linea filtros" aria-label="Cuatrimestre">
		<NuxtLink
			v-for="(titulo, c) in OPCIONES" :key="c" :aria-current="c === cuatrimestre ? 'page' : undefined"
			:to="{ path: route.path, query: { ...route.query, cuatri: c } }"
		>{{ titulo }}</NuxtLink>
	</nav>
</template>
