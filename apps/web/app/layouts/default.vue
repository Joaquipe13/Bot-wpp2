<script setup lang="ts">
const { yo, puede } = useYo();
const route = useRoute();
/** En `/top/pala` también se está en Top. */
const en = (ruta: string) => route.path === ruta || route.path.startsWith(`${ruta}/`);

const principal = computed(() =>
	[
		{ titulo: 'Top', icono: 'top' as const, a: puede('web:top.ver') ? '/top' : '/top/campeones', ruta: '/top', ver: puede('web:top.ver', 'web:campeones.ver') },
		{ titulo: 'Calendario', icono: 'calendario' as const, a: '/calendario', ruta: '/calendario', ver: puede('web:calendario.ver') },
		{ titulo: 'Juntadas', icono: 'juntadas' as const, a: '/juntadas', ruta: '/juntadas', ver: puede('web:juntadas.ver') },
		{ titulo: 'Horario', icono: 'horario' as const, a: '/horario', ruta: '/horario', ver: puede('web:horario.ver') },
		{ titulo: 'Awards', icono: 'awards' as const, a: COMPETENCIAS.find((c) => puede(c.ver))?.a ?? '/awards', ruta: '/awards', ver: COMPETENCIAS.some((c) => puede(c.ver)) },
		{ titulo: 'Chat', icono: 'chat' as const, a: '/chat', ruta: '/chat', ver: puede('web:chat.ver') },
	].filter((l) => l.ver)
);
/** En el celular van abajo, al alcance del pulgar. Entran cinco; con más, las últimas quedan en «Más». */
const abajo = computed(() => {
	const entran = principal.value.length > 5 ? 4 : 5;
	return { fijas: principal.value.slice(0, entran), resto: principal.value.slice(entran) };
});
const administrar = computed(() =>
	[
		{ titulo: 'Sugerencias recibidas', a: '/sugerencias/recibidas', ver: puede('web:recibidas.ver') },
		{ titulo: 'Usuarios', a: '/admin/usuarios', ver: puede('web:usuarios.ver') },
		{ titulo: 'Archivos', a: '/admin/archivos', ver: puede('web:archivos.ver') },
		{ titulo: 'WhatsApp', a: '/admin/whatsapp', ver: puede('web:whatsapp.ver') },
		{ titulo: 'Configuración', a: '/admin/configuracion', ver: puede('web:configuracion.ver') },
		{ titulo: 'Servidor', a: '/admin/servidor', ver: puede('web:servidor.ver') },
		{ titulo: 'Permisos', a: '/admin/permisos', ver: puede('owner') },
		{ titulo: 'API Keys', a: '/admin/ia', ver: puede('owner') },
	].filter((l) => l.ver)
);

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
			<NuxtLink v-for="l in principal" :key="l.ruta" :to="l.a" :class="{ activo: en(l.ruta) }" :aria-current="en(l.ruta) ? 'page' : undefined">{{ l.titulo }}</NuxtLink>
		</nav>
		<div class="menus">
			<MenuBarra v-if="administrar.length" titulo="Administrar" :activo="administrar.some((l) => en(l.a))">
				<NuxtLink v-for="l in administrar" :key="l.a" :to="l.a" :aria-current="en(l.a) ? 'page' : undefined">{{ l.titulo }}</NuxtLink>
			</MenuBarra>
			<MenuBarra :titulo="yo.nombre" :activo="route.path === '/cuenta' || route.path === '/sugerencias'">
				<NuxtLink to="/cuenta">Mi cuenta</NuxtLink>
				<NuxtLink v-if="puede('web:sugerencias.ver')" to="/sugerencias">Sugerencias</NuxtLink>
				<button type="button" @click="salir">Salir</button>
			</MenuBarra>
		</div>
	</header>
	<main>
		<slot />
	</main>
	<nav v-if="yo && principal.length" class="abajo" aria-label="Principal">
		<NuxtLink to="/" :class="{ activo: route.path === '/' }" :aria-current="route.path === '/' ? 'page' : undefined"><Icono nombre="inicio" />Inicio</NuxtLink>
		<NuxtLink v-for="l in abajo.fijas" :key="l.ruta" :to="l.a" :class="{ activo: en(l.ruta) }" :aria-current="en(l.ruta) ? 'page' : undefined"><Icono :nombre="l.icono" />{{ l.titulo }}</NuxtLink>
		<MenuBarra v-if="abajo.resto.length" :activo="abajo.resto.some((l) => en(l.ruta))">
			<template #titulo><Icono nombre="mas" />Más</template>
			<NuxtLink v-for="l in abajo.resto" :key="l.ruta" :to="l.a" :aria-current="en(l.ruta) ? 'page' : undefined">{{ l.titulo }}</NuxtLink>
		</MenuBarra>
	</nav>
</template>
