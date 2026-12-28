import { puntosPala } from "@top/core";
import DatabaseManager from "../db/database";
import { Topero } from "./topero";

export class Final {
	date_top: Date;
	materia: string;
	nota: number;
	topero: Topero;
	points: number;

	constructor(date_top: Date, topero: Topero, materia: string, nota: number) {
		this.date_top = date_top;
		this.topero = topero;
		this.materia = materia;
		this.nota = nota;
		this.points = this.calculatePoints();
	}

	calculatePoints(): number {
		return puntosPala(this.nota);
	}

	async save(): Promise<void> {
		const db = DatabaseManager.getInstance().getDB();
		try {
			db.prepare(
				"INSERT INTO finales (date_top, nota, materia, points, topero_id) VALUES (?, ?, ?, ?, ?)"
			).run(
				this.date_top.toISOString().slice(0, 10),
				this.nota,
				this.materia.trim(),
				this.points,
				this.topero.id
			);
		} catch (error) {
			console.error("❌ Error al guardar el final:", error);
			throw new Error("No se pudo guardar el final.");
		}
	}
}
