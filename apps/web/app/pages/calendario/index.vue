<script setup lang="ts">
definePageMeta({ permiso: 'web:calendario.ver' });

const { puede } = useYo();
const route = useRoute();
// El mes y el día están en la dirección, para que recargar no los pierda.
const { data, refresh } = await useFetch('/api/calendario/mes', { key: 'calendario-mes', query: { mes: computed(() => route.query.mes) } });
const dias = computed(() => data.value?.dias ?? []);
const semanas = computed(() => Array.from({ length: dias.value.length / 7 }, (_, i) => dias.value.slice(i * 7, i * 7 + 7)));
type Dia = (typeof dias.value)[number];

const elegido = computed(() => {
	const { hoy } = data.value ?? {};
	return dias.value.find((d) => d.fecha === route.query.dia) ?? dias.value.find((d) => d.fecha === hoy && !d.otroMes);
});
/** El mes al que hay que ir para verlo: uno de los bordes pertenece al de al lado. */
const verDia = (d: Dia) => ({ query: { mes: d.fecha.slice(0, 7), dia: d.fecha } });

/** Lo que dice el día, para quien no ve la grilla. */
const describir = (d: Dia) =>
	[
		fechaLarga(d.fecha),
		...d.motivos.map((m) => m.descripcion || TIPOS_EVENTO[m.tipo]),
		...(d.top.length ? [`top de ${d.top.length}, ganó ${d.top[0]}`] : []),
		...d.juntadas.map((j) => `juntada: ${j.titulo}`),
	].join(', ');

const { ocupado, error, aviso, ejecutar } = useAccion(refresh);
const modal = useTemplateRef('modal');
const marcando = ref(false);
watch(() => elegido.value?.fecha, () => (marcando.value = false));

async function guardado(mensaje: string) {
	marcando.value = false;
	await refresh();
	aviso.value = mensaje;
}
function borrarMotivo(m: Dia['motivos'][number]) {
	const dura = m.hasta !== m.desde ? ` del ${fechaCorta(m.desde)} al ${fechaCorta(m.hasta)}` : ` del ${fechaCorta(m.desde)}`;
	if (!confirm(`¿Borrar ${TIPOS_EVENTO[m.tipo].toLowerCase()}${dura}?`)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`/api/calendario/${m.id}`, { method: 'DELETE' });
		return 'Borrado.';
	});
}
function borrarTop(d: Dia) {
	if (!confirm(`¿Borrar el top del ${fechaLarga(d.fecha)}? Cambian los puntos de todos los que entraron.`)) return;
	return ejecutar(async () => {
		await $fetch('/api/top/dia', { method: 'DELETE', query: { fecha: d.fecha } });
		return 'Top borrado.';
	});
}
</script>

