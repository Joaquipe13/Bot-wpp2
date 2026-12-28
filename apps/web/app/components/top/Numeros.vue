<script setup lang="ts">
type Numeros = NonNullable<DatosTop['numeros']>;
type Conteo = Numeros[number]['total'];
const props = defineProps<{ numeros: Numeros }>();

const DIAS_CLASE = DIAS.slice(0, 5);
const porcentaje = (parte: number, total: number) => (total ? `${Math.round((parte / total) * 100)}%` : '–');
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
const columnas = computed(() => {
	const cada = props.numeros.map((n) => ({ ...n, nombre: CUATRIMESTRE[n.nombre] as string }));
	if (cada.length < 2) return cada;
	return [...cada, { nombre: 'Anual', total: sumar(cada.map((n) => n.total)), porDia: DIAS_CLASE.map((_, i) => sumar(cada.map((n) => n.porDia[i]!))) }];
});
</script>

<template>
	<p class="ayuda">Los días sin top son días de clase en que nadie sumó. No cuentan paros, mesas ni feriados.</p>
	<div class="tabla"><table>
		<thead><tr><th scope="col" /><th v-for="n in columnas" :key="n.nombre" scope="col" class="numero">{{ n.nombre }}</th></tr></thead>
		<tbody><tr v-for="f in FILAS" :key="f.titulo"><th scope="row">{{ f.titulo }}</th><td v-for="n in columnas" :key="n.nombre" class="numero">{{ f.valor(n.total) }}</td></tr></tbody>
	</table></div>
	<h2>Por día de la semana</h2>
	<div v-for="n in columnas" :key="n.nombre" class="tabla separada"><table>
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
