<script setup lang="ts">
import type { EstadoJuntada, TipoAviso } from '@top/core';

definePageMeta({ permiso: 'web:juntadas.ver' });

const { yo, puede } = useYo();
const { id, ruta, pedido } = useJuntada();
const { data: juntada, refresh } = await pedido;
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);

const mapa = computed(() => `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: juntada.value!.lugar })}`);
const compartir = computed(() => `https://wa.me/?${new URLSearchParams({ text: juntada.value!.texto })}`);
const mio = computed(() => juntada.value?.invitados.find((i) => i.id === yo.value?.id)?.carnet);
const grupos = computed(() => {
	const gente = juntada.value?.invitados ?? [];
	return [
		{ titulo: 'Llegaron', gente: gente.filter((i) => i.llegoEn !== null) },
		{ titulo: juntada.value?.pasada ? 'Dijeron que iban' : 'Van', gente: gente.filter((i) => i.llegoEn === null && i.respuesta === 'va') },
		{ titulo: 'No van', gente: gente.filter((i) => i.llegoEn === null && i.respuesta === 'no') },
		{ titulo: 'Sin contestar', gente: gente.filter((i) => i.llegoEn === null && i.respuesta === null) },
	].filter((g) => g.gente.length);
});
/** Desde que se abre la puerta y para siempre, para corregir. */
const seMarca = computed(() => juntada.value?.puedeEditar && juntada.value.estado !== 'suspendida' && (juntada.value.puerta || juntada.value.pasada));

const marcar = (usuarioId: number, llego: boolean) => ejecutar(async () => void (await $fetch<unknown>(`${ruta}/llegada`, { method: 'PUT', body: { usuarioId, llego } })));

const suspendiendo = ref(false);
const motivo = ref('');
const cambiarEstado = (estado: EstadoJuntada) =>
	ejecutar(async () => {
		const { avisada } = await $fetch<{ avisada: boolean }>(`${ruta}/estado`, { method: 'PUT', body: { estado, motivo: estado === 'suspendida' ? motivo.value : '' } });
		suspendiendo.value = false;
		motivo.value = '';
		if (estado === 'suspendida') return `Suspendida.${avisada ? ' El bot lo va a avisar en el grupo.' : ''}`;
		return estado === 'confirmada' ? 'Confirmada: se hace.' : 'Volvió a quedar por confirmar.';
	});

const AVISOS: Record<TipoAviso, string> = { invitacion: 'Invitación', recordatorio: 'Recordatorio', cambio: 'Cambio', suspension: 'Suspensión' };
const pendiente = computed(() => juntada.value?.avisos?.lista.find((a) => a.estado === 'pendiente'));
const seInvito = computed(() => juntada.value?.avisos?.lista.some((a) => a.tipo === 'invitacion' && a.estado === 'enviado'));
const avisar = (tipo: TipoAviso) =>
	ejecutar(async () => {
		await $fetch<unknown>(`${ruta}/aviso`, { method: 'POST', body: { tipo } });
		return 'Listo: el bot lo manda en cuanto pueda.';
	});
const cancelarAviso = () => ejecutar(async () => void (await $fetch<unknown>(`${ruta}/aviso`, { method: 'DELETE' })));

// Mientras el bot tiene un aviso por mandar, o la gente está llegando, se actualiza sola.
let reloj: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
	reloj = setInterval(() => {
		if (!ocupado.value && document.visibilityState === 'visible' && (pendiente.value || juntada.value?.puerta)) refresh();
	}, 15_000);
});
onBeforeUnmount(() => clearInterval(reloj));

async function borrar() {
	const { titulo, llegaron } = juntada.value!;
	if (!confirm(`¿Borrar ${titulo}?${llegaron ? ' Cambia el recuento de los que fueron.' : ''}`)) return;
	const listo = await ejecutar(async () => {
		await $fetch<unknown>(ruta, { method: 'DELETE' });
		await navigateTo('/juntadas');
	});
	return listo;
}
</script>

