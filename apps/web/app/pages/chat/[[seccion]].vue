<script setup lang="ts">
const SECCIONES = { '': 'Resumen', podios: 'Podios', palabras: 'Palabras', archivos: 'Fotos y stickers', horarios: 'Horarios', vinculos: 'Entre nosotros' };

definePageMeta({
	permiso: 'web:chat.ver',
	key: 'chat', // cambiar de pestaña no recarga la página
	validate: ({ params }) => ['', 'podios', 'palabras', 'archivos', 'horarios', 'vinculos'].includes(String(params.seccion ?? '')),
});

const route = useRoute();
const seccion = computed(() => String((route.params as { seccion?: string }).seccion ?? ''));
// Lo elegido está en la dirección, para que recargar no lo pierda.
const pedido = computed(() => ({ seccion: seccion.value || undefined, periodo: route.query.periodo, de: route.query.de }));
const pedir = useRequestFetch();
const { data, error, refresh, status } = await useAsyncData('chat', () => pedir('/api/chat', { query: pedido.value }));
watch(pedido, () => refresh());

const pestanas = computed(() =>
	Object.entries(SECCIONES).map(([s, titulo]) => ({ titulo, a: { path: s ? `/chat/${s}` : '/chat', query: route.query }, activa: s === seccion.value }))
);
const anios = computed(() => [...new Set((data.value?.meses ?? []).map((m) => m.slice(0, 4)))]);
const porPersona = computed(() => ['palabras', 'archivos', 'horarios'].includes(seccion.value));
const enLista = new Intl.ListFormat('es');
const huecos = computed(() => enLista.format((data.value?.huecos ?? []).map((h) => `del ${diaCorto(h.desde)} al ${diaCorto(h.hasta)}`)));
const elegir = (dato: 'periodo' | 'de', e: Event) => navigateTo({ query: { ...route.query, [dato]: (e.target as HTMLSelectElement).value || undefined } });
</script>

<template>
	<section>
		<h1>Estadísticas del chat</h1>
		<PestanasPagina :pestanas="pestanas" />
		<p v-if="error" class="error" role="alert">{{ mensajeDeError(error) }}</p>
		<template v-if="data">
			<p v-if="!data.meses.length">Todavía no hay mensajes guardados. Van a aparecer a medida que escriban en el grupo los que están registrados.</p>
			<template v-else>
				<div class="linea separada">
					<label>Período
						<select :value="route.query.periodo ?? ''" @change="elegir('periodo', $event)">
							<option value="">Siempre</option>
							<optgroup label="Año"><option v-for="a in anios" :key="a" :value="a">{{ a }}</option></optgroup>
							<optgroup label="Mes"><option v-for="m in data.meses" :key="m" :value="m">{{ mesLargo(m) }}</option></optgroup>
						</select>
					</label>
					<label v-if="porPersona">De quién
						<select :value="route.query.de ?? ''" @change="elegir('de', $event)">
							<option value="">Todos</option>
							<option v-for="g in data.filtro" :key="g.id" :value="g.id">{{ g.nombre }}</option>
						</select>
					</label>
					<span class="ayuda" role="status">{{ status === 'pending' ? 'Contando los mensajes…' : '' }}</span>
				</div>
				<div :class="{ contando: status === 'pending' }">
					<ChatResumen v-if="data.seccion === 'resumen'" :datos="data" />
					<ChatPodios v-else-if="data.seccion === 'podios'" :datos="data" />
					<ChatPalabras v-else-if="data.seccion === 'palabras'" :datos="data" />
					<ChatArchivos v-else-if="data.seccion === 'archivos'" :datos="data" @cambio="refresh()" />
					<ChatHorarios v-else-if="data.seccion === 'horarios'" :datos="data" />
					<ChatVinculos v-else :datos="data" />
				</div>
				<p class="ayuda">Muestra solo a los que están registrados. Los mensajes de los demás se guardan, y aparecen cuando se registran.<template v-if="data.completoDesde"> Las reacciones, las respuestas y los reenviados, desde el {{ diaCorto(data.completoDesde) }}: lo anterior salió de un chat exportado, que no los trae.</template><template v-if="data.huecos.length"> Faltan los mensajes {{ huecos }}, que no estaban en ese chat.</template></p>
			</template>
		</template>
	</section>
</template>
