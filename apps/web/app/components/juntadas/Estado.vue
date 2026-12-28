<script setup lang="ts">
import type { ResumenJuntada } from '@top/core';

defineProps<{ juntada: Pick<ResumenJuntada, 'estado' | 'pasada' | 'motivo'> }>();
</script>

<template>
	<span v-if="juntada.estado === 'suspendida'" class="etiqueta mal">🚫 Suspendida{{ juntada.motivo ? `: ${juntada.motivo}` : '' }}</span>
	<span v-else-if="!juntada.pasada" class="etiqueta" :class="juntada.estado === 'confirmada' ? 'activo' : 'pendiente'">{{ juntada.estado === 'confirmada' ? '✅ Confirmada' : '⏳ Por confirmar' }}</span>
</template>
