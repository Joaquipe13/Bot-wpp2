<script setup lang="ts">
const { yo } = useYo();
const clave = ref('');
const ver = ref(false);
const guardando = ref(false);
const guardada = ref(false);
const error = ref('');

async function guardar() {
	error.value = '';
	guardada.value = false;
	guardando.value = true;
	try {
		await $fetch('/api/clave', { method: 'PUT', body: { clave: clave.value } });
		clave.value = '';
		guardada.value = true;
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		guardando.value = false;
	}
}
</script>

<template>
	<section v-if="yo">
		<h1>Mi cuenta</h1>
		<p>Entrás con el nombre <strong>{{ yo.nombre }}</strong>.</p>
		<h2>Cambiar contraseña</h2>
		<p class="ayuda">Se cierra la sesión en tus otros dispositivos.</p>
		<form class="columna" @submit.prevent="guardar">
			<input class="oculto" :value="yo.nombre" autocomplete="username" readonly tabindex="-1" aria-hidden="true" />
			<label>
				Contraseña nueva (8 caracteres o más)
				<input v-model="clave" :type="ver ? 'text' : 'password'" required minlength="8" maxlength="128" autocomplete="new-password" />
			</label>
			<label class="tilde"><input v-model="ver" type="checkbox" /> Mostrar contraseña</label>
			<button :disabled="guardando">Guardar</button>
		</form>
		<p role="status">{{ guardada ? 'Contraseña cambiada.' : '' }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</section>
</template>
