# Comandos del bot

Todos los comandos empiezan con `/`. La mayoría tiene una abreviatura de una letra que hace exactamente lo mismo.

Para saber cómo se usa cualquier comando sin salir del chat, mandá **`/help [comando]`** (o `/h [comando]`) — te devuelve la sintaxis exacta. `/help audio` y `/help imagen` son especiales: en vez de la sintaxis, listan las carpetas/nombres realmente guardados.

| Comando | Abreviatura | Por defecto | Qué hace |
|---|---|---|---|
| `/help [comando]` | `/h` | Todos | Lista los comandos disponibles, o cómo usar uno puntual |
| `/register` | — | Todos | Da el link para crear el usuario de la web. Se pide por privado |
| `/login` | — | Todos | Entra a la web con el código que muestra, sin contraseña |
| `/ping` | — | Todos | Responde "🏓 Pong!" (para chequear que el bot está vivo) |
| `/repo` | — | Todos | Muestra el link al repositorio y cómo contribuir |
| `/sugerir` | — | Todos | Manda una sugerencia para el bot, se guarda en la base |
| `/chiste` | — | Todos | Manda un chiste al azar |
| `/audio` | `/a` | Todos | Manda una nota de voz |
| `/imagen` | `/i` | Todos | Manda una imagen guardada |
| `/sticker` | `/s` | Todos | Convierte una foto o un video en sticker |
| `/juntada` | `/j` | Miembro | Muestra las próximas juntadas, o arma, confirma o suspende una |
| `/voy` y `/novoy` | — | Miembro | Dice si vas a la próxima juntada |
| `/llegue [frase]` | — | Miembro | Registra que llegaste a la juntada |
| `/topdiario` | — | Todos | Muestra los últimos 10 tops diarios |
| `/top` | — | Todos | Muestra el ranking del Top Antipala |
| `/resumen` | — | Owner, hasta que lo reparta | Muestra lo que pasó en un mes |
| `/sugerencias` | — | Admin | Lista las sugerencias abiertas |
| `/guardar` | `/g` | Admin | Guarda un audio, imagen o chiste nuevo |
| `/editar` | `/e` | Admin | Renombra un audio o imagen ya guardado |
| `/crear` | `/c` | Admin | Crea una carpeta de audios o de imágenes, o un topero nuevo |
| `/final` | — | Admin | Carga un final rendido |
| `/ban` | — | Admin | Banea a un contacto (no puede usar el bot) |
| `/unban` | — | Admin | Desbanea a un contacto |
| `/set` | — | Admin | Vincula un número a un topero ya existente |
| `/admin` | — | Owner | Da o quita el rol de admin a un contacto |
| `/[nombre_topero]` | — | Todos | Muestra las estadísticas de uso de ese topero en el grupo |
| `/[una pregunta]` | — | Miembro | La contesta la inteligencia artificial, si hay alguna clave cargada en la web |

---

## Roles y permisos

Cada persona tiene uno o más roles, y qué puede usar cada rol lo elige el owner en la web, en **Permisos**. Con varios roles valen los permisos de todos. En `/guardar`, `/editar` y `/crear` se elige por separado cada cosa que hacen. Las tablas de este documento muestran los permisos con los que arranca el bot.

- **Owner** — fijo en el código del bot, no se otorga ni se quita. Puede usar todo.
- **Admin** — se da con `/admin @contacto` o desde la web.
- **Miembro** — quien se registró en la web y fue aprobado.
- **Invitado** — cualquiera que le escriba al bot sin tener usuario, o mientras espera la aprobación.

El owner puede crear más roles desde la web y ordenarlos por jerarquía. Nadie puede banear, cambiarle el rol ni desactivar a alguien de su mismo rol o de uno más alto; con varios, cuenta el más alto. Quien es baneado pierde los roles más altos que miembro y, si no le queda otro, queda como miembro, aunque después lo desbaneen.

`/help`, `/login` y `/register` los puede usar cualquiera.

A un usuario **baneado** el bot no le responde nada hasta que un admin u owner lo desbanee con `/unban` o desde la web.

**Baneo automático:** quien manda más de 30 comandos en 30 minutos queda baneado por una hora. El bot lo avisa una vez y después no le responde. Los valores se cambian en la web.

En la web también se puede activar que el bot **responda solo a usuarios registrados**.

Si no tenés permiso para un comando, el bot te lo avisa.

