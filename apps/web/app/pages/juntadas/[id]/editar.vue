<script setup lang="ts">
import type { DatosJuntada } from '@top/core';

definePageMeta({ permiso: ['web:juntadas.editar', 'web:juntadasajenas.editar'] });

const { id, ruta, pedido } = useJuntada();
const [{ data: juntada, refresh }, { data }] = await Promise.all([pedido, useFetch('/api/juntadas/gente')]);
const { ocupado, error, ejecutar } = useAccion();

const inicial = computed((): DatosJuntada => {
	const { titulo, fecha, hora, lugar, detalle, paraTodos, organizadores, invitados } = juntada.value!;
	return { titulo, fecha, hora, lugar, detalle, paraTodos, organizadores: organizadores.map((o) => o.id), invitados: paraTodos ? [] : invitados.map((i) => i.id) };
});
type Persona = { id: number; nombre: string };
/** Los que ya estaban se muestran igual, aunque no tengan el permiso, para poder sacarlos. */
const sumar = (lista: Persona[], estaban: Persona[]) => [...lista, ...estaban.filter((e) => !lista.some((l) => l.id === e.id))].sort((a, b) => a.nombre.localeCompare(b.nombre));
const organizan = computed(() => sumar(data.value!.organizan, juntada.value!.organizadores));
const invitables = computed(() => sumar(data.value!.invitables, juntada.value!.paraTodos ? [] : juntada.value!.invitados));
/** Solo hace falta avisar el cambio si ya se había avisado. */
const seAviso = computed(() => juntada.value?.avisos?.lista.some((a) => a.estado === 'enviado') && juntada.value.estado !== 'suspendida');

const guardar = (datos: DatosJuntada, avisar: boolean) =>
	ejecutar(async () => {
		await $fetch<unknown>(ruta, { method: 'PUT', body: { juntada: datos, avisar } });
		// El detalle comparte los datos con esta página: si no, mostraría los de antes.
		await refresh();
		await navigateTo(`/juntadas/${id}`);
	});
</script>

<template>
	<section v-if="juntada?.puedeEditar && data">
		<h1>Editar {{ juntada.titulo }}</h1>
		<JuntadasFormulario :inicial="inicial" :organizan="organizan" :invitables="invitables" :grupo="data.grupo" :aviso="seAviso ? 'cambio' : null" boton="Guardar" :error="error" :ocupado="ocupado" @guardar="guardar">
			<NuxtLink class="boton discreto" :to="`/juntadas/${id}`">Cancelar</NuxtLink>
		</JuntadasFormulario>
	</section>
	<section v-else>
		<h1>No la podés editar</h1>
		<p>La cambian solo quienes la organizan. <NuxtLink to="/juntadas">Ver las juntadas</NuxtLink></p>
	</section>
</template>
