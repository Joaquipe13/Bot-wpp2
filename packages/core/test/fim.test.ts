import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, abrirPuntuacion, borrarFim, calcularFim, crearFim, crearRol, crearUsuario, editarFim, fimEnCurso, fimPorRevelar, guardarPermisos, historicoDeFim, modificarUsuario,
	pendientesDeEventos, ponerEnFim, puntuar, revelarFim, terminarFim, verFim, volverAArmar, type DatosFim, type GrupoCriterios, type Usuario,
} from '../src';

const HOY = '2027-11-20';
const criterio = (nombre: string, peso: number, minimo = 1, maximo = 10) => ({ nombre, peso, minimo, maximo });
const DATOS: DatosFim = {
	nombre: 'FIM 2027', fecha: HOY, recorteDesde: 4,
	grupos: [
		{ nombre: 'Físico', peso: 60, criterios: [criterio('Simetría', 50), criterio('Volumen', 50, 1, 5)] },
		{ nombre: 'Coreo', peso: 40, criterios: [criterio('Poses', 100, 0, 100)] },
	],
};

function preparar(jurados = 3) {
	const db = abrirBase(':memory:');
	const crear = (nombre: string, rol: any = 'miembro') => crearUsuario(db, { nombre, jid: `${nombre}@x`, rol, estado: 'activo' });
	const owner = crear('Olga', 'owner');
	const rol = crearRol(db, owner, { nombre: 'Jurado' });
	guardarPermisos(db, owner, rol.id, ['web:fim.ver', 'web:fim.puntuar']);
	const jueces = Array.from({ length: jurados }, (_, i) => modificarUsuario(db, owner, crear(`Juez ${i + 1}`).id, { roles: [rol.id] }));
	const gente = ['Ana', 'Beto', 'Caro', 'Dani', 'Eva', 'Fede'].map((n) => crear(n));
	const id = crearFim(db, owner, { nombre: ' FIM  2027 ', fecha: HOY });
	const ver = (quien = owner) => verFim(db, quien, { organiza: quien === owner, anota: quien === owner })!;
	const criterios = () => ver().grupos.flatMap((g) => g.criterios);
	/** Las tres notas, en orden. */
	const nota = (juez: Usuario, quien: Usuario, ...notas: number[]) => puntuar(db, juez, id, quien.id, Object.fromEntries(criterios().map((c, i) => [c.id, notas[i]!])));
	const abrir = (cuantos = 2) => {
		editarFim(db, owner, id, DATOS);
		for (const g of gente.slice(0, cuantos)) ponerEnFim(db, owner, id, g.id, 'compite', true);
		abrirPuntuacion(db, owner, id);
	};
	return { db, owner, jueces, gente, id, ver, nota, abrir };
}

test('se arma: pesos que suman 100, jurado por permiso y nadie en los dos lados', () => {
	const { db, owner, jueces, gente, id, ver } = preparar();
	const [ana] = gente as [Usuario];
	assert.deepEqual(ver().jurado!.map((j) => [j.nombre, j.esta]), [['Juez 1', true], ['Juez 2', true], ['Juez 3', true], ['Olga', false]]);
	assert.throws(() => crearFim(db, owner, { nombre: 'Otro', fecha: HOY }), /en curso/);
	const mal = (grupos: DatosFim['grupos'], error: RegExp) => assert.throws(() => editarFim(db, owner, id, { ...DATOS, grupos }), error);
	mal([{ nombre: 'Físico', peso: 100, criterios: [criterio('X', 100, 5, 5)] }], /menor/);
	mal([{ nombre: 'Físico', peso: 0, criterios: [] }], /1 a 100/);
	mal([{ nombre: '', peso: 100, criterios: [] }], /entre 1 y 80/);
	assert.throws(() => editarFim(db, owner, id, { ...DATOS, recorteDesde: 2 }), /al menos 3/);

	assert.equal(ver().falta, 'Faltan los criterios.');
	editarFim(db, owner, id, { ...DATOS, grupos: [{ ...DATOS.grupos[0]!, peso: 50 }, DATOS.grupos[1]!] }); // se puede guardar a medias
	assert.match(ver().falta!, /grupos suman 90/);
	editarFim(db, owner, id, { ...DATOS, grupos: [DATOS.grupos[0]!, { ...DATOS.grupos[1]!, criterios: [criterio('Poses', 80)] }] });
	assert.match(ver().falta!, /Coreo suman 80/);
	editarFim(db, owner, id, DATOS);
	assert.match(ver().falta!, /al menos dos/);
	assert.throws(() => ponerEnFim(db, owner, id, jueces[0]!.id, 'compite', true), /es jurado: no puede competir/);
	ponerEnFim(db, owner, id, ana.id, 'compite', true);
	assert.throws(() => ponerEnFim(db, owner, id, ana.id, 'jurado', true), /no tiene permiso/);
	assert.throws(() => abrirPuntuacion(db, owner, id), /al menos dos/);
	assert.throws(() => revelarFim(db, id, 1), /Todavía no se abrió/);
});