Para cuidar el número, el bot tiene un máximo de mensajes por minuto, por hora y por día entre todos los chats. Si se llega, deja de contestar hasta que baje. Se ve y se cambia en la web.

---

## Mencionar a un contacto (`@`)

`/ban`, `/unban`, `/admin` y `/set` necesitan que **menciones** al contacto (escribiendo `@` y eligiéndolo de la lista que sugiere WhatsApp). Si escribís el número a mano sin seleccionarlo de esa lista, WhatsApp no le manda al bot la información necesaria para identificarlo, y el comando va a fallar pidiéndote que menciones de verdad.

---

## `/help` (`/h`)

- **`/help`** → lista todos los comandos disponibles según tu permiso.
- **`/help [comando]`** → muestra la sintaxis exacta de ese comando (funciona con cualquier comando registrado, y con su abreviatura: `/h g` es lo mismo que `/help guardar`).
- **`/help audio`** → lista las carpetas de audio que existen.
- **`/help audio [carpeta]`** → lista los nombres de los audios cargados en esa carpeta.
- **`/help imagen`** → lista las carpetas de imágenes que existen.
- **`/help imagen [carpeta]`** → lista los nombres de las imágenes de esa carpeta.

Ejemplos:
```
/help
/help guardar
/help audio
/help audio choco
/help imagen
/help imagen chacho
```

---

## `/ping`

Sin argumentos. Responde `🏓 Pong!`. Sirve para confirmar que el bot está corriendo y respondiendo.

---

## `/repo`

Sin argumentos. Manda el link al repositorio del bot en GitHub, e invita a abrir un PR o mandar una idea con `/sugerir`.

---

## `/sugerir [sugerencia]`

Cualquiera puede mandar una idea o sugerencia para el bot. Va a la misma lista que las que se mandan desde la web, con el nombre de quien la mandó (o su número, si no tiene usuario). La respuesta se ve en la pestaña Sugerencias de la web. Para mandarla sin que se vea tu nombre, usá la pestaña Sugerencias de la web.

```
/sugerir [tu sugerencia]
```

Ejemplo:
```
/sugerir agregar un comando /clima que tire el pronóstico
```

---

## `/sugerencias` — Admin

Sin argumentos. Lista las sugerencias abiertas, de WhatsApp y de la web, más nuevas primero. Las que ya se aceptaron o rechazaron no aparecen. Las anónimas no muestran quién las mandó. Se responden, aceptan o rechazan desde la web.

```
/sugerencias
```

---

## `/chiste`

Sin argumentos. Manda un chiste al azar de los guardados. Si todavía no hay ninguno, te avisa cómo cargar el primero (`/guardar chiste`).

```
/chiste
```

---

## `/audio [carpeta] [nombre]` (`/a`)

Manda una nota de voz. Según cuántos argumentos le des, se comporta distinto:

- **`/audio`** (sin nada) → un audio completamente al azar, de cualquier carpeta.
- **`/audio [carpeta]`** → un audio al azar, pero solo de esa carpeta.
- **`/audio [carpeta] [nombre]`** → ese audio puntual.

Ejemplos:
```
/audio
/audio choco
/audio choco en_10
/a choco en_10
```

Para saber qué carpetas y audios existen, usá `/help audio` y `/help audio [carpeta]`.

---

## `/imagen [carpeta] [nombre]` (`/i`)

Manda una imagen guardada.

- **`/imagen`** (sin nada) → una imagen al azar: primero elige la carpeta y después la imagen.
- **`/imagen [carpeta]`** → una imagen al azar, pero solo de esa carpeta.
- **`/imagen [carpeta] [nombre]`** → esa imagen puntual.

Ejemplos:
```
/imagen
/imagen chacho
/i chacho chacho2
```

Para saber qué carpetas e imágenes existen, usá `/help imagen` y `/help imagen [carpeta]`.

---

## `/s` (`/sticker`)

Convierte una foto o un video en sticker. Se usa **respondiendo** al mensaje con `/s`, o mandando la foto o el video con `/s` como texto.

- Los videos se cortan a los 6 segundos y quedan animados. Si tienen audio, el sticker suena (en versiones viejas de WhatsApp se ve sin sonido).
- No funciona con fotos o videos de una sola vez.
- Cada sticker se guarda en la carpeta `stickers` de Drive. Se pueden borrar de ahí sin afectar al bot.

---

## `/guardar` (`/g`) — Admin

Guarda un audio, una imagen, o un chiste.

