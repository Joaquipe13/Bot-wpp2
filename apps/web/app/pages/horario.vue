<script setup lang="ts">
definePageMeta({ permiso: 'web:horario.ver' });

const { yo, puede } = useYo();
const route = useRoute();
// El año, la persona y la versión están en la dirección, para que recargar no los pierda.
const { data, refresh } = await useFetch('/api/horario', {
	query: { anio: computed(() => route.query.anio), de: computed(() => route.query.de), desde: computed(() => route.query.desde) },
});
/** El de otro se mira pero no se toca. */
const propio = computed(() => data.value?.propio ?? false);
const editable = computed(() => (data.value?.editable ?? false) && puede('web:horario.editar'));

const BORRAR = '';
/** "dia-módulo" → materia. */
const celdas = ref<Record<string, string>>({});
const materias = ref<string[]>([]);
const pincel = ref(BORRAR);
const nueva = ref('');
const sinGuardar = ref(false);
const guardando = ref(false);
const guardado = ref(false);
const error = ref('');
const bajas = ref<Record<number, string>>({});

const clases = computed(() => data.value?.clases ?? []);
const modulos = computed(() => data.value?.modulos ?? []);
/** Clases que quedaron descolocadas porque cambió el horario de la facultad. */
const descolocadas = computed(() =>
	clases.value.filter((c) => {
		const i = modulos.value.findIndex((m) => m.inicio === c.inicio);
		return i < 0 || i + c.modulos > modulos.value.length;
	})
);

function cargar() {
	celdas.value = {};
	for (const c of clases.value) {
		const desde = modulos.value.findIndex((m) => m.inicio === c.inicio);
		if (desde < 0) continue;
		for (let i = desde; i < desde + c.modulos && i < modulos.value.length; i++) celdas.value[`${c.dia}-${i}`] = c.materia;
	}
	materias.value = [...new Set(clases.value.map((c) => c.materia))];
	pincel.value = materias.value[0] ?? BORRAR;
	sinGuardar.value = false;
}
cargar();
watch(() => [data.value?.de, data.value?.anio, data.value?.version].join(), cargar);

const color = (materia: string) => ({ '--tono': `${(materias.value.indexOf(materia) * 137 + 150) % 360}` });

function agregar() {
	const nombre = nueva.value.trim();
	if (!nombre) return;
	const existente = materias.value.find((m) => m.toLowerCase() === nombre.toLowerCase());
	if (!existente) materias.value.push(nombre);
	pincel.value = existente ?? nombre;
	nueva.value = '';
}

function pintar(clave: string) {
	const quitar = pincel.value === BORRAR || celdas.value[clave] === pincel.value;
	if (quitar) delete celdas.value[clave];
	else celdas.value[clave] = pincel.value;
	sinGuardar.value = true;
	guardado.value = false;
}

/** Los módulos seguidos de la misma materia forman una clase. */
function armarClases() {
	const resultado: Array<{ materia: string; dia: number; inicio: string; modulos: number }> = [];
	for (let dia = 1; dia <= DIAS.length; dia++) {
		modulos.value.forEach((m, i) => {
			const materia = celdas.value[`${dia}-${i}`];
			if (!materia) return;
			if (i > 0 && celdas.value[`${dia}-${i - 1}`] === materia) resultado.at(-1)!.modulos++;
			else resultado.push({ materia, dia, inicio: m.inicio, modulos: 1 });
		});
	}
	return resultado;
}

async function ejecutar(accion: () => Promise<unknown>) {
	error.value = '';
	guardando.value = true;
	try {
		await accion();
		await refresh();
		cargar();
		return true;
	} catch (e) {
		error.value = mensajeDeError(e);
		return false;
	} finally {
		guardando.value = false;
	}
}

async function guardar() {
	guardado.value = await ejecutar(() => $fetch('/api/horario', { method: 'PUT', body: armarClases() }));
}

const cursadas = computed(() => {
	const porMateria = new Map<number, { id: number; nombre: string; dejadaEl: string | null; sugerida: string; horas: number }>();
	for (const c of clases.value) {
		const fecha = proximo(c.dia, data.value!.hoy);
		const m = porMateria.get(c.materiaId);
		if (!m) porMateria.set(c.materiaId, { id: c.materiaId, nombre: c.materia, dejadaEl: c.dejadaEl, sugerida: fecha, horas: c.modulos });
		else {
			m.horas += c.modulos;
			if (fecha < m.sugerida) m.sugerida = fecha;
		}
	}
	return [...porMateria.values()];
});

const dejar = (id: number, fecha: string | null) =>
	ejecutar(() => $fetch(`/api/materias/${id}/baja`, { method: 'PUT', body: { fecha } })).then(() => delete bajas.value[id]);

const confirmarSalida = () => !sinGuardar.value || confirm('Hay cambios sin guardar. ¿Salir igual?');
onBeforeRouteLeave(confirmarSalida);
onBeforeRouteUpdate(confirmarSalida);
</script>

