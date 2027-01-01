<script setup lang="ts">
const { yo, puede } = useYo();
const { data, refresh } = await useFetch('/api/inicio');

/** Todo lo que espera que esta persona haga algo, en una sola lista. */
const pendientes = computed(() => {
	const { usuarios = 0, sugerencias = 0, whatsapp = null } = data.value?.paraResolver ?? {};
	const { faltaHorario = null, sinMarcar = [] } = data.value?.cursada ?? {};
	return [
		...(whatsapp ? [{ texto: whatsapp, a: '/admin/whatsapp', boton: 'Ver' }] : []),
		...(faltaHorario ? [{ texto: `Cargá tu horario ${faltaHorario}: sin eso no participás del top.`, a: `/horario?anio=${faltaHorario}`, boton: 'Cargar' }] : []),
		...(sinMarcar.length ? [{ texto: `Te falta marcar a qué clases fuiste ${sinMarcar.map((f) => (f === data.value!.fecha ? 'hoy' : 'ayer')).join(' y ')}.`, a: '/horario/asistencia', boton: 'Marcar' }] : []),
		...(data.value?.eventos ?? []),
		...(usuarios ? [{ texto: usuarios === 1 ? 'Un usuario espera que lo aprueben.' : `${usuarios} usuarios esperan que los aprueben.`, a: '/admin/usuarios', boton: 'Ver' }] : []),
		...(sugerencias ? [{ texto: sugerencias === 1 ? 'Una sugerencia sin responder.' : `${sugerencias} sugerencias sin responder.`, a: '/sugerencias/recibidas', boton: 'Ver' }] : []),
	];
});
const enLista = new Intl.ListFormat('es');
</script>

<template>
	<section v-if="yo && data">
		<div class="saludo">
			<h1>Hola, {{ yo.nombre }}</h1>
			<p class="ayuda">{{ fechaLarga(data.fecha) }}</p>
		</div>
		<p v-if="yo.estado === 'pendiente'">Tu usuario está pendiente. Cuando un admin lo apruebe vas a poder cargar tu horario y ver las juntadas.</p>
		<p v-else-if="!yo.topero">Todavía no tenés un topero asignado. Pedíselo a un admin para competir en el top.</p>

		<section v-if="pendientes.length" class="panel pendiente">
			<h2>Para hacer</h2>
			<ul class="lista">
				<li v-for="p in pendientes" :key="p.texto"><span class="nombre">{{ p.texto }}</span><NuxtLink class="boton chico" :to="p.a">{{ p.boton }}</NuxtLink></li>
			</ul>
		</section>

		<div class="tablero">
			<section v-if="data.cursada" class="panel">
				<div class="panel-titulo"><h2>Hoy</h2><NuxtLink to="/horario">Mi horario</NuxtLink></div>
				<p v-if="data.cursada.sinTop">
					No hay top: {{ SIN_TOP[data.cursada.sinTop.tipo] }}<template v-if="data.cursada.sinTop.descripcion"> ({{ data.cursada.sinTop.descripcion }})</template>.
				</p>
				<ul v-if="data.cursada.clases.length" class="lista">
					<li v-for="c in data.cursada.clases" :key="c.id"><span class="nombre">{{ c.materia }}</span><span class="ayuda">{{ c.inicio }}, {{ c.modulos }} h cátedra</span></li>
				</ul>
				<p v-else-if="!data.cursada.sinTop">No tenés clases.</p>
			</section>

			<section v-if="data.top" class="panel">
				<div class="panel-titulo"><h2>{{ data.top.torneo }}</h2><NuxtLink to="/top">Ver el top</NuxtLink></div>
				<p v-if="!data.top.hayPuntos">{{ data.top.enJuego ? 'Todavía no sumó nadie.' : 'No hubo puntos.' }}</p>
				<table v-else class="mini">
					<thead class="oculto"><tr><th scope="col">Puesto</th><th scope="col">Nombre</th><th scope="col">Puntos</th></tr></thead>
					<tbody><tr v-for="f in data.top.filas" :key="f.nombre" :class="{ yo: f.nombre === yo.topero?.nombre }"><td>{{ f.puesto }}</td><td>{{ f.nombre }}</td><td class="numero"><strong>{{ f.puntos }}</strong></td></tr></tbody>
				</table>
				<p v-if="data.top.ultimo" class="ayuda">Último top, el {{ fechaLarga(data.top.ultimo.fecha) }}: {{ enLista.format(data.top.ultimo.nombres) }}.</p>
			</section>

			<section v-if="puede('web:juntadas.ver')" class="panel">
				<div class="panel-titulo"><h2>{{ data.juntadas.length > 1 ? 'Próximas juntadas' : 'Próxima juntada' }}</h2><NuxtLink to="/juntadas">Juntadas</NuxtLink></div>
				<JuntadasTarjeta v-for="j in data.juntadas" :key="j.id" :juntada="j" @cambio="refresh()" />
				<p v-if="!data.juntadas.length">Ninguna a la vista.</p>
				<NuxtLink v-if="!data.juntadas.length && puede('web:juntadas.crear')" class="boton discreto chico" to="/juntadas/nueva">Armar una</NuxtLink>
			</section>
		</div>
	</section>
</template>