**Para un audio o una imagen, se usa respondiendo (citando) el mensaje** que las tiene — no funciona si lo mandás suelto, y no podés guardar algo que mandó el propio bot.

**Para un audio**, respondé una nota de voz con:
```
/guardar [carpeta] [nombre]
```
La carpeta tiene que existir de antes (creála primero con `/crear audio [carpeta]`). Se guarda como `audios/[carpeta]/[nombre].ogg`.

**Para una imagen**, respondé una imagen con:
```
/guardar [carpeta] [nombre]
```
La carpeta tiene que existir de antes (creála primero con `/crear imagen [carpeta]`). El nombre es opcional — si no ponés nada, se guarda como `imagen1`, `imagen2`, etc. (numeración automática).

**Para un chiste**, no hace falta responder nada:
```
/guardar chiste [texto]
```

Ejemplos:
```
/guardar choco risa_final
/g choco risa_final
/guardar chacho durmiendo
/g chacho
/guardar chiste ¿Por qué el libro de matemáticas está triste? Porque tiene muchos problemas.
```

Si ya existe un archivo con ese nombre, el bot no lo pisa: te avisa que elijas otro nombre.

---

## `/editar` (`/e`) — Admin

Renombra un audio o una imagen que ya está guardado (no crea ni borra nada, solo cambia el nombre).

**Para un audio**:
```
/editar audio [carpeta] [nombre_viejo] [nombre_nuevo]
```

**Para una imagen**:
```
/editar imagen [carpeta] [nombre_viejo] [nombre_nuevo]
```

Ejemplos:
```
/editar audio choco en_10 en_10_bis
/e audio choco en_10 en_10_bis
/editar imagen varios imagen1 gato_gracioso
/e imagen varios imagen1 gato_gracioso
```

Falla si el nombre viejo no existe, o si el nombre nuevo ya está ocupado por otro archivo.

---

## `/crear` (`/c`) — Admin

Crea una carpeta de audios o de imágenes, o un topero nuevo.

**Carpeta de audios**, para poder empezar a guardar audios ahí con `/guardar`:
```
/crear audio [nombre_carpeta]
```

**Carpeta de imágenes**, igual:
```
/crear imagen [nombre_carpeta]
```

**Topero nuevo**, opcionalmente vinculado a un número desde el inicio:
```
/crear topero [nombre]
/crear topero [nombre] @contacto
```

Ejemplos:
```
/crear audio memes_2026
/c audio memes_2026
/crear imagen chacho
/crear topero Choco
/crear topero Choco @contacto
```

Falla si ya existe una carpeta o un topero con ese nombre, o si el contacto mencionado ya está vinculado a otro topero.

---

## `/juntada` (`/j`)

Lo principal de las juntadas. El lugar, los detalles, los demás organizadores y a quién invitar se cargan en la web. Hace falta tener usuario.

- **`/juntada`** → las próximas: cuándo, dónde y quiénes van. Si hay más de una, cada una muestra su número.
- **`/juntada crear [día] [hora] [qué es]`** → arma una para todos. El día puede ser `hoy`, `mañana`, un día de la semana o una fecha (`15/1`).
- **`/juntada confirmar [número]`** → avisa que se hace.
- **`/juntada suspender [número] [motivo]`** → la suspende. El motivo es opcional.
- **`/juntada ranking`** → a cuántas fue cada uno este año.

Sin número, es la próxima. Confirmar y suspender solo lo puede hacer quien la organiza o un admin.

```
/juntada crear viernes 21:00 Asado en lo de Seba
/juntada confirmar
/juntada suspender llueve
```

Si la armás en el grupo, la respuesta del bot es la invitación.

### Decir si vas

Reaccioná a la invitación con 👍 o 👎, o usá:

```
/voy
/novoy
/voy 12
```

El número hace falta solo si hay más de una. Sacar la reacción borra la respuesta.

### Registrar que llegaste

Quien organiza abre **la puerta** en la web: una pantalla con un QR y una frase, que cambian cada tres minutos. Escaneá el QR o mandá la frase:

```
/llegue choripán en cuotas
```

Se puede desde dos horas antes. El bot te contesta con tu puesto de llegada y una consigna para cumplir.

---

## `/topdiario`

Sin argumentos. Muestra los últimos 10 tops diarios, con la posición de cada topero. La historia completa está en el calendario de la web.

```
/topdiario
```

---

## `/top [AAAA-C]`

