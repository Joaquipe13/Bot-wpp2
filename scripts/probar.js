/**
 * Corre solo las pruebas que toca lo que cambió.
 *
 *   pnpm test             las que usan algo que cambió desde la última vez que pasaron
 *   pnpm test juntadas    las que tengan ese nombre, aunque ya hayan pasado
 *   pnpm test:todo        todas
 *
 * Qué usa cada prueba sale de sus import, y de los import de esos archivos. De cada una que pasa se
 * guarda la huella de todo eso: mientras sea la misma, no hace falta repetirla.
 */
const { execFileSync, spawn } = require('child_process');
const { createHash } = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ts = require('typescript');

const RAIZ = path.resolve(__dirname, '..');
const en = (...partes) => path.join(RAIZ, ...partes);
const NUCLEO = en('packages/core');
const BOT = en('apps/bot');
const WEB = en('apps/web');
const INDICE = path.join(NUCLEO, 'src/index.ts');
/** El núcleo y sus pruebas, ya compilados. */
const COMPILADO = path.join(NUCLEO, 'node_modules/.cache/pruebas');
const MEMORIA = en('node_modules/.cache/pruebas.json');
const TSC = require.resolve('typescript/bin/tsc');

const huella = (textos) => createHash('sha1').update(textos.join('\0')).digest('hex');
const contenidos = new Map();
/** La huella de un conjunto de archivos: cambia si cambia alguno, o si se agrega o se saca. */
function huellaDe(archivos) {
	return huella(
		[...archivos].sort().flatMap((archivo) => {
			if (!contenidos.has(archivo)) contenidos.set(archivo, huella([fs.readFileSync(archivo, 'utf8')]));
			return [path.relative(RAIZ, archivo), contenidos.get(archivo)];
		})
	);
}
/** Los del repo y los nuevos que todavía no se commitearon. */
const archivosDe = (carpeta, tipos) =>
	execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', carpeta], { cwd: RAIZ, encoding: 'utf8' })
		.split('\0')
		.filter((f) => tipos.test(f) && fs.existsSync(en(f)))
		.map((f) => path.normalize(en(f)));

// ---- Qué usa cada archivo

function buscar(desde, pedido) {
	if (pedido === '@top/core') return INDICE;
	if (!pedido.startsWith('.')) return null;
	const base = path.resolve(path.dirname(desde), pedido);
	return [`${base}.ts`, path.join(base, 'index.ts')].find((f) => fs.existsSync(f)) ?? null;
}

const leidos = new Map();
/** Lo que importa (con los nombres, o null si es todo) y los nombres que exporta. */
function leer(archivo) {
	if (leidos.has(archivo)) return leidos.get(archivo);
	const fuente = ts.createSourceFile(archivo, fs.readFileSync(archivo, 'utf8'), ts.ScriptTarget.Latest, true);
	const importa = [];
	const exporta = new Set();
	const sumar = (pedido, nombres) => {
		const destino = buscar(archivo, pedido);
		if (destino) importa.push({ destino, nombres });
	};
	const visitar = (nodo) => {
		if (ts.isImportDeclaration(nodo)) {
			const { importClause: que, moduleSpecifier } = nodo;
			if (que?.isTypeOnly) return;
			const lista = que?.namedBindings && ts.isNamedImports(que.namedBindings) && !que.name ? que.namedBindings.elements : null;
			const nombres = lista && lista.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text);
			if (!nombres || nombres.length) sumar(moduleSpecifier.text, nombres);
		} else if (ts.isExportDeclaration(nodo)) {
			if (nodo.moduleSpecifier && !nodo.isTypeOnly) sumar(nodo.moduleSpecifier.text, null);
		} else if (ts.isCallExpression(nodo) && nodo.arguments[0] && ts.isStringLiteral(nodo.arguments[0])) {
			const esRequire = ts.isIdentifier(nodo.expression) && nodo.expression.text === 'require';
			if (nodo.expression.kind === ts.SyntaxKind.ImportKeyword || esRequire) {
				// const { a, b } = await import('…')
				const quien = ts.isAwaitExpression(nodo.parent) ? nodo.parent.parent : nodo.parent;
				const partes = ts.isVariableDeclaration(quien) && ts.isObjectBindingPattern(quien.name) ? quien.name.elements : null;
				sumar(nodo.arguments[0].text, partes && partes.every((e) => !e.dotDotDotToken) ? partes.map((e) => (e.propertyName ?? e.name).text) : null);
			}
		}
		ts.forEachChild(nodo, visitar);
	};
	visitar(fuente);
	for (const s of fuente.statements) {
		if (!s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
		if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) exporta.add(d.name.getText());
		else if (s.name) exporta.add(s.name.text);
	}
	const leido = { importa, exporta };
	leidos.set(archivo, leido);
	return leido;
}

