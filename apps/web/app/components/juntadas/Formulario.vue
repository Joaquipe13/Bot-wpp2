<script setup lang="ts">
import type { DatosJuntada } from '@top/core';

const props = defineProps<{
	inicial: DatosJuntada;
	/** A quiénes se puede elegir para cada cosa. */
	organizan: Array<{ id: number; nombre: string }>;
	invitables: Array<{ id: number; nombre: string }>;
	/** Dónde se avisaría, o null si todavía no se sabe. */
	grupo: string | null;
	/** Qué se avisa al guardar. null: nada. */
	aviso: 'invitacion' | 'cambio' | null;
	boton: string;
	error: string;
	ocupado: boolean;
}>();
const emit = defineEmits<{ guardar: [juntada: DatosJuntada, avisar: boolean] }>();
defineSlots<{ default(): unknown }>();

const { yo, puede } = useYo();
const datos = ref<DatosJuntada>(structuredClone(toRaw(props.inicial)));
const puedeAvisar = computed(() => props.aviso !== null && props.grupo !== null && puede('web:juntadas.avisar'));
const quiereAvisar = ref(true);
/** El aviso lo lee todo el grupo: una privada no se cuenta salvo que lo pidan. */
watch(() => datos.value.paraTodos, (todos) => (quiereAvisar.value = todos));
</script>

<template>
	<form class="columna ancha" @submit.prevent="emit('guardar', datos, puedeAvisar && quiereAvisar)">
		<label>Qué se hace <input v-model="datos.titulo" required maxlength="80" placeholder="Asado de fin de cursada" /></label>
		<div class="linea">
			<label>Día <input v-model="datos.fecha" type="date" required /></label>
			<label>Hora <input v-model="datos.hora" type="time" required /></label>
		</div>
		<label>Dónde (opcional) <input v-model="datos.lugar" maxlength="120" /></label>
		<label>Detalles (opcional) <textarea v-model="datos.detalle" maxlength="1000" rows="3" placeholder="Qué llevar, cuánto sale, cómo llegar" /></label>

		<fieldset>
			<legend>Quién organiza</legend>
			<div class="pinceles">
				<label v-for="g in organizan" :key="g.id" class="pincel"><input v-model="datos.organizadores" type="checkbox" :value="g.id" />{{ g.nombre }}{{ g.id === yo?.id ? ' (vos)' : '' }}</label>
			</div>
			<p class="ayuda">Aparecen los que tienen permiso para crear juntadas. La pueden cambiar, confirmar, suspender y abrir la puerta.</p>
		</fieldset>

		<fieldset>
			<legend>A quién se invita</legend>
			<div class="segmentos">
				<label><input v-model="datos.paraTodos" type="radio" name="para-todos" :value="true" />A todos</label>
				<label><input v-model="datos.paraTodos" type="radio" name="para-todos" :value="false" />Elegir</label>
			</div>
			<template v-if="!datos.paraTodos">
				<div class="pinceles">
					<label v-for="g in invitables" :key="g.id" class="pincel"><input v-model="datos.invitados" type="checkbox" :value="g.id" />{{ g.nombre }}</label>
				</div>
				<p class="ayuda">Aparecen los que tienen permiso para ver juntadas. La ven solo los que elijas.</p>
			</template>
		</fieldset>

		<div v-if="puedeAvisar">
			<label class="tilde"><input v-model="quiereAvisar" type="checkbox" />Avisar {{ aviso === 'cambio' ? 'el cambio ' : '' }}en el grupo «{{ grupo }}»</label>
			<p class="ayuda">
				{{ datos.paraTodos ? 'Un solo mensaje que menciona a todos.' : 'Menciona solo a los invitados, pero lo lee todo el grupo.' }}
				Se responde reaccionando con 👍 o 👎.
			</p>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<div class="linea"><button :disabled="ocupado || !datos.organizadores.length">{{ boton }}</button><slot /></div>
	</form>
</template>
