<script setup lang="ts">
import type { CuadroPokemon } from '@top/core';

/** El detalle de un combate: el resultado, quién lo confirmó y las pruebas. */
const props = defineProps<{ cuadro: CuadroPokemon; refrescar: () => Promise<unknown> }>();
const { yo, puede } = useYo();
const { ocupado, error, aviso, ejecutar } = useAccion(() => props.refrescar());
const dialogo = useTemplateRef('dialogo');
const archivo = useTemplateRef('archivo');
const titulo = useId();

const id = ref<number | null>(null);
const resultado = ref('');
const link = ref('');
const ronda = computed(() => props.cuadro.rondas.find((r) => r.combates.some((c) => c.id === id.value)));
const combate = computed(() => ronda.value?.combates.find((c) => c.id === id.value) ?? (props.cuadro.tercero?.id === id.value ? props.cuadro.tercero : null));
const jugadores = computed(() => [combate.value?.jugador1, combate.value?.jugador2].filter((j) => !!j));
const lado = computed(() => jugadores.value.findIndex((j) => j.id === yo.value?.id));
const organiza = computed(() => puede('web:pokemon.editar'));

const enJuego = computed(() => props.cuadro.estado === 'jugando' && !combate.value?.ganador);
const carga = computed(() => enJuego.value && (lado.value >= 0 || organiza.value));
const confirma = computed(() => enJuego.value && !!combate.value?.ganados && lado.value >= 0 && !combate.value.confirmaron[lado.value]);
const valida = computed(() => enJuego.value && !!combate.value?.ganados && lado.value < 0 && !combate.value.validador && puede('web:pokemon.validar'));
const sube = computed(() => ['jugando', 'terminado'].includes(props.cuadro.estado) && (lado.value >= 0 || organiza.value || puede('web:pokemon.validar')));

/** Todos los resultados posibles: 2 a 0, 2 a 1… de cada lado. */
const posibles = computed(() => {
	const c = combate.value;
	if (!c || jugadores.value.length < 2) return [];
	const gana = (c.mejorDe + 1) / 2;
	return jugadores.value.flatMap((j, i) => Array.from({ length: gana }, (_, pierde) => ({ clave: i ? `${pierde}-${gana}` : `${gana}-${pierde}`, texto: `Ganó ${j.nombre} ${gana} a ${pierde}` })));
});
const cargado = computed(() => combate.value?.ganados?.join('-') ?? '');
const pasos = computed(() => {
	const c = combate.value;
	if (!c?.ganados) return [];
	return [...jugadores.value.map((j, i) => ({ texto: c.confirmaron[i] ? `${j.nombre} lo confirmó` : `Falta que confirme ${j.nombre}`, listo: c.confirmaron[i]! })), { texto: c.validador ? `Lo validó ${c.validador}` : 'Falta que lo valide alguien que no juegue', listo: !!c.validador }];
});

defineExpose({
	abrir(cual: number) {
		id.value = cual;
		resultado.value = cargado.value;
		link.value = error.value = aviso.value = '';
		void nextTick(() => dialogo.value?.showModal());
	},
});

const ruta = computed(() => `/api/pokemon/combates/${id.value}`);
const guardar = () =>
	ejecutar(async () => {
		await $fetch<unknown>(`${ruta.value}/resultado`, { method: 'PUT', body: { ganados: resultado.value.split('-').map(Number) } });
		return 'Resultado guardado.';
	});
const darVisto = () => ejecutar(async () => void (await $fetch<unknown>(`${ruta.value}/visto`, { method: 'POST' })));
const definir = (usuarioId: number | null, pregunta: string) => {
	if (!confirm(pregunta)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`${ruta.value}/ganador`, { method: 'PUT', body: { usuarioId } });
		resultado.value = cargado.value;
	});
};
const subir = (cuerpo: { link: string } | { captura: string }) => ejecutar(async () => void (await $fetch<unknown>(`${ruta.value}/pruebas`, { method: 'POST', body: cuerpo })));
async function subirLink() {
	if (await subir({ link: link.value })) link.value = '';
}
async function subirArchivo() {
	const elegido = archivo.value?.files?.[0];
	if (!elegido) return;
	let contenido: string;
	try {
		contenido = elegido.type.startsWith('image/') ? await achicarImagen(elegido) : await enBase64(elegido);
	} catch {
		error.value = 'No pude leer ese archivo.';
		return;
	} finally {
		archivo.value!.value = '';
	}
	await subir({ captura: contenido });
}
const quitar = (prueba: number) => confirm('¿Sacar esta prueba?') && ejecutar(async () => void (await $fetch<unknown>(`/api/pokemon/pruebas/${prueba}`, { method: 'DELETE' })));
</script>

