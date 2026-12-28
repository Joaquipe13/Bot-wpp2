<script setup lang="ts">
const { cargar } = useYo();
/** De dónde venía: por ejemplo, del QR de una juntada. */
const volverA = rutaLocal(useRoute().query.volver);
const nombre = ref('');
const clave = ref('');
const entrando = ref(false);
const comando = ref<'login' | 'register'>('login');
const codigo = ref<{ codigo: string; telefonoBot: string } | null>(null);
const error = ref('');
let reloj: ReturnType<typeof setTimeout> | undefined;

const mensaje = computed(() => `/${comando.value} ${codigo.value?.codigo}`);
const enlace = computed(() =>
	codigo.value?.telefonoBot ? `https://wa.me/${codigo.value.telefonoBot}?text=${encodeURIComponent(mensaje.value)}` : null
);

async function entrar() {
	error.value = '';
	entrando.value = true;
	try {
		await $fetch('/api/login/clave', { method: 'POST', body: { nombre: nombre.value, clave: clave.value } });
		await cargar();
		await navigateTo(volverA);
	} catch (e) {
		error.value = mensajeDeError(e);
		entrando.value = false;
	}
}

async function pedirCodigo(para: 'login' | 'register') {
	error.value = '';
	comando.value = para;
	try {
		codigo.value = await $fetch('/api/login/iniciar', { method: 'POST' });
		esperar();
	} catch (e) {
		error.value = mensajeDeError(e);
	}
}

function volver() {
	clearTimeout(reloj);
	codigo.value = null;
}

function esperar() {
	reloj = setTimeout(async () => {
		// Un corte de red no cancela la espera: se vuelve a consultar.
		const r = await $fetch('/api/login/estado', { method: 'POST' }).catch(() => null);
		if (!codigo.value) return;
		if (r?.estado === 'listo') {
			await cargar();
			// Vino por "me olvidé la contraseña": que pueda elegir otra.
			await navigateTo(volverA !== '/' ? volverA : comando.value === 'login' ? '/cuenta' : '/');
		} else if (r?.estado === 'registrar') {
			await navigateTo({ path: '/registro', query: volverA === '/' ? {} : { volver: volverA } });
		} else if (r?.estado === 'vencido') {
			codigo.value = null;
			error.value = 'El código venció. Pedí otro.';
		} else {
			esperar();
		}
	}, 2000);
}

onBeforeUnmount(volver);
</script>

<template>
	<section class="angosto">
		<h1>Top Antipala</h1>
		<template v-if="codigo">
			<p>Mandale este mensaje al bot por WhatsApp:</p>
			<p class="codigo">{{ mensaje }}</p>
			<a v-if="enlace" class="boton" :href="enlace" target="_blank" rel="noopener">Abrir WhatsApp</a>
			<p class="ayuda" role="status">Esperando el mensaje. El código vence en 5 minutos.</p>
			<p class="ayuda">No mandes un código que te haya pasado otra persona: entraría con tu usuario.</p>
			<button class="discreto" @click="volver">Volver</button>
		</template>
		<template v-else>
			<form class="columna" @submit.prevent="entrar">
				<label>Nombre <input v-model="nombre" required maxlength="60" autocomplete="username" /></label>
				<label>Contraseña <input v-model="clave" type="password" required autocomplete="current-password" /></label>
				<button :disabled="entrando">Entrar</button>
			</form>
			<p v-if="error" class="error" role="alert">{{ error }}</p>
			<h2>¿Primera vez?</h2>
			<p class="ayuda">Confirmás tu número por WhatsApp y elegís un nombre y una contraseña.</p>
			<button class="discreto" @click="pedirCodigo('register')">Registrarme</button>
			<h2>¿Te olvidaste la contraseña?</h2>
			<button class="discreto" @click="pedirCodigo('login')">Entrar con WhatsApp</button>
		</template>
	</section>
</template>
