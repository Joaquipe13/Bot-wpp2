<script setup lang="ts">
const { cargar } = useYo();
const estado = ref<'cargando' | 'formulario' | 'vencido'>('cargando');
const existe = ref(false);
const nombre = ref('');
const clave = ref('');
const ver = ref(false);
const guardando = ref(false);
const error = ref('');

async function entrar() {
	await cargar();
	await navigateTo('/');
}

onMounted(async () => {
	// El secreto del link va después del # para que no llegue a los logs ni a otros sitios.
	const secreto = location.hash.slice(1);
	try {
		if (secreto) {
			await $fetch('/api/registro/enlace', { method: 'POST', body: { secreto } });
			history.replaceState(history.state, '', location.pathname);
		}
		const r = await $fetch('/api/login/estado', { method: 'POST' });
		if (r.estado === 'listo') return await entrar();
		if (r.estado === 'registrar') {
			nombre.value = r.nombre;
			existe.value = r.existe;
			estado.value = 'formulario';
			return;
		}
	} catch (e) {
		error.value = mensajeDeError(e);
	}
	estado.value = 'vencido';
});

async function crear() {
	error.value = '';
	guardando.value = true;
	try {
		await $fetch('/api/registro', { method: 'POST', body: { nombre: nombre.value, clave: clave.value } });
		await entrar();
	} catch (e) {
		error.value = mensajeDeError(e);
		guardando.value = false;
	}
}
</script>

<template>
	<section class="angosto">
		<h1>{{ existe ? 'Elegí tu contraseña' : 'Creá tu usuario' }}</h1>
		<p v-if="estado === 'cargando'" role="status">Cargando…</p>
		<form v-else-if="estado === 'formulario'" class="columna" @submit.prevent="crear">
			<p class="ayuda">{{ existe ? 'Ya tenés usuario, solo falta la contraseña.' : 'Tu número ya está confirmado.' }} Con este nombre y contraseña vas a entrar a la web.</p>
			<label>Nombre <input v-model="nombre" required maxlength="60" autocomplete="username" /></label>
			<label>
				Contraseña (8 caracteres o más)
				<input v-model="clave" :type="ver ? 'text' : 'password'" required minlength="8" maxlength="128" autocomplete="new-password" />
			</label>
			<label class="tilde"><input v-model="ver" type="checkbox" /> Mostrar contraseña</label>
			<button :disabled="guardando">{{ existe ? 'Guardar y entrar' : 'Crear usuario' }}</button>
		</form>
		<template v-else>
			<p>El link venció o ya se usó. Mandale <strong>/register</strong> al bot para recibir otro, o empezá desde la web.</p>
			<NuxtLink class="boton" to="/login">Ir al inicio</NuxtLink>
		</template>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</section>
</template>
