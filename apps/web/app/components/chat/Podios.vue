<script setup lang="ts">
defineProps<{ datos: DatosChat<'podios'> }>();
const MEDALLAS = ['🥇', '🥈', '🥉'];
const ancla = (titulo: string) => titulo.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-');
</script>

<template>
	<p v-if="!datos.grupos.length">En ese período nadie escribió nada.</p>
	<nav v-if="datos.grupos.length > 1" class="linea filtros" aria-label="Ir a">
		<a v-for="g in datos.grupos" :key="g.titulo" :href="`#${ancla(g.titulo)}`">{{ g.titulo }}</a>
	</nav>
	<template v-for="g in datos.grupos" :key="g.titulo">
		<h2 :id="ancla(g.titulo)">{{ g.titulo }}</h2>
		<div class="tarjetas">
			<article v-for="p in g.podios" :key="p.titulo" class="tarjeta podio-chat">
				<h3>{{ p.titulo }}</h3>
				<p v-if="p.ayuda" class="ayuda">{{ p.ayuda }}</p>
				<ol>
					<li v-for="(f, i) in p.filas.slice(0, 3)" :key="f.nombre"><span aria-hidden="true">{{ MEDALLAS[i] }}</span><strong>{{ f.nombre }}</strong><span>{{ f.detalle }}</span></li>
				</ol>
				<details v-if="p.filas.length > 3">
					<summary>Ver todos</summary>
					<ol start="4"><li v-for="(f, i) in p.filas.slice(3)" :key="f.nombre"><span>{{ i + 4 }}</span><span>{{ f.nombre }}</span><span>{{ f.detalle }}</span></li></ol>
				</details>
			</article>
		</div>
	</template>
</template>
