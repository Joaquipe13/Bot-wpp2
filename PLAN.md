# Plan

Para empezar a usarla en marzo de 2027.

## 1. Horario semanal (hecho)

Lo carga cada persona para sí misma.

- Grilla de lunes a sábado con las horas cátedra de la facultad, de 07:15 a 00:10. Se cambian en la configuración.
- Dos pestañas: Mi horario, para cargarlo, y Horarios, para ver el de los demás.
- Al tocar una hora se elige hasta qué hora es, la materia y si es del primer cuatrimestre, del segundo o anual. Las horas salen de las de la facultad.
- Las materias son las del plan de estudios, con su año y si son electivas. Se buscan por nombre, sigla o año. Al elegir una se propone cómo se viene cursando.
- Cuando empieza el segundo cuatrimestre, el horario del primero queda como estaba. Si el calendario todavía no lo tiene, se toma el 15 de julio.
- Es anual, por ciclo lectivo: de marzo a febrero. En marzo se arranca sin horario y los de años anteriores quedan guardados para mirarlos.
- Se carga el del ciclo actual; cuando termina el segundo cuatrimestre, el del que viene.
- Quien no cargó su horario en un año no participa del top: no figura en las tablas de ese año ni se le puede cargar un top o un final. Mientras nadie lo haya cargado, no se controla.
- Dentro del año, al cambiar un horario el anterior queda guardado con sus fechas: los tops viejos no cambian.
- Dejar una materia la saca del horario desde esa fecha.

## 2. Calendario anual (hecho)

Lo carga el admin: inicio y fin de cada cuatrimestre, feriados, paros y mesas. Esos días no hay top. Admite rangos de fechas.

Se ve por mes, con los tops, los días especiales y las juntadas juntos. Tocando un día se carga o se corrige su top. También hay una vista de los tops por semana. El primer cuatrimestre del año es el Apertura y el segundo el Clausura; el ranking del bot y de la web usan esas fechas.

## Top, gráficos y campeones (hecho)

- Tablas Antipala y Pala por torneo y del año, gráficos de puntos y de puestos, y estadísticas con tortas: días con top, sin top, paros, mesas y feriados, y finales aprobados y desaprobados de todo el grupo.
- Cada uno carga, corrige y borra sus finales. Los de los demás, quien tenga ese permiso.
- Los propios se cargan con la captura del Sysacad, salvo para quien puede hacerlo sin ella. La ven su dueño y quien tenga permiso de ver las de todos.
- Un torneo termina cuando empieza el cuatrimestre siguiente: hasta ahí cuentan los finales. Los campeones se calculan solos.
- Los tops de 2024 a 2026 se importaron de los Excel. Sus datos están solo en la base.
- **Toperos:** la historia de cada uno (títulos, tops ganados, puesto en cada torneo, finales, juntadas, faltas y mensajes) y la comparación entre dos, con quién quedó arriba las veces que entraron juntos. Lo que alguien no puede ver en su pantalla, acá tampoco. Al principio la ve solo el owner.
- **`/resumen`** en el chat: el top, los finales, las juntadas y el chat de un mes, en un solo mensaje. Solo cuando alguien lo pide, para no sumar avisos. Al principio lo puede usar solo el owner.

## Roles y permisos (hecho)

El owner crea roles y elige qué puede hacer cada uno en cada pantalla de la web y con cada comando del chat. En la web, ver, crear, editar y borrar se eligen por separado. Una persona puede tener varios: le valen los permisos de todos, y en la jerarquía cuenta el más alto. Las encuestas van a sumar los suyos cuando se hagan.

## Juntadas (hecho)

- Con día, hora, lugar y uno o varios organizadores. Para todos o para algunos. Para organizar se elige entre los que pueden crear juntadas en la web, y para invitar, entre los que las pueden ver.
- Cada uno dice si va reaccionando a la invitación, por comando o en la web. Quien organiza la confirma o la suspende.
- La asistencia se registra en la puerta, con un QR o una frase que cambian cada tres minutos.
- El historial cuenta a cuántas fue cada uno, por año o en total. Solo valen las que tienen al menos una llegada registrada.
- Falta probarlo en un grupo real.

