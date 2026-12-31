<script setup lang="ts">
/** Las tres competencias y, en cada una, la de este año o las que ya terminaron. */
const { puede } = useYo();
const route = useRoute();
/** La última que coincide: en `/awards/pokemon` también se está en `/awards`. */
const actual = computed(() => COMPETENCIAS.findLast((c) => `${route.path}/`.startsWith(`${c.a}/`)) ?? COMPETENCIAS[0]);
const enHistorico = computed(() => route.path.endsWith('/historico'));
</script>

<template>
	<PestanasPagina :pestanas="COMPETENCIAS.filter((c) => puede(c.ver)).map((c) => ({ ...c, activa: c.a === actual.a }))" />
	<nav class="segmentos separada" :aria-label="actual.titulo">
		<NuxtLink :to="actual.a" :aria-current="enHistorico ? undefined : 'page'">Este año</NuxtLink>
		<NuxtLink :to="`${actual.a}/historico`" :aria-current="enHistorico ? 'page' : undefined">Histórico</NuxtLink>
	</nav>
</template>
