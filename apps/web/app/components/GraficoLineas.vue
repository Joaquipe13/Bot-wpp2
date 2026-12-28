<script setup lang="ts">
/** Una línea por persona. Las que tienen lugar en la paleta llevan color y nombre; las demás quedan en gris. */
const props = defineProps<{
	titulo: string;
	fechas: string[];
	series: Array<{ nombre: string; valores: number[] }>;
	/** Persona → lugar en la paleta (ver utils/paleta.ts). */
	colores: Record<string, number>;
	/** El primero va arriba: para el gráfico de puestos. */
	invertido?: boolean;
}>();

const ALTO = 340;
const M = { arriba: 12, derecha: 84, abajo: 28, izquierda: 40 };
const caja = ref<HTMLElement>();
const ancho = ref(800);
const marcado = ref<number | null>(null);
/** La tabla tiene un renglón por día: se arma recién cuando la piden. */
const conTabla = ref(false);
let observador: ResizeObserver | undefined;
onMounted(() => {
	observador = new ResizeObserver(([e]) => (ancho.value = Math.max(280, e!.contentRect.width)));
	observador.observe(caja.value!);
});
onBeforeUnmount(() => observador?.disconnect());

const rango = computed(() => {
	const todos = props.series.flatMap((s) => s.valores);
	if (props.invertido) return { min: 1, max: Math.max(2, props.series.length) };
	return { min: Math.min(0, ...todos), max: Math.max(5, ...todos) };
});
const x = (i: number) => M.izquierda + (i / Math.max(1, props.fechas.length - 1)) * (ancho.value - M.izquierda - M.derecha);
const y = (v: number) => {
	const { min, max } = rango.value;
	const parte = (v - min) / (max - min);
	return M.arriba + (props.invertido ? parte : 1 - parte) * (ALTO - M.arriba - M.abajo);
};
const marcasY = computed(() => {
	const { min, max } = rango.value;
	if (props.invertido) return Array.from({ length: max }, (_, i) => i + 1);
	const paso = [5, 10, 20, 25, 50, 100].find((p) => (max - min) / p <= 6) ?? 200;
	const marcas: number[] = [];
	for (let v = Math.ceil(min / paso) * paso; v <= max; v += paso) marcas.push(v);
	return marcas;
});
const mes = new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' });
/** La primera fecha de cada mes, salvo que quede pegada a la anterior. */
const marcasX = computed(() => {
	const marcas: Array<{ i: number; texto: string }> = [];
	props.fechas.forEach((f, i) => {
		if (i > 0 && props.fechas[i - 1]!.slice(0, 7) === f.slice(0, 7)) return;
		const previa = marcas.at(-1);
		if (previa && x(i) - x(previa.i) < 34) return;
		marcas.push({ i, texto: mes.format(new Date(`${f}T00:00:00Z`)) });
	});
	return marcas;
});
const trazo = (valores: number[]) => valores.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
const elegidas = computed(() => props.series.filter((s) => s.nombre in props.colores));
const grises = computed(() => props.series.filter((s) => !(s.nombre in props.colores)));

/** Los nombres van al final de su línea, corridos lo justo para no pisarse. */
const nombres = computed(() => {
	const lista = elegidas.value.map((s) => ({ nombre: s.nombre, y: y(s.valores.at(-1) ?? 0) })).sort((a, b) => a.y - b.y);
	lista.forEach((n, i) => { if (i) n.y = Math.max(n.y, lista[i - 1]!.y + 15); });
	const tope = ALTO - M.abajo + 4;
	for (let i = lista.length - 1; i >= 0; i--) lista[i]!.y = Math.min(lista[i]!.y, i === lista.length - 1 ? tope : lista[i + 1]!.y - 15);
	return lista;
});
const detalle = computed(() => {
	const i = marcado.value;
	if (i === null || i >= props.fechas.length) return null;
	const filas = props.series.map((s) => ({ nombre: s.nombre, valor: s.valores[i]! }));
	filas.sort((a, b) => (props.invertido ? a.valor - b.valor : b.valor - a.valor));
	return { fecha: props.fechas[i]!, x: x(i), filas };
});
function mover(e: PointerEvent) {
	const { left } = caja.value!.getBoundingClientRect();
	const parte = (e.clientX - left - M.izquierda) / (ancho.value - M.izquierda - M.derecha);
	marcado.value = Math.min(props.fechas.length - 1, Math.max(0, Math.round(parte * (props.fechas.length - 1))));
}
function tecla(e: KeyboardEvent) {
	const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
	if (!paso) return;
	e.preventDefault();
	marcado.value = Math.min(props.fechas.length - 1, Math.max(0, (marcado.value ?? props.fechas.length - 1) + paso));
}
</script>

<template>
	<figure class="grafico">
		<figcaption>{{ titulo }}</figcaption>
		<div ref="caja" class="lienzo">
			<svg
				:viewBox="`0 0 ${ancho} ${ALTO}`" :height="ALTO" width="100%" tabindex="0" role="img"
				:aria-label="`${titulo}. Con las flechas se recorren los días.`"
				@pointermove="mover" @pointerdown="mover" @pointerleave="marcado = null" @keydown="tecla" @blur="marcado = null"
			>
				<g v-for="v in marcasY" :key="v">
					<line class="guia" :x1="M.izquierda" :x2="ancho - M.derecha" :y1="y(v)" :y2="y(v)" />
					<text class="eje" :x="M.izquierda - 8" :y="y(v) + 4" text-anchor="end">{{ v }}</text>
				</g>
				<text v-for="m in marcasX" :key="m.i" class="eje" :x="x(m.i)" :y="ALTO - 8">{{ m.texto }}</text>
				<path v-for="s in grises" :key="s.nombre" class="fondo" :d="trazo(s.valores)" />
				<path v-for="s in elegidas" :key="s.nombre" class="serie" :d="trazo(s.valores)" :style="linea(colores[s.nombre]!)" />
				<text v-for="n in nombres" :key="n.nombre" class="final" :x="ancho - M.derecha + 8" :y="n.y + 4">{{ n.nombre }}</text>
				<template v-if="detalle">
					<line class="cursor" :x1="detalle.x" :x2="detalle.x" :y1="M.arriba" :y2="ALTO - M.abajo" />
					<circle v-for="s in elegidas" :key="s.nombre" class="punto" r="4.5" :cx="detalle.x" :cy="y(s.valores[marcado!]!)" :style="{ fill: linea(colores[s.nombre]!).stroke }" />
				</template>
			</svg>
			<div v-if="detalle" class="globo" :style="detalle.x > ancho / 2 ? { right: `${ancho - detalle.x + 12}px` } : { left: `${detalle.x + 12}px` }">
				<strong>{{ fechaCorta(detalle.fecha) }}</strong>
				<span v-for="f in detalle.filas" :key="f.nombre">
					<i class="muestra" v-bind="muestra(colores[f.nombre])" /><b>{{ f.valor }}</b> {{ f.nombre }}
				</span>
			</div>
		</div>
		<details @toggle="conTabla = true">
			<summary>Ver los números</summary>
			<div v-if="conTabla" class="tabla">
				<table>
					<thead><tr><th scope="col">Día</th><th v-for="s in series" :key="s.nombre" scope="col">{{ s.nombre }}</th></tr></thead>
					<tbody>
						<tr v-for="(f, i) in fechas" :key="f"><th scope="row">{{ fechaCorta(f) }}</th><td v-for="s in series" :key="s.nombre" class="numero">{{ s.valores[i] }}</td></tr>
					</tbody>
				</table>
			</div>
		</details>
	</figure>
</template>