let duenios;
/** `export * from` en el índice del núcleo: de qué archivo sale cada nombre. Sin esto, todas las pruebas dependerían de todo. */
function duenioDe(nombre) {
	duenios ??= new Map(leer(INDICE).importa.flatMap(({ destino }) => [...leer(destino).exporta].map((n) => [n, destino])));
	return duenios.get(nombre);
}

/** El archivo y todo lo que usa, directa o indirectamente. */
function loQueUsa(archivo) {
	const usa = new Set();
	const pendientes = [archivo];
	while (pendientes.length) {
		const actual = pendientes.pop();
		if (usa.has(actual)) continue;
		usa.add(actual);
		for (const { destino, nombres } of leer(actual).importa) {
			const origenes = destino === INDICE && nombres?.map(duenioDe);
			// Si de alguno no se sabe de dónde sale, es todo.
			if (!origenes || origenes.includes(undefined)) pendientes.push(destino);
			else {
				usa.add(INDICE);
				pendientes.push(...origenes);
			}
		}
	}
	return usa;
}

// ---- Correr

/** Termina con { bien, salida, ms }. */
function correr(args, cwd) {
	const inicio = Date.now();
	return new Promise((listo) => {
		const proceso = spawn(process.execPath, args, { cwd, env: { ...process.env, FORCE_COLOR: '0' } });
		let salida = '';
		for (const canal of [proceso.stdout, proceso.stderr]) canal.setEncoding('utf8').on('data', (texto) => (salida += texto));
		proceso.on('close', (codigo) => listo({ bien: codigo === 0, salida, ms: Date.now() - inicio }));
	});
}
const segundos = (ms) => `${(ms / 1000).toFixed(1)} s`;

function leerMemoria() {
	try {
		return JSON.parse(fs.readFileSync(MEMORIA, 'utf8'));
	} catch {
		return {};
	}
}

