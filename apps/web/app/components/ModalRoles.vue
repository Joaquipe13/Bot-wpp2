<script setup lang="ts">
import type { Rol } from '@top/core';

/** Los que esta persona puede dar. */
defineProps<{ roles: Rol[] }>();
const emit = defineEmits<{ guardados: [] }>();

const dialogo = ref<HTMLDialogElement>();
const usuario = ref<{ id: number; nombre: string }>();
const elegidos = ref<number[]>([]);
const error = ref('');
const guardando = ref(false);

defineExpose({
	abrir(u: { id: number; nombre: string; roles: Rol[] }) {
		usuario.value = u;
		elegidos.value = u.roles.map((r) => r.id);
		error.value = '';
		dialogo.value?.showModal();
	},
});

async function guardar() {
	error.value = '';
	guardando.value = true;
	try {
		await $fetch(`/api/usuarios/${usuario.value!.id}`, { method: 'PATCH', body: { roles: elegidos.value } });
		dialogo.value?.close();
		emit('guardados');
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		guardando.value = false;
	}
}
</script>

<template>
	<dialog ref="dialogo" class="modal" aria-labelledby="titulo-roles">
		<form @submit.prevent="guardar">
			<h2 id="titulo-roles">Roles de {{ usuario?.nombre }}</h2>
			<p class="ayuda">Con más de uno, tiene los permisos de todos. En la jerarquía cuenta el más alto.</p>
			<div class="columna">
				<label v-for="r in roles" :key="r.id" class="tilde"><input v-model="elegidos" type="checkbox" :value="r.id" />{{ r.nombre }}</label>
			</div>
			<p v-if="error" class="error" role="alert">{{ error }}</p>
			<div class="linea pie">
				<button :disabled="guardando || !elegidos.length">Guardar</button>
				<button type="button" class="discreto" @click="dialogo?.close()">Cancelar</button>
			</div>
		</form>
	</dialog>
</template>
