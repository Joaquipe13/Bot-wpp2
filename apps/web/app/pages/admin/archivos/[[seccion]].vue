<script setup lang="ts">
definePageMeta({
	permiso: 'web:archivos.ver',
	key: 'archivos', // cambiar de sección no recarga la página
	validate: ({ params }) => ['', 'audios', 'imagenes', 'stickers', 'chistes'].includes(String(params.seccion ?? '')),
});

const SECCIONES = {
	audios: { titulo: 'Audios', url: '/admin/archivos/audios' },
	memes: { titulo: 'Imágenes', url: '/admin/archivos/imagenes' },
	stickers: { titulo: 'Stickers', url: '/admin/archivos/stickers' },
	chistes: { titulo: 'Chistes', url: '/admin/archivos/chistes' },
};
const DE_A = 24;
const CONTENIDO = { audios: 'audios', memes: 'imágenes' };

// La sección y la carpeta están en la dirección, para que recargar no las pierda.
const route = useRoute();
const seccion = computed<keyof typeof SECCIONES>(() => {
	const { seccion } = route.params as { seccion?: string };
	return seccion === 'imagenes' ? 'memes' : seccion === 'stickers' || seccion === 'chistes' ? seccion : 'audios';
});

const { puede } = useYo();
const pestanas = computed(() =>
	Object.entries(SECCIONES)
		.filter(([s]) => (s !== 'chistes' && s !== 'stickers') || puede(`web:${s}.ver`))
		.map(([s, { titulo, url: a }]) => ({ titulo, a, activa: seccion.value === s }))
);
const { data, refresh } = await useFetch('/api/archivos');
const { data: stickers, execute: traerStickers, status: estadoStickers, error: errorStickers } = useFetch('/api/stickers', { immediate: seccion.value === 'stickers' && puede('web:stickers.ver'), server: false });

const busqueda = ref('');
const cuantos = ref(DE_A);
const ocupado = ref(false);
const aviso = ref('');
const errores = ref<string[]>([]);
const editando = ref<{ ruta: string; nombre: string; carpeta: string } | null>(null);
const carpetaNueva = ref('');

/** Los audios y las imágenes están en carpetas. */
const conCarpetas = computed(() => (seccion.value === 'audios' || seccion.value === 'memes' ? seccion.value : null));
const carpetas = computed(() => (data.value && conCarpetas.value ? data.value[conCarpetas.value] : []));
const carpetaInicial = () => (carpetas.value.find((c) => c.nombre === route.query.carpeta) ?? carpetas.value[0])?.ruta ?? '';
const carpeta = ref(carpetaInicial());
const actual = computed(() => carpetas.value.find((c) => c.ruta === carpeta.value));
const coincide = (a: { nombre: string }) => a.nombre.toLowerCase().includes(busqueda.value.trim().toLowerCase());
const archivos = computed(() => actual.value?.archivos.filter(coincide) ?? []);

watch(seccion, (s) => {
	busqueda.value = '';
	editando.value = null;
	carpetaNueva.value = '';
	cuantos.value = DE_A;
	carpeta.value = carpetaInicial();
	if (s === 'stickers' && !stickers.value && puede('web:stickers.ver')) traerStickers();
});

watch(carpeta, (ruta) => {
	const nombre = ruta.split('/')[1];
	navigateTo({ path: route.path, query: nombre ? { carpeta: nombre } : {} }, { replace: true });
});

const sinExtension = (nombre: string) => nombre.replace(/\.[^.]+$/, '');
const peso = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const url = (a: { ruta: string; modificado: number }) => `/api/archivos/ver?${new URLSearchParams({ ruta: a.ruta, v: String(a.modificado) })}`;
const urlSticker = (nombre: string) => `/api/stickers/${encodeURIComponent(nombre)}`;

