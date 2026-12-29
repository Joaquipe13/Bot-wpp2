<script setup lang="ts">
type Pala = NonNullable<DatosTop['pala']>;
const props = defineProps<{ top: DatosTop; pala: Pala }>();
const emit = defineEmits<{ cambio: [] }>();

const { yo, puede } = useYo();
const modal = useTemplateRef('modal');
const { ocupado, error, aviso, ejecutar } = useAccion();
const cargaTodos = computed(() => puede('web:finales.crear'));
const cargaPropios = computed(() => !!yo.value?.topero && puede('web:misfinales.crear'));
const nota = (f: { nota: number | null; puntos: number }) => f.nota ?? ({ 3: '6/7', 4: '8/9', 5: '10' }[f.puntos] ?? 'No aprobó');

function guardado(mensaje: string) {
	aviso.value = mensaje;
	emit('cambio');
}
const conCapturas = computed(() => props.pala.finales.some((f) => f.tieneCaptura));
const conAcciones = computed(() => props.pala.finales.some((f) => f.editable || f.borrable));
function borrar(f: Pala['finales'][number]) {
	if (!confirm(`¿Borrar el final de ${f.materia ?? 'materia desconocida'} de ${f.nombre}?`)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`/api/top/finales/${f.id}`, { method: 'DELETE' });
		emit('cambio');
		return 'Final borrado.';
	});
}
</script>

<template>
	<div class="linea">
		<p class="ayuda">Cada final rendido suma 1. Aprobarlo suma además 2 con 6 o 7, 3 con 8 o 9, y 4 con 10.</p>
		<button v-if="cargaTodos || cargaPropios" class="derecha" @click="modal?.abrir()">{{ cargaTodos ? 'Cargar un final' : 'Cargar un final mío' }}</button>
	</div>
	<p v-if="aviso" role="status">{{ aviso }}</p>
	<p v-if="error" class="error" role="alert">{{ error }}</p>
	<div v-if="pala.tablas" class="tablas">
		<div v-for="t in top.jugados" :key="t">
			<h2>{{ t }} <span v-if="top.enJuego.includes(t)" class="etiqueta pendiente">en juego</span></h2>
			<div class="tabla"><table>
				<thead><tr><th scope="col">#</th><th scope="col">Nombre</th><th scope="col" class="numero">Rindió</th><th scope="col" class="numero">6/7</th><th scope="col" class="numero">8/9</th><th scope="col" class="numero">10</th><th scope="col" class="numero">Puntos</th></tr></thead>
				<tbody><tr v-for="f in pala.tablas[t]" :key="f.nombre" :class="{ primero: f.puesto === 1 && f.puntos > 0, yo: f.nombre === yo?.topero?.nombre }">
					<td>{{ f.puesto }}</td><td>{{ f.nombre }}</td><td class="numero">{{ f.rendidos }}</td><td class="numero">{{ f.seisSiete }}</td><td class="numero">{{ f.ochoNueve }}</td><td class="numero">{{ f.diez }}</td><td class="numero"><strong>{{ f.puntos }}</strong></td>
				</tr></tbody>
			</table></div>
		</div>
	</div>
	<h2>{{ pala.tablas ? 'Finales rendidos' : 'Mis finales' }}</h2>
	<p v-if="pala.finales.some((f) => f.fechaEstimada)" class="ayuda">Los que no tienen día vienen del Excel, que solo guardaba el puntaje.</p>
	<div v-if="pala.finales.length" class="tabla"><table>
		<thead><tr><th scope="col">Día</th><th scope="col">Nombre</th><th scope="col">Materia</th><th scope="col" class="numero">Nota</th><th v-if="conCapturas" scope="col">Captura</th><th v-if="conAcciones" scope="col"><span class="oculto">Acciones</span></th></tr></thead>
		<tbody><tr v-for="f in pala.finales" :key="f.id">
			<td>{{ f.fechaEstimada ? '–' : fechaCorta(f.fecha) }}</td><td>{{ f.nombre }}</td><td>{{ f.materia ?? '–' }}</td><td class="numero">{{ nota(f) }}</td>
			<td v-if="conCapturas">
				<a v-if="f.verCaptura" :href="`/api/top/finales/${f.id}/captura`" target="_blank" :aria-label="`Ver la captura de ${f.materia ?? 'el final'} de ${f.nombre}`">Ver</a>
				<template v-else>{{ f.tieneCaptura ? 'Sí' : '–' }}</template>
			</td>
			<td v-if="conAcciones" class="acciones">
				<button v-if="f.editable" class="discreto" :disabled="ocupado" :aria-label="`Editar ${f.materia ?? 'el final'} de ${f.nombre}`" @click="modal?.abrir(f)">Editar</button>
				<button v-if="f.borrable" class="discreto" :disabled="ocupado" :aria-label="`Borrar ${f.materia ?? 'el final'} de ${f.nombre}`" @click="borrar(f)">Borrar</button>
			</td>
		</tr></tbody>
	</table></div>
	<p v-else>{{ pala.tablas ? 'Todavía no rindió nadie.' : 'No tenés finales cargados este año.' }}</p>
	<ModalFinal v-if="cargaTodos || cargaPropios || conAcciones" ref="modal" @guardado="guardado" />
</template>