<template>
	<section>
		<h1>{{ propio || !data?.de ? 'Mi horario' : `Horario de ${data.nombre}` }} {{ data?.anio }}</h1>
		<p v-if="!yo?.topero">Todavía no tenés un topero asignado. Pedíselo a un admin para cargar tu horario.</p>
		<ElegirAnio v-if="data" :anio="data.anio" :anios="data.anios" />
		<nav v-if="data && puede('web:horario.otros')" class="linea filtros" aria-label="Horario de cada uno">
			<NuxtLink v-for="t in data.toperos" :key="t.id" :to="{ query: { anio: data.anio, de: t.id } }" :aria-current="t.id === data.de ? 'page' : undefined">{{ t.nombre }}</NuxtLink>
		</nav>
		<template v-if="data?.de">
			<nav v-if="data.versiones.length > 1" class="linea filtros" aria-label="Versiones del horario">
				<NuxtLink v-for="v in data.versiones" :key="v" :to="{ query: { anio: data.anio, de: data.de, desde: v } }" :aria-current="v === data.version ? 'page' : undefined">Desde {{ fechaCorta(v) }}</NuxtLink>
			</nav>
			<p v-if="!editable && !clases.length">No hay un horario cargado, así que no participa del top {{ data.anio }}.</p>
			<p v-if="propio && data.anio < data.aCargar && puede('web:horario.editar')">
				El horario {{ data.anio }} quedó guardado. <NuxtLink :to="{ query: { anio: data.aCargar } }">Cargar el de {{ data.aCargar }}</NuxtLink>
			</p>
			<p v-if="editable" class="ayuda">
				Elegí una materia y tocá las horas en que la cursás. Tocá de nuevo para borrar.
				{{ data.anio > data.actual ? 'Vale desde marzo.' : 'Los cambios valen desde hoy.' }}
				Quien no carga su horario no participa del top.
			</p>
			<p v-if="editable && descolocadas.length" class="error">
				Cambió el horario de la facultad y estas clases ya no coinciden. Volvé a marcarlas y guardá:
				{{ descolocadas.map((c) => `${c.materia} (${DIAS[c.dia - 1]} ${c.inicio})`).join(', ') }}.
			</p>

			<form v-if="editable" class="linea" @submit.prevent="agregar">
				<label>Agregar materia <input v-model="nueva" list="materias" maxlength="60" autocomplete="off" /></label>
				<datalist id="materias"><option v-for="m in data.materias" :key="m" :value="m" /></datalist>
				<button class="discreto">Agregar</button>
			</form>

			<fieldset v-if="editable" class="pinceles">
				<legend class="oculto">Materia para marcar</legend>
				<label v-for="m in materias" :key="m" class="pincel materia" :style="color(m)">
					<input v-model="pincel" type="radio" name="pincel" :value="m" />{{ m }}
				</label>
				<label class="pincel"><input v-model="pincel" type="radio" name="pincel" :value="BORRAR" />Borrar</label>
			</fieldset>

			<div v-if="editable || clases.length" class="tabla grilla">
				<table>
					<thead>
						<tr>
							<th scope="col">Hora</th>
							<th v-for="d in DIAS" :key="d" scope="col">{{ d.slice(0, 3) }}</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="(m, i) in modulos" :key="m.inicio" :class="{ recreo: i > 0 && modulos[i - 1]!.fin !== m.inicio }">
							<th scope="row" :title="`${m.inicio} a ${m.fin}`">{{ m.inicio }}</th>
							<td v-for="(d, j) in DIAS" :key="d">
								<button
									type="button"
									:disabled="!editable"
									:class="{ materia: celdas[`${j + 1}-${i}`] }"
									:style="celdas[`${j + 1}-${i}`] ? color(celdas[`${j + 1}-${i}`]!) : undefined"
									:aria-label="`${d} ${m.inicio}: ${celdas[`${j + 1}-${i}`] ?? 'libre'}`"
									:title="celdas[`${j + 1}-${i}`]"
									@click="pintar(`${j + 1}-${i}`)"
								>
									{{ celdas[`${j + 1}-${i}`] }}
								</button>
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<div v-if="editable" class="linea guardar">
				<button :disabled="guardando || !sinGuardar" @click="guardar">Guardar horario</button>
				<span role="status">{{ sinGuardar ? 'Hay cambios sin guardar.' : guardado ? 'Horario guardado.' : '' }}</span>
			</div>
			<p v-if="error" class="error" role="alert">{{ error }}</p>

			<template v-if="editable && data.anio === data.actual && cursadas.length">
				<h2>Dejar una materia</h2>
				<p class="ayuda">Poné el día de la primera clase que vas a faltar. Después de ese día desaparece de tu horario.</p>
				<ul class="lista">
					<li v-for="c in cursadas" :key="c.id">
						<span>{{ c.nombre }} <span class="ayuda">{{ c.horas }} h cátedra por semana</span></span>
						<template v-if="c.dejadaEl">
							<span class="etiqueta pendiente">La dejás el {{ fechaCorta(c.dejadaEl) }}</span>
							<button class="discreto" :disabled="guardando || sinGuardar" @click="dejar(c.id, null)">Deshacer</button>
						</template>
						<form v-else-if="bajas[c.id] !== undefined" class="linea" @submit.prevent="dejar(c.id, bajas[c.id]!)">
							<label><span class="oculto">Primera clase que faltás</span><input v-model="bajas[c.id]" type="date" required /></label>
							<button :disabled="guardando">Confirmar</button>
							<button type="button" class="discreto" @click="delete bajas[c.id]">Cancelar</button>
						</form>
						<button v-else class="discreto" :disabled="guardando || sinGuardar" @click="bajas[c.id] = c.sugerida">Dejar</button>
					</li>
				</ul>
			</template>
		</template>
	</section>
</template>
