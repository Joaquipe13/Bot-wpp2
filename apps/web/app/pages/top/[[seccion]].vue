<script setup lang="ts">
definePageMeta({
	permiso: 'web:top.ver',
	key: 'top',
	validate: ({ params }) => ['', 'pala', 'graficos', 'numeros'].includes(String(params.seccion ?? '')),
});

const SECCIONES = { '': 'Antipala', pala: 'Pala', graficos: 'Gráficos', numeros: 'Paros y días' };
const TORNEOS = ['Apertura', 'Clausura', 'Anual'] as const;
type Torneo = (typeof TORNEOS)[number];

const route = useRoute();
const seccion = computed(() => String((route.params as { seccion?: string }).seccion ?? '') as keyof typeof SECCIONES);
const { data } = await useFetch('/api/top', { query: { anio: computed(() => route.query.anio) } });

const jugados = computed(() => TORNEOS.filter((t) => data.value?.antipala[t].length));
const torneo = computed<Torneo>(() => jugados.value.find((t) => t === route.query.torneo) ?? jugados.value.at(-1) ?? 'Anual');
const enJuego = (t: Torneo) => {
	const torneos = data.value?.torneos ?? [];
	return t === 'Anual' ? torneos.length < 2 || torneos.some((x) => !x.terminado) : !torneos.find((x) => x.nombre === t)?.terminado;
};

const evolucion = computed(() =>
	torneo.value === 'Anual' ? data.value!.evolucionAnual : data.value!.torneos.find((t) => t.nombre === torneo.value)!.evolucion
);
const barras = computed(() => {
	const filas = data.value?.antipala[torneo.value] ?? [];
	const tope = Math.max(1, ...filas.map((f) => f.puntos));
	return filas.map((f) => ({ ...f, ancho: (Math.max(0, f.puntos) / tope) * 100 }));
});

/** Lugar de cada persona en la paleta: sale de la tabla del año, así su color es el mismo en todos los torneos. */
const lugares = computed(() => Object.fromEntries((data.value?.antipala.Anual ?? []).map((f, i) => [f.nombre, i])));
const apagados = ref(new Set<string>());
watch(() => data.value?.anio, () => apagados.value.clear());
const personas = computed(() => (data.value?.antipala[torneo.value] ?? []).map((f) => f.nombre));
const colores = computed(() => Object.fromEntries(Object.entries(lugares.value).filter(([nombre]) => !apagados.value.has(nombre))));
const alternar = (nombre: string) => apagados.value.delete(nombre) || apagados.value.add(nombre);
const alternarTodos = () => (apagados.value = new Set(apagados.value.size ? [] : personas.value));

const DIAS_CLASE = DIAS.slice(0, 5);
const porcentaje = (parte: number, total: number) => (total ? `${Math.round((parte / total) * 100)}%` : '–');
type Conteo = NonNullable<typeof data.value>['torneos'][number]['estadisticas']['total'];
const FILAS: Array<{ titulo: string; valor: (c: Conteo) => number | string }> = [
	{ titulo: 'Días de clase', valor: (c) => c.clase },
	{ titulo: 'Días sin top', valor: (c) => c.sinTop },
	{ titulo: '% de clases sin top', valor: (c) => porcentaje(c.sinTop, c.clase) },
	{ titulo: 'Paros', valor: (c) => c.paro },
	{ titulo: '% de paros', valor: (c) => porcentaje(c.paro, c.paro + c.clase) },
	{ titulo: 'Mesas', valor: (c) => c.mesa },
	{ titulo: 'Feriados', valor: (c) => c.feriado },
	{ titulo: 'Días que faltan', valor: (c) => c.restantes },
];
const sumar = (conteos: Conteo[]) =>
	conteos.reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + b[k as keyof Conteo]])) as unknown as Conteo);
