<script setup lang="ts">
const props = defineProps<{ datos: DatosChat<'horarios'> }>();
const HORAS = Array.from({ length: 24 }, (_, h) => h);
const sumar = (n: number[]) => n.reduce((a, b) => a + b, 0);
const total = computed(() => sumar(props.datos.grilla.map(sumar)));
const deHora = (h: number) => `de ${h} a ${h + 1}`;

const porHora = computed(() => HORAS.map((h) => ({ fecha: String(h), titulo: `De ${h} a ${h + 1}`, corto: h % 3 ? '' : String(h), valor: sumar(props.datos.grilla.map((d) => d[h]!)) })));
const porDia = computed(() => props.datos.grilla.map((d, i) => ({ fecha: SEMANA[i]!, titulo: SEMANA[i]!, corto: SEMANA[i]!.slice(0, 3), valor: sumar(d) })));
const maximo = computed(() => Math.max(1, ...props.datos.grilla.flat()));
const marcada = ref<{ dia: number; hora: number } | null>(null);
const silencio = computed(() => {
	const s = props.datos.silencio;
	if (!s) return null;
	const horas = Math.round((s.hasta - s.desde) / 3_600_000);
	return { ...s, dura: horas >= 48 ? `${Math.floor(horas / 24)} días y ${horas % 24} h` : horas ? `${horas} h` : 'menos de 1 h' };
});
</script>

<template>
	<p v-if="!total">En ese período no escribió nada.</p>
	<template v-else>
		<GraficoColumnas titulo="Mensajes por hora" :dias="porHora" />
		<GraficoColumnas titulo="Mensajes por día de la semana" :dias="porDia" />
		<figure class="grafico">
			<figcaption>Cuándo se habla más</figcaption>
			<p class="ayuda lectura">{{ marcada ? `${SEMANA[marcada.dia]} ${deHora(marcada.hora)}: ${enMiles(datos.grilla[marcada.dia]![marcada.hora]!)}` : 'Pasá por una casilla, o tocala, para ver el número' }}</p>
			<table class="calor" @pointerleave="marcada = null">
				<thead><tr><td /><th v-for="h in HORAS" :key="h" scope="col"><span :class="{ oculto: h % 3 }">{{ h }}</span></th></tr></thead>
				<tbody><tr v-for="(fila, d) in datos.grilla" :key="d">
					<th scope="row">{{ SEMANA[d]!.slice(0, 3) }}</th>
					<td v-for="(n, h) in fila" :key="h" :style="intensidad(n, maximo)" @pointerenter="marcada = { dia: d, hora: h }" @pointerdown="marcada = { dia: d, hora: h }"><span class="oculto">{{ n }}</span></td>
				</tr></tbody>
			</table>
			<p class="ayuda escala" aria-hidden="true">Menos <i v-for="p in [0.05, 0.3, 0.55, 0.8, 1]" :key="p" :style="intensidad(p, 1)" /> Más</p>
		</figure>
		<h2>Los días con más mensajes</h2>
		<div class="tabla"><table>
			<thead><tr><th scope="col">#</th><th scope="col">Día</th><th scope="col" class="numero">Mensajes</th></tr></thead>
			<tbody><tr v-for="(d, i) in datos.diasTop" :key="d.fecha"><td>{{ i + 1 }}</td><td class="termino">{{ diaLargo(d.fecha) }}</td><td class="numero"><strong>{{ enMiles(d.n) }}</strong></td></tr></tbody>
		</table></div>
		<template v-if="silencio">
			<h2>El silencio más largo</h2>
			<p>{{ silencio.dura }}: del {{ momentoLargo(silencio.desde) }} al {{ momentoLargo(silencio.hasta) }}.</p>
		</template>
	</template>
</template>