Muestra el ranking del Top Antipala (puntos por posición en los tops diarios, menos los puntos de finales rendidos). Los cuatrimestres salen del calendario de la web; los finales cuentan hasta que empieza el siguiente. Aparecen los que cargaron su horario de ese año en la web.

- **`/top`** (sin nada) → el período actual (o el último que terminó, si estás entre cuatrimestres).
- **`/top AAAA-C`** → un período puntual, donde `C` es `1` o `2` (primer o segundo cuatrimestre). Ejemplo: `2026-1`.

Ejemplos:
```
/top
/top 2026-1
/top 2025-2
```

---

## `/resumen [mm/aaaa]`

El top, los finales, las juntadas y el chat de un mes, en un solo mensaje. El chat cuenta solo a los toperos.

- **`/resumen`** → este mes.
- **`/resumen anterior`** → el mes pasado.
- **`/resumen mm/aaaa`** → uno puntual. También `aaaa-mm`.

El bot no lo manda nunca por su cuenta.

```
/resumen
/resumen anterior
/resumen 11/2026
```

---

## `/final <nombre> materia:<texto> nota:<número> fecha:dd/mm/aaaa` — Admin

Carga un final rendido para un topero que ya existe. En la web, cada uno puede cargar los suyos en Top → Pala. El formato es estricto, tiene que respetarse tal cual (con `materia:`, `nota:` y `fecha:` pegados al valor, sin espacio después de los dos puntos).

```
/final [nombre] materia:[materia] nota:[nota] fecha:[dd/mm/aaaa]
```

Ejemplo:
```
/final Choco materia:Álgebra nota:8 fecha:15/08/2026
```

La nota va de 1 a 10 y no se puede cargar dos veces el mismo final. La materia tiene que ser del plan de estudios. Alcanza con el comienzo del nombre o la sigla (`redes`, `AM2`, `SO`); si puede ser más de una, el bot muestra cuáles y no guarda nada.

**Si el final es tuyo, va con la captura del Sysacad**, donde se vean la materia, la nota y la fecha. Mandá la captura con el comando como texto, o respondé a la captura con el comando. Quien tiene el permiso "Cargar sin captura" no la necesita. Para el final de otra persona es opcional.

Después de cargarlo, el bot responde con un mensaje según si aprobó o no, y muestra el Top Antipala actualizado. Si la persona no cargó su horario de ese año, no participa y el bot no lo acepta.

---

## `/ban @contacto` — Admin

