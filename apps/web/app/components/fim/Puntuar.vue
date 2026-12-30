<script setup lang="ts">
import type { VistaFim } from '@top/core';

/** Las notas de un jurado: se elige a alguien y se puntúan todos los criterios juntos. */
const props = defineProps<{ fim: VistaFim }>();
const emit = defineEmits<{ cambio: [] }>();
const { ocupado, error, aviso, ejecutar } = useAccion();

const criterios = computed(() => props.fim.grupos.flatMap((g) => g.criterios));
const lista = (id: number) => Object.keys(props.fim.misNotas?.[id] ?? {}).length === criterios.value.length;
const faltan = computed(() => props.fim.competidores.filter((c) => !lista(c.id)));
const elegido = ref<number | null>(faltan.value[0]?.id ?? props.fim.competidores[0]?.id ?? null);
const quien = computed(() => props.fim.competidores.find((c) => c.id === elegido.value));

const notas = ref<Record<number, number | ''>>({});
const cargar = () => (notas.value = Object.fromEntries(criterios.value.map((c) => [c.id, props.fim.misNotas?.[elegido.value!]?.[c.id] ?? ''])));
watch(elegido, cargar, { immediate: true });

const guardar = () =>
	ejecutar(async () => {
		const { id, nombre } = quien.value!;
		await $fetch<unknown>(`/api/fim/${props.fim.id}/notas`, { method: 'PUT', body: { competidorId: id, notas: notas.value } });
		emit('cambio');
		const sigue = faltan.value.find((c) => c.id !== id);
		if (sigue) elegido.value = sigue.id;
		return `Guardaste las notas de ${nombre}.${sigue ? ` Sigue ${sigue.nombre}.` : ' Ya puntuaste a todos.'}`;
	});
</script>

<template>
	<p class="ayuda">Solo vos ves tus notas. Las podés cambiar hasta que se revele el ganador.</p>
	<div class="pinceles" role="group" aria-label="A quién puntuar">
		<label v-for="c in fim.competidores" :key="c.id" class="pincel"><input v-model="elegido" type="radio" name="competidor" :value="c.id" />{{ c.nombre }}{{ lista(c.id) ? ' ✅' : '' }}</label>
	</div>
	<form v-if="quien" class="panel" @submit.prevent="guardar">
		<h3>{{ quien.nombre }}</h3>
		<fieldset v-for="g in fim.grupos" :key="g.id" class="grupo-notas">
			<legend>{{ g.nombre }} <span class="ayuda">{{ g.peso }}% del total</span></legend>
			<label v-for="c in g.criterios" :key="c.id" class="nota-fim">
				<span>{{ c.nombre }} <span class="ayuda">del {{ c.minimo }} al {{ c.maximo }} · {{ c.peso }}%</span></span>
				<input v-model.number="notas[c.id]" type="number" inputmode="numeric" :min="c.minimo" :max="c.maximo" step="1" required class="corto" />
			</label>
		</fieldset>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<button :disabled="ocupado">Guardar las notas de {{ quien.nombre }}</button>
	</form>
	<p v-if="aviso" role="status">{{ aviso }}</p>
</template>
