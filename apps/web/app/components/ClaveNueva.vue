<script setup lang="ts">
/** Contraseña nueva y su repetición. El formulario no se envía si no son iguales. */
const clave = defineModel<string>({ required: true });
const repetida = ref('');
const ver = ref(false);
const campo = useTemplateRef('campo');

watch([clave, repetida], () => {
	if (!clave.value) repetida.value = '';
	campo.value?.setCustomValidity(clave.value === repetida.value ? '' : 'Las contraseñas no son iguales.');
}, { flush: 'post' });
const distintas = computed(() => repetida.value !== '' && !clave.value.startsWith(repetida.value));
</script>

<template>
	<label>
		Contraseña nueva (más de 4 caracteres)
		<input v-model="clave" :type="ver ? 'text' : 'password'" required minlength="5" maxlength="128" autocomplete="new-password" />
	</label>
	<label>
		Repetir contraseña
		<input ref="campo" v-model="repetida" :type="ver ? 'text' : 'password'" required maxlength="128" autocomplete="new-password" />
		<span v-if="distintas" class="error" role="status">Las contraseñas no son iguales.</span>
	</label>
	<label class="tilde"><input v-model="ver" type="checkbox" /> Mostrar contraseña</label>
</template>
