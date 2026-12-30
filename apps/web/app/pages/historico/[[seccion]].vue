<script setup lang="ts">
definePageMeta({
	permiso: 'web:historico.ver',
	key: 'historico', // cambiar de pestaña no recarga la página
	validate: ({ params }) => ['', 'fim', 'pokemon'].includes(String(params.seccion ?? '')),
});

const { yo, puede } = useYo();
const route = useRoute();
const seccion = computed(() => String((route.params as { seccion?: string }).seccion || 'awards') as 'awards' | 'fim' | 'pokemon');
const pestanas = computed(() => [
	{ titulo: 'Awards', a: '/historico', activa: seccion.value === 'awards' },
	{ titulo: 'FIM', a: '/historico/fim', activa: seccion.value === 'fim' },
	{ titulo: 'Pokémon', a: '/historico/pokemon', activa: seccion.value === 'pokemon' },
]);

const pedir = useRequestFetch();
const { data, refresh } = await useAsyncData(
	'historico',
	async () => {
		const query = { cual: route.query.cual };
		if (seccion.value === 'fim') return { de: 'fim' as const, ...(await pedir('/api/historico/fim', { query })) };
		if (seccion.value === 'pokemon') return { de: 'pokemon' as const, ...(await pedir('/api/historico/pokemon', { query })) };
		return { de: 'awards' as const, ...(await pedir('/api/historico/awards', { query })) };
	},
	{ watch: [seccion, () => route.query.cual] },
);
const { ocupado, error, ejecutar } = useAccion(refresh);
const combate = useTemplateRef('combate');

/** Todas las ediciones de esta pestaña, y la que se está viendo. */
const ediciones = computed(() => {
	const d = data.value;
	if (!d?.historico) return { lista: [], actual: null };
	if (d.de === 'awards') return { lista: d.historico.anios.map((anio) => ({ cual: anio, titulo: String(anio) })), actual: { id: d.historico.id, cual: d.historico.anio, titulo: `Awards ${d.historico.anio}` } };
	const [lista, actual] = d.de === 'fim' ? [d.historico.concursos, d.historico.resultado] : [d.historico.torneos, d.historico.cuadro];
	return { lista: lista.map((e) => ({ cual: e.id, titulo: e.nombre })), actual: { id: actual.id, cual: actual.id, titulo: actual.nombre } };
});

const conAnio = (fecha: string) => `${fechaLarga(fecha)} de ${fecha.slice(0, 4)}`;
const borrar = () => {
	const { id, titulo } = ediciones.value.actual!;
	if (!confirm(`¿Borrar ${titulo} del histórico? No se puede deshacer.`)) return;
	return ejecutar(async () => void (await $fetch<unknown>(`/api/${data.value!.de}/${id}`, { method: 'DELETE' })));
};
/** Si se vuelve a abrir un combate, el torneo sale de acá. */
async function trasElCombate() {
	const antes = ediciones.value.actual?.id;
	await refresh();
	if (ediciones.value.actual?.id !== antes) await navigateTo('/pokemon');
}
</script>

<template>
	<section>
		<h1>Histórico</h1>
		<PestanasPagina :pestanas="pestanas" />
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<template v-if="data">
			<p v-if="!data.historico">{{ { awards: 'Todavía no se publicó ninguna edición.', fim: 'Todavía no se reveló ningún concurso.', pokemon: 'Todavía no terminó ningún torneo.' }[data.de] }}</p>
			<nav v-if="ediciones.lista.length > 1" class="linea filtros" aria-label="Ediciones">
				<NuxtLink v-for="e in ediciones.lista" :key="e.cual" :to="{ path: route.path, query: { cual: e.cual } }" :aria-current="e.cual === ediciones.actual?.cual ? 'page' : undefined">{{ e.titulo }}</NuxtLink>
			</nav>

			<HistoricoAwards v-if="data.de === 'awards' && data.historico" :historico="data.historico" />
			<template v-else-if="data.de === 'fim' && data.historico">
				<h2>{{ data.historico.resultado.nombre }}</h2>
				<p>{{ conAnio(data.historico.resultado.fecha) }}</p>
				<FimTabla :resultado="data.historico.resultado" />
			</template>
			<template v-else-if="data.de === 'pokemon' && data.historico">
				<h2>{{ data.historico.cuadro.nombre }}</h2>
				<p>{{ conAnio(data.historico.cuadro.fecha) }}. 🏆 Ganó <strong>{{ data.historico.cuadro.campeon }}</strong>.</p>
				<PokemonLlaves :cuadro="data.historico.cuadro" :yo="yo?.id" @elegir="combate?.abrir($event)" />
				<p class="ayuda">Tocá un combate para ver el detalle y las pruebas.</p>
				<PokemonModalCombate ref="combate" :cuadro="data.historico.cuadro" :refrescar="trasElCombate" />
			</template>
			<div v-if="data.historico && puede(`web:${data.de}.borrar`)" class="linea separada-arriba"><button class="discreto" :disabled="ocupado" @click="borrar">Borrar {{ ediciones.actual?.titulo }}</button></div>
		</template>
	</section>
</template>