<template>
	<section v-if="juntada">
		<p class="migas"><NuxtLink to="/juntadas">Juntadas</NuxtLink></p>
		<h1>{{ juntada.titulo }}</h1>
		<p class="datos-juntada">
			{{ juntada.cuando }}<template v-if="juntada.lugar"><br /><a :href="mapa" target="_blank" rel="noopener">{{ juntada.lugar }}</a></template>
			<br /><span class="ayuda">Organiza{{ juntada.organizadores.length > 1 ? 'n' : '' }}: {{ juntada.organizadores.map((o) => o.nombre).join(', ') }}{{ juntada.paraTodos ? '' : ' · privada' }}</span>
			<br /><JuntadasEstado :juntada="juntada" />
		</p>
		<p v-if="juntada.detalle" class="texto">{{ juntada.detalle }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-if="aviso" role="status">{{ aviso }}</p>

		<JuntadasCarnet v-if="mio" :carnet="mio" :titulo="juntada.titulo" />
		<template v-else>
			<JuntadasRespuesta :juntada="juntada" @cambio="refresh()" />
			<p v-if="juntada.puerta && puede('web:juntadas.responder')">¿Ya llegaste? Escaneá el QR de quien organiza, o <NuxtLink :to="`/juntadas/${id}/llegue`">escribí la frase</NuxtLink>.</p>
		</template>

		<div class="linea separada-arriba">
			<NuxtLink v-if="juntada.puedeEditar && juntada.puerta" class="boton" :to="`/juntadas/${id}/puerta`">Abrir la puerta</NuxtLink>
			<a v-if="!juntada.pasada && juntada.estado !== 'suspendida'" class="boton discreto" :href="compartir" target="_blank" rel="noopener">Mandar por WhatsApp</a>
		</div>

		<template v-for="g in grupos" :key="g.titulo">
			<h2>{{ g.titulo }} ({{ g.gente.length }})</h2>
			<ul class="fichas">
				<li v-for="i in g.gente" :key="i.id">
					<label v-if="seMarca" class="tilde"><input type="checkbox" :checked="i.llegoEn !== null" :disabled="ocupado" :aria-label="`${i.nombre} llegó`" @change="marcar(i.id, i.llegoEn === null)" />{{ i.nombre }}</label>
					<template v-else>{{ i.nombre }}</template>
					<span v-if="i.carnet" class="ayuda"> {{ i.carnet.titulo }}</span>
				</li>
			</ul>
		</template>
		<p v-if="seMarca" class="ayuda">Tildá a quien haya venido y no se haya registrado.</p>

		<template v-if="juntada.puedeEditar || juntada.puedeBorrar">
			<h2>Organizar</h2>
			<div class="linea">
				<template v-if="juntada.puedeEditar">
					<button v-if="!juntada.pasada && juntada.estado === 'abierta'" :disabled="ocupado" @click="cambiarEstado('confirmada')">Confirmar que se hace</button>
					<button v-if="!juntada.pasada && juntada.estado !== 'abierta'" class="discreto" :disabled="ocupado" @click="cambiarEstado('abierta')">{{ juntada.estado === 'suspendida' ? 'Ya no está suspendida' : 'Volver a "por confirmar"' }}</button>
					<button v-if="!juntada.pasada && juntada.estado !== 'suspendida' && !juntada.llegaron && !suspendiendo" class="discreto" :disabled="ocupado" @click="suspendiendo = true">Suspender</button>
					<NuxtLink class="boton discreto" :to="`/juntadas/${id}/editar`">Editar</NuxtLink>
				</template>
				<button v-if="juntada.puedeBorrar" class="discreto" :disabled="ocupado" @click="borrar">Borrar</button>
			</div>
			<form v-if="suspendiendo" class="linea" @submit.prevent="cambiarEstado('suspendida')">
				<label>Por qué (opcional) <input v-model="motivo" maxlength="200" placeholder="Llueve" /></label>
				<button :disabled="ocupado">Suspender</button>
				<button type="button" class="discreto" @click="suspendiendo = false">Cancelar</button>
			</form>
		</template>

		<template v-if="juntada.avisos && (!juntada.pasada || juntada.avisos.lista.length)">
			<h2>Avisos en el grupo</h2>
			<p v-if="!juntada.avisos.grupo">Todavía no se sabe en qué grupo avisar: se elige en Configuración.</p>
			<template v-else-if="!juntada.pasada && juntada.estado !== 'suspendida'">
				<p v-if="pendiente">
					{{ AVISOS[pendiente.tipo] }} esperando. {{ juntada.avisos.espera ?? 'El bot la manda en menos de un minuto.' }}
					<button class="discreto chico" :disabled="ocupado" @click="cancelarAviso">No avisar</button>
				</p>
				<div v-else class="linea">
					<button v-if="!seInvito" class="discreto" :disabled="ocupado" @click="avisar('invitacion')">Invitar en «{{ juntada.avisos.grupo }}»</button>
					<button v-else class="discreto" :disabled="ocupado" @click="avisar('recordatorio')">Recordarles a los que no contestaron</button>
				</div>
			</template>
			<p v-else-if="pendiente">{{ AVISOS[pendiente.tipo] }} esperando. {{ juntada.avisos.espera ?? 'El bot la manda en menos de un minuto.' }}</p>
			<ul v-if="juntada.avisos.lista.some((a) => a.estado !== 'pendiente')" class="ayuda">
				<li v-for="a in juntada.avisos.lista.filter((x) => x.estado !== 'pendiente')" :key="a.id">{{ AVISOS[a.tipo] }}: {{ a.estado }}, {{ momentoCorto(a.enviadoEn ?? a.creadoEn) }}</li>
			</ul>
		</template>
	</section>
	<section v-else>
		<h1>Esa juntada no existe</h1>
		<p>Puede que la hayan borrado o que sea privada. <NuxtLink to="/juntadas">Ver las juntadas</NuxtLink></p>
	</section>
</template>
