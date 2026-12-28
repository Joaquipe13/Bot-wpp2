import {TopAntipala, TopDiario, Topero} from "../classes";
import { exigirParticipantes } from "@top/core";
import { parseTop } from "../utils";
import DatabaseManager from "../db/database";



export async function topDiarioCommand(body:string, topAntipala:TopAntipala): Promise<void> {

    try {
		const { nombres, date_top } = parseTop(body);
		const toperos: Array<Topero> = await topAntipala.validarUsuariosExistentes(nombres);
		const topDiario = new TopDiario(date_top, toperos);
		exigirParticipantes(
			DatabaseManager.getInstance().getDB(),
			toperos.map((t) => ({ id: t.id, nombre: t.name })),
			topDiario.date_top
		);
        await topDiario.save();
    } catch (error:any) {
        throw new Error(error.message);
    }    
    
};