test('puntúan los jurados, cada uno ve lo suyo y se revela cuando están todos', () => {
	const { db, owner, jueces, gente, id, ver, nota, abrir } = preparar(2);
	const [j1, j2] = jueces as [Usuario, Usuario];
	const [ana, beto] = gente as [Usuario, Usuario];
	abrir();
	assert.throws(() => editarFim(db, owner, id, DATOS), /ya está abierta/);
	assert.throws(() => nota(owner, ana, 5, 3, 50), /No sos jurado/);
	assert.throws(() => nota(j1, gente[3]!, 5, 3, 50), /no compite/);
	assert.throws(() => nota(j1, ana, 5, 6, 50), /Volumen: va un número entero del 1 al 5/);
	assert.throws(() => nota(j1, ana, 5.5, 3, 50), /entero/);
	assert.throws(() => nota(j1, ana, 5, 3), /Poses/);
	assert.deepEqual(ver(j1).misNotas, {}); // lo que falló no quedó a medias
	assert.match(pendientesDeEventos(db, j1, HOY)[0]!.texto, /te faltan puntuar 2 personas/);
	nota(j1, ana, 10, 5, 100);
	nota(j1, beto, 5, 5, 50);
	nota(j2, ana, 8, 4, 50);
	assert.deepEqual([ver().terminaron, ver().jurado!.map((j) => j.faltan)], [1, [0, 1, 0]]);
	const vista = ver(j2);
	assert.deepEqual([vista.jurado, vista.gente, Object.keys(vista.misNotas!)], [null, null, [String(ana.id)]]);
	assert.equal(ver(ana).misNotas, null);
	assert.throws(() => revelarFim(db, id, 1), /faltan puntajes/);
	assert.throws(() => terminarFim(db, owner, id, null), /faltan puntajes/);
	assert.equal(fimPorRevelar(db), null);
	nota(j2, beto, 5, 5, 60);
	assert.equal(fimPorRevelar(db)!.id, id);
	assert.deepEqual(pendientesDeEventos(db, owner, HOY).map((p) => p.boton), ['Revelar ganador']);

	// Ana: 100 + (24 + 24 + 20). Beto: (15 + 30 + 20) + (15 + 30 + 24).
	assert.deepEqual(revelarFim(db, id, 0).puestos, []);
	assert.deepEqual(revelarFim(db, id, 1).puestos, [{ puesto: 2, personas: ['Beto'], total: 134 }]);
	assert.deepEqual(revelarFim(db, id, 2).puestos[1], { puesto: 1, personas: ['Ana'], total: 168 });
	assert.equal(historicoDeFim(db), null);
	const final = terminarFim(db, owner, id, null);
	assert.deepEqual([final.maximo, final.recorta, final.empate], [200, false, null]);
	assert.deepEqual(Object.values(final.filas[0]!.grupos), [108, 60]);
	assert.ok(!JSON.stringify(final).includes('Juez')); // el jurado es anónimo
	assert.equal(fimEnCurso(db), null);
	assert.deepEqual(historicoDeFim(db)!.resultado, final);
	assert.throws(() => nota(j1, ana, 1, 1, 1));

	// El que sigue arranca con los mismos criterios.
	crearFim(db, owner, { nombre: 'FIM 2028', fecha: '2028-11-20' });
	assert.deepEqual(ver().grupos.map((g) => [g.nombre, g.peso, g.criterios.length]), [['Físico', 60, 2], ['Coreo', 40, 1]]);
	borrarFim(db, owner, ver().id);
	assert.equal(historicoDeFim(db)!.concursos.length, 1);
});

test('sacar gente se lleva sus notas, y volver a armar las borra todas', () => {
	const { db, owner, jueces, gente, id, ver, nota, abrir } = preparar(2);
	abrir(3);
	for (const j of jueces) for (const g of gente.slice(0, 3)) nota(j, g, 5, 3, 50);
	const cuantas = () => db.prepare('SELECT COUNT(*) FROM fim_puntajes').pluck().get();
	assert.equal(cuantas(), 18);
	ponerEnFim(db, owner, id, gente[2]!.id, 'jurado', false); // no es jurado: no hace nada
	assert.equal(cuantas(), 18);
	ponerEnFim(db, owner, id, gente[2]!.id, 'compite', false);
	assert.equal(cuantas(), 12);
	ponerEnFim(db, owner, id, jueces[1]!.id, 'jurado', false);
	assert.deepEqual([cuantas(), ver().jurados, fimPorRevelar(db)?.id], [6, 1, id]);
	ponerEnFim(db, owner, id, jueces[0]!.id, 'jurado', false);
	assert.equal(fimPorRevelar(db), null); // sin jurado no hay nada para revelar
	ponerEnFim(db, owner, id, owner.id, 'jurado', true); // el owner también puede
	assert.equal(fimPorRevelar(db), null);
	volverAArmar(db, owner, id);
	assert.deepEqual([cuantas(), ver().estado], [0, 'armado']);
});

