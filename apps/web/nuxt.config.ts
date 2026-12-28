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
				{ name: 'viewport', content: 'width=device-width, initial-scale=1' },
				{ name: 'robots', content: 'noindex' },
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