<template>
	<section v-if="data">
		<h1>Calendario</h1>
		<PestanasCalendario />
		<div class="linea mes-titulo">
			<NuxtLink class="boton discreto" :to="{ query: { mes: data.anterior } }" :aria-label="`Mes anterior, ${mesLargo(data.anterior)}`">←</NuxtLink>
			<h2>{{ mesLargo(data.mes) }}</h2>
			<NuxtLink class="boton discreto" :to="{ query: { mes: data.siguiente } }" :aria-label="`Mes siguiente, ${mesLargo(data.siguiente)}`">→</NuxtLink>
			<NuxtLink v-if="!data.hoy.startsWith(data.mes)" class="boton discreto" :to="{ query: {} }">Hoy</NuxtLink>
		</div>

		<div class="calendario">
			<table class="mes">
				<thead><tr><th v-for="d in SEMANA" :key="d" scope="col"><abbr :title="d">{{ d.slice(0, 3) }}</abbr></th></tr></thead>
				<tbody>
					<tr v-for="(s, i) in semanas" :key="i">
						<td v-for="d in s" :key="d.fecha">
							<NuxtLink
								:to="verDia(d)" :aria-label="describir(d)" :aria-current="d.fecha === data.hoy ? 'date' : undefined"
								:class="[d.motivos[0]?.tipo, { ajeno: d.otroMes, elegido: d.fecha === elegido?.fecha, cursada: d.seCursa }]"
							>
								<span class="numero-dia">{{ Number(d.fecha.slice(8)) }}</span>
								<span v-for="j in d.juntadas" :key="j.id" class="marca-juntada" :class="{ suspendida: j.estado === 'suspendida' }">🍻<span class="largo"> {{ j.titulo }}</span></span>
								<span v-if="d.motivos.length" class="marca-motivo"><span class="largo">{{ TIPOS_EVENTO[d.motivos[0]!.tipo] }}</span></span>
								<span v-if="d.top.length" class="marca-top">🥇<span class="largo"> {{ d.top[0] }}</span></span>
							</NuxtLink>
						</td>
					</tr>
				</tbody>
			</table>

			<aside v-if="elegido" class="panel" aria-live="polite">
				<h2>{{ fechaLarga(elegido.fecha) }}</h2>
				<p v-if="error" class="error" role="alert">{{ error }}</p>
				<p v-if="aviso" role="status">{{ aviso }}</p>

				<JuntadasTarjeta v-for="j in elegido.juntadas" :key="j.id" :juntada="j" @cambio="refresh()" />

				<p v-for="m in elegido.motivos" :key="m.id" class="linea">
					<span><strong>{{ TIPOS_EVENTO[m.tipo] }}</strong><template v-if="m.descripcion"><br />{{ m.descripcion }}</template><template v-if="m.hasta !== m.desde"><br /><span class="ayuda">{{ fechaCorta(m.desde) }} al {{ fechaCorta(m.hasta) }}</span></template></span>
					<button v-if="puede('web:calendario.borrar')" class="discreto chico derecha" :disabled="ocupado" @click="borrarMotivo(m)">Borrar</button>
				</p>

				<template v-if="elegido.top.length">
					<h3>Top del día</h3>
					<ol class="puestos-dia"><li v-for="(n, i) in elegido.top" :key="i">{{ n }}</li></ol>
				</template>
				<p v-else-if="elegido.seCursa && elegido.fecha <= data.hoy">{{ elegido.fecha === data.hoy ? 'Todavía no se cargó el top.' : 'No hubo top.' }}</p>
				<p v-else-if="elegido.seCursa">Día de clase.</p>
				<p v-if="elegido.nota" class="ayuda texto">{{ elegido.nota }}</p>
				<p v-if="!elegido.top.length && !elegido.seCursa && !elegido.motivos.length && !elegido.juntadas.length" class="ayuda">No hay clases ni nada agendado.</p>

				<div class="linea">
					<template v-if="elegido.top.length">
						<button v-if="puede('web:top.editar')" class="discreto chico" :disabled="ocupado" @click="modal?.abrir(elegido.fecha)">Corregir top</button>
						<button v-if="puede('web:top.borrar')" class="discreto chico" :disabled="ocupado" @click="borrarTop(elegido)">Borrar top</button>
					</template>
					<button v-else-if="puede('web:top.crear') && elegido.seCursa && elegido.fecha <= data.hoy" class="chico" :disabled="ocupado" @click="modal?.abrir(elegido.fecha)">Cargar top</button>
					<NuxtLink v-if="puede('web:juntadas.crear') && elegido.fecha >= data.hoy" class="boton discreto chico" :to="{ path: '/juntadas/nueva', query: { fecha: elegido.fecha } }">Armar juntada</NuxtLink>
					<button v-if="puede('web:calendario.crear') && !marcando" class="discreto chico" @click="marcando = true">Marcar feriado o paro</button>
				</div>
				<FormEvento v-if="marcando" :dia="elegido.fecha" @guardado="guardado('Día marcado.')" />
			</aside>
			<p v-else class="ayuda">Tocá un día para ver el detalle.</p>
		</div>
		<ModalTop v-if="puede('web:top.crear', 'web:top.editar')" ref="modal" @guardado="guardado" />
	</section>
</template>
