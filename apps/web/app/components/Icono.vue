<script setup lang="ts">
/** Dibujos de 24 × 24, del color del texto. Son de adorno: el nombre va siempre escrito al lado. */
const DIBUJOS = {
	inicio: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
	top: 'M3 20h18M4 20v-6h5M9 20V7h6v13M15 11h5v9',
	calendario: 'M6 6h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM4 11h16M8.5 3.5v4M15.5 3.5v4',
	juntadas: 'M12 8.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3.5 19.5c0-3.2 2.4-5.3 5.5-5.3s5.5 2.1 5.5 5.3M15.3 5.8a3 3 0 0 1 0 5.4M17 14.6c2.1.7 3.5 2.5 3.5 4.9',
	horario: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 7.5V12l3 2',
	awards: 'M8 4h8v6a4 4 0 0 1-8 0zM8 5.5H4.5V7A3.5 3.5 0 0 0 8 10.5M16 5.5h3.5V7a3.5 3.5 0 0 1-3.5 3.5M12 14v5.5M8.5 20h7',
	chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
	mas: 'M4.5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM17.5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0z',
};
export type NombreIcono = keyof typeof DIBUJOS;
defineProps<{ nombre: NombreIcono }>();
</script>

<template>
	<svg class="icono" viewBox="0 0 24 24" aria-hidden="true"><path :d="DIBUJOS[nombre]" /></svg>
</template>
