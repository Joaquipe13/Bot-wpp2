<script setup lang="ts">
definePageMeta({ permiso: 'web:sugerencias.enviar' });

const { yo } = useYo();
const { data: sugerencias, refresh } = await useFetch('/api/sugerencias');
const texto = ref('');
const anonima = ref(false);
const enviando = ref(false);
const enviada = ref(false);
const error = ref('');

async function enviar() {
	error.value = '';
	enviada.value = false;
	enviando.value = true;
	try {
		await $fetch('/api/sugerencias', { method: 'POST', body: { texto: texto.value, anonima: anonima.value } });
		texto.value = '';
		enviada.value = true;
		await refresh();
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		enviando.value = false;
	}
}
</script>

<template>
	<section>
		<h1>Sugerencias</h1>
		<PestanasSugerencias />
		<form class="columna sugerir" @submit.prevent="enviar">
			<label>Tu sugerencia <textarea v-model="texto" required maxlength="2000" rows="4" /></label>
			<fieldset>
				<legend class="oculto">Cómo mandarla</legend>
				<label class="tilde"><input v-model="anonima" type="radio" :value="false" /> Con mi nombre ({{ yo?.nombre }})</label>
				<label class="tilde"><input v-model="anonima" type="radio" :value="true" /> Anónima</label>
			</fieldset>
			<p v-if="anonima" class="ayuda">Los admins no ven quién la mandó. Se guarda que es tuya solo para que puedas ver la respuesta acá.</p>
			<button :disabled="enviando">Enviar</button>
		</form>
		<p role="status">{{ enviada ? 'Sugerencia enviada. La respuesta va a aparecer acá abajo.' : '' }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>

		<h2>Las que mandaste</h2>
		<p v-if="!sugerencias?.length">Todavía no mandaste ninguna.</p>
		<ul v-else class="sugerencias">
			<li v-for="s in sugerencias" :key="s.id">
				<p class="ayuda">
					<span class="etiqueta" :class="s.estado">{{ s.estado }}</span> · {{ diaDe(s.creadaEn) }}{{ s.anonima ? ' · anónima' : '' }}
				</p>
				<p class="texto">{{ s.texto }}</p>
				<p v-if="s.respuesta" class="texto respuesta"><strong>{{ s.respondidaPor }}:</strong> {{ s.respuesta }}</p>
			</li>
		</ul>
	</section>
</template>
