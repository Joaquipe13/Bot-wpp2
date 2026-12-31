<script setup lang="ts">
const props = defineProps<{ datos: DatosChat<'palabras'> }>();
const sola = computed(() => props.datos.de !== null);

const palabra = ref('');
const encontrado = ref<Awaited<ReturnType<typeof traer>> | null>(null);
const traer = () => $fetch('/api/chat/palabra', { query: { palabra: palabra.value, periodo: props.datos.periodo } });
const { ocupado, error, ejecutar } = useAccion();
const buscar = () => ejecutar(async () => void (encontrado.value = await traer()));
// Con otro período el resultado es otro.
watch(() => props.datos.periodo, () => encontrado.value && buscar());
const tope = computed(() => Math.max(1, ...(encontrado.value?.personas ?? []).map((p) => p.n)));
</script>

<template>
	<h2>¿Quién dice más…?</h2>
	<form class="linea" @submit.prevent="buscar">
		<label>Palabra o emoji <input v-model="palabra" required maxlength="60" autocapitalize="off" /></label>
		<button :disabled="ocupado">Buscar</button>
	</form>
	<p v-if="error" class="error" role="alert">{{ error }}</p>
	<div role="status">
		<p v-if="encontrado && !encontrado.total">Nadie escribió «{{ encontrado.buscado }}» en este período.</p>
		<figure v-else-if="encontrado" class="grafico">
			<figcaption>«{{ encontrado.buscado }}»: en {{ encontrado.total === 1 ? '1 mensaje' : `${enMiles(encontrado.total)} mensajes` }}</figcaption>
			<ul class="barras"><li v-for="p in encontrado.personas" :key="p.nombre"><span>{{ p.nombre }}</span><span class="riel"><i :style="{ width: `${(p.n / tope) * 100}%` }" /><b>{{ enMiles(p.n) }}</b></span></li></ul>
		</figure>
	</div>

	<h2>Palabras más usadas</h2>
	<p class="ayuda">En cuántos mensajes aparece cada una. No están las que usa todo el mundo, como «que» o «para».</p>
	<ChatTerminos columna="Palabra" :filas="datos.palabras" :sola="sola" vacio="Todavía no hay palabras." />
	<template v-if="datos.tipicas.length">
		<h2>{{ sola ? 'Sus palabras típicas' : 'La palabra típica de cada uno' }}</h2>
		<p class="ayuda">Las que usa mucho más que el resto.</p>
		<div class="tabla con-nombres"><table>
			<tbody><tr v-for="t in datos.tipicas" :key="t.id"><th scope="row">{{ t.nombre }}</th><td class="termino"><span v-for="(p, i) in t.palabras" :key="p.texto"><strong v-if="i === 0">{{ p.texto }}</strong><template v-else>, {{ p.texto }}</template></span></td></tr></tbody>
		</table></div>
	</template>
	<h2>Emojis más usados</h2>
	<ChatTerminos columna="Emoji" :filas="datos.emojis" :sola="sola" vacio="Todavía no usaron ninguno." />
	<h2>Mensajes más repetidos</h2>
	<ChatTerminos columna="Mensaje" :filas="datos.frases" :sola="sola" vacio="Todavía no hay mensajes de texto." />
	<h2>Páginas que más pasan</h2>
	<ChatTerminos columna="Página" :filas="datos.links" :sola="sola" vacio="Todavía no pasaron ningún link." />
	<template v-if="datos.largos.length">
		<h2>Los mensajes más largos</h2>
		<ul class="mensajes">
			<li v-for="(m, i) in datos.largos" :key="i"><p class="texto">{{ m.texto }}</p><p class="ayuda">{{ m.nombre }}, {{ diaCorto(m.fecha) }}. {{ m.palabras === 1 ? '1 palabra' : `${enMiles(m.palabras)} palabras` }}</p></li>
		</ul>
	</template>
</template>