test('con más de tres jurados se sacan la nota más alta y la más baja de cada criterio', () => {
	const { nota, abrir, jueces, gente, id, db, ver } = preparar(5);
	abrir();
	const [ana, beto] = gente as [Usuario, Usuario];
	assert.equal(ver().recorta, true);
	// A Ana un jurado la infla y otro la hunde: no cambia nada.
	[[10, 5, 100], [6, 3, 60], [6, 3, 60], [6, 3, 60], [1, 1, 0]].forEach((n, i) => nota(jueces[i]!, ana, ...n));
	[7, 7, 7, 7, 7].forEach((n, i) => nota(jueces[i]!, beto, n, 3, 60));
	const { filas, maximo } = terminarFim(db, ver().estado && gente[0]!, id, null);
	assert.equal(maximo, 300);
	assert.deepEqual(filas.map((f) => [f.nombre, f.puesto, f.total]), [['Beto', 1, 189], ['Ana', 2, 180]]);
});

const GRUPO: GrupoCriterios[] = [{ id: 1, nombre: 'g', peso: 100, criterios: [{ id: 1, nombre: 'c', peso: 100, minimo: 0, maximo: 100 }] }];
const calcular = (notas: Record<string, number[]>, opciones: { recorta: boolean; desempata: boolean }) => {
	const nombres = Object.keys(notas);
	const r = calcularFim(GRUPO, nombres.map((nombre, id) => ({ id, nombre })), nombres.flatMap((n, competidorId) => notas[n]!.map((puntaje, juradoId) => ({ criterioId: 1, competidorId, juradoId, puntaje }))), opciones);
	return { empate: r.empate, puestos: r.filas.map((f) => `${f.puesto} ${f.nombre}`).join(', ') };
};

test('empate en el primero: se devuelven las notas sacadas, y si sigue es doble criterio', () => {
	const resoluble = { Ana: [10, 50, 50, 90], Beto: [0, 50, 50, 60], Caro: [1, 1, 1, 1] };
	assert.deepEqual(calcular(resoluble, { recorta: true, desempata: false }), { empate: 'se-puede-resolver', puestos: '1 Ana, 1 Beto, 3 Caro' });
	assert.deepEqual(calcular(resoluble, { recorta: true, desempata: true }), { empate: 'se-puede-resolver', puestos: '1 Ana, 2 Beto, 3 Caro' });
	assert.deepEqual(calcular({ Ana: [10, 50, 50, 90], Beto: [40, 50, 50, 60] }, { recorta: true, desempata: true }), { empate: 'doble-criterio', puestos: '1 Ana, 1 Beto' });
	assert.deepEqual(calcular({ Ana: [50, 50], Beto: [40, 60] }, { recorta: false, desempata: true }), { empate: 'sin-recorte', puestos: '1 Ana, 1 Beto' });
	// De tres empatados siguen iguales dos: desempatar deja afuera al tercero.
	assert.equal(calcular({ Ana: [10, 50, 50, 60], Beto: [10, 50, 50, 60], Caro: [0, 50, 50, 60] }, { recorta: true, desempata: true }).puestos, '1 Ana, 1 Beto, 3 Caro');
	// Los demás puestos no se desempatan.
	assert.equal(calcular({ Ana: [90, 90, 90, 90], Beto: [0, 50, 50, 60], Caro: [40, 50, 50, 60] }, { recorta: true, desempata: true }).puestos, '1 Ana, 2 Beto, 2 Caro');
});

test('revelar con empate: se avisa al final y hay que elegir', () => {
	const { db, owner, jueces, gente, id, nota, abrir } = preparar(4);
	abrir(6);
	const notas: number[][] = [[90, 50, 50, 10], [60, 50, 50, 0], [40, 40, 40, 40], [30, 30, 30, 30], [20, 20, 20, 20], [10, 10, 10, 10]];
	gente.forEach((g, i) => jueces.forEach((j, k) => nota(j, g, 1, 1, notas[i]![k]!)));
	assert.equal(revelarFim(db, id, 0).pasos, 4); // 5.º, 4.º, 3.º y los dos primeros juntos
	const { puestos, empate } = revelarFim(db, id, 3);
	assert.deepEqual([puestos.map((p) => `${p.puesto} ${p.personas}`), empate], [['5 Eva', '4 Dani', '3 Caro'], null]);
	const ultimo = revelarFim(db, id, 4);
	assert.deepEqual([ultimo.puestos[3]!.personas, ultimo.empate], [['Ana', 'Beto'], 'se-puede-resolver']);
	assert.throws(() => terminarFim(db, owner, id, null), /elegí si se deja/);
	const { filas, desempata } = terminarFim(db, owner, id, true);
	assert.deepEqual([desempata, filas.slice(0, 3).map((f) => f.puesto)], [true, [1, 2, 3]]);
	assert.ok(filas[0]!.completo! > filas[1]!.completo! && filas[2]!.completo === null);
});
