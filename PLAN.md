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

## Roles y permisos (hecho)

El owner crea roles y elige qué puede hacer cada uno en cada pantalla de la web y con cada comando del chat. En la web, ver, crear, editar y borrar se eligen por separado. Una persona puede tener varios: le valen los permisos de todos, y en la jerarquía cuenta el más alto. La asistencia y las encuestas van a sumar los suyos cuando se hagan.

## Juntadas (hecho)

- Con día, hora, lugar y uno o varios organizadores. Para todos o para algunos.
- Cada uno dice si va reaccionando a la invitación, por comando o en la web. Quien organiza la confirma o la suspende.
- La asistencia se registra en la puerta, con un QR o una frase que cambian cada tres minutos.
- El historial cuenta a cuántas fue cada uno, por año o en total. Solo valen las que tienen al menos una llegada registrada.
- Falta probarlo en un grupo real.

## Cuidado del número de WhatsApp (hecho)

El bot escribe dentro de límites y mide el riesgo de baneo. Las invitaciones van en un solo mensaje al grupo, nunca por privado. El porqué está en la [bitácora](BITACORA.md#riesgo-de-baneo).

## Inteligencia artificial (hecho)

- Al cargar un top por el chat, el bot manda la tabla y después el relato del día con la tendencia.
- Contesta lo que empieza con la barra, no es un comando y tiene más de 10 letras.
- El owner carga las claves en **Administrar → API Keys**, separadas por proveedor: Groq, Gemini, Claude y Grok. Puede haber varias del mismo modelo.
- El bot usa la primera. Si llegó a su límite, falla o tarda más de 15 segundos, pasa a la que sigue, y la que falló queda para el final por 10 minutos. Sin claves, todo funciona como antes.
- Falta probarlo con claves de verdad.

## 3. Asistencia (hecho)

- Cada uno entra con su usuario y ve sus clases del día, armadas con su horario y el calendario.
- Marca cada clase como asistida, faltada o suspendida. En las suspendidas puede adjuntar una prueba. Un admin puede corregir la de cualquiera, también fuera de plazo, y su dueño ya no la cambia.
- Se puede cargar hasta las 20:00 del día siguiente. Quien no cargó, faltó a todas.
- La pestaña Faltas muestra las de todos por persona, por materia y por día de la semana.
- Falta la etapa 5 para que el top se arme solo. Mientras tanto se sigue cargando a mano.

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