Banea a un contacto: no va a poder usar ningún comando del bot (ni `/help`) hasta que lo desbaneen. Tenés que mencionarlo con `@` (ver [Mencionar a un contacto](#mencionar-a-un-contacto-)).

```
/ban @contacto
```

Reglas:
- Nadie puede banear al owner, ni a alguien de su mismo rol o de uno más alto.
- Si el baneado tenía roles más altos que miembro, los pierde.
- No podés banearte a vos mismo.

---

## `/unban @contacto` — Admin

Desbanea a un contacto. Si era admin antes de ser baneado, **no** recupera el rol solo — hay que dárselo de nuevo con `/admin`.

```
/unban @contacto
```

---

## `/admin @contacto` — Owner

Le suma el rol de admin a un contacto, o se lo quita. Los otros roles que tenga no cambian.

```
/admin @contacto
/admin remove @contacto
```

Por defecto lo usa solo el owner. Falla si el contacto está baneado (hay que desbanearlo primero) o ya es admin.

---

## `/set [nombre_topero] @contacto` — Admin

Vincula un número de teléfono a un topero que ya existe, para que el bot pueda identificarlo (por ejemplo, para banearlo/hacerlo admin por su nombre de topero más adelante).

```
/set [nombre_topero] @contacto
```

Ejemplo:
```
/set Choco @contacto
```

Falla si el topero no existe, o si ese contacto ya está vinculado a otro topero.

---

## `/[nombre_topero]`

No es un comando fijo — es el nombre de cualquier topero que ya exista, usado como si fuera un comando. Devuelve, para **este grupo puntual**, cuántos comandos usó esa persona en total y cuál es el que más usó.

```
/[nombre_topero]
```

Ejemplo:
```
/Choco
```
```
📊 Estadísticas de Choco en este grupo:
Comandos usados: 14
Comando más usado: /audio (9 veces)
```

Para que funcione, el topero tiene que estar vinculado a un número con `/set` — si no, avisa que no hay estadísticas para mostrar. Y si el nombre coincide con un comando real (por ejemplo, si hubiera un topero llamado "Top"), siempre gana el comando: esta consulta solo se activa cuando lo que escribiste no es ningún comando existente.

El conteo incluye cualquier `/comando` real que se haya ejecutado (incluido `/help`), contando alias y variantes con argumentos como el mismo comando — `/a`, `/audio` y `/audio choco en_10` suman los tres al contador de `/audio`. No cuenta el registro de "Top antipala del dia" ni esta misma consulta.

---

## `/[una pregunta]`

Todo lo que empieza con `/` y no es un comando ni el nombre de un topero lo contesta el bot con inteligencia artificial, y con humor. Una sola palabra corta y sin signo de pregunta se toma como un comando mal escrito.

```
/¿quién viene mejor en los últimos tops?
/cómo cargo un final
/contame un chiste de ingenieros
```

- **Si es sobre el top,** contesta con los datos del momento: la tabla, la tendencia, los últimos tops y los campeones.
- **Si parece un comando mal escrito,** dice cuál es.
- **Si es sobre otra cosa,** contesta con un chiste sobre lo que preguntaste. No busca en internet: los precios, los resultados y el clima que diga son en joda.
- **Si no se entiende,** responde que ese comando no existe, como siempre.

Si respondés a un mensaje, también lo lee. Cada persona tiene 10 preguntas en 24 horas; el número se cambia en la configuración de la web. No recuerda lo que se habló antes.

Funciona solo si el owner cargó alguna clave en **Administrar → API Keys**.

---

## Cargar un top diario (sin `/`)

No es un comando con barra — es un mensaje de texto mandado directo al grupo, que empieza con "Top antipala del día" (la tilde es opcional, "dia" también funciona) y sigue con la lista de posiciones:

```
Top antipala del día
1 Nombre
2 Nombre
3 Nombre
```

El día al que corresponde ese top se indica (o no) en la primera línea, de cuatro formas posibles:

- **`Top antipala del día`** (sin nada más) → el top es de hoy.
- **`Top antipala del día ayer`** → el top es de ayer.
- **`Top antipala del día [día de la semana]`** (ej: `viernes`) → la ocurrencia más reciente de ese día (hoy incluido si coincide), nunca una fecha futura.
- **`Top antipala del día [dd/mm]`** o **`Top antipala del día [dd/mm/aaaa]`** → una fecha puntual. Si no ponés el año, se toma el actual.

Ejemplos:
```
Top antipala del día
1 Munné
2 Lucas
3 Seba

Top antipala del día ayer
1 Munné
2 Lucas
3 Seba

Top antipala del día viernes
1 Tomy
2 Lucas
3 Maxi

Top antipala del día 17/08
1 Tomy
2 Lucas
3 Maxi
```

Puede ser un top 3, 5, 7 o 10 (o 9, si no hay más personas). El bot lo detecta automáticamente, registra las posiciones de ese día y responde con el Top Antipala actualizado. Si hay alguna inteligencia artificial cargada, después manda otro mensaje con el relato del día y la tendencia. Los nombres tienen que coincidir con toperos que ya existen en la base (no distingue mayúsculas de minúsculas). Por defecto lo registran los admins y el owner. Todos tienen que haber cargado su horario de ese año en la web; si falta alguno, el bot dice quién y no guarda nada.

Tampoco lo guarda si es fin de semana, si ese día no hubo top (feriado, paro, mesa o fuera del cuatrimestre), si todavía no llegó o si ya estaba cargado. Uno cargado se corrige desde el calendario de la web.

---

## Notas generales

- Las abreviaturas (`/a`, `/i`, `/e`, `/g`, `/h`, `/c`) funcionan exactamente igual que el comando completo, incluidos los permisos: `/g` pide los mismos que `/guardar`.
- Los nombres de carpetas, audios e imágenes se guardan siempre en minúsculas y sin caracteres raros (solo letras, números, `_` y `-`) aunque los escribas distinto.
- Los nombres de topero no distinguen mayúsculas de minúsculas al buscarlos (`choco`, `Choco` y `CHOCO` son el mismo topero), y el bot siempre los muestra con la inicial de cada palabra en mayúscula (`Juan Caballo`), sin importar cómo estén guardados internamente. Los toperos ya cargados no se tocan; esto solo aplica a los nuevos.
- Si un comando falla, el bot responde con el motivo del error (carpeta inexistente, formato inválido, sin permisos, etc.) citando tu mensaje.
