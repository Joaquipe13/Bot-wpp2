<script setup lang="ts">
definePageMeta({ permiso: 'web:horario.ver' });

const { yo, puede } = useYo();
const route = useRoute();
// El año y el cuatrimestre están en la dirección, para que recargar no los pierda.
const { data, refresh } = await useFetch('/api/horario', {
	query: { anio: computed(() => route.query.anio), cuatri: computed(() => route.query.cuatri) },
});
const puedeCargar = computed(() => yo.value?.topero && puede('web:horario.crear', 'web:horario.editar', 'web:horario.borrar'));
const editable = computed(() => (data.value?.editable && puedeCargar.value) || false);
const seAgrega = computed(() => editable.value && puede('web:horario.crear'));
const seCambia = computed(() => editable.value && puede('web:horario.editar', 'web:horario.borrar'));
const clases = computed(() => data.value?.clases ?? []);

const modal = useTemplateRef('modal');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);
const bajas = ref<Record<number, string>>({});
watch(() => [data.value?.anio, data.value?.cuatrimestre].join(), () => (aviso.value = ''));

async function guardada(mensaje: string) {
	await refresh();
	aviso.value = mensaje;
}

/** Clases que quedaron descolocadas porque cambió el horario de la facultad. */
const descolocadas = computed(() =>
	clases.value.filter((c) => {
		const i = data.value!.modulos.findIndex((m) => m.inicio === c.inicio);
		return i < 0 || i + c.modulos > data.value!.modulos.length;
	})
);

/** Las materias que cursa ahora, para poder dejarlas. */
const cursadas = computed(() => {
	if (!editable.value || !puede('web:horario.editar') || data.value!.cuatrimestre !== data.value!.cuatrimestreActual) return [];
	const porMateria = new Map<number, { id: number; nombre: string; dejadaEl: string | null; sugerida: string; horas: number }>();
	for (const c of clases.value) {
		const fecha = proximo(c.dia, data.value!.hoy);
		const m = porMateria.get(c.materiaId);
		if (!m) porMateria.set(c.materiaId, { id: c.materiaId, nombre: c.materia, dejadaEl: c.dejadaEl, sugerida: fecha, horas: c.modulos });
		else {
			m.horas += c.modulos;
			if (fecha < m.sugerida) m.sugerida = fecha;
		}
	}
	return [...porMateria.values()];
});

const dejar = (id: number, fecha: string | null) =>
	ejecutar(async () => {
		await $fetch(`/api/materias/${id}/baja`, { method: 'PUT', body: { fecha } });
		delete bajas.value[id];
	});
</script>

<template>
	<section v-if="data">
		<h1>Mi horario {{ data.anio }}</h1>
		<PestanasHorario />
		<p v-if="!yo?.topero">Todavía no tenés un topero asignado. Pedíselo a un admin para cargar tu horario.</p>
		<template v-else>
			<ElegirAnio :anio="data.anio" :anios="data.anios" />
			<ElegirCuatrimestre :cuatrimestre="data.cuatrimestre" />
			<p v-if="puedeCargar && data.anio < data.aCargar">
				El horario {{ data.anio }} ya no se cambia. <NuxtLink :to="{ query: { anio: data.aCargar } }">Cargar el de {{ data.aCargar }}</NuxtLink>
			</p>
			<p v-else-if="puedeCargar && !editable" class="ayuda">El primer cuatrimestre ya terminó: quedó como estaba.</p>
			<p v-if="editable" class="ayuda">
				{{ [seAgrega && 'Tocá una hora para agregar una clase.', seCambia && 'Tocá una clase para cambiarla.'].filter(Boolean).join(' ') }}
				{{ data.anio > data.actual ? 'Vale desde marzo.' : 'Los cambios valen desde hoy.' }}
				Quien no carga su horario no participa del top.
			</p>
			<p v-if="aviso" role="status">{{ aviso }}</p>
			<p v-if="seCambia && descolocadas.length" class="error">
				Cambió el horario de la facultad y estas clases ya no coinciden:
				<button v-for="c in descolocadas" :key="c.id" type="button" class="discreto" @click="modal?.cambiar(c)">{{ c.materia }}, {{ DIAS[c.dia - 1]!.toLowerCase() }} {{ c.inicio }}</button>
			</p>

			<GrillaHorario
				v-if="editable || clases.length" :modulos="data.modulos" :clases="clases" :se-agrega="seAgrega" :se-cambia="seCambia"
				@agregar="(dia, inicio) => modal?.agregar(dia, inicio)" @cambiar="(c) => modal?.cambiar(c)"
			/>
			<p v-else>No tenés clases cargadas en este cuatrimestre.</p>
			<ModalClase
				v-if="editable" ref="modal" :modulos="data.modulos" :materias="data.materias" :cuatrimestre="data.cuatrimestre"
				:primero-cerrado="data.primeroCerrado" @guardada="guardada"
			/>

			<template v-if="cursadas.length">
				<h2>Dejar una materia</h2>
				<p class="ayuda">Poné el día de la primera clase que vas a faltar. Después de ese día desaparece de tu horario.</p>
				<p v-if="error" class="error" role="alert">{{ error }}</p>
				<ul class="lista">
					<li v-for="c in cursadas" :key="c.id">
						<span>{{ c.nombre }} <span class="ayuda">{{ c.horas }} h cátedra por semana</span></span>
						<template v-if="c.dejadaEl">
							<span class="etiqueta pendiente">La dejás el {{ fechaCorta(c.dejadaEl) }}</span>
							<button class="discreto" :disabled="ocupado" @click="dejar(c.id, null)">Deshacer</button>
						</template>
						<form v-else-if="bajas[c.id] !== undefined" class="linea" @submit.prevent="dejar(c.id, bajas[c.id]!)">
							<label><span class="oculto">Primera clase que faltás</span><input v-model="bajas[c.id]" type="date" required /></label>
							<button :disabled="ocupado">Confirmar</button>
							<button type="button" class="discreto" @click="delete bajas[c.id]">Cancelar</button>
						</form>
						<button v-else class="discreto" :disabled="ocupado" @click="bajas[c.id] = c.sugerida">Dejar</button>
					</li>
				</ul>
			</template>
		</template>
	</section>
</template>
