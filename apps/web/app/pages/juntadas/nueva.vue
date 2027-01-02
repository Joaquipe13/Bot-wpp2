<script setup lang="ts">
import type { DatosJuntada } from '@top/core';

definePageMeta({ permiso: 'web:juntadas.crear' });

const { yo } = useYo();
const { query } = useRoute();
const { data } = await useFetch('/api/juntadas/gente');
const { ocupado, error, ejecutar } = useAccion();

const inicial: DatosJuntada = {
	titulo: '',
	fecha: String(query.fecha ?? ''),
	hora: '21:00',
	lugar: '',
	detalle: '',
	paraTodos: true,
	organizadores: [yo.value!.id],
	invitados: [],
};
const crear = (juntada: DatosJuntada, avisar: boolean) =>
	ejecutar(async () => {
		const { id } = await $fetch('/api/juntadas', { method: 'POST', body: { juntada, avisar } });
		await navigateTo(`/juntadas/${id}`);
	});
</script>

<template>
	<section v-if="data">
		<h1>Armar una juntada</h1>
		<JuntadasFormulario :inicial="inicial" :organizan="data.organizan" :invitables="data.invitables" :grupo="data.grupo" aviso="invitacion" boton="Crear" :error="error" :ocupado="ocupado" @guardar="crear">
			<NuxtLink class="boton discreto" to="/juntadas">Cancelar</NuxtLink>
		</JuntadasFormulario>
	</section>
</template>
