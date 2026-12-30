<script setup lang="ts">
import type { TorneoPokemon } from '@top/core';

/** Crea un torneo o cambia los datos del que está en curso. */
const props = defineProps<{ torneo: TorneoPokemon | null; hoy: string }>();
const emit = defineEmits<{ guardado: [mensaje: string] }>();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();
const datos = ref({ nombre: '', fecha: '', reglas: '', tercerPuesto: false });

defineExpose({
	abrir() {
		const t = props.torneo;
		datos.value = t ? { nombre: t.nombre, fecha: t.fecha, reglas: t.reglas, tercerPuesto: t.tercerPuesto } : { nombre: `Torneo Pokémon ${props.hoy.slice(0, 4)}`, fecha: '', reglas: '', tercerPuesto: false };
		error.value = '';
		modal.value?.abrir();
	},
});

async function guardar() {
	const listo = await ejecutar(async () => {
		if (props.torneo) await $fetch<unknown>(`/api/pokemon/${props.torneo.id}`, { method: 'PUT', body: datos.value });
		else await $fetch<unknown>('/api/pokemon', { method: 'POST', body: datos.value });
	});
	if (!listo) return;
	modal.value?.cerrar();
	emit('guardado', props.torneo ? 'Guardado.' : 'Torneo creado: ya se pueden anotar.');
}
</script>

<template>
	<ModalBase ref="modal" :titulo="torneo ? 'Datos del torneo' : 'Crear un torneo'" :error="error" :ocupado="ocupado" @guardar="guardar">
		<div class="columna ancha">
			<label>Nombre <input v-model="datos.nombre" required maxlength="80" /></label>
			<label>Día <input v-model="datos.fecha" type="date" required /></label>
			<label>Reglas (opcional) <textarea v-model="datos.reglas" maxlength="2000" rows="5" placeholder="Formato, nivel, qué está prohibido…" /></label>
			<label class="tilde"><input v-model="datos.tercerPuesto" type="checkbox" />Se juega por el tercer puesto</label>
		</div>
	</ModalBase>
</template>
