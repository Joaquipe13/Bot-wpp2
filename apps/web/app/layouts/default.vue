<script setup lang="ts">
const { yo, puede } = useYo();

async function salir() {
	await $fetch('/api/salir', { method: 'POST' });
	yo.value = null;
	await navigateTo('/login');
}
</script>

<template>
	<header v-if="yo" class="barra">
		<NuxtLink to="/" class="marca">Top Antipala</NuxtLink>
		<nav aria-label="Principal">
			<NuxtLink v-if="puede('top.ver')" :class="{ 'router-link-active': $route.path.startsWith('/top') }" to="/top">Top</NuxtLink>
			<NuxtLink v-if="puede('top.ver')" to="/campeones">Campeones</NuxtLink>
			<NuxtLink v-if="puede('asistencia.cargar')" to="/horario">Horario</NuxtLink>
			<NuxtLink v-if="puede('top.ver')" to="/calendario">Calendario</NuxtLink>
			<NuxtLink
				v-if="puede('sugerencias.enviar')"
				:class="{ 'router-link-active': $route.path.startsWith('/sugerencias') }"
				:to="puede('sugerencias.gestionar') ? '/sugerencias/recibidas' : '/sugerencias'"
			>
				Sugerencias
			</NuxtLink>
			<NuxtLink v-if="puede('usuarios.ver')" to="/admin/usuarios">Usuarios</NuxtLink>
			<NuxtLink v-if="puede('archivos.gestionar')" :class="{ 'router-link-active': $route.path.startsWith('/admin/archivos') }" to="/admin/archivos">Archivos</NuxtLink>
			<NuxtLink v-if="puede('config.ver')" to="/admin/configuracion">Configuración</NuxtLink>
			<NuxtLink to="/cuenta">Mi cuenta</NuxtLink>
		</nav>
		<button class="discreto" @click="salir">Salir</button>
	</header>
	<main>
		<slot />
	</main>
</template>
