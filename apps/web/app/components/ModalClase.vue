<script setup lang="ts">
import type { ClaseGuardada, Materia, Modulo, Periodo } from '@top/core';

const props = defineProps<{ modulos: Modulo[]; materias: Materia[]; cuatrimestre: '1C' | '2C'; primeroCerrado: boolean }>();
const emit = defineEmits<{ guardada: [mensaje: string] }>();

const { puede } = useYo();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();
/** Null: es una clase nueva. */
const id = ref<number | null>(null);
/** Quien solo puede borrar ve la clase, pero no la cambia. */
const permitido = computed(() => puede(id.value === null ? 'web:horario.crear' : 'web:horario.editar'));
const dia = ref(1);
const inicio = ref('');
const cantidad = ref(1);
const materiaId = ref<number | null>(null);
const periodo = ref<Periodo | null>(null);
/** Para que el buscador de materias arranque de cero cada vez que se abre. */
const vez = ref(0);

const desde = computed(() => props.modulos.findIndex((m) => m.inicio === inicio.value));
/** Los finales posibles, según a qué hora empieza. */
const finales = computed(() => (desde.value < 0 ? [] : props.modulos.slice(desde.value).map((m) => m.fin)));
watch(finales, (f) => (cantidad.value = Math.min(cantidad.value, f.length || 1)));
const periodos = computed(() => (['1C', '2C', 'anual'] as const).filter((p) => p !== '1C' || !props.primeroCerrado));

function abrir(clase: { id: number | null; dia: number; inicio: string; modulos: number; materiaId: number | null; periodo: Periodo | null }) {
	id.value = clase.id;
	dia.value = clase.dia;
	inicio.value = props.modulos.some((m) => m.inicio === clase.inicio) ? clase.inicio : '';
	cantidad.value = clase.modulos;
	materiaId.value = clase.materiaId;
	periodo.value = clase.periodo;
	error.value = '';
	vez.value++;
	modal.value?.abrir();
}
defineExpose({
	agregar: (dia: number, inicio: string) => abrir({ id: null, dia, inicio, modulos: 1, materiaId: null, periodo: null }),
	cambiar: (clase: ClaseGuardada) => abrir(clase),
});

/** Propone cómo se viene cursando. Si es de un cuatrimestre, el que se está mirando. */
function proponerPeriodo(materia: Materia) {
	if (materia.periodo) periodo.value = materia.periodo === 'anual' ? 'anual' : props.cuatrimestre;
}

async function mandar(accion: () => Promise<unknown>, mensaje: string) {
	if (!(await ejecutar(async () => void (await accion())))) return;
	modal.value?.cerrar();
	emit('guardada', mensaje);
}
const nombre = computed(() => props.materias.find((m) => m.id === materiaId.value)?.nombre ?? '');

function guardar() {
	if (materiaId.value === null) return (error.value = 'Elegí una materia de la lista.');
	if (!periodo.value) return (error.value = 'Elegí si es de un cuatrimestre o anual.');
	const body = { materiaId: materiaId.value, dia: dia.value, inicio: inicio.value, modulos: cantidad.value, periodo: periodo.value };
	const ruta = '/api/horario/clases';
	return mandar(
		() => (id.value === null ? $fetch(ruta, { method: 'POST', body }) : $fetch<unknown>(`${ruta}/${id.value}`, { method: 'PUT', body })),
		`${nombre.value} guardada: ${PERIODO[periodo.value].toLowerCase()}.`
	);
}
function borrar() {
	if (!confirm(`¿Borrar ${nombre.value} del ${DIAS[dia.value - 1]!.toLowerCase()}?`)) return;
	return mandar(() => $fetch<unknown>(`/api/horario/clases/${id.value}`, { method: 'DELETE' }), `${nombre.value} borrada.`);
}
</script>

<template>
	<ModalBase ref="modal" :titulo="`${id === null ? 'Agregar clase' : 'Cambiar clase'}: ${DIAS[dia - 1]!.toLowerCase()}`" :error="error" :ocupado="ocupado" :listo="permitido" @guardar="guardar">
		<fieldset :disabled="!permitido">
			<div class="linea">
				<label>Desde
					<select v-model="inicio" required>
						<option v-for="m in modulos" :key="m.inicio" :value="m.inicio">{{ m.inicio }}</option>
					</select>
				</label>
				<label>Hasta
					<select v-model="cantidad" required autofocus>
						<option v-for="(fin, i) in finales" :key="fin" :value="i + 1">{{ fin }}</option>
					</select>
				</label>
				<span class="ayuda horas">{{ cantidad }} h cátedra</span>
			</div>
			<div class="materia-y-periodo">
				<ElegirMateria :key="vez" v-model="materiaId" :materias="materias" @elegir="proponerPeriodo" />
				<fieldset>
					<legend>Se cursa</legend>
					<div class="segmentos">
						<label v-for="p in periodos" :key="p" :title="PERIODO[p]"><input v-model="periodo" type="radio" name="periodo" :value="p" />{{ PERIODO_CORTO[p] }}</label>
					</div>
				</fieldset>
			</div>
		</fieldset>
		<template #acciones>
			<button v-if="id !== null && puede('web:horario.borrar')" type="button" class="discreto derecha" :disabled="ocupado" @click="borrar">Borrar</button>
		</template>
	</ModalBase>
</template>