<template>
	<dialog ref="dialogo" class="modal" :aria-labelledby="titulo">
		<template v-if="combate">
			<h2 :id="titulo">{{ jugadores.map((j) => j.nombre).join(' contra ') }}</h2>
			<p class="ayuda">{{ ronda?.titulo ?? 'Tercer puesto' }}, al mejor de {{ combate.mejorDe }}</p>

			<p v-if="combate.ganador" class="datos-juntada">🏆 Ganó <strong>{{ jugadores.find((j) => j.id === combate!.ganador)?.nombre }}</strong>{{ combate.ganados ? ` ${Math.max(...combate.ganados)} a ${Math.min(...combate.ganados)}` : ', sin resultado cargado' }}.</p>
			<p v-else-if="combate.ganados" class="datos-juntada">{{ jugadores[0]?.nombre }} <strong>{{ combate.ganados[0] }} – {{ combate.ganados[1] }}</strong> {{ jugadores[1]?.nombre }}</p>
			<p v-else>{{ cuadro.estado === 'jugando' ? 'Todavía no se cargó el resultado.' : 'El torneo todavía no empezó.' }}</p>
			<ul v-if="pasos.length && !combate.ganador" class="pasos">
				<li v-for="p in pasos" :key="p.texto" class="etiqueta" :class="p.listo ? 'activo' : 'pendiente'">{{ p.listo ? '✅' : '⏳' }} {{ p.texto }}</li>
			</ul>

			<div v-if="confirma || valida" class="linea"><button :disabled="ocupado" @click="darVisto">{{ confirma ? 'Confirmar el resultado' : 'Validar el resultado' }}</button></div>
			<form v-if="carga" class="linea separada-arriba" @submit.prevent="guardar">
				<label>{{ combate.ganados ? 'Corregir el resultado' : 'Resultado' }}
					<select v-model="resultado" required><option value="" disabled>Elegí</option><option v-for="p in posibles" :key="p.clave" :value="p.clave">{{ p.texto }}</option></select>
				</label>
				<button :class="{ discreto: !!combate.ganados }" :disabled="ocupado || !resultado || resultado === cargado">Guardar</button>
			</form>

			<h3>Pruebas</h3>
			<p v-if="!combate.pruebas.length" class="ayuda">No hay ninguna. Son opcionales.</p>
			<ul v-else class="lista pruebas">
				<li v-for="p in combate.pruebas" :key="p.id">
					<a v-if="p.link" :href="p.link" target="_blank" rel="noopener noreferrer">Repetición en Showdown</a>
					<a v-else-if="p.esImagen" :href="`/api/pokemon/pruebas/${p.id}`" target="_blank"><img :src="`/api/pokemon/pruebas/${p.id}`" :alt="`Foto que subió ${p.subidaPor.nombre}`" loading="lazy" /></a>
					<a v-else :href="`/api/pokemon/pruebas/${p.id}`" download>Descargar la repetición</a>
					<span class="ayuda">{{ p.subidaPor.nombre }}</span>
					<button v-if="p.subidaPor.id === yo?.id || organiza" type="button" class="discreto chico" :disabled="ocupado" @click="quitar(p.id)">Sacar</button>
				</li>
			</ul>
			<template v-if="sube">
				<label class="subir-prueba">Una foto o el archivo de la repetición de Showdown <input ref="archivo" type="file" accept="image/*,.html,text/html" :disabled="ocupado" @change="subirArchivo" /></label>
				<form class="linea separada-arriba" @submit.prevent="subirLink">
					<label>O el link <input v-model="link" type="url" required maxlength="300" placeholder="https://replay.pokemonshowdown.com/…" /></label>
					<button class="discreto" :disabled="ocupado">Agregar</button>
				</form>
			</template>

			<template v-if="organiza && (enJuego || (combate.ganador && !combate.directo))">
				<h3>Organizar</h3>
				<div class="linea">
					<template v-if="enJuego">
						<button v-for="j in jugadores" :key="j.id" type="button" class="discreto" :disabled="ocupado" @click="definir(j.id, `¿Darle el combate a ${j.nombre}? No hace falta que lo confirme nadie.`)">Gana {{ j.nombre }}</button>
					</template>
					<button v-else type="button" class="discreto" :disabled="ocupado" @click="definir(null, '¿Volver a abrir este combate? Se borra su resultado.')">Volver a abrir el combate</button>
				</div>
				<p v-if="enJuego" class="ayuda">Para definirlo sin jugar o si alguien no confirma.</p>
			</template>
		</template>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-if="aviso" role="status">{{ aviso }}</p>
		<div class="linea pie"><button type="button" class="discreto" @click="dialogo?.close()">Cerrar</button></div>
	</dialog>
</template>
