<script setup lang="ts">
const { puede } = useYo();
</script>

<template>
	<div v-if="puede('sugerencias.gestionar')" class="linea">
		<NuxtLink to="/sugerencias/recibidas" class="boton discreto" exact-active-class="elegido">Recibidas</NuxtLink>
		<NuxtLink to="/sugerencias" class="boton discreto" exact-active-class="elegido">Mandar una</NuxtLink>
	</div>
</template>
