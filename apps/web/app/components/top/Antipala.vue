<script setup lang="ts">
defineProps<{ top: DatosTop }>();
const emit = defineEmits<{ cambio: [] }>();
const { yo, puede } = useYo();
const modal = useTemplateRef('modal');
const aviso = ref('');

function guardado(mensaje: string) {
	aviso.value = mensaje;
	emit('cambio');
}
</script>

<template>
	<div class="linea">
		<p class="ayuda">Puntos de los tops diarios menos los puntos pala.</p>
		<button v-if="puede('web:top.crear')" class="derecha" @click="modal?.abrir()">Cargar el top de un día</button>
	</div>
	<p v-if="aviso" role="status">{{ aviso }}</p>
	<div class="tablas">
		<div v-for="t in top.jugados" :key="t">
			<h2>{{ t }} <span v-if="top.enJuego.includes(t)" class="etiqueta pendiente">en juego</span></h2>
			<div class="tabla"><table>
				<thead><tr><th scope="col">#</th><th scope="col">Nombre</th><th scope="col" class="numero">Puntos</th><th scope="col" class="numero" title="Días en que entró al top">Días</th></tr></thead>
				<tbody><tr v-for="f in top.antipala[t]" :key="f.nombre" :class="{ primero: f.puesto === 1 && hayPrimero(top.antipala[t]), yo: f.nombre === yo?.topero?.nombre }">
					<td>{{ f.puesto }}</td><td>{{ f.nombre }}</td><td class="numero"><strong>{{ f.puntos }}</strong></td><td class="numero">{{ f.diasEnTop }}</td>
				</tr></tbody>
			</table></div>
		</div>
	</div>
	<ModalTop v-if="puede('web:top.crear')" ref="modal" @guardado="guardado" />
</template>