async function ejecutar(accion: () => Promise<string>) {
	errores.value = [];
	aviso.value = '';
	ocupado.value = true;
	try {
		aviso.value = await accion();
		editando.value = null;
	} catch (e) {
		errores.value = [mensajeDeError(e)];
	} finally {
		await refresh();
		ocupado.value = false;
	}
}

async function subir(evento: Event) {
	const campo = evento.target as HTMLInputElement;
	const elegidos = [...(campo.files ?? [])];
	const destino = carpeta.value;
	errores.value = [];
	ocupado.value = true;
	let subidos = 0;
	// De a uno: así un archivo con problemas no frena a los demás.
	for (const [i, archivo] of elegidos.entries()) {
		aviso.value = `Subiendo ${i + 1} de ${elegidos.length}: ${archivo.name}`;
		try {
			await $fetch('/api/archivos', {
				method: 'POST',
				query: { carpeta: destino, nombre: sinExtension(archivo.name) },
				headers: { 'Content-Type': 'application/octet-stream' },
				body: archivo,
			});
			subidos++;
		} catch (e) {
			errores.value.push(`${archivo.name}: ${mensajeDeError(e)}`);
		}
	}
	campo.value = '';
	aviso.value = subidos === 1 ? 'Archivo subido.' : `${subidos} archivos subidos.`;
	await refresh();
	ocupado.value = false;
}

const editar = (ruta: string, nombre: string) => {
	editando.value = { ruta, nombre, carpeta: ruta !== carpeta.value ? carpeta.value : '' };
};

const guardarEdicion = () =>
	ejecutar(async () => {
		const { ruta, nombre, carpeta: destino } = editando.value!;
		const original = sinExtension(ruta.split('/').pop()!);
		const r = await $fetch('/api/archivos', {
			method: 'PATCH',
			// El nombre solo si cambió: uno viejo con ñ o tildes no se toca al moverlo.
			body: { ruta, ...(nombre !== original && { nombre }), ...(destino && { carpeta: destino }) },
		});
		if (ruta === carpeta.value) carpeta.value = r.ruta;
		return 'Cambio guardado.';
	});

function borrar(ruta: string, pregunta: string) {
	if (!confirm(`${pregunta}${data.value?.usaDrive ? ' Queda 30 días en la papelera de Drive.' : ''}`)) return;
	return ejecutar(async () => {
		await $fetch('/api/archivos', { method: 'DELETE', query: { ruta } });
		if (ruta === carpeta.value) carpeta.value = carpetas.value.find((c) => c.ruta !== ruta)?.ruta ?? '';
		return 'Borrado.';
	});
}

function borrarSticker(nombre: string) {
	if (!confirm('¿Borrar este sticker? Queda 30 días en la papelera de Drive.')) return;
	return ejecutar(async () => {
		await $fetch(urlSticker(nombre), { method: 'DELETE' });
		await traerStickers();
		return 'Borrado.';
	});
}

const crearCarpeta = () =>
	ejecutar(async () => {
		carpeta.value = (await $fetch('/api/archivos/carpeta', { method: 'POST', body: { raiz: seccion.value, nombre: carpetaNueva.value } })).ruta;
		carpetaNueva.value = '';
		return 'Carpeta creada.';
	});

const sincronizar = () =>
	ejecutar(async () => {
		const r = await $fetch('/api/archivos/sincronizar', { method: 'POST' });
		if (stickers.value) await traerStickers();
		return `Sincronizado con Drive: ${r.descargados} nuevos, ${r.borrados} borrados${r.fallidos ? `, ${r.fallidos} con error` : ''}.`;
	});
</script>

