<script setup lang="ts">
/** Con `siempre` se puede no elegir ninguno. */
defineProps<{ anio: number | null; anios: number[]; siempre?: boolean }>();
const route = useRoute();
</script>

<template>
	<div class="linea" role="group" aria-label="Año">
		<NuxtLink
			v-for="a in siempre ? [null, ...anios] : anios" :key="a ?? 0"
			class="boton discreto chico" :class="{ elegido: a === anio }" :aria-current="a === anio ? 'true' : undefined"
			:to="{ path: route.path, query: { ...route.query, anio: a ?? undefined } }"
		>{{ a ?? 'Siempre' }}</NuxtLink>
	</div>
</template>
