<script setup lang="ts">
const { yo } = useYo();
const { data: datosClave, refresh } = await useFetch('/api/clave');
const actual = ref('');
const clave = ref('');
const guardando = ref(false);
const guardada = ref(false);
const error = ref('');

async function guardar() {
	error.value = '';
	guardada.value = false;
	guardando.value = true;
	try {
		await $fetch('/api/clave', { method: 'PUT', body: { clave: clave.value, ...(datosClave.value?.pideActual && { actual: actual.value }) } });
		actual.value = '';
		clave.value = '';
		guardada.value = true;
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		// Tras entrar por WhatsApp solo se puede una vez, y por un rato.
		await refresh();
		guardando.value = false;
	}
}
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
			<button :disabled="guardando">Guardar</button>
		</form>
		<p role="status">{{ guardada ? 'Contraseña cambiada.' : '' }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</section>
</template>
