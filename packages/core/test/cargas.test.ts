import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, asignarTopero, borrarFinal, borrarTop, buscarFinal, buscarUsuario, crearEvento, crearTopero, crearUsuario, editarFinal, finalesDelAnio, guardarFinal, guardarTop,
	guardarPermisos, capturaDelFinal, listarMaterias, resultadoDeFinales, tablasAntipala, ultimosTops,
} from '../src';

const HOY = '2027-03-24';

// 2027-03-15 es lunes.
function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: 'a', rol: 'admin', estado: 'activo' });
	crearEvento(db, admin, { tipo: 'cuatrimestre', desde: '2027-03-15', hasta: '2027-07-02', descripcion: '' });
	crearEvento(db, admin, { tipo: 'paro', desde: '2027-03-16', hasta: '2027-03-16', descripcion: '' });
	const ids = ['Ana', 'Beto', 'Caro', 'Dani', 'Eva'].map((n) => crearTopero(db, n).id);
	const top = (fecha: string, toperoIds: number[], corregir = false) => guardarTop(db, admin, { fecha, toperoIds, corregir }, HOY);
	return { db, admin, ids, top, puntos: () => tablasAntipala(db, 2027, HOY).Apertura.map((f) => `${f.nombre} ${f.puntos}`) };
}

test('top del día: se carga una vez, se corrige y se borra', () => {
	const { db, admin, ids, top, puntos } = preparar();
	const [ana, beto, caro, dani, eva] = ids as [number, number, number, number, number];
	top('2027-03-15', [ana, beto, caro]);
	assert.deepEqual(puntos(), ['Ana 3', 'Beto 2', 'Caro 1']);
	assert.throws(() => top('2027-03-15', [beto, ana, caro]), /ya está cargado/);
	top('2027-03-15', [beto, ana, caro, dani, eva], true);
	assert.deepEqual(puntos(), ['Beto 5', 'Ana 4', 'Caro 3', 'Dani 2', 'Eva 1']);
	assert.deepEqual(ultimosTops(db, 10).map((t) => t.puestos.map((p) => p.nombre).join()), ['Beto,Ana,Caro,Dani,Eva']);
	borrarTop(db, admin, '2027-03-15');
	assert.deepEqual(puntos(), []);
	assert.throws(() => borrarTop(db, admin, '2027-03-15'), /no tiene un top/);
	assert.deepEqual(db.prepare("SELECT accion FROM auditoria WHERE accion LIKE 'top.%' ORDER BY id").pluck().all(), ['top.cargar', 'top.corregir', 'top.borrar']);
});

test('top del día: no se puede en cualquier fecha, de cualquier tamaño ni con repetidos', () => {
	const { db, ids, top } = preparar();
	const tres = ids.slice(0, 3);
	assert.throws(() => top('2027-03-25', tres), /todavía no llegó/);
	assert.throws(() => top('2027-03-20', tres), /fin de semana/);
	assert.throws(() => top('2027-03-16', tres), /hay paro/);
	assert.throws(() => top('2027-03-12', tres), /no está dentro de un cuatrimestre/);
	assert.throws(() => top('2027-03-15', ids.slice(0, 2)), /pusiste 2/);
	assert.throws(() => top('2027-03-15', [ids[0]!, ids[1]!, ids[0]!]), /Ana está más de una vez/);
	assert.throws(() => top('2027-03-15', [ids[0]!, ids[1]!, 999]), /no existe/);
	assert.equal(db.prepare('SELECT COUNT(*) FROM top_diarios').pluck().get(), 0);
});

test('un día sin top con nota la conserva al cargarlo y al borrarlo', () => {
	const { db, admin, ids, top } = preparar();
	db.prepare("INSERT INTO top_diarios (date_top, nota) VALUES ('2027-03-17', 'Se cortó la luz')").run();
	top('2027-03-17', ids.slice(0, 3));
	borrarTop(db, admin, '2027-03-17');
	assert.equal(db.prepare("SELECT nota FROM top_diarios WHERE date_top = '2027-03-17'").pluck().get(), 'Se cortó la luz');
});

test('finales: se cargan, no se repiten y se borran', () => {
	const { db, admin, ids } = preparar();
	const materiaId = listarMaterias(db)[0]!.id;
	const datos = { toperoId: ids[0]!, materiaId, nota: 8, fecha: '2027-03-18' };
	guardarFinal(db, admin, datos, HOY);
	const [final] = finalesDelAnio(db, 2027, HOY);
	assert.deepEqual([final!.nombre, final!.nota, final!.puntos], ['Ana', 8, 4]);
	assert.throws(() => guardarFinal(db, admin, datos, HOY), /ya está cargado/);
	for (const mal of [{ nota: 11 }, { nota: 0 }, { nota: 7.5 }, { fecha: '2027-04-01' }, { fecha: '31/02' }, { materiaId: 9999 }, { toperoId: 999 }]) {
		assert.throws(() => guardarFinal(db, admin, { ...datos, ...mal }, HOY));
	}
	borrarFinal(db, admin, final!.id);
	assert.equal(finalesDelAnio(db, 2027, HOY).length, 0);
});

