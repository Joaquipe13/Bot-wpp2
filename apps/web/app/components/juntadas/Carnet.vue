<script setup lang="ts">
import type { Carnet } from '@top/core';

defineProps<{ carnet: Carnet; titulo: string }>();
</script>

<template>
	<article class="carnet">
		<p class="ayuda">{{ titulo }}</p>
		<p class="carnet-numero">N.º {{ carnet.numero }}</p>
		<p class="carnet-nombre">{{ carnet.nombre }}</p>
		<p>{{ carnet.titulo }}</p>
		<p v-if="carnet.sorpresa" class="etiqueta pendiente">🎁 Apareció sin avisar</p>
		<p class="carnet-consigna"><strong>Tu misión:</strong> {{ carnet.consigna }}</p>
	</article>
</template>
