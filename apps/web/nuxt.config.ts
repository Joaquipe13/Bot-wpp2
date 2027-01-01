import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
	compatibilityDate: '2026-12-01',
	telemetry: false,
	// El código fuente y no dist/: así Nuxt lo empaqueta como cualquier archivo propio.
	alias: { '@top/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)) },
	css: ['~/assets/estilos.css'],
	app: {
		head: {
			htmlAttrs: { lang: 'es-AR' },
			title: 'Top Antipala',
			meta: [
				{ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
				{ name: 'robots', content: 'noindex' },
				{ name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
				{ name: 'theme-color', content: '#1d211e', media: '(prefers-color-scheme: dark)' },
			],
			// Con el manifiesto se puede agregar a la pantalla de inicio del celular, como una app.
			link: [
				{ rel: 'icon', href: '/icono.svg', type: 'image/svg+xml' },
				{ rel: 'apple-touch-icon', href: '/icono-180.png' },
				{ rel: 'manifest', href: '/app.webmanifest' },
			],
		},
	},
	routeRules: {
		'/campeones': { redirect: '/top/campeones' },
		'/**': {
			headers: {
				'X-Content-Type-Options': 'nosniff',
				'X-Frame-Options': 'DENY',
				'Referrer-Policy': 'same-origin',
			},
		},
		'/api/**': { headers: { 'Cache-Control': 'no-store' } },
	},
});
