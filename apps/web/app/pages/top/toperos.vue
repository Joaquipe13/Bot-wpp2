<script setup lang="ts">
definePageMeta({ permiso: 'web:perfiles.ver' });

const route = useRoute();
// Los elegidos están en la dirección, para que recargar no los pierda y se pueda pasar el link.
const { data, error } = await useFetch('/api/top/perfiles', { query: { de: computed(() => route.query.de), con: computed(() => route.query.con) } });
const perfiles = computed(() => data.value?.perfiles ?? []);
const uno = computed(() => perfiles.value[0]);
const otro = computed(() => perfiles.value[1]);
type Perfil = (typeof perfiles.value)[number];

/** Los datos sueltos. Si a nadie se le puede ver uno, no aparece. */
const DATOS: Array<{ titulo: string; valor: (p: Perfil) => number | null; texto?: (n: number) => string; menosEsMejor?: boolean }> = [
	{ titulo: 'Títulos', valor: (p) => (p.veTitulos ? p.titulos.length : null) },
	{ titulo: 'Tops ganados', valor: (p) => p.primero },
	{ titulo: 'Veces en el top', valor: (p) => p.entro },
	{ titulo: 'Tops seguidos, récord', valor: (p) => p.racha },
	{ titulo: 'Finales aprobados', valor: (p) => p.finales?.aprobados ?? null },
	{ titulo: 'Finales rendidos', valor: (p) => p.finales?.rendidos ?? null },
	{ titulo: 'Promedio en finales', valor: (p) => p.finales?.promedio ?? null, texto: (n) => n.toLocaleString('es-AR') },
	{ titulo: 'Juntadas a las que fue', valor: (p) => p.juntadas },
	{ titulo: 'Clases faltadas este año', valor: (p) => p.faltas, texto: (n) => `${n}%`, menosEsMejor: true },
	{ titulo: 'Mensajes en el chat', valor: (p) => p.chat?.mensajes ?? null },
	{ titulo: 'Stickers', valor: (p) => p.chat?.stickers ?? null },
];
const datos = computed(() =>
	DATOS.map((d) => {
		const valores = perfiles.value.map(d.valor);
		const [a, b] = valores;
		const gana = a == null || b == null || a === b ? -1 : a > b !== !!d.menosEsMejor ? 0 : 1;
		return { titulo: d.titulo, gana, textos: valores.map((v) => (v === null ? '–' : (d.texto ?? enMiles)(v))), hay: valores.some((v) => v !== null) };
	}).filter((d) => d.hay)
);
/** El más nuevo primero, con el puesto de cada uno. */
const torneos = computed(() => {
	const nombres = [...new Set(perfiles.value.flatMap((p) => p.torneos.map((t) => t.torneo)))];
	return nombres
		.sort((a, b) => b.slice(-4).localeCompare(a.slice(-4)) || b.localeCompare(a))
		.map((torneo) => ({ torneo, filas: perfiles.value.map((p) => p.torneos.find((t) => t.torneo === torneo) ?? null) }));
});
const comparar = (e: Event) => navigateTo({ query: { ...route.query, de: uno.value?.id, con: (e.target as HTMLSelectElement).value || undefined } });
</script>

<template>
	<section>
		<h1>Toperos</h1>
		<PestanasTop activa="toperos" />
		<p v-if="error" class="error" role="alert">{{ mensajeDeError(error) }}</p>
		<p v-else-if="!uno">Todavía no hay ningún topero.</p>
		<template v-else-if="data">
			<nav class="linea filtros" aria-label="De quién">
				<NuxtLink v-for="t in data.toperos" :key="t.id" :to="{ query: { de: t.id } }" :aria-current="t.id === uno.id ? 'page' : undefined">{{ t.nombre }}</NuxtLink>
			</nav>
			<label class="comparar">Comparar con
				<select :value="otro?.id ?? ''" @change="comparar">
					<option value="">Nadie</option>
					<option v-for="t in data.toperos.filter((x) => x.id !== uno!.id)" :key="t.id" :value="t.id">{{ t.nombre }}</option>
				</select>
			</label>

			<template v-if="otro && data.manoAMano">
				<h2>{{ uno.nombre }} contra {{ otro.nombre }}</h2>
				<p v-if="data.manoAMano.uno + data.manoAMano.otro">
					Entraron los dos al mismo top {{ data.manoAMano.uno + data.manoAMano.otro === 1 ? 'una vez' : `${data.manoAMano.uno + data.manoAMano.otro} veces` }}:
					{{ uno.nombre }} quedó arriba {{ data.manoAMano.uno }} y {{ otro.nombre }}, {{ data.manoAMano.otro }}.
				</p>
				<p v-else>Nunca entraron los dos al mismo top.</p>
				<div class="tabla con-nombres"><table>
					<thead><tr><th scope="col" /><th scope="col" class="numero">{{ uno.nombre }}</th><th scope="col" class="numero">{{ otro.nombre }}</th></tr></thead>
					<tbody><tr v-for="d in datos" :key="d.titulo"><th scope="row" class="termino">{{ d.titulo }}</th><td v-for="(t, i) in d.textos" :key="i" class="numero" :class="{ gana: d.gana === i }">{{ t }}</td></tr></tbody>
				</table></div>
			</template>
			<dl v-else class="cifras"><div v-for="d in datos" :key="d.titulo"><dt>{{ d.titulo }}</dt><dd>{{ d.textos[0] }}</dd></div></dl>

			<template v-for="p in perfiles" :key="p.id">
				<template v-if="p.veTitulos && p.titulos.length">
					<h2>Títulos{{ otro ? ` de ${p.nombre}` : '' }}</h2>
					<ul class="fichas"><li v-for="t in p.titulos" :key="t">🏆 {{ t }}</li></ul>
				</template>
			</template>

			<template v-if="torneos.length">
				<h2>Torneo por torneo</h2>
				<div class="tabla con-nombres"><table>
					<thead><tr><th scope="col">Torneo</th><th v-for="p in perfiles" :key="p.id" scope="col">{{ otro ? p.nombre : 'Puesto' }}</th></tr></thead>
					<tbody><tr v-for="t in torneos" :key="t.torneo">
						<th scope="row">{{ t.torneo }}<span v-if="t.filas.some((f) => f?.enJuego)" class="etiqueta pendiente"> en juego</span></th>
						<td v-for="(f, i) in t.filas" :key="i" class="puesto"><template v-if="f"><strong>{{ f.puesto }}.º</strong><span class="ayuda"> {{ otro ? '' : `de ${f.compiten}, ` }}{{ f.puntos }} {{ f.puntos === 1 ? 'punto' : 'puntos' }}</span></template><span v-else class="ayuda">No jugó</span></td>
					</tr></tbody>
				</table></div>
			</template>

			<template v-if="!otro && uno.entro">
				<h2>Qué días entra</h2>
				<figure class="grafico"><ul class="barras">
					<li v-for="(n, i) in uno.porDia.slice(0, uno.porDia[5] ? 6 : 5)" :key="i"><span>{{ DIAS[i] }}</span><span class="riel"><i :style="{ width: `${(n / Math.max(...uno.porDia)) * 100}%` }" /><b>{{ n }}</b></span></li>
				</ul></figure>
			</template>
		</template>
	</section>
</template>