<template>
	<section>
		<h1>Archivos</h1>
		<PestanasPagina :pestanas="pestanas" />
		<div v-if="seccion !== 'chistes'" class="linea">
			<p class="ayuda">{{ data?.usaDrive ? 'Los cambios se guardan también en Drive.' : 'Drive no está configurado: se guardan solo en el servidor.' }}</p>
			<button v-if="data?.usaDrive && puede('web:archivos.sincronizar')" class="discreto chico derecha" :disabled="ocupado" @click="sincronizar">Sincronizar con Drive</button>
		</div>

		<p role="status">{{ aviso }}</p>
		<ul v-if="errores.length" class="error" role="alert"><li v-for="e in errores" :key="e">{{ e }}</li></ul>

		<template v-if="conCarpetas">
			<div class="linea">
				<label>Carpeta
					<select v-model="carpeta">
						<option v-for="c in carpetas" :key="c.ruta" :value="c.ruta">{{ c.nombre }} ({{ c.archivos.length }})</option>
					</select>
				</label>
				<template v-if="actual">
					<button v-if="puede('web:archivos.editar')" class="discreto" :disabled="ocupado" @click="editar(actual.ruta, actual.nombre)">Renombrar carpeta</button>
					<button v-if="puede('web:archivos.borrar')" class="discreto" :disabled="ocupado" @click="borrar(actual.ruta, `¿Borrar la carpeta ${actual.nombre} con sus ${actual.archivos.length} ${CONTENIDO[conCarpetas]}?`)">
						Borrar carpeta
					</button>
				</template>
			</div>
			<form v-if="editando && editando.ruta === carpeta" class="linea" @submit.prevent="guardarEdicion">
				<label>Nombre nuevo de la carpeta <input v-model="editando.nombre" required maxlength="80" /></label>
				<button :disabled="ocupado">Guardar</button>
				<button type="button" class="discreto" @click="editando = null">Cancelar</button>
			</form>
			<form v-if="puede('web:archivos.crear')" class="linea" @submit.prevent="crearCarpeta">
				<label>Carpeta nueva <input v-model="carpetaNueva" required maxlength="80" /></label>
				<button class="discreto" :disabled="ocupado">Crear</button>
			</form>
		</template>

		<template v-if="conCarpetas && actual">
			<div class="linea">
				<label v-if="puede('web:archivos.crear')">
					Subir {{ CONTENIDO[conCarpetas] }} a {{ actual.nombre }}
					<input
						:key="seccion"
						type="file"
						multiple
						:accept="seccion === 'audios' ? 'audio/*,video/mp4,.ogg,.opus,.m4a' : 'image/jpeg,image/png,image/webp'"
						:disabled="ocupado"
						@change="subir"
					/>
				</label>
				<label>Buscar <input v-model="busqueda" type="search" /></label>
			</div>
			<p v-if="puede('web:archivos.crear')" class="ayuda">
				{{ seccion === 'audios' ? 'mp3, m4a, ogg, wav o un video: se pasa solo a nota de voz.' : 'jpg, png o webp.' }}
				Hasta 25 MB. El nombre del archivo es el que se usa en el comando.
			</p>
		</template>

		<ul v-if="seccion === 'audios'" class="lista">
			<li v-for="a in archivos" :key="a.ruta">
				<form v-if="editando?.ruta === a.ruta" class="linea" @submit.prevent="guardarEdicion">
					<label>Nombre <input v-model="editando.nombre" required maxlength="80" /></label>
					<label>Carpeta
						<select v-model="editando.carpeta"><option v-for="c in carpetas" :key="c.ruta" :value="c.ruta">{{ c.nombre }}</option></select>
					</label>
					<button :disabled="ocupado">Guardar</button>
					<button type="button" class="discreto" @click="editando = null">Cancelar</button>
				</form>
				<template v-else>
					<span class="nombre">{{ sinExtension(a.nombre) }} <span class="ayuda">{{ peso(a.bytes) }}</span></span>
					<audio controls preload="none" :src="url(a)" :aria-label="sinExtension(a.nombre)" />
					<span class="acciones">
						<button v-if="puede('web:archivos.editar')" class="discreto" :disabled="ocupado" @click="editar(a.ruta, sinExtension(a.nombre))">Editar</button>
						<a class="boton discreto" :href="`${url(a)}&descargar`" download>Descargar</a>
						<button v-if="puede('web:archivos.borrar')" class="discreto" :disabled="ocupado" @click="borrar(a.ruta, `¿Borrar ${sinExtension(a.nombre)}?`)">Borrar</button>
					</span>
				</template>
			</li>
		</ul>
		<p v-if="seccion === 'audios' && !archivos.length">{{ busqueda ? 'No hay audios con ese nombre.' : 'No hay audios en esta carpeta.' }}</p>

		<template v-if="seccion === 'memes'">
			<ul class="galeria">
				<li v-for="i in archivos.slice(0, cuantos)" :key="i.ruta">
					<a :href="url(i)" target="_blank"><img :src="url(i)" :alt="sinExtension(i.nombre)" loading="lazy" /></a>
					<form v-if="editando?.ruta === i.ruta" class="columna" @submit.prevent="guardarEdicion">
						<label>Nombre <input v-model="editando.nombre" required maxlength="80" /></label>
						<label>Carpeta
							<select v-model="editando.carpeta"><option v-for="c in carpetas" :key="c.ruta" :value="c.ruta">{{ c.nombre }}</option></select>
						</label>
						<span class="acciones">
							<button :disabled="ocupado">Guardar</button>
							<button type="button" class="discreto" @click="editando = null">Cancelar</button>
						</span>
					</form>
					<template v-else>
						<span class="nombre">{{ sinExtension(i.nombre) }} <span class="ayuda">{{ peso(i.bytes) }}</span></span>
						<span class="acciones">
							<button v-if="puede('web:archivos.editar')" class="discreto" :disabled="ocupado" @click="editar(i.ruta, sinExtension(i.nombre))">Editar</button>
							<a class="boton discreto" :href="`${url(i)}&descargar`" download>Descargar</a>
							<button v-if="puede('web:archivos.borrar')" class="discreto" :disabled="ocupado" @click="borrar(i.ruta, `¿Borrar ${sinExtension(i.nombre)}?`)">Borrar</button>
						</span>
					</template>
				</li>
			</ul>
			<p v-if="!archivos.length">{{ busqueda ? 'No hay imágenes con ese nombre.' : 'No hay imágenes en esta carpeta.' }}</p>
			<button v-if="archivos.length > cuantos" class="discreto" @click="cuantos += DE_A">Ver más</button>
		</template>

		<ListaChistes v-if="seccion === 'chistes' && puede('web:chistes.ver')" />
		<template v-if="seccion === 'stickers' && puede('web:stickers.ver')">
			<p class="ayuda">Los que se crearon con /s, del más nuevo al más viejo.</p>
			<p v-if="estadoStickers === 'pending' || estadoStickers === 'idle'" role="status">Cargando…</p>
			<p v-else-if="errorStickers" class="error" role="alert">{{ mensajeDeError(errorStickers) }}</p>
			<p v-else-if="!stickers?.length">Todavía no hay stickers.</p>
			<ul v-else class="galeria">
				<li v-for="s in stickers.slice(0, cuantos)" :key="s.nombre">
					<img :src="urlSticker(s.nombre)" :alt="`Sticker del ${fechaCorta(s.creado.slice(0, 10))}`" loading="lazy" />
					<span class="ayuda">{{ fechaCorta(s.creado.slice(0, 10)) }} · {{ peso(s.bytes) }}{{ s.sonido ? ' · con sonido' : '' }}</span>
					<span class="acciones">
						<a class="boton discreto" :href="`${urlSticker(s.nombre)}?descargar`" download>Descargar</a>
						<button v-if="puede('web:stickers.borrar')" class="discreto" :disabled="ocupado" @click="borrarSticker(s.nombre)">Borrar</button>
					</span>
				</li>
			</ul>
			<button v-if="(stickers?.length ?? 0) > cuantos" class="discreto" @click="cuantos += DE_A">Ver más</button>
		</template>
	</section>
</template>
