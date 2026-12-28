<script setup lang="ts">
definePageMeta({ permiso: 'archivos.gestionar' });

const SECCIONES = { audios: 'Audios', memes: 'Imágenes', stickers: 'Stickers' };
const DE_A = 24;

const { data, refresh } = await useFetch('/api/archivos');
const { data: stickers, execute: traerStickers, status: estadoStickers, error: errorStickers } = useFetch('/api/stickers', { immediate: false });

const seccion = ref<keyof typeof SECCIONES>('audios');
const carpeta = ref(data.value?.audios[0]?.ruta ?? '');
const busqueda = ref('');
const cuantos = ref(DE_A);
const ocupado = ref(false);
const aviso = ref('');
const errores = ref<string[]>([]);
const editando = ref<{ ruta: string; nombre: string; carpeta: string } | null>(null);
const carpetaNueva = ref('');

const actual = computed(() => data.value?.audios.find((c) => c.ruta === carpeta.value));
const coincide = (a: { nombre: string }) => a.nombre.toLowerCase().includes(busqueda.value.trim().toLowerCase());
const audios = computed(() => actual.value?.archivos.filter(coincide) ?? []);
const imagenes = computed(() => data.value?.imagenes.filter(coincide) ?? []);

watch(seccion, (s) => {
	busqueda.value = '';
	editando.value = null;
	cuantos.value = DE_A;
	if (s === 'stickers' && !stickers.value) traerStickers();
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
	const archivos = [...(campo.files ?? [])];
	const destino = seccion.value === 'memes' ? 'memes' : carpeta.value;
	errores.value = [];
	ocupado.value = true;
	let subidos = 0;
	// De a uno: así un archivo con problemas no frena a los demás.
	for (const [i, archivo] of archivos.entries()) {
		aviso.value = `Subiendo ${i + 1} de ${archivos.length}: ${archivo.name}`;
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
	editando.value = { ruta, nombre, carpeta: ruta.startsWith('audios/') && ruta !== carpeta.value ? carpeta.value : '' };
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
		if (ruta === carpeta.value) carpeta.value = data.value?.audios.find((c) => c.ruta !== ruta)?.ruta ?? '';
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
		carpeta.value = (await $fetch('/api/archivos/carpeta', { method: 'POST', body: { nombre: carpetaNueva.value } })).ruta;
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
		<p class="ayuda">
			Los audios e imágenes que manda el bot. {{ data?.usaDrive ? 'Los cambios se guardan también en Drive.' : 'Drive no está configurado: se guardan solo en el servidor.' }}
		</p>
		<div class="linea">
			<button v-for="(titulo, s) in SECCIONES" :key="s" class="discreto" :class="{ elegido: seccion === s }" :aria-pressed="seccion === s" @click="seccion = s">
				{{ titulo }}
			</button>
			<button v-if="data?.usaDrive" class="discreto derecha" :disabled="ocupado" @click="sincronizar">Sincronizar con Drive</button>
		</div>

		<p role="status">{{ aviso }}</p>
		<ul v-if="errores.length" class="error" role="alert"><li v-for="e in errores" :key="e">{{ e }}</li></ul>

		<template v-if="data && seccion === 'audios'">
			<div class="linea">
				<label>Carpeta
					<select v-model="carpeta">
						<option v-for="c in data.audios" :key="c.ruta" :value="c.ruta">{{ c.nombre }} ({{ c.archivos.length }})</option>
					</select>
				</label>
				<template v-if="actual">
					<button class="discreto" :disabled="ocupado" @click="editar(actual.ruta, actual.nombre)">Renombrar carpeta</button>
					<button class="discreto" :disabled="ocupado" @click="borrar(actual.ruta, `¿Borrar la carpeta ${actual.nombre} con sus ${actual.archivos.length} audios?`)">
						Borrar carpeta
					</button>
				</template>
			</div>
			<form v-if="editando && editando.ruta === carpeta" class="linea" @submit.prevent="guardarEdicion">
				<label>Nombre nuevo de la carpeta <input v-model="editando.nombre" required maxlength="80" /></label>
				<button :disabled="ocupado">Guardar</button>
				<button type="button" class="discreto" @click="editando = null">Cancelar</button>
			</form>
			<form class="linea" @submit.prevent="crearCarpeta">
				<label>Carpeta nueva <input v-model="carpetaNueva" required maxlength="80" /></label>
				<button class="discreto" :disabled="ocupado">Crear</button>
			</form>
		</template>

		<template v-if="data && (seccion === 'memes' || (seccion === 'audios' && actual))">
			<div class="linea">
				<label>
					{{ seccion === 'audios' ? `Subir audios a ${actual!.nombre}` : 'Subir imágenes' }}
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
			<p class="ayuda">
				{{ seccion === 'audios' ? 'mp3, m4a, ogg, wav o un video: se pasa solo a nota de voz.' : 'jpg, png o webp.' }}
				Hasta 25 MB. El nombre del archivo es el que se usa en el comando.
			</p>
		</template>

		<ul v-if="seccion === 'audios'" class="lista">
			<li v-for="a in audios" :key="a.ruta">
				<form v-if="editando?.ruta === a.ruta" class="linea" @submit.prevent="guardarEdicion">
					<label>Nombre <input v-model="editando.nombre" required maxlength="80" /></label>
					<label>Carpeta
						<select v-model="editando.carpeta"><option v-for="c in data?.audios" :key="c.ruta" :value="c.ruta">{{ c.nombre }}</option></select>
					</label>
					<button :disabled="ocupado">Guardar</button>
					<button type="button" class="discreto" @click="editando = null">Cancelar</button>
				</form>
				<template v-else>
					<span class="nombre">{{ sinExtension(a.nombre) }} <span class="ayuda">{{ peso(a.bytes) }}</span></span>
					<audio controls preload="none" :src="url(a)" :aria-label="sinExtension(a.nombre)" />
					<span class="acciones">
						<button class="discreto" :disabled="ocupado" @click="editar(a.ruta, sinExtension(a.nombre))">Editar</button>
						<a class="boton discreto" :href="`${url(a)}&descargar`" download>Descargar</a>
						<button class="discreto" :disabled="ocupado" @click="borrar(a.ruta, `¿Borrar ${sinExtension(a.nombre)}?`)">Borrar</button>
					</span>
				</template>
			</li>
		</ul>
		<p v-if="seccion === 'audios' && !audios.length">{{ busqueda ? 'No hay audios con ese nombre.' : 'No hay audios en esta carpeta.' }}</p>

		<template v-if="seccion === 'memes'">
			<ul class="galeria">
				<li v-for="i in imagenes.slice(0, cuantos)" :key="i.ruta">
					<a :href="url(i)" target="_blank"><img :src="url(i)" :alt="sinExtension(i.nombre)" loading="lazy" /></a>
					<form v-if="editando?.ruta === i.ruta" class="columna" @submit.prevent="guardarEdicion">
						<label>Nombre <input v-model="editando.nombre" required maxlength="80" /></label>
						<span class="acciones">
							<button :disabled="ocupado">Guardar</button>
							<button type="button" class="discreto" @click="editando = null">Cancelar</button>
						</span>
					</form>
					<template v-else>
						<span class="nombre">{{ sinExtension(i.nombre) }} <span class="ayuda">{{ peso(i.bytes) }}</span></span>
						<span class="acciones">
							<button class="discreto" :disabled="ocupado" @click="editar(i.ruta, sinExtension(i.nombre))">Renombrar</button>
							<a class="boton discreto" :href="`${url(i)}&descargar`" download>Descargar</a>
							<button class="discreto" :disabled="ocupado" @click="borrar(i.ruta, `¿Borrar ${sinExtension(i.nombre)}?`)">Borrar</button>
						</span>
					</template>
				</li>
			</ul>
			<p v-if="!imagenes.length">{{ busqueda ? 'No hay imágenes con ese nombre.' : 'Todavía no hay imágenes.' }}</p>
			<button v-if="imagenes.length > cuantos" class="discreto" @click="cuantos += DE_A">Ver más</button>
		</template>

		<template v-if="seccion === 'stickers'">
			<p class="ayuda">Los que se crearon con /s, del más nuevo al más viejo.</p>
			<p v-if="estadoStickers === 'pending'" role="status">Cargando…</p>
			<p v-else-if="errorStickers" class="error" role="alert">{{ mensajeDeError(errorStickers) }}</p>
			<p v-else-if="!stickers?.length">Todavía no hay stickers.</p>
			<ul v-else class="galeria">
				<li v-for="s in stickers.slice(0, cuantos)" :key="s.nombre">
					<img :src="urlSticker(s.nombre)" :alt="`Sticker del ${fechaCorta(s.creado.slice(0, 10))}`" loading="lazy" />
					<span class="ayuda">{{ fechaCorta(s.creado.slice(0, 10)) }} · {{ peso(s.bytes) }}{{ s.sonido ? ' · con sonido' : '' }}</span>
					<span class="acciones">
						<a class="boton discreto" :href="`${urlSticker(s.nombre)}?descargar`" download>Descargar</a>
						<button class="discreto" :disabled="ocupado" @click="borrarSticker(s.nombre)">Borrar</button>
					</span>
				</li>
			</ul>
			<button v-if="(stickers?.length ?? 0) > cuantos" class="discreto" @click="cuantos += DE_A">Ver más</button>
		</template>
	</section>
</template>
