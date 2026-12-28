<script setup lang="ts">
const props = defineProps<{ top: DatosTop; evolucion: NonNullable<DatosTop['evolucion']> }>();
const route = useRoute();

const filas = computed(() => props.top.antipala[props.top.torneo]);
const barras = computed(() => {
	const tope = Math.max(1, ...filas.value.map((f) => f.puntos));
	return filas.value.map((f) => ({ ...f, ancho: (Math.max(0, f.puntos) / tope) * 100 }));
});
const personas = computed(() => filas.value.map((f) => f.nombre));

/** Lugar de cada persona en la paleta: sale de la tabla del año, así su color es el mismo en todos los torneos. */
const lugares = computed(() => Object.fromEntries(props.top.antipala.Anual.map((f, i) => [f.nombre, i])));
const apagados = ref(new Set<string>());
watch(() => props.top.anio, () => apagados.value.clear());
const colores = computed(() => Object.fromEntries(Object.entries(lugares.value).filter(([nombre]) => !apagados.value.has(nombre))));
const alternar = (nombre: string) => apagados.value.delete(nombre) || apagados.value.add(nombre);
const alternarTodos = () => (apagados.value = new Set(apagados.value.size ? [] : personas.value));
</script>

<template>
	<div class="linea" role="group" aria-label="Torneo">
		<NuxtLink v-for="t in top.jugados" :key="t" class="boton discreto" :class="{ elegido: t === top.torneo }" :aria-current="t === top.torneo ? 'true' : undefined" :to="{ path: route.path, query: { ...route.query, torneo: t } }">{{ t }}</NuxtLink>
	</div>
	<template v-if="top.jugados.length">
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
	<p v-else>Todavía no se jugó ningún torneo.</p>
</template>
