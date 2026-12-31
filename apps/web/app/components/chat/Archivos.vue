<script setup lang="ts">
const props = defineProps<{ datos: DatosChat<'archivos'> }>();
const emit = defineEmits<{ cambio: [] }>();
const { puede } = useYo();

/** `conCopia`: con permiso, los más mandados se ven o se escuchan. De los demás, solo la tabla. */
const GRUPOS = [
	{ clave: 'stickers', titulo: 'Stickers', uno: 'sticker', conCopia: true },
	{ clave: 'fotos', titulo: 'Fotos', uno: 'foto', conCopia: true },
	{ clave: 'audios', titulo: 'Audios', uno: 'audio', conCopia: true },
	{ clave: 'videos', titulo: 'Videos y GIF', uno: 'video', conCopia: false },
	{ clave: 'archivos', titulo: 'Archivos', uno: 'archivo', conCopia: false },
] as const;
const AL_PRINCIPIO = 6;
type Repetido = DatosChat<'archivos'>['archivos']['stickers']['repetidos'][number];
const grupos = computed(() => GRUPOS.map((g) => ({ ...g, ...props.datos.archivos[g.clave] })).filter((g) => g.mandados));

const completos = ref<string[]>([]);
const url = (a: Repetido) => `/api/chat/archivos/${a.id}`;
const comoSeLlama = (a: Repetido, uno: string) => a.nombre ?? `${uno} ${a.codigo}`;

const modal = useTemplateRef('modal');
const elegido = ref<{ id: number; codigo: string; uno: string } | null>(null);
const nombre = ref('');
const { ocupado, error, ejecutar } = useAccion();
function abrir(a: Repetido, uno: string) {
	elegido.value = { id: a.id, codigo: a.codigo, uno };
	nombre.value = a.nombre ?? '';
	error.value = '';
	modal.value?.abrir();
}
async function guardar() {
	if (!(await ejecutar(async () => void (await $fetch<unknown>(`/api/chat/archivos/${elegido.value!.id}`, { method: 'PUT', body: { nombre: nombre.value } }))))) return;
	modal.value?.cerrar();
	emit('cambio');
}
</script>

<template>
	<p v-if="!grupos.length">En ese período no mandaron nada.</p>
	<p v-else class="ayuda">
		<template v-if="puede('web:chat.abrir')">Se guardan solo los stickers, las fotos y los audios más mandados.</template>
		<template v-else>Cada uno se reconoce por un código. Para saber cuál es, buscá en el chat el día en que apareció por primera vez.</template>
		Una foto reenviada cuenta como la misma, pero si alguien la descarga y la vuelve a subir es otra.
	</p>
	<template v-for="g in grupos" :key="g.clave">
		<h2>{{ g.titulo }}</h2>
		<p>Mandaron {{ enMiles(g.mandados) }}<template v-if="g.distintos < g.mandados">, {{ enMiles(g.distintos) }} sin contar los repetidos</template>.</p>
		<p v-if="!g.repetidos.length" class="ayuda">Todavía no se repitió ninguno.</p>
		<template v-else-if="g.conCopia && puede('web:chat.abrir')">
			<ol :class="['galeria', { chica: g.clave !== 'audios' }]">
				<li v-for="(a, i) in completos.includes(g.clave) ? g.repetidos : g.repetidos.slice(0, AL_PRINCIPIO)" :key="a.id">
					<p v-if="!a.copia" class="sin-copia ayuda">No hay copia para mostrar <code>{{ a.codigo }}</code></p>
					<audio v-else-if="g.clave === 'audios'" controls preload="none" :src="url(a)" :aria-label="comoSeLlama(a, g.uno)" />
					<a v-else :href="url(a)" target="_blank"><img :src="url(a)" :alt="comoSeLlama(a, g.uno)" loading="lazy" /></a>
					<span><strong>{{ i + 1 }}. {{ enMiles(a.n) }} veces</strong><template v-if="a.nombre"><br />{{ a.nombre }}</template></span>
					<span class="ayuda">{{ a.personas === 1 ? `Solo de ${a.quien}` : `Lo mandaron ${a.personas}, y más que nadie ${a.quien}` }}.<br />Primera vez: {{ a.primero.nombre }}, {{ momentoLargo(a.primero.momento) }}.</span>
					<span v-if="puede('web:chat.editar')" class="acciones"><button type="button" class="discreto" :aria-label="`${a.nombre ? 'Cambiar el nombre de' : 'Ponerle nombre a'} ${comoSeLlama(a, g.uno)}`" @click="abrir(a, g.uno)">{{ a.nombre ? 'Renombrar' : 'Nombrar' }}</button></span>
				</li>
			</ol>
			<button v-if="g.repetidos.length > AL_PRINCIPIO && !completos.includes(g.clave)" type="button" class="discreto" :aria-label="`Ver los ${g.repetidos.length} en ${g.titulo}`" @click="completos.push(g.clave)">Ver los {{ g.repetidos.length }}</button>
		</template>
		<div v-else class="tabla"><table>
			<thead><tr>
				<th scope="col">#</th><th scope="col">Cuál</th><th scope="col" class="numero">Veces</th><th scope="col">Quién más</th><th scope="col" class="numero" title="Cuántas personas lo mandaron">Personas</th><th scope="col">La primera vez</th>
				<th v-if="puede('web:chat.editar')" scope="col"><span class="oculto">Cambiar</span></th>
			</tr></thead>
			<tbody><tr v-for="(a, i) in g.repetidos" :key="a.id">
				<td>{{ i + 1 }}</td><td class="termino"><template v-if="a.nombre">{{ a.nombre }}</template><code v-else>{{ a.codigo }}</code></td><td class="numero"><strong>{{ enMiles(a.n) }}</strong></td>
				<td>{{ a.quien }}</td><td class="numero">{{ a.personas }}</td><td>{{ momentoLargo(a.primero.momento) }}, {{ a.primero.nombre }}</td>
				<td v-if="puede('web:chat.editar')" class="acciones"><button type="button" class="discreto" :aria-label="`${a.nombre ? 'Cambiar el nombre de' : 'Ponerle nombre a'} ${a.nombre ?? a.codigo}`" @click="abrir(a, g.uno)">{{ a.nombre ? 'Renombrar' : 'Nombrar' }}</button></td>
			</tr></tbody>
		</table></div>
	</template>
	<ModalBase ref="modal" :titulo="`Nombre ${elegido?.uno === 'foto' ? 'de la' : 'del'} ${elegido?.uno ?? ''} ${elegido?.codigo ?? ''}`" :error="error" :ocupado="ocupado" @guardar="guardar">
		<div class="columna ancha"><label>Nombre <input v-model="nombre" maxlength="60" /></label><p class="ayuda">Vacío, vuelve a mostrarse el código.</p></div>
	</ModalBase>
</template>
