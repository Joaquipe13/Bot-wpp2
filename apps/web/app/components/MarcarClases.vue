<script setup lang="ts">
type Estado = 'asistida' | 'faltada' | 'suspendida';
const props = defineProps<{
	toperoId: number;
	fecha: string;
	clases: Array<{ materia: string; inicio: string; modulos: number; estado: Estado | null; corregida: boolean; prueba: number | null }>;
	propia?: boolean;
	/** Puede cambiar también las que corrigió un admin. */
	corrige?: boolean;
	editable: boolean;
}>();
const emit = defineEmits<{ cambio: [] }>();

const TITULOS = computed<Record<Estado, string>>(() =>
	props.propia ? { asistida: 'Fui', faltada: 'Falté', suspendida: 'Se suspendió' } : { asistida: 'Fue', faltada: 'Faltó', suspendida: 'Se suspendió' }
);
/** Al fallar se dibujan de nuevo, para que quede marcado lo que está guardado. */
const vez = ref(0);
const { ocupado, error, ejecutar } = useAccion(async () => {
	emit('cambio');
	vez.value++;
});
const sePuede = (c: (typeof props.clases)[number]) => props.editable && (!c.corregida || props.corrige);

const marcar = (estado: Estado, clases: typeof props.clases) =>
	ejecutar(async () => {
		const marcas = clases.map(({ inicio }) => ({ inicio, estado }));
		await $fetch('/api/asistencia', { method: 'PUT', body: { toperoId: props.toperoId, fecha: props.fecha, marcas } });
	});
async function adjuntar(inicio: string, archivo?: File) {
	if (!archivo) return;
	const captura = await achicarImagen(archivo).catch(() => null);
	if (captura) await ejecutar(async () => void (await $fetch('/api/asistencia/prueba', { method: 'PUT', body: { fecha: props.fecha, inicio, captura } })));
	else error.value = 'No pude leer esa imagen. Probá con una foto o captura en jpg o png.';
}
</script>

<template>
	<div>
		<div v-if="propia && editable && clases.length > 1" class="linea">
			<button type="button" class="discreto chico" :disabled="ocupado" @click="marcar('asistida', clases.filter(sePuede))">Fui a todas</button>
			<button type="button" class="discreto chico" :disabled="ocupado" @click="marcar('faltada', clases.filter(sePuede))">Falté a todas</button>
		</div>
		<ul class="lista">
			<li v-for="c in clases" :key="`${c.inicio}-${vez}`">
				<span class="nombre">{{ c.materia }} <span class="ayuda">{{ c.inicio }}, {{ c.modulos }} h cátedra</span></span>
				<fieldset v-if="sePuede(c)" class="segmentos" :disabled="ocupado">
					<legend class="oculto">{{ c.materia }}</legend>
					<label v-for="(titulo, estado) in TITULOS" :key="estado">
						<input type="radio" :name="`${toperoId}-${fecha}-${c.inicio}`" :checked="c.estado === estado" @change="marcar(estado, [c])" />{{ titulo }}
					</label>
				</fieldset>
				<span v-else class="etiqueta" :class="{ activo: c.estado === 'asistida', mal: c.estado === 'faltada' }">{{ c.estado ? TITULOS[c.estado] : 'Sin marcar' }}{{ c.corregida && propia ? ' (lo corrigió un admin)' : '' }}</span>
				<span v-if="c.estado === 'suspendida' && (c.prueba || (propia && sePuede(c)))" class="linea derecha">
					<a v-if="c.prueba" :href="`/api/asistencia/prueba/${c.prueba}`" target="_blank">Ver la prueba</a>
					<label v-if="propia && sePuede(c)" class="boton discreto chico archivo">{{ c.prueba ? 'Cambiarla' : 'Adjuntar una prueba' }}
						<input class="oculto" type="file" accept="image/*" :disabled="ocupado" @change="adjuntar(c.inicio, ($event.target as HTMLInputElement).files?.[0])" />
					</label>
				</span>
			</li>
		</ul>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</div>
</template>
