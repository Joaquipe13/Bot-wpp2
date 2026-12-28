<script setup lang="ts">
const { yo } = useYo();
const { data: datosClave, refresh } = await useFetch('/api/clave');
const actual = ref('');
const clave = ref('');
// Tras entrar por WhatsApp solo se puede una vez, y por un rato: por eso se vuelve a preguntar.
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);

const guardar = () =>
	ejecutar(async () => {
		await $fetch('/api/clave', { method: 'PUT', body: { clave: clave.value, ...(datosClave.value?.pideActual && { actual: actual.value }) } });
		actual.value = '';
		clave.value = '';
		return 'Contraseña cambiada.';
	});
</script>

<template>
	<section v-if="yo">
		<h1>Mi cuenta</h1>
		<p>Entrás con el nombre <strong>{{ yo.nombre }}</strong>.</p>
		<h2>Cambiar contraseña</h2>
		<p v-if="datosClave && !datosClave.pideActual">Entraste con WhatsApp, así que podés elegir otra sin poner la actual.</p>
		<p class="ayuda">Se cierra la sesión en tus otros dispositivos.</p>
		<form class="columna" @submit.prevent="guardar">
			<input class="oculto" :value="yo.nombre" autocomplete="username" readonly tabindex="-1" aria-hidden="true" />
			<label v-if="datosClave?.pideActual">
				Contraseña actual
				<input v-model="actual" type="password" required maxlength="128" autocomplete="current-password" />
			</label>
			<ClaveNueva v-model="clave" />
			<button :disabled="ocupado">Guardar</button>
		</form>
		<p role="status">{{ aviso }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</section>
</template>
