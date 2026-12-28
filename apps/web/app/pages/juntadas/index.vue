<script setup lang="ts">
definePageMeta({ permiso: 'web:juntadas.ver' });

const { puede } = useYo();
const { data: juntadas, refresh } = await useFetch('/api/juntadas');
</script>

<template>
	<section>
		<div class="linea titulo">
			<h1>Juntadas</h1>
			<NuxtLink v-if="puede('web:juntadas.crear')" class="boton derecha" to="/juntadas/nueva">Armar una</NuxtLink>
		</div>
		<JuntadasPestanas />
		<p v-if="!juntadas?.length">No hay ninguna juntada a la vista.</p>
		<div class="tarjetas"><JuntadasTarjeta v-for="j in juntadas" :key="j.id" :juntada="j" @cambio="refresh()" /></div>
	</section>
</template>
