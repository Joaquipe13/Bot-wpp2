<script setup lang="ts">
import type { ResumenJuntada } from '@top/core';

const props = defineProps<{ juntada: Pick<ResumenJuntada, 'id' | 'titulo' | 'respuesta' | 'pasada' | 'estado'> }>();
const emit = defineEmits<{ cambio: [] }>();
const { puede } = useYo();
const { ocupado, error, ejecutar } = useAccion();

const OPCIONES = { va: '👍 Voy', no: '👎 No voy' } as const;
/** Tocar la que ya estaba la saca. */
const responder = (r: 'va' | 'no') =>
	ejecutar(async () => {
		await $fetch<unknown>(`/api/juntadas/${props.juntada.id}/respuesta`, { method: 'PUT', body: { respuesta: props.juntada.respuesta === r ? null : r } });
		emit('cambio');
	});
</script>

<template>
	<div v-if="puede('web:juntadas.responder') && !juntada.pasada && juntada.estado !== 'suspendida'" class="linea respuesta-juntada" role="group" :aria-label="`¿Vas a ${juntada.titulo}?`">
		<button
			v-for="(titulo, r) in OPCIONES" :key="r" type="button" class="discreto" :class="{ elegido: juntada.respuesta === r }"
			:aria-pressed="juntada.respuesta === r" :disabled="ocupado" @click="responder(r)"
		>{{ titulo }}</button>
		<span v-if="error" class="error" role="alert">{{ error }}</span>
	</div>
</template>
