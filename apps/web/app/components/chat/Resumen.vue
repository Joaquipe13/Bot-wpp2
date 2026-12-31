<script setup lang="ts">
const props = defineProps<{ datos: DatosChat<'resumen'> }>();
const { yo } = useYo();

const cifras = computed(() => {
	const t = props.datos.total;
	return [
		{ titulo: 'Mensajes', valor: enMiles(t.mensajes) },
		{ titulo: 'Por día', valor: enMiles(t.dias ? Math.round(t.mensajes / t.dias) : 0) },
		{ titulo: 'Palabras', valor: enMiles(t.palabras) },
		{ titulo: 'Stickers', valor: enMiles(t.stickers) },
		{ titulo: 'Fotos', valor: enMiles(t.fotos) },
		{ titulo: 'Audios', valor: enMiles(t.audios), detalle: t.audios ? tiempoDeAudio(t.segundos) : '' },
		{ titulo: 'Reacciones', valor: enMiles(t.reacciones) },
	];
});
const tope = computed(() => Math.max(1, ...props.datos.personas.map((p) => p.mensajes)));
const columnas = computed(() => {
	const { evolucion } = props.datos;
	const variosAnios = evolucion.length > 1 && evolucion[0]!.cuando.slice(0, 4) !== evolucion.at(-1)!.cuando.slice(0, 4);
	const cada = Math.ceil(evolucion.length / (variosAnios ? 7 : 12));
	return evolucion.map(({ cuando, n }, i) => {
		const esMes = cuando.length === 7;
		return {
			fecha: cuando,
			valor: n,
			titulo: esMes ? mesLargo(cuando) : fechaLarga(cuando),
			corto: (evolucion.length - 1 - i) % cada ? '' : esMes ? mesCorto(cuando, variosAnios) : String(Number(cuando.slice(8))),
		};
	});
});
</script>

<template>
	<p v-if="!datos.total.mensajes">En ese período nadie escribió nada.</p>
	<template v-else>
		<dl class="cifras">
			<div v-for="c in cifras" :key="c.titulo"><dt>{{ c.titulo }}</dt><dd>{{ c.valor }}<small v-if="c.detalle">{{ c.detalle }}</small></dd></div>
		</dl>
		<figure class="grafico">
			<figcaption>Mensajes por persona</figcaption>
			<ul class="barras">
				<li v-for="p in datos.personas" :key="p.id" :title="`${p.nombre}: ${p.porcentaje}% de los mensajes`">
					<span>{{ p.nombre }}</span><span class="riel"><i :style="{ width: `${(p.mensajes / tope) * 100}%` }" /><b>{{ enMiles(p.mensajes) }}</b></span>
				</li>
			</ul>
		</figure>
		<GraficoColumnas v-if="columnas.length > 1" :titulo="datos.evolucion[0]!.cuando.length === 7 ? 'Mensajes por mes' : 'Mensajes por día'" :dias="columnas" />
		<h2>En números</h2>
		<div class="tabla con-nombres"><table>
			<thead><tr>
				<th scope="col">Nombre</th><th scope="col" class="numero">Mensajes</th><th scope="col" class="numero" title="De todos los mensajes">%</th><th scope="col" class="numero">Palabras</th>
				<th scope="col" class="numero">Stickers</th><th scope="col" class="numero">Fotos</th><th scope="col" class="numero">Videos</th><th scope="col" class="numero">Audios</th>
				<th scope="col" class="numero" title="Las que le pusieron a sus mensajes">Reacciones</th><th scope="col" class="numero" title="En los que escribió algo">Días</th>
			</tr></thead>
			<tbody><tr v-for="p in datos.personas" :key="p.id" :class="{ mia: p.id === yo?.id }">
				<th scope="row">{{ p.nombre }}</th><td class="numero"><strong>{{ enMiles(p.mensajes) }}</strong></td><td class="numero">{{ p.porcentaje }}%</td><td class="numero">{{ enMiles(p.palabras) }}</td>
				<td class="numero">{{ enMiles(p.stickers) }}</td><td class="numero">{{ enMiles(p.fotos) }}</td><td class="numero">{{ enMiles(p.videos) }}</td><td class="numero">{{ enMiles(p.audios) }}</td>
				<td class="numero">{{ enMiles(p.reacciones) }}</td><td class="numero">{{ enMiles(p.dias) }}</td>
			</tr></tbody>
		</table></div>
	</template>
</template>
