<script setup lang="ts">
const props = defineProps<{ datos: DatosChat<'vinculos'> }>();
const TABLAS = {
	respuestas: { titulo: 'Respuestas', ayuda: 'Cuántas veces cada uno contestó citando un mensaje de otro.' },
	reacciones: { titulo: 'Reacciones', ayuda: 'Cuántas veces cada uno le reaccionó a otro.' },
	menciones: { titulo: 'Menciones', ayuda: 'Cuántas veces cada uno mencionó a otro con la @.' },
};
const TIPOS: Record<string, string> = { foto: 'Una foto', sticker: 'Un sticker', video: 'Un video', gif: 'Un GIF', audio: 'Un audio', archivo: 'Un archivo', encuesta: 'Una encuesta' };
const cual = ref<keyof typeof TABLAS>('respuestas');
const cruce = computed(() => {
	const lista = props.datos[cual.value];
	const n = new Map(lista.map((v) => [`${v.de}-${v.a}`, v.n]));
	const conAlgo = props.datos.gente.filter((g) => lista.some((v) => v.de === g.id || v.a === g.id));
	return {
		maximo: Math.max(1, ...lista.map((v) => v.n)),
		gente: conAlgo,
		filas: conAlgo.map((g) => {
			const celdas = conAlgo.map((a) => ({ a: a.id, n: n.get(`${g.id}-${a.id}`) ?? 0 }));
			return { ...g, celdas, total: celdas.reduce((suma, c) => suma + c.n, 0) };
		}),
	};
});
</script>

<template>
	<h2>Quién con quién</h2>
	<fieldset class="segmentos separada">
		<legend class="oculto">Qué mirar</legend>
		<label v-for="(t, clave) in TABLAS" :key="clave"><input v-model="cual" type="radio" name="cruce" :value="clave" />{{ t.titulo }}</label>
	</fieldset>
	<p class="ayuda">{{ TABLAS[cual].ayuda }} En la fila, quién; en la columna, a quién.</p>
	<p v-if="!cruce.gente.length">En ese período no hay ninguna.</p>
	<div v-else class="tabla cruce con-nombres"><table>
		<thead><tr><th scope="col" /><th v-for="g in cruce.gente" :key="g.id" scope="col" class="numero">{{ g.nombre }}</th><th scope="col" class="numero">Total</th></tr></thead>
		<tbody><tr v-for="f in cruce.filas" :key="f.id">
			<th scope="row">{{ f.nombre }}</th><td v-for="c in f.celdas" :key="c.a" class="numero" :style="intensidad(c.n, cruce.maximo * 2)">{{ c.n || '–' }}</td><td class="numero"><strong>{{ f.total }}</strong></td>
		</tr></tbody>
	</table></div>
	<template v-if="datos.parejas.length">
		<h2>Los más unidos</h2>
		<p class="ayuda">Los que más se contestan, se reaccionan y se mencionan entre sí.</p>
		<div class="tabla"><table><tbody><tr v-for="(p, i) in datos.parejas" :key="i"><td>{{ i + 1 }}</td><td>{{ p.nombres.join(' y ') }}</td><td class="numero"><strong>{{ enMiles(p.n) }}</strong></td></tr></tbody></table></div>
	</template>
	<template v-if="datos.emojis.length">
		<h2>Con qué reaccionan</h2>
		<ul class="fichas"><li v-for="e in datos.emojis" :key="e.texto">{{ e.texto }} <strong>{{ enMiles(e.n) }}</strong></li></ul>
	</template>
	<template v-if="datos.destacados.length">
		<h2>Los mensajes con más reacciones</h2>
		<ul class="mensajes">
			<li v-for="(m, i) in datos.destacados" :key="i">
				<p class="texto"><template v-if="m.texto">{{ m.texto }}</template><em v-else>{{ TIPOS[m.tipo] ?? 'Un mensaje' }}</em></p>
				<p class="ayuda">{{ m.nombre }}, {{ diaCorto(m.fecha) }}. {{ m.emojis }} {{ m.n === 1 ? '1 reacción' : `${m.n} reacciones` }}</p>
			</li>
		</ul>
	</template>
</template>