/** Acá se habla de la cursada, no del torneo. */
const CUATRIMESTRE = { Apertura: 'Primer cuatrimestre', Clausura: 'Segundo cuatrimestre' };
const numeros = computed(() => {
	const ts = data.value?.torneos ?? [];
	if (!ts.length) return [];
	return [
		...ts.map((t) => ({ nombre: CUATRIMESTRE[t.nombre], ...t.estadisticas })),
		...(ts.length > 1 ? [{ nombre: 'Anual', total: sumar(ts.map((t) => t.estadisticas.total)), porDia: DIAS_CLASE.map((_, i) => sumar(ts.map((t) => t.estadisticas.porDia[i]!))) }] : []),
	];
});
const NOTA = (f: { nota: number | null; puntos: number }) => f.nota ?? ({ 3: '6/7', 4: '8/9', 5: '10' }[f.puntos] ?? 'No aprobó');
</script>

<template>
	<section v-if="data">
		<h1>Top {{ data.anio }}</h1>
		<p v-if="!data.anios.length">Todavía no hay cuatrimestres cargados en el calendario.</p>
		<template v-else>
			<div class="linea">
				<NuxtLink
					v-for="(titulo, s) in SECCIONES" :key="s" class="boton discreto" :class="{ elegido: s === seccion }"
					:aria-current="s === seccion ? 'page' : undefined" :to="{ path: s ? `/top/${s}` : '/top', query: route.query }"
				>{{ titulo }}</NuxtLink>
			</div>
			<ElegirAnio :anio="data.anio" :anios="data.anios" />

			<template v-if="seccion === ''">
				<p class="ayuda">Puntos de los tops diarios menos los puntos pala.</p>
				<div class="tablas">
					<div v-for="t in jugados" :key="t">
						<h2>{{ t }} <span v-if="enJuego(t)" class="etiqueta pendiente">en juego</span></h2>
						<div class="tabla"><table>
							<thead><tr><th scope="col">#</th><th scope="col">Nombre</th><th scope="col" class="numero">Puntos</th><th scope="col" class="numero" title="Días en que entró al top">Días</th></tr></thead>
							<tbody><tr v-for="f in data.antipala[t]" :key="f.nombre" :class="{ primero: f.puesto === 1 }">
								<td>{{ f.puesto }}</td><td>{{ f.nombre }}</td><td class="numero"><strong>{{ f.puntos }}</strong></td><td class="numero">{{ f.diasEnTop }}</td>
							</tr></tbody>
						</table></div>
					</div>
				</div>
			</template>

			<template v-else-if="seccion === 'pala'">
				<p class="ayuda">Cada final rendido suma 1. Aprobarlo suma además 2 con 6 o 7, 3 con 8 o 9, y 4 con 10.</p>
				<div class="tablas">
					<div v-for="t in jugados" :key="t">
						<h2>{{ t }} <span v-if="enJuego(t)" class="etiqueta pendiente">en juego</span></h2>
						<div class="tabla"><table>
							<thead><tr><th scope="col">#</th><th scope="col">Nombre</th><th scope="col" class="numero">Rindió</th><th scope="col" class="numero">6/7</th><th scope="col" class="numero">8/9</th><th scope="col" class="numero">10</th><th scope="col" class="numero">Puntos</th></tr></thead>
							<tbody><tr v-for="f in data.pala[t]" :key="f.nombre" :class="{ primero: f.puesto === 1 && f.puntos > 0 }">
								<td>{{ f.puesto }}</td><td>{{ f.nombre }}</td><td class="numero">{{ f.rendidos }}</td><td class="numero">{{ f.seisSiete }}</td><td class="numero">{{ f.ochoNueve }}</td><td class="numero">{{ f.diez }}</td><td class="numero"><strong>{{ f.puntos }}</strong></td>
							</tr></tbody>
						</table></div>
					</div>
				</div>
				<h2>Finales rendidos</h2>
				<p v-if="data.finales.some((f) => f.fechaEstimada)" class="ayuda">Los que no tienen día vienen del Excel, que solo guardaba el puntaje.</p>
				<div v-if="data.finales.length" class="tabla"><table>
					<thead><tr><th scope="col">Día</th><th scope="col">Nombre</th><th scope="col">Materia</th><th scope="col" class="numero">Nota</th></tr></thead>
					<tbody><tr v-for="(f, i) in data.finales" :key="i">
						<td>{{ f.fechaEstimada ? '–' : fechaCorta(f.fecha) }}</td><td>{{ f.nombre }}</td><td>{{ f.materia ?? '–' }}</td><td class="numero">{{ NOTA(f) }}</td>
					</tr></tbody>
				</table></div>
				<p v-else>Todavía no rindió nadie.</p>
			</template>

			<template v-else-if="seccion === 'graficos'">
				<div class="linea" role="group" aria-label="Torneo">
					<NuxtLink v-for="t in jugados" :key="t" class="boton discreto" :class="{ elegido: t === torneo }" :to="{ path: route.path, query: { ...route.query, torneo: t } }">{{ t }}</NuxtLink>
				</div>
				<template v-if="jugados.length">
					<figure class="grafico">
						<figcaption>Puntos por persona</figcaption>
						<ul class="barras">
							<li v-for="b in barras" :key="b.nombre" :title="`${b.nombre}: ${b.puntosTop} de tops menos ${b.puntosPala} pala`">
								<span>{{ b.nombre }}</span><span class="riel"><i :style="{ width: `${b.ancho}%` }" /><b>{{ b.puntos }}</b></span>
							</li>
						</ul>
					</figure>
					<fieldset class="pinceles">
						<legend class="ayuda">Tocá un nombre para dejarlo en gris</legend>
						<label v-for="p in personas" :key="p" class="pincel">
							<input type="checkbox" class="oculto" :checked="p in colores" @change="alternar(p)" /><i class="muestra" v-bind="muestra(colores[p])" />{{ p }}
						</label>
						<button type="button" class="discreto" @click="alternarTodos">{{ apagados.size ? 'Ver todos' : 'Quitar todos' }}</button>
					</fieldset>
					<GraficoLineas titulo="Puntos acumulados" :fechas="evolucion.fechas" :series="evolucion.series.map((s) => ({ nombre: s.nombre, valores: s.puntos }))" :colores="colores" />
					<GraficoLineas titulo="Puesto en la tabla" invertido :fechas="evolucion.fechas" :series="evolucion.series.map((s) => ({ nombre: s.nombre, valores: s.puestos }))" :colores="colores" />
				</template>
			</template>

			<template v-else>
				<p class="ayuda">Los días sin top son días de clase en que nadie sumó. No cuentan paros, mesas ni feriados.</p>
				<div class="tabla"><table>
					<thead><tr><th scope="col" /><th v-for="n in numeros" :key="n.nombre" scope="col" class="numero">{{ n.nombre }}</th></tr></thead>
					<tbody><tr v-for="f in FILAS" :key="f.titulo"><th scope="row">{{ f.titulo }}</th><td v-for="n in numeros" :key="n.nombre" class="numero">{{ f.valor(n.total) }}</td></tr></tbody>
				</table></div>
				<h2>Por día de la semana</h2>
				<div v-for="n in numeros" :key="n.nombre" class="tabla separada"><table>
					<caption>{{ n.nombre }}</caption>
					<thead><tr><th scope="col" /><th v-for="d in DIAS_CLASE" :key="d" scope="col" class="numero">{{ d }}</th></tr></thead>
					<tbody>
						<tr><th scope="row">Clase</th><td v-for="(c, i) in n.porDia" :key="i" class="numero">{{ c.clase }}</td></tr>
						<tr><th scope="row">Paro</th><td v-for="(c, i) in n.porDia" :key="i" class="numero">{{ c.paro }}</td></tr>
						<tr><th scope="row">% de clase</th><td v-for="(c, i) in n.porDia" :key="i" class="numero">{{ porcentaje(c.clase, c.clase + c.paro) }}</td></tr>
						<tr><th scope="row">Sin top</th><td v-for="(c, i) in n.porDia" :key="i" class="numero">{{ c.sinTop }}</td></tr>
					</tbody>
				</table></div>
			</template>
		</template>
	</section>
</template>
