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
			<NuxtLink v-if="puede('web:top.ver')" :class="{ 'router-link-active': $route.path.startsWith('/top') }" to="/top">Top</NuxtLink>
			<NuxtLink v-if="puede('web:campeones.ver')" to="/campeones">Campeones</NuxtLink>
			<NuxtLink v-if="puede('web:horario.ver')" to="/horario">Horario</NuxtLink>
			<NuxtLink v-if="puede('web:calendario.ver')" to="/calendario">Calendario</NuxtLink>
			<NuxtLink
				v-if="puede('web:sugerencias.enviar') || puede('web:recibidas.ver')"
				:class="{ 'router-link-active': $route.path.startsWith('/sugerencias') }"
				:to="puede('web:recibidas.ver') ? '/sugerencias/recibidas' : '/sugerencias'"
			>
				Sugerencias
			</NuxtLink>
			<NuxtLink v-if="puede('web:usuarios.ver')" to="/admin/usuarios">Usuarios</NuxtLink>
			<NuxtLink v-if="puede('web:archivos.ver')" :class="{ 'router-link-active': $route.path.startsWith('/admin/archivos') }" to="/admin/archivos">Archivos</NuxtLink>
			<NuxtLink v-if="puede('web:configuracion.ver')" to="/admin/configuracion">Configuración</NuxtLink>
			<NuxtLink v-if="puede('owner')" :class="{ 'router-link-active': $route.path.startsWith('/admin/permisos') }" to="/admin/permisos">Permisos</NuxtLink>
			<NuxtLink to="/cuenta">Mi cuenta</NuxtLink>
		</nav>
		<button class="discreto" @click="salir">Salir</button>
	</header>
	<main>
		<slot />
	</main>
</template>
