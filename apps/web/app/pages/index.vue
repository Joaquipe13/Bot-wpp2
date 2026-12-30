<script setup lang="ts">
const { yo, puede } = useYo();
const { data, refresh } = await useFetch('/api/inicio');

const resolver = computed(() => {
	const { usuarios = 0, sugerencias = 0, whatsapp = null } = data.value?.paraResolver ?? {};
	return [
		...(whatsapp ? [{ texto: whatsapp, a: '/admin/whatsapp' }] : []),
		...(usuarios ? [{ texto: usuarios === 1 ? 'Un usuario espera que lo aprueben.' : `${usuarios} usuarios esperan que los aprueben.`, a: '/admin/usuarios' }] : []),
		...(sugerencias ? [{ texto: sugerencias === 1 ? 'Una sugerencia sin responder.' : `${sugerencias} sugerencias sin responder.`, a: '/sugerencias/recibidas' }] : []),
	];
});
</script>

<template>
	<section v-if="yo && data">
		<h1>Hola, {{ yo.nombre }}</h1>
		<p v-if="yo.estado === 'pendiente'">Tu usuario está pendiente. Cuando un admin lo apruebe vas a poder cargar tu horario y ver las juntadas.</p>

		<template v-if="resolver.length">
			<h2>Para resolver</h2>
			<ul class="lista"><li v-for="r in resolver" :key="r.a"><span>{{ r.texto }}</span><NuxtLink class="boton discreto chico" :to="r.a">Ver</NuxtLink></li></ul>
		</template>

		<template v-if="data.eventos.length">
			<h2>Eventos</h2>
			<ul class="lista">
				<li v-for="e in data.eventos" :key="e.texto"><span>{{ e.texto }}</span><NuxtLink class="boton chico" :to="e.a">{{ e.boton }}</NuxtLink></li>
			</ul>
		</template>

		<p v-if="data.cursada?.faltaHorario" class="recuadro">
			Para participar del top {{ data.cursada.faltaHorario }} tenés que
			<NuxtLink :to="{ path: '/horario', query: { anio: data.cursada.faltaHorario } }">cargar tu horario</NuxtLink>.
		</p>

		<p v-if="data.cursada?.sinMarcar.length" class="recuadro">
			Te falta marcar a qué clases fuiste {{ data.cursada.sinMarcar.map((f) => (f === data!.fecha ? 'hoy' : 'ayer')).join(' y ') }}.
			<NuxtLink to="/horario/asistencia">Marcar</NuxtLink>
		</p>

		<template v-if="puede('web:juntadas.ver')">
			<h2>{{ data.juntadas.length > 1 ? 'Próximas juntadas' : 'Próxima juntada' }}</h2>
			<div v-if="data.juntadas.length" class="tarjetas"><JuntadasTarjeta v-for="j in data.juntadas" :key="j.id" :juntada="j" @cambio="refresh()" /></div>
			<p v-else>Ninguna a la vista. <NuxtLink v-if="puede('web:juntadas.crear')" to="/juntadas/nueva">Armar una</NuxtLink></p>
		</template>

		<h2>Hoy, {{ fechaLarga(data.fecha) }}</h2>
		<template v-if="data.cursada">
			<p v-if="data.cursada.sinTop">
				No hay top: {{ SIN_TOP[data.cursada.sinTop.tipo] }}<template v-if="data.cursada.sinTop.descripcion"> ({{ data.cursada.sinTop.descripcion }})</template>.
			</p>
			<ul v-if="data.cursada.clases.length" class="lista">
				<li v-for="c in data.cursada.clases" :key="c.id"><span>{{ c.materia }}</span><span class="ayuda">{{ c.inicio }}, {{ c.modulos }} h cátedra</span></li>
			</ul>
			<p v-else-if="!data.cursada.sinTop">No tenés clases. <NuxtLink to="/horario">Ver mi horario</NuxtLink></p>
		</template>
		<p v-if="data.puesto">
			{{ data.puesto.enJuego ? 'Vas' : 'Terminaste' }} <strong>{{ data.puesto.puesto }}.º</strong> en el <NuxtLink to="/top">{{ data.puesto.torneo }}</NuxtLink>, con {{ data.puesto.puntos }} puntos.
		</p>
		<p v-if="!yo.topero && yo.estado === 'activo'">Todavía no tenés un topero asignado. Pedíselo a un admin para competir en el top.</p>
	</section>
</template>
