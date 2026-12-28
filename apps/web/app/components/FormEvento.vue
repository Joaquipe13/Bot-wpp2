<script setup lang="ts">
import type { TipoEvento } from '@top/core';

/** Sin día fijo se elige acá, y también se pueden cargar cuatrimestres. */
const props = defineProps<{ dia?: string }>();
const emit = defineEmits<{ guardado: [desde: string] }>();

const { ocupado, error, ejecutar } = useAccion();
const vacio = (tipo: TipoEvento) => ({ tipo, desde: '', hasta: '', descripcion: '' });
const nuevo = ref(vacio('feriado'));
const tipos = computed(() => Object.entries(TIPOS_EVENTO).filter(([t]) => !props.dia || t !== 'cuatrimestre'));
const desde = computed(() => props.dia ?? nuevo.value.desde);

const crear = () =>
	ejecutar(async () => {
		await $fetch('/api/calendario', { method: 'POST', body: { ...nuevo.value, desde: desde.value, hasta: nuevo.value.hasta || desde.value } });
		const creado = desde.value;
		nuevo.value = vacio(nuevo.value.tipo);
		emit('guardado', creado);
	});
</script>

<template>
	<form class="linea" @submit.prevent="crear">
		<label>Tipo
			<select v-model="nuevo.tipo"><option v-for="[t, nombre] in tipos" :key="t" :value="t">{{ nombre }}</option></select>
		</label>
		<label v-if="!dia">Desde <input v-model="nuevo.desde" type="date" required /></label>
		<label>Hasta (si dura más de un día) <input v-model="nuevo.hasta" type="date" :min="desde" :required="nuevo.tipo === 'cuatrimestre'" /></label>
		<label>Descripción (opcional) <input v-model="nuevo.descripcion" maxlength="100" /></label>
		<button :disabled="ocupado">Agregar</button>
	</form>
	<p v-if="error" class="error" role="alert">{{ error }}</p>
</template>
