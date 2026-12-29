<script setup lang="ts">
const { puede } = useYo();
const { data: chistes, refresh } = await useFetch('/api/chistes');
const texto = ref('');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);

const guardar = () =>
	ejecutar(async () => {
		await $fetch('/api/chistes', { method: 'POST', body: { texto: texto.value } });
		texto.value = '';
		return 'Chiste guardado.';
	});
function borrar(id: number) {
	if (!confirm('¿Borrar este chiste?')) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`/api/chistes/${id}`, { method: 'DELETE' });
		return 'Chiste borrado.';
	});
}
</script>

<template>
	<p class="ayuda">Los que cuenta el bot con /chiste.</p>
	<form v-if="puede('web:chistes.crear')" class="columna sugerir" @submit.prevent="guardar">
		<label>Chiste nuevo <textarea v-model="texto" required maxlength="2000" rows="3" /></label>
		<button :disabled="ocupado">Guardar</button>
	</form>
	<p v-if="error" class="error" role="alert">{{ error }}</p>
	<p v-if="aviso" role="status">{{ aviso }}</p>
	<p v-if="!chistes?.length">Todavía no hay ninguno.</p>
	<ul v-else class="lista">
		<li v-for="c in chistes" :key="c.id">
			<span class="nombre texto">{{ c.texto }}<span v-if="c.autor" class="ayuda"><br />{{ c.autor }}</span></span>
			<button v-if="puede('web:chistes.borrar')" class="discreto chico" :disabled="ocupado" @click="borrar(c.id)">Borrar</button>
		</li>
	</ul>
</template>
