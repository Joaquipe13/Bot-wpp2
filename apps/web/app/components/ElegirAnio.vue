<script setup lang="ts">
defineProps<{ anio: number; anios: number[] }>();
const route = useRoute();
</script>

<template>
	<div class="linea" role="group" aria-label="Año">
		<NuxtLink
			v-for="a in anios" :key="a"
			class="boton discreto" :class="{ elegido: a === anio }" :aria-current="a === anio ? 'true' : undefined"
			:to="{ path: route.path, query: { ...route.query, anio: a } }"
		>{{ a }}</NuxtLink>
	</div>
</template>