async function principal() {
	const inicio = Date.now();
	const pedido = process.argv.slice(2);
	const todo = pedido.includes('--todo');
	/** Dice cuáles correrían, sin correrlas. */
	const soloLista = pedido.includes('--lista');
	const nombres = pedido.filter((p) => !p.startsWith('--'));

	const memoria = leerMemoria();
	const guardar = () => {
		fs.mkdirSync(path.dirname(MEMORIA), { recursive: true });
		fs.writeFileSync(MEMORIA, JSON.stringify(memoria, null, '\t'));
	};
	const nucleo = archivosDe('packages/core', /^packages\/core\/(src|test)\/.*\.ts$/);
	const bot = archivosDe('apps/bot', /^apps\/bot\/(src|test)\/.*\.ts$/);
	const web = archivosDe('apps/web', /\.(vue|ts|json)$/);
	/** Si cambia algo de esto, se corre todo. */
	const general = `${process.version} ${huellaDe([
		__filename,
		...['package.json', 'pnpm-lock.yaml', 'packages/core/tsconfig.json', 'packages/core/tsconfig.test.json', 'apps/bot/tsconfig.json', 'apps/bot/tsconfig.test.json'].map((f) => path.normalize(en(f))),
	])}`;

	// Una sola compilación revisa los tipos del núcleo y deja listas sus pruebas. También la usan el bot y la web.
	const delNucleo = huella([general, huellaDe(nucleo)]);
	if (todo || memoria.compilado !== delNucleo || !fs.existsSync(COMPILADO)) {
		const { bien, salida, ms } = await correr([TSC, '-p', 'tsconfig.test.json', '--incremental', '--tsBuildInfoFile', path.join(COMPILADO, '.tsbuildinfo')], NUCLEO);
		if (!bien) {
			console.log(`❌ El núcleo no compila\n${salida}`);
			process.exit(1);
		}
		console.log(`✅ compilar el núcleo (${segundos(ms)})`);
		memoria.compilado = delNucleo;
		guardar();
	}
	/** Al bot y a la web les importa cómo se usa el núcleo, no cómo está hecho por dentro. */
	const tiposDelNucleo = huellaDe(nucleo.filter((f) => f.includes(`${path.sep}src${path.sep}`)).map((f) => path.join(COMPILADO, path.relative(NUCLEO, f).replace(/\.ts$/, '.d.ts'))));

	const esPrueba = (f) => f.endsWith('.test.ts');
	const nombreDe = (f) => path.basename(f, '.test.ts');
	const tareas = [
		{ nombre: 'web: tipos', huella: [huellaDe(web), tiposDelNucleo], args: [path.join(WEB, 'node_modules/nuxt/bin/nuxt.mjs'), 'typecheck'], cwd: WEB },
		{ nombre: 'bot: tipos', huella: [huellaDe(bot), tiposDelNucleo], args: [TSC, '-p', 'tsconfig.test.json'], cwd: BOT },
		...bot.filter(esPrueba).map((f) => ({
			nombre: `bot: ${nombreDe(f)}`,
			huella: [huellaDe(loQueUsa(f))],
			args: ['-r', 'ts-node/register/transpile-only', '--test-reporter=spec', f],
			cwd: BOT,
		})),
		...nucleo.filter(esPrueba).map((f) => ({
			nombre: `reglas: ${nombreDe(f)}`,
			huella: [huellaDe(loQueUsa(f))],
			args: ['--test-reporter=spec', path.join(COMPILADO, 'test', `${nombreDe(f)}.test.js`)],
			cwd: NUCLEO,
		})),
	].map((t) => ({ ...t, huella: huella([general, ...t.huella]) }));

	const faltan = tareas.filter((t) => (nombres.length ? nombres.some((n) => t.nombre.includes(n)) : todo || memoria[t.nombre] !== t.huella));
	if (nombres.length && !faltan.length) {
		console.log(`❌ No hay ninguna prueba con ese nombre. Las que hay:\n${tareas.map((t) => t.nombre).join('\n')}`);
		process.exit(1);
	}
	if (soloLista) return console.log(faltan.map((t) => t.nombre).join('\n') || 'Ninguna');
	if (!faltan.length) return console.log(`✅ Nada que repetir: las ${tareas.length} ya pasaron con este código.`);

	fs.cpSync(path.join(COMPILADO, 'src'), path.join(NUCLEO, 'dist'), { recursive: true });
	const cola = [...faltan];
	const fallaron = [];
	let pruebas = 0;
	const trabajar = async () => {
		for (let t = cola.shift(); t; t = cola.shift()) {
			const { bien, salida, ms } = await correr(t.args, t.cwd);
			pruebas += Number(/^ℹ tests (\d+)/m.exec(salida)?.[1] ?? 0);
			console.log(`${bien ? '✅' : '❌'} ${t.nombre} (${segundos(ms)})`);
			if (bien) memoria[t.nombre] = t.huella;
			else {
				delete memoria[t.nombre];
				fallaron.push({ nombre: t.nombre, salida });
			}
		}
	};
	// La mitad de los procesadores: que se pueda seguir usando la PC.
	await Promise.all(Array.from({ length: Math.max(2, Math.floor(os.cpus().length / 2)) }, trabajar));
	guardar();

	for (const { nombre, salida } of fallaron) console.log(`\n──── ${nombre}\n${salida.trim()}`);
	const resto = tareas.length - faltan.length;
	console.log(
		`\n${fallaron.length ? `❌ Fallaron ${fallaron.length} de ${faltan.length}` : `✅ Pasaron las ${faltan.length}`}, con ${pruebas} pruebas, en ${segundos(Date.now() - inicio)}.` +
			(resto ? ` Otras ${resto} no hacían falta.` : '')
	);
	process.exit(fallaron.length ? 1 : 0);
}

principal();