## Cuidado del número de WhatsApp (hecho)

El bot escribe dentro de límites y mide el riesgo de baneo. Las invitaciones van en un solo mensaje al grupo, nunca por privado. El porqué está en la [bitácora](BITACORA.md#riesgo-de-baneo).

## Inteligencia artificial (hecho)

- Al cargar un top por el chat, el bot manda la tabla y después el relato del día con la tendencia.
- Contesta lo que empieza con la barra y no es un comando, salvo una sola palabra corta. Si no es sobre el top, contesta con un chiste sobre lo que le preguntaron, sin buscar en internet.
- El owner carga las claves en **Administrar → API Keys**, separadas por proveedor: Groq, Gemini y Claude. Puede haber varias del mismo modelo.
- El bot usa la primera. Si llegó a su límite, falla o tarda más de 15 segundos, pasa a la que sigue, y la que falló queda para el final por 10 minutos. Sin claves, todo funciona como antes.

## 3. Asistencia (hecho)

- Cada uno entra con su usuario y ve sus clases del día, armadas con su horario y el calendario.
- Marca cada clase como asistida, faltada o suspendida. En las suspendidas puede adjuntar una prueba. Un admin puede corregir la de cualquiera, también fuera de plazo, y su dueño ya no la cambia.
- Se puede cargar hasta las 20:00 del día siguiente. Quien no cargó, faltó a todas.
- La pestaña Faltas muestra las de todos por persona, por materia y por día de la semana.
- Falta la etapa 5 para que el top se arme solo. Mientras tanto se sigue cargando a mano.

## Servidor (hecho)

- El bot hace una copia de la base por día y guarda las de la última semana. En **Administrar → Servidor** se ven la memoria, el disco y las copias, y se puede hacer una en el momento. Al principio la ve solo el owner.
- Todas están en el mismo servidor. Desde esa pantalla se puede prender que vaya también una por semana a Drive, sin las sesiones ni las API keys.

## Awards, FIM y Pokémon (hecho)

Están en la pestaña **Awards**, cada una con sus permisos, que al principio tiene solo el owner. Adentro de cada una se elige entre la de este año y el histórico. Lo que cada uno tiene pendiente aparece en el inicio.

**Awards.** Una edición por año, con cuatro fechas: proponer categorías, votarlas, votar a los ganadores y la premiación.

- Las categorías se votan a favor o en contra, y se ve cuántos hay de cada lado. El owner acepta o rechaza, y quedan todas en la lista.
- Una categoría premia a una persona, a un grupo de 2 a 4 o a otra cosa. En las dos últimas las opciones se cargan a mano. Las de un grupo dicen quiénes lo forman, para contar los premios de cada uno.
- Cada categoría pide 1, 2 o 3 votos, y hay que completarlos. Con tres valen 3, 2 y 1; con dos, 2 y 1. Nadie se vota a sí mismo ni a un grupo en el que está.
- Quedan ternados los tres primeros. Si empatan en el tercero entran todos hasta cinco; si serían más, solo los de arriba del empate. Si así quedara uno solo, entran todos.
- El voto es secreto. Los resultados no se ven en la web hasta que el owner toca "Publicar resultados". Para sacarlos antes: [DEPLOY.md](DEPLOY.md#resultados-de-los-awards).

**FIM.** Una sola tabla, con grupos de criterios que tienen peso y puntaje propios.

- Cada jurado puede dar hasta 100 puntos y se suman. Con cuatro jurados o más se sacan la nota más alta y la más baja de cada criterio; la cantidad se elige.
- Un jurado no puede competir. Hasta que se revela, cada uno ve solo sus notas y quien organiza ve a qué jurados les falta.
- El owner revela del quinto al primero, de a uno. Después queda la tabla completa, sin decir qué puso cada jurado.
- Si hay empate en el primero, se vuelven a contar las notas que se habían sacado. Si eso lo define, el owner elige dejar el empate o revelar al ganador. Si no, es empate en doble criterio.

**Pokémon.** Eliminación directa para cualquier cantidad de gente con cuenta.

- Se sortea con un botón. Hasta que empieza se puede sortear de nuevo, cambiar cruces y sumar gente. Después no.
- Cada ronda es al mejor de 1, 3, 5 o 7. El tercer puesto es opcional.
- Un combate termina cuando lo confirman los dos y lo valida alguien que no juega. Quien organiza también puede definir un ganador sin jugar.
- Las pruebas son opcionales: una foto, el archivo de la repetición de Showdown o su link.

## Estadísticas del chat (hecho)

- El bot guarda los mensajes del grupo donde avisa, los de todos, cada uno con su número. Las estadísticas cuentan solo a los toperos: apenas a alguien se le asigna uno, aparece con todo lo que ya había escrito. Se apaga en **Administrar → Configuración**.
- De las fotos, stickers, audios y videos se guarda la huella que les pone WhatsApp. Reenviado tiene la misma; descargado y vuelto a subir, otra.
- De los 15 stickers, fotos y audios más mandados de cada período, en general y de cada persona, se guarda además una copia, para verlos y escucharlos en la web. Van a la carpeta `chat` de Drive y entre todos no pasan de 100 MB: si no entran, se sueltan primero los de los últimos puestos. Las fotos y los stickers se achican. Los videos no se guardan, porque pesan mucho, y los stickers animados en formato Lottie tampoco, porque un navegador no los muestra. Verlos es un permiso aparte: sin él aparecen en la lista con su código.
- Si alguien borra un mensaje para todos, el texto se borra también de la base. Si lo edita, queda el nuevo.
- La pestaña **Chat** tiene resumen, podios, palabras, fotos y stickers, horarios y quién le contesta o reacciona a quién, por mes, por año o de siempre. Al principio la ve solo el owner.
- SQLite no tiene procedimientos: las consultas están en `packages/core/src/chat/`. Las palabras y los emojis se cuentan al llegar cada mensaje (`chat_cuentas`), y los totales de cada hora también (`chat_horas`), así la pantalla no lee todos los mensajes. Una frase se empieza a contar cuando se repite: guardar también las que se dijeron una sola vez ocupaba mucho y no servía para nada. Si cambia cómo se cuentan, `recontar` rehace esa tabla.
- Los mensajes de antes del bot se cargan desde el chat exportado de WhatsApp, con `chatExportado.ts`. No trae reacciones, respuestas ni reenviados: la pantalla avisa desde cuándo están, y qué días faltan. Repetir el mismo no duplica. Si sale de una cuenta con la gente agendada, hay que decirle de qué número es cada nombre.

## 4. Avisos por mail

- Mail a quien no cargó, con un link directo a su asistencia de ese día.
- El link lleva a la página, pero pide sesión: si alguien reenvía el mail, no se puede cargar por otro. La sesión dura 30 días.
- Cada persona carga su mail en su perfil y puede desactivar los avisos.
- Hace falta un proveedor de envío o una cuenta de correo del proyecto.

## 5. Cierre y encuestas por WhatsApp

- El top se calcula cuando cargaron todos o a las 20:00.
- Lo que publique el bot tiene que salir por `Emisor` y contar como aviso, igual que las juntadas.
- Si hay empate, el bot crea una encuesta en el grupo, que cierra a las 24:00. Se ordena por votos.
- WhatsApp no cierra la encuesta: el bot lee los votos hasta esa hora e ignora los que llegan después.
- Hay que guardar el último voto de cada persona, porque `getAggregateVotesInPollMessage` de Baileys suma también los anteriores cuando alguien cambia el voto.
- Los votos se guardan en la base a medida que llegan y solo cuentan los de usuarios registrados.
- Si la encuesta empata, se define en la página.
- Primero, una prueba en un grupo real: votar, cambiar el voto y votar con el bot apagado.

## 6. Dominio propio

Se publica con el dominio que trae el VPS (`dattaweb.com`). Lo comparten todos los clientes del proveedor, así que Let's Encrypt puede rechazar el certificado por su límite semanal; Caddy prueba solo con otro emisor. El dominio propio se activa cerca de marzo de 2027.

## Decidido por defecto

- Si la encuesta empata, define un admin en la página.
- El horario de la facultad y el grupo donde se publica se eligen en la configuración.
- Los mails salen de una cuenta de Gmail del bot.
