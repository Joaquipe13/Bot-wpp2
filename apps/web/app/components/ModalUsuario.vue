<script setup lang="ts">
import type { CambiosUsuario, Estado, Rol, Topero } from '@top/core';

/** Todo lo de una persona junto. Aprobar es lo mismo, con el estado ya elegido. */
interface Persona {
	id: number;
	nombre: string;
	telefono: string | null;
	roles: Rol[];
	estado: Estado;
	baneado: boolean;
	topero: { id: number } | null;
}
const props = defineProps<{ roles: Rol[]; toperos: Topero[] }>();
const emit = defineEmits<{ guardado: [mensaje: string] }>();

const { yo, puede } = useYo();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();
const persona = ref<Persona>();
const aprobando = ref(false);
const datos = ref({ nombre: '', topero: '' as number | '' | 'nuevo', roles: [] as number[], estado: 'activo' as Estado, baneado: false });

const soyYo = computed(() => persona.value?.id === yo.value?.id);
const libres = computed(() => props.toperos.filter((t) => t.usuarioId === null || t.usuarioId === persona.value?.id));

defineExpose({
	abrir(p: Persona) {
		persona.value = p;
		aprobando.value = p.estado === 'pendiente' && puede('web:usuarios.estado');
		datos.value = { nombre: p.nombre, topero: p.topero?.id ?? '', roles: p.roles.map((r) => r.id), estado: aprobando.value ? 'activo' : p.estado, baneado: p.baneado };
		error.value = '';
		modal.value?.abrir();
	},
});

async function guardar() {
	const p = persona.value!;
	const listo = await ejecutar(async () => {
		const d = datos.value;
		// Solo lo que cambió: cada dato pide su permiso.
		const cambios: CambiosUsuario = {};
		if (d.nombre !== p.nombre) cambios.nombre = d.nombre;
		if (d.estado !== p.estado) cambios.estado = d.estado;
		if (d.baneado !== p.baneado) cambios.baneado = d.baneado;
		if (String([...d.roles].sort()) !== String(p.roles.map((r) => r.id).sort())) cambios.roles = d.roles;
		if (d.topero === 'nuevo') cambios.toperoId = (await $fetch('/api/toperos', { method: 'POST', body: { nombre: d.nombre } })).id;
		else if ((d.topero || null) !== (p.topero?.id ?? null)) cambios.toperoId = d.topero || null;
		if (Object.keys(cambios).length) await $fetch<unknown>(`/api/usuarios/${p.id}`, { method: 'PATCH', body: cambios });
	});
	if (!listo) return;
	modal.value?.cerrar();
	emit('guardado', aprobando.value ? `${datos.value.nombre} ya puede entrar.` : `Cambios de ${datos.value.nombre} guardados.`);
}
</script>

<template>
	<ModalBase
		ref="modal" :titulo="`${aprobando ? 'Aprobar a' : 'Editar a'} ${persona?.nombre}`" :boton="aprobando ? 'Aprobar' : 'Guardar'"
		:error="error" :ocupado="ocupado" :listo="datos.roles.length > 0" @guardar="guardar"
	>
		<div class="columna">
			<p v-if="persona?.telefono" class="ayuda pegado">Teléfono: {{ persona.telefono }}</p>
			<template v-if="puede('web:usuarios.editar')">
				<label>Nombre <input v-model="datos.nombre" required maxlength="60" /></label>
				<label>Topero
					<select v-model="datos.topero">
						<option value="">Ninguno: no compite en el top</option>
						<option v-if="puede('web:toperos.crear') && !persona?.topero" value="nuevo">Crear uno nuevo con su nombre</option>
						<option v-for="t in libres" :key="t.id" :value="t.id">{{ t.nombre }}</option>
					</select>
				</label>
			</template>
			<template v-if="!soyYo">
				<fieldset v-if="puede('web:usuarios.roles')">
					<legend>Roles</legend>
					<label v-for="r in roles" :key="r.id" class="tilde"><input v-model="datos.roles" type="checkbox" :value="r.id" />{{ r.nombre }}</label>
					<p class="ayuda">Con más de uno, tiene los permisos de todos. En la jerarquía cuenta el más alto.</p>
				</fieldset>
				<template v-if="!aprobando">
					<label v-if="puede('web:usuarios.estado')" class="tilde"><input v-model="datos.estado" type="checkbox" true-value="activo" false-value="inactivo" />Puede entrar a la web</label>
					<label v-if="puede('web:usuarios.banear')" class="tilde"><input v-model="datos.baneado" type="checkbox" />Baneado: el bot no le contesta</label>
				</template>
			</template>
		</div>
	</ModalBase>
</template>
