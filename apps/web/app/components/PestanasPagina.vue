<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

export interface Pestana {
	titulo: string;
	a: RouteLocationRaw;
	activa: boolean;
}
defineProps<{ pestanas: Pestana[] }>();
</script>

<template>
	<nav v-if="pestanas.length > 1" class="pestanas" aria-label="Secciones">
		<NuxtLink v-for="p in pestanas" :key="p.titulo" :to="p.a" :aria-current="p.activa ? 'page' : undefined">{{ p.titulo }}</NuxtLink>
	</nav>
</template>
