<script setup lang="ts">
import type { ResumenJuntada } from '@top/core';

defineProps<{ juntada: ResumenJuntada }>();
const emit = defineEmits<{ cambio: [] }>();
</script>

<template>
	<article class="tarjeta">
		<h3><NuxtLink :to="`/juntadas/${juntada.id}`">{{ juntada.titulo }}</NuxtLink></h3>
		<p>{{ fechaLarga(juntada.fecha) }}, {{ juntada.hora }}<template v-if="juntada.lugar"><br />{{ juntada.lugar }}</template></p>
		<p class="ayuda">
			<JuntadasEstado :juntada="juntada" />
			<template v-if="juntada.pasada && juntada.estado !== 'suspendida'">{{ juntada.llegaron ? `Fueron ${juntada.llegaron}${juntada.llegue ? ', y vos también' : ''}` : 'Nadie registró que fue' }}</template>
			<template v-else-if="juntada.estado !== 'suspendida'"> · {{ juntada.van === 1 ? 'Va 1' : `Van ${juntada.van}` }}</template>
		</p>
		<JuntadasRespuesta :juntada="juntada" @cambio="emit('cambio')" />
	</article>
</template>
