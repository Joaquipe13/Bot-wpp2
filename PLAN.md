# Plan

Para empezar a usarla en marzo de 2027.

## 1. Horario semanal (hecho)

Lo carga cada persona para sí misma.

- Grilla de lunes a sábado con las horas cátedra de la facultad, de 07:15 a 00:10. Se cambian en la configuración.
- Se puede ver el horario de los demás.
- Cada persona marca los módulos de cada materia. Una clase son módulos seguidos de la misma materia, y sus horas salen de la cantidad de módulos.
- Es anual, por ciclo lectivo: de marzo a febrero. En marzo se arranca sin horario y los de años anteriores quedan guardados para mirarlos.
- Se carga el del ciclo actual; cuando termina el segundo cuatrimestre, el del que viene.
- Quien no cargó su horario en un año no participa del top: no figura en las tablas de ese año ni se le puede cargar un top o un final. Mientras nadie lo haya cargado, no se controla.
- Dentro del año, al cambiar un horario el anterior queda guardado con sus fechas: los tops viejos no cambian.
- Dejar una materia la saca del horario desde esa fecha.

## 2. Calendario anual (hecho)

Lo carga el admin: inicio y fin de cada cuatrimestre, feriados, paros y mesas. Esos días no hay top. Admite rangos de fechas.

Se ve por semanas, con el top de cada día. El primer cuatrimestre del año es el Apertura y el segundo el Clausura; el ranking del bot y de la web usan esas fechas.

## Top, gráficos y campeones (hecho)

- Tablas Antipala y Pala por torneo y del año, gráficos de puntos y de puestos, y conteo de paros, mesas y días sin top.
- Un torneo termina cuando empieza el cuatrimestre siguiente: hasta ahí cuentan los finales. Los campeones se calculan solos.
- Los tops de 2024 a 2026 se importaron de los Excel. Sus datos están solo en la base.

## Roles y permisos (hecho)

El owner crea roles y elige qué puede hacer cada uno en cada pantalla de la web y con cada comando del chat. La asistencia y las encuestas van a sumar los suyos cuando se hagan.

## 3. Asistencia

- Cada uno entra con su usuario y ve sus clases del día, armadas con su horario y el calendario.
- Marca cada clase como asistida, faltada o suspendida. En las suspendidas puede adjuntar una prueba y un admin puede anularlas.
- Se puede cargar hasta las 20:00 del día siguiente. Quien no cargó, faltó a todas.

## 4. Avisos por mail

- Mail a quien no cargó, con un link directo a su asistencia de ese día.
- El link lleva a la página, pero pide sesión: si alguien reenvía el mail, no se puede cargar por otro. La sesión dura 30 días.
- Cada persona carga su mail en su perfil y puede desactivar los avisos.
- Hace falta un proveedor de envío o una cuenta de correo del proyecto.

## 5. Cierre y encuestas por WhatsApp

- El top se calcula cuando cargaron todos o a las 20:00.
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