test('finales: se corrigen, y los del Excel se pueden completar de a poco', () => {
	const { db, admin, ids } = preparar();
	const [m1, m2] = listarMaterias(db).map((m) => m.id) as [number, number];
	guardarFinal(db, admin, { toperoId: ids[0]!, materiaId: m1, nota: 4, fecha: '2027-03-18' }, HOY);
	guardarFinal(db, admin, { toperoId: ids[0]!, materiaId: m2, nota: 8, fecha: '2027-03-18' }, HOY);
	const [uno, dos] = finalesDelAnio(db, 2027, HOY);
	const editar = (id: number, cambios: object) => editarFinal(db, admin, id, { materiaId: m1, nota: 4, fecha: '2027-03-18', ...cambios }, HOY);

	editar(uno!.id, {}); // sin cambios no choca consigo mismo
	editar(uno!.id, { nota: 10, fecha: '2027-03-19' });
	const { nota, puntos, fecha } = buscarFinal(db, uno!.id);
	assert.deepEqual([nota, puntos, fecha], [10, 5, '2027-03-19']);
	assert.throws(() => editar(dos!.id, { fecha: '2027-03-19' }), /ya está cargado/);
	for (const mal of [{ nota: null }, { nota: 11 }, { materiaId: null }, { materiaId: 9999 }, { fecha: null }, { fecha: '2027-04-01' }]) {
		assert.throws(() => editar(uno!.id, mal), JSON.stringify(mal));
	}
	assert.throws(() => editar(999, {}), /ya no existe/);

	const viejo = Number(db.prepare("INSERT INTO finales (topero_id, date_top, points, fecha_estimada) VALUES (?, '2027-03-15', 3, 1)").run(ids[1]).lastInsertRowid);
	editar(viejo, { nota: null, fecha: null });
	assert.deepEqual([buscarFinal(db, viejo).puntos, buscarFinal(db, viejo).fechaEstimada, buscarFinal(db, viejo).materiaId], [3, true, m1]);
	editar(viejo, { nota: 2, fecha: '2027-03-17' });
	assert.deepEqual([buscarFinal(db, viejo).puntos, buscarFinal(db, viejo).fechaEstimada], [1, false]);
	assert.deepEqual(resultadoDeFinales(finalesDelAnio(db, 2027, HOY)), { aprobados: 2, desaprobados: 1 });
	assert.deepEqual(db.prepare("SELECT COUNT(*) FROM auditoria WHERE accion = 'finales.editar'").pluck().get(), 4);
});

test('un final propio necesita la captura del Sysacad, salvo con permiso', () => {
	const { db, admin, ids } = preparar();
	const [ana, beto] = ids as [number, number];
	const [m1, m2, m3] = listarMaterias(db).map((m) => m.id) as [number, number, number];
	const png = (relleno: string) => Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from(relleno)]);
	const { id } = crearUsuario(db, { nombre: 'ana', jid: 'b', rol: 'miembro', estado: 'activo' });
	asignarTopero(db, id, ana);
	const yo = () => buscarUsuario(db, { id })!;
	const cargar = (toperoId: number, materiaId: number, captura?: Buffer) =>
		guardarFinal(db, yo(), { toperoId, materiaId, nota: 8, fecha: '2027-03-18', captura }, HOY);
	const capturas = () => db.prepare('SELECT COUNT(*) FROM final_capturas').pluck().get();

	assert.throws(() => cargar(ana, m1), /Falta la captura del Sysacad/);
	assert.throws(() => cargar(ana, m1, Buffer.from('<svg onload=alert(1)>')), /no es una imagen/);
	assert.throws(() => cargar(ana, m1, png('x'.repeat(5 * 1024 * 1024))), /muy pesado/);
	assert.deepEqual([finalesDelAnio(db, 2027, HOY).length, capturas()], [0, 0]); // no quedó nada a medias
	cargar(ana, m1, png('uno'));
	cargar(beto, m1); // el de otro no la pide
	const [mio, ajeno] = finalesDelAnio(db, 2027, HOY);
	assert.deepEqual([mio!.tieneCaptura, ajeno!.tieneCaptura], [true, false]);
	const imagen = () => db.prepare('SELECT contenido FROM adjuntos WHERE id = ?').pluck().get(capturaDelFinal(db, mio!.id));
	assert.deepEqual(imagen(), png('uno'));
	assert.equal(db.prepare('SELECT nombre FROM adjuntos').pluck().get(), `2027-03-18 ${mio!.nombre} - ${mio!.materia}`);
	assert.throws(() => capturaDelFinal(db, ajeno!.id), /no tiene captura/);

	// Al corregirlo queda la que tenía, salvo que se mande otra. Uno viejo sin captura la pide.
	const editar = (final: number, captura?: Buffer) => editarFinal(db, yo(), final, { materiaId: m1, nota: 9, fecha: '2027-03-18', captura }, HOY);
	editar(mio!.id);
	assert.deepEqual(imagen(), png('uno'));
	editar(mio!.id, png('dos'));
	assert.deepEqual([imagen(), capturas()], [png('dos'), 1]);
	guardarFinal(db, admin, { toperoId: ana, materiaId: m2, nota: 4, fecha: '2027-03-17' }, HOY);
	const viejo = finalesDelAnio(db, 2027, HOY).find((f) => f.materiaId === m2)!;
	const corregir = () => editarFinal(db, yo(), viejo.id, { materiaId: m2, nota: 5, fecha: '2027-03-17' }, HOY);
	assert.throws(corregir, /Falta la captura/);

	const owner = crearUsuario(db, { nombre: 'owner', jid: 'o', rol: 'owner', estado: 'activo' });
	guardarPermisos(db, owner, yo().roles[0]!.id, ['web:top.ver', 'web:misfinales.ver', 'web:misfinales.crear', 'web:misfinales.sincaptura']);
	corregir();
	cargar(ana, m3);
	borrarFinal(db, yo(), mio!.id);
	assert.equal(capturas(), 0); // se va con el final
});
