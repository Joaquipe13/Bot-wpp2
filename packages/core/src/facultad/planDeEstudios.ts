import type { Db } from '../base/db';
import { normalizar } from '../base/texto';

export const TIPOS_MATERIA = ['obligatoria', 'electiva', 'analista'] as const;
export type TipoMateria = (typeof TIPOS_MATERIA)[number];

/** Año, nombre y tipo (sin aclarar: obligatoria). Lo carga la migración 11; después vale la tabla. */
const PLAN: Array<[number, string, TipoMateria?]> = [
	[1, 'Algoritmos y Estructuras de Datos'],
	[1, 'Análisis Matemático I'],
	[1, 'Arquitectura de Computadoras'],
	[1, 'Compl. de equiv. de Análisis Matemático I'],
	[1, 'Física I'],
	[1, 'Inglés I'],
	[1, 'Lógica y Estructuras Discretas'],
	[1, 'Sistemas y Procesos de Negocio'],
	[1, 'Álgebra y Geometría Analítica'],
	[2, 'Análisis de Sistemas de Información'],
	[2, 'Análisis Matemático II'],
	[2, 'Análisis y Diseño de Datos e Información'],
	[2, 'Entornos Gráficos', 'electiva'],
	[2, 'Formación de Emprendedores', 'electiva'],
	[2, 'Física II'],
	[2, 'Ingeniería y Sociedad'],
	[2, 'Inglés II'],
	[2, 'Paradigmas de Programación'],
	[2, 'Programación Competitiva', 'electiva'],
	[2, 'Sintaxis y Semántica de los Lenguajes'],
	[2, 'Sistemas de Información Geográfica', 'electiva'],
	[2, 'Sistemas Operativos'],
	[3, 'Algoritmos Genéticos', 'electiva'],
	[3, 'Análisis Numérico'],
	[3, 'Bases de Datos'],
	[3, 'Comunicación de Datos'],
	[3, 'Desarrollo de Software'],
	[3, 'Diseño de Sistemas de Información'],
	[3, 'Economía'],
	[3, 'Gestión Ingenieril', 'electiva'],
	[3, 'Informática Jurídica', 'electiva'],
	[3, 'Introducción a la Práctica Profesional', 'electiva'],
	[3, 'Lenguaje de Programación Java', 'electiva'],
	[3, 'Probabilidad y Estadística'],
	[3, 'Seminario Integrador', 'analista'],
	[3, 'Tecnologías de Desarrollo de Software IDE', 'electiva'],
	[4, 'Administración de Sistemas de Información'],
	[4, 'Infraestructura Tecnológica', 'electiva'],
	[4, 'Ingeniería y Calidad de Software'],
	[4, 'Investigación Operativa'],
	[4, 'Legislación'],
	[4, 'Metodología de la Investigación', 'electiva'],
	[4, 'Metodologías Ágiles en el Desarrollo de Software', 'electiva'],
	[4, 'Redes de Datos'],
	[4, 'Simulación'],
	[4, 'Soporte a la Gestión de Datos con Programación Visual', 'electiva'],
	[4, 'Tecnologías para la Automatización'],
	[5, 'Ciencia de Datos'],
	[5, 'Dirección de Recursos Humanos', 'electiva'],
	[5, 'Fabricación Aditiva', 'electiva'],
	[5, 'Gestión Gerencial'],
	[5, 'Informática en la Administración Pública', 'electiva'],
	[5, 'Inteligencia Artificial'],
	[5, 'Proyecto Final'],
	[5, 'Seguridad en los Sistemas de Información'],
	[5, 'Sistemas de Gestión'],
	[5, 'Sistemas de Información Integrados para la Industria', 'electiva'],
];

/** Cómo se habían escrito antes de que hubiera una lista. */
const NOMBRES_VIEJOS: Record<string, string> = {
	AIDD: 'Análisis y Diseño de Datos e Información',
	'Dirección de RRHH': 'Dirección de Recursos Humanos',
	'Gest Ing': 'Gestión Ingenieril',
	'Información Geográfica': 'Sistemas de Información Geográfica',
	Java: 'Lenguaje de Programación Java',
	'Metodologías Ágiles': 'Metodologías Ágiles en el Desarrollo de Software',
	SII: 'Sistemas de Información Integrados para la Industria',
	'Soporte a la Gestión': 'Soporte a la Gestión de Datos con Programación Visual',
	Álgebra: 'Álgebra y Geometría Analítica',
	AM2: 'Análisis Matemático II',
	AyED: 'Algoritmos y Estructuras de Datos',
	BDD: 'Bases de Datos',
	Com: 'Comunicación de Datos',
	Comunicaciones: 'Comunicación de Datos',
	Discreta: 'Lógica y Estructuras Discretas',
	DSI: 'Diseño de Sistemas de Información',
	'Ingles 2': 'Inglés II',
	Paradigmas: 'Paradigmas de Programación',
	Seminario: 'Seminario Integrador',
	SO: 'Sistemas Operativos',
	SyO: 'Sistemas y Procesos de Negocio',
	TPA: 'Tecnologías para la Automatización',
	TPLA: 'Tecnologías para la Automatización',
};

/**
 * Deja en `materias` el plan completo, junta las que estaban repetidas con otro nombre y pasa los
 * finales a apuntar a la tabla. Lo que no reconoce queda como estaba, sin año.
 */
export function cargarPlan(db: Db): void {
	const oficial = new Map([
		...PLAN.map(([, nombre]) => [normalizar(nombre), nombre] as const),
		...Object.entries(NOMBRES_VIEJOS).map(([viejo, nombre]) => [normalizar(viejo), nombre] as const),
	]);
	const nombreDe = (escrito: string) => oficial.get(normalizar(escrito)) ?? escrito.trim();
	const anteriores = db.prepare('SELECT id, nombre FROM materias ORDER BY id').all() as Array<{ id: number; nombre: string }>;
	const crear = db.prepare('INSERT INTO materias (nombre) VALUES (?)');
	const ids = new Map<string, number>();
	for (const { id, nombre } of anteriores) {
		const clave = normalizar(nombreDe(nombre));
		const queda = ids.get(clave);
		if (queda === undefined) {
			ids.set(clave, id);
			continue;
		}
		db.prepare('UPDATE clases SET materia_id = ? WHERE materia_id = ?').run(queda, id);
		db.prepare('UPDATE OR REPLACE materias_dejadas SET materia_id = ? WHERE materia_id = ?').run(queda, id);
		db.prepare('DELETE FROM materias WHERE id = ?').run(id);
	}
	const idDe = (nombre: string) => {
		const clave = normalizar(nombre);
		if (!ids.has(clave)) ids.set(clave, Number(crear.run(nombre).lastInsertRowid));
		return ids.get(clave)!;
	};
	for (const [anio, nombre, tipo = 'obligatoria'] of PLAN) {
		db.prepare('UPDATE materias SET nombre = ?, anio = ?, tipo = ? WHERE id = ?').run(nombre, anio, tipo, idDe(nombre));
	}
	const rendidas = db.prepare("SELECT DISTINCT materia FROM finales WHERE TRIM(COALESCE(materia, '')) <> ''").pluck().all() as string[];
	for (const m of rendidas) db.prepare('UPDATE finales SET materia_id = ? WHERE materia = ?').run(idDe(nombreDe(m)), m);
}
