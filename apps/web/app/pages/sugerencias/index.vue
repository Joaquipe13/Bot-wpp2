<script setup lang="ts">
definePageMeta({ permiso: 'web:sugerencias.ver' });

const { yo, puede } = useYo();
const { data: sugerencias, refresh } = await useFetch('/api/sugerencias');
const texto = ref('');
const anonima = ref(false);
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);

const enviar = () =>
	ejecutar(async () => {
		await $fetch('/api/sugerencias', { method: 'POST', body: { texto: texto.value, anonima: anonima.value } });
		texto.value = '';
		return 'Sugerencia enviada. La respuesta va a aparecer acá abajo.';
	});
</script>

<template>
	<section>
		<h1>Sugerencias</h1>
		<form v-if="puede('web:sugerencias.crear')" class="columna sugerir" @submit.prevent="enviar">
			<label>Tu sugerencia <textarea v-model="texto" required maxlength="2000" rows="4" /></label>
			<fieldset>
				<legend class="oculto">Cómo mandarla</legend>
				<label class="tilde"><input v-model="anonima" type="radio" :value="false" /> Con mi nombre ({{ yo?.nombre }})</label>
				<label class="tilde"><input v-model="anonima" type="radio" :value="true" /> Anónima</label>
			</fieldset>
			<p v-if="anonima" class="ayuda">Los admins no ven quién la mandó. Se guarda que es tuya solo para que puedas ver la respuesta acá.</p>
			<button :disabled="ocupado">Enviar</button>
		</form>
		<p role="status">{{ aviso }}</p>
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
