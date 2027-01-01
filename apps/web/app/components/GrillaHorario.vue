<script setup lang="ts">
import type { ClaseGuardada, Modulo } from '@top/core';

const props = defineProps<{ modulos: Modulo[]; clases: ClaseGuardada[]; seAgrega?: boolean; seCambia?: boolean }>();
/** Para mirar alcanza con las horas en que hay algo. Para agregar hacen falta también las libres. */
const modulos = computed(() => {
	if (props.seAgrega) return props.modulos;
	const ocupados = props.clases.flatMap((c) => {
		const desde = props.modulos.findIndex((m) => m.inicio === c.inicio);
		return desde < 0 ? [] : [desde, Math.min(desde + c.modulos, props.modulos.length) - 1];
	});
	return ocupados.length ? props.modulos.slice(Math.min(...ocupados), Math.max(...ocupados) + 1) : props.modulos;
});
const emit = defineEmits<{ agregar: [dia: number, inicio: string]; cambiar: [clase: ClaseGuardada] }>();

interface Bloque {
	clase: ClaseGuardada;
	alto: number;
	fin: string;
}
/** Por hora y día: la clase que empieza ahí, null si está libre, o undefined si la ocupa una que empezó antes. */
const filas = computed(() => {
	const filas = modulos.value.map(() => DIAS.map((): Bloque | null | undefined => null));
	for (const clase of props.clases) {
		const desde = modulos.value.findIndex((m) => m.inicio === clase.inicio);
		if (desde < 0) continue;
		const alto = Math.min(clase.modulos, modulos.value.length - desde);
		for (let i = 1; i < alto; i++) filas[desde + i]![clase.dia - 1] = undefined;
		filas[desde]![clase.dia - 1] = { clase, alto, fin: modulos.value[desde + alto - 1]!.fin };
	}
	return filas;
});
const color = (c: ClaseGuardada) => ({ '--tono': `${(c.materiaId * 137 + 150) % 360}` });
const detalle = (b: Bloque, i: number) =>
	`${b.clase.materia}, ${DIAS[b.clase.dia - 1]} de ${modulos.value[i]!.inicio} a ${b.fin}, ${PERIODO[b.clase.periodo].toLowerCase()}`;
</script>

<template>
	<div class="tabla grilla">
		<table>
			<thead>
				<tr>
					<th scope="col">Hora</th>
					<th v-for="d in DIAS" :key="d" scope="col">{{ d.slice(0, 3) }}</th>
				</tr>
			</thead>
			<tbody>
				<tr v-for="(m, i) in modulos" :key="m.inicio" :class="{ recreo: i > 0 && modulos[i - 1]!.fin !== m.inicio }">
					<th scope="row" :title="`${m.inicio} a ${m.fin}`">{{ m.inicio }}</th>
					<template v-for="(b, j) in filas[i]" :key="j">
						<td v-if="b" :rowspan="b.alto">
							<component
								:is="seCambia ? 'button' : 'div'" :type="seCambia ? 'button' : undefined"
								class="bloque materia" :style="color(b.clase)" :title="detalle(b, i)"
								:aria-label="seCambia ? `Cambiar ${detalle(b, i)}` : undefined" @click="seCambia && emit('cambiar', b.clase)"
							>
								<span>{{ b.clase.materia }}</span>
								<small v-if="b.alto > 1 && b.clase.periodo !== 'anual'">{{ b.clase.periodo }}</small>
							</component>
						</td>
						<td v-else-if="b === null">
							<button v-if="seAgrega" type="button" class="libre" :aria-label="`Agregar una clase el ${DIAS[j]} a las ${m.inicio}`" @click="emit('agregar', j + 1, m.inicio)" />
						</td>
					</template>
				</tr>
			</tbody>
		</table>
	</div>
</template>
