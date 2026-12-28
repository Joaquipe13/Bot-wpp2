<script setup lang="ts">
definePageMeta({ permiso: 'web:whatsapp.ver' });

const { puede } = useYo();
const { data, refresh } = await useFetch('/api/whatsapp');
const nivel = computed(() => NIVELES[data.value!.riesgo.nivel]);

const conexion = computed(() => {
	const { vivo, conexion: c, latido } = data.value!;
	if (!latido) return { mal: true, texto: 'El bot todavía no arrancó con esta versión.' };
	if (!vivo) return { mal: true, texto: `El bot no da señales desde el ${momentoCorto(latido)}.` };
	const motivo = c.motivo ? ` Último corte: ${c.motivo}.` : '';
	return {
		conectada: { mal: false, texto: `Conectado desde el ${momentoCorto(c.desde)}.` },
		conectando: { mal: true, texto: `Conectándose.${motivo}` },
		'esperando-qr': { mal: true, texto: 'Hay que vincular el número: el QR está en los registros del bot.' },
		detenida: { mal: true, texto: `Se detuvo a propósito y hay que mirarlo.${motivo}` },
	}[c.estado];
});
const AVISOS = { invitacion: 'Invitación', recordatorio: 'Recordatorio', cambio: 'Cambio', suspension: 'Suspensión' };
const hayPendiente = computed(() => data.value?.avisos.some((a) => a.estado === 'pendiente'));

let reloj: ReturnType<typeof setInterval> | undefined;
onMounted(() => (reloj = setInterval(() => document.visibilityState === 'visible' && refresh(), 30_000)));
onBeforeUnmount(() => clearInterval(reloj));
</script>

<template>
	<section v-if="data">
		<h1>WhatsApp</h1>
		<div class="semaforo" :class="data.riesgo.nivel">
			<span class="luz" aria-hidden="true">{{ nivel.icono }}</span>
			<div>
				<strong>{{ nivel.titulo }}: riesgo {{ data.riesgo.indice }} de 100</strong>
				<p>{{ nivel.texto }}</p>
			</div>
		</div>
		<p :class="{ error: conexion.mal }">{{ conexion.texto }}</p>
		<p v-if="data.restriccion" class="error">WhatsApp restringió la cuenta{{ data.restriccion.hasta ? ` hasta el ${momentoCorto(data.restriccion.hasta)}` : '' }}.</p>

		<h2>Qué se mide</h2>
		<p class="ayuda">El riesgo es el de la peor señal. Desde {{ CORTES.amarillo }} es amarillo y desde {{ CORTES.rojo }}, rojo. WhatsApp no publica sus números: es una estimación prudente.</p>
		<ul class="seniales">
			<li v-for="s in data.riesgo.seniales" :key="s.clave" :class="nivelDe(s.valor)">
				<span><strong>{{ s.titulo }}</strong><br /><span class="ayuda">{{ s.detalle }}</span></span>
				<span class="medidor" role="img" :aria-label="`${s.valor} de 100, ${nivelDe(s.valor)}`"><i :style="{ width: `${s.valor}%` }" /></span>
				<b>{{ s.valor }}<span v-if="nivelDe(s.valor) !== 'verde'"> {{ NIVELES[nivelDe(s.valor)].icono }}</span></b>
			</li>
		</ul>
		<p class="ayuda">
			Límites: {{ data.limites.mensajesPorMinuto }} mensajes por minuto, {{ data.limites.mensajesPorHora }} por hora, {{ data.limites.mensajesPorDia }} por día y {{ data.limites.avisosPorDia }} avisos por día.
			<NuxtLink v-if="puede('web:configuracion.ver')" to="/admin/configuracion">Cambiarlos</NuxtLink>
		</p>

		<h2>Últimas dos semanas</h2>
		<div class="tablas dos">
			<GraficoColumnas
				titulo="Riesgo más alto de cada día" :dias="data.historial.map((d) => ({ fecha: d.fecha, valor: d.indice }))" :tope="100" :clase="nivelDe"
				:cortes="[{ valor: CORTES.amarillo, titulo: 'amarillo' }, { valor: CORTES.rojo, titulo: 'rojo' }]"
			/>
			<GraficoColumnas titulo="Mensajes que mandó el bot" :dias="data.historial.map((d) => ({ fecha: d.fecha, valor: d.mensajes }))" />
		</div>
		<details>
			<summary>Ver los números</summary>
			<div class="tabla"><table>
				<thead><tr><th scope="col">Día</th><th scope="col" class="numero">Riesgo</th><th scope="col" class="numero">Mensajes</th><th scope="col" class="numero" title="No se mandaron, para no pasarse">Frenados</th><th scope="col" class="numero">Rechazados</th><th scope="col" class="numero">Cortes</th></tr></thead>
				<tbody><tr v-for="d in [...data.historial].reverse()" :key="d.fecha">
					<th scope="row">{{ fechaCorta(d.fecha) }}</th><td class="numero">{{ d.indice ?? '–' }}</td><td class="numero">{{ d.mensajes }}</td><td class="numero">{{ d.descartados }}</td><td class="numero">{{ d.rechazados }}</td><td class="numero">{{ d.desconexiones }}</td>
				</tr></tbody>
			</table></div>
		</details>

		<h2>Avisos</h2>
		<p>{{ data.grupo ? `Van a «${data.grupo.nombre}».` : 'Todavía no se sabe en qué grupo avisar.' }} {{ hayPendiente ? (data.espera ?? 'Hay uno por salir en menos de un minuto.') : '' }}</p>
		<div v-if="data.avisos.length" class="tabla"><table>
			<thead><tr><th scope="col">Juntada</th><th scope="col">Aviso</th><th scope="col">Estado</th><th scope="col">Lo pidió</th><th scope="col">Cuándo</th></tr></thead>
			<tbody><tr v-for="a in data.avisos" :key="a.id">
				<td><NuxtLink :to="`/juntadas/${a.juntadaId}`">{{ a.juntada }}</NuxtLink></td><td>{{ AVISOS[a.tipo] }}</td>
				<td><span class="etiqueta" :class="{ pendiente: a.estado === 'pendiente', mal: a.estado === 'fallado' }">{{ a.estado }}</span></td>
				<td>{{ a.autor }}</td><td>{{ momentoCorto(a.enviadoEn ?? a.creadoEn) }}</td>
			</tr></tbody>
		</table></div>
		<p v-else>Todavía no se mandó ninguno.</p>
	</section>
</template>
