<script setup lang="ts">
const { cargar } = useYo();
const login = ref<{ codigo: string; telefonoBot: string } | null>(null);
const vencido = ref(false);
const error = ref('');
let reloj: ReturnType<typeof setTimeout> | undefined;

const mensaje = computed(() => `/login ${login.value?.codigo}`);
const enlace = computed(() =>
	login.value?.telefonoBot ? `https://wa.me/${login.value.telefonoBot}?text=${encodeURIComponent(mensaje.value)}` : null
);

async function empezar() {
	error.value = '';
	vencido.value = false;
	try {
		login.value = await $fetch('/api/login/iniciar', { method: 'POST' });
		esperar();
	} catch (e) {
		error.value = mensajeDeError(e);
	}
}

function esperar() {
	reloj = setTimeout(async () => {
		// Un corte de red no cancela el inicio de sesión: se vuelve a consultar.
		const r = await $fetch('/api/login/estado', { method: 'POST' }).catch(() => null);
		if (r?.estado === 'listo') {
			await cargar();
			await navigateTo('/');
		} else if (r?.estado === 'vencido') {
			login.value = null;
			vencido.value = true;
		} else {
			esperar();
		}
	}, 2000);
}

onBeforeUnmount(() => clearTimeout(reloj));
</script>

<template>
	<section class="angosto">
		<h1>Top Antipala</h1>
		<template v-if="login">
			<p>Mandale este mensaje al bot por WhatsApp:</p>
			<p class="codigo">{{ mensaje }}</p>
			<a v-if="enlace" class="boton" :href="enlace" target="_blank" rel="noopener">Abrir WhatsApp</a>
			<p class="ayuda" role="status">Esperando el mensaje. El código vence en 5 minutos.</p>
			<p class="ayuda">No mandes un código que te haya pasado otra persona: entraría con tu usuario.</p>
		</template>
		<template v-else>
			<p>Entrás con tu WhatsApp, sin contraseña.</p>
			<p v-if="vencido" class="error" role="alert">El código venció. Pedí otro.</p>
			<button @click="empezar">Iniciar sesión</button>
		</template>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</section>
</template>
