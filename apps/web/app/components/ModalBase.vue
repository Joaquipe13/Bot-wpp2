<script setup lang="ts">
/** Un diálogo con formulario. Se cierra con Esc o Cancelar, y solo si salió bien al guardar. */
withDefaults(defineProps<{ titulo: string; error?: string; ocupado?: boolean; listo?: boolean; boton?: string }>(), { listo: true });
const emit = defineEmits<{ guardar: [] }>();
const dialogo = ref<HTMLDialogElement>();
const id = useId();
defineExpose({ abrir: () => nextTick(() => dialogo.value?.showModal()), cerrar: () => dialogo.value?.close() });
</script>

<template>
	<dialog ref="dialogo" class="modal" :aria-labelledby="id">
		<form @submit.prevent="emit('guardar')">
			<h2 :id="id">{{ titulo }}</h2>
			<slot />
			<p v-if="error" class="error" role="alert">{{ error }}</p>
			<div class="linea pie">
				<button :disabled="ocupado || !listo">{{ boton ?? 'Guardar' }}</button>
				<button type="button" class="discreto" @click="dialogo?.close()">Cancelar</button>
				<slot name="acciones" />
			</div>
		</form>
	</dialog>
</template>
