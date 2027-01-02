# Bitácora

Qué se revisó, qué se cambió y por qué. Lo más nuevo arriba.

## 2 de enero de 2027: pruebas más rápidas

Las de las reglas tardaban 36 segundos porque cada archivo de prueba volvía a compilar y revisar todo el código. Ahora se compila una sola vez y tardan 6.

Además, `pnpm test` corre solo las que usan algo que cambió. Para saber que no se saltea ninguna que hacía falta, se registró qué funciones ejecuta de verdad cada prueba y se comparó con lo que el script cree que usa: no se escapó nada.

## 31 de diciembre de 2026: revisión de recursos, interfaz y funciones nuevas

### Recursos

El servidor está holgado: usa un cuarto de la memoria y casi nada de procesador. Lo que crecía era el disco.

- **La base bajó de 133 a 88 MB.** Se contaba cada frase del chat aunque se hubiera dicho una sola vez. Ahora se cuenta recién cuando se repite, y el resultado que se muestra es el mismo.
- **Las estadísticas del chat hacen la mitad del trabajo.** Los totales de cada hora ya están sumados (`chat_horas`), así que no se leen los 370.000 mensajes en cada pantalla. El resumen pasó de 379 a 61 milisegundos y los podios, de 1.240 a 640. Se comparó todo contra la versión anterior, en siete períodos: da lo mismo, salvo lo que cambia por contar solo a los toperos.
- **Backups.** Había uno solo por actualización, sin comprimir. Ahora hay uno por día y pesan la cuarta parte.
- **Imágenes de Docker.** Las dos comparten ffmpeg, y lo que guarda Docker para compilar más rápido tiene un tope de 1 GB.
- **La biblioteca de Claude se carga solo si se usa.** Ocupaba 28 MB de memoria en cada proceso, aunque las claves cargadas fueran de otros.
- **Lo que se probó y no sirvió:** juntar los archivos chicos de la web. El compilador no los une.

### Solo toperos

Las estadísticas del chat cuentan solo a quien tiene un topero. Un mensaje de otra persona tampoco corta un monólogo ni revive el chat.

### Interfaz

Se revisaron las 34 pantallas, en computadora y en celular.

- En el celular el menú pasó abajo, con dibujos. Antes ocupaba tres renglones arriba.
- El inicio junta lo que hay que hacer, las clases de hoy, los primeros del top y las juntadas.
- Las tablas que siguen al costado lo muestran con una sombra. En Pala los puntos van al lado del nombre: en el celular no se veían.
- «Tops por semana» abre en la semana actual, y no en la primera.
- Los horarios de los demás muestran solo las horas en que cursan.
- Con todos en cero no se destaca a nadie.
- La web se puede agregar a la pantalla de inicio del celular, y los errores están en castellano.

### Funciones nuevas

Toperos, Servidor y `/resumen`. Arrancan apagadas para todos menos el owner.

- **Por qué `/resumen` no sale solo a fin de mes:** cada mensaje que nadie pidió suma riesgo de baneo.
- **Por qué los backups no se descargan desde la web:** llevan la sesión de WhatsApp. Con eso alguien se puede hacer pasar por el bot.

## 31 de diciembre de 2026: los más mandados se ven y se escuchan

- **Qué cambió.** En **Chat → Fotos y stickers**, los 15 stickers, fotos y audios más mandados de cada período se muestran. Antes había solo un código.
- **Cuáles se guardan.** Los que se ven en la pantalla: los primeros de siempre, de cada año y de cada mes, en general y de cada persona. Al final, los de quien todavía no se registró. Del historial son unos 2.000.
- **Cuánto pesan.** Con los stickers como llegan serían más de 200 MB, porque los animados pesan mucho. Achicados al tamaño en que se muestran, y con menos cuadros por segundo, todo ocupa unos 70 MB.
- **El límite.** 100 MB entre todos. Si se pasa, se sueltan los de los últimos puestos, y nunca antes que los primeros de un período.
- **De ahora en más.** El bot baja un archivo solo cuando, con ese mensaje, entró entre los primeros. Comprueba que sea el que dice la huella. Lo de ver una sola vez no se baja.
- **Quién los ve.** Es un permiso aparte, que al principio tiene solo el owner. Quien puede ver las estadísticas y no tiene este ve la misma lista de antes, con el código de cada uno. En los dos casos, solo lo que mandó alguien registrado.
- **Actualización de la base (versión 27).** Los adjuntos admiten los que guarda el bot, y cada archivo del chat apunta a su copia.

## 31 de diciembre de 2026: estadísticas que quedaban viejas

- **Qué pasaba.** Lo que tarda en contarse queda listo 10 minutos. Quien abrió los podios durante la carga del historial siguió viendo los de la mitad de la carga.
- **Qué cambió.** Lo guardado se descarta también cuando entran 100 mensajes o cuando cambia la gente registrada. Al cambiar de pestaña, la pantalla avisa que está contando: antes dejaba a la vista lo de la pestaña anterior.
- **Reacciones después de un corte.** Cuando el bot vuelve, WhatsApp manda todo junto y las reacciones y ediciones vienen pegadas al mensaje. Se perdían, y ahora se cuentan.

## 31 de diciembre de 2026: el historial del chat desde 2024

- **De dónde sale.** De un segundo chat exportado, desde la cuenta de alguien que está en el grupo hace años. De ahí se toma lo anterior al primero. Del período que comparten, solo los archivos que al otro le faltaban.
- **Nombres en lugar de números.** Esa cuenta tiene a la gente agendada, y WhatsApp exporta el nombre del contacto. De quién es cada nombre se sacó comparando los mensajes que están en los dos: mismo minuto y mismo texto. Cada nombre coincidió con un solo número.
- **Los días que faltan.** El teléfono no tenía algunos tramos. Contarlos como silencio daba un récord falso de 156 días y dejaba a todos como ausentes. Ahora la pantalla los marca como faltantes y no cuentan. Solo se aplica a lo exportado: en lo que guardó el bot, un día sin mensajes es un día sin mensajes.
- **Lo que no se puede saber.** De los archivos que ya no estaban en el teléfono, WhatsApp no dice si eran fotos, stickers o audios. Cuentan como mensajes y nada más.
- **Velocidad.** Con 370.000 mensajes, los podios de siempre tardaban 2,7 segundos y ahora 1,7. Un mes sigue en menos de una décima. Lo que tarda más de 0,2 segundos queda listo 10 minutos.
- **Actualización de la base (versión 26).** Rehace el índice de los mensajes con todo lo que se suma por persona.

## 31 de diciembre de 2026: los mensajes del chat, por número

- **Qué cambió.** Antes cada mensaje era de un usuario, y los de quien no estaba registrado se perdían. Ahora es de un número: se guardan todos y se muestran solo los de los registrados. El cruce se hace al consultar, así que al registrarse aparece todo lo anterior sin recargar nada.
- **Los que no están registrados.** No figuran en ningún lado, pero cortan un monólogo o un silencio: si no, parecía que nadie había contestado.
- **Actualización de la base (versión 25).** Agrega `chat_numeros` y pasa las tablas del chat a colgar de ahí.

## 31 de diciembre de 2026: estadísticas del chat

- **Qué se guarda.** Los mensajes del grupo donde avisa el bot. De los archivos, solo su huella. Los que llegan con el bot apagado también se cuentan cuando vuelve.
- **Lo que se borra, se borra.** Si alguien elimina un mensaje para todos, su texto sale de la base y de las cuentas.
- **Velocidad.** La primera versión contaba las palabras leyendo una tabla con todo mezclado, y con 300.000 mensajes tardaba 5 segundos. Separada por clase, con 100.000 mensajes un mes tarda menos de 50 milisegundos y el historial completo, medio segundo.
- **Tamaño.** Unos 47 MB por año con 400 mensajes por día, con los índices incluidos.
- **Palabras vacías y puteadas.** Son dos listas en `texto.ts`. Se aplican al consultar, así que se cambian sin recontar.
- **Actualización de la base (versión 24).** Agrega las tablas `chat_*`.
- **Los mensajes de antes del bot.** Salen del chat que exporta WhatsApp. Exportado con los archivos, de cada foto y sticker se calcula la misma huella que manda WhatsApp, así lo viejo y lo nuevo se cuentan juntos. Los archivos se leen en la PC y no se suben.
- **Los que no se cargan.** Los que WhatsApp exporta vacíos, como los encabezados de álbum, y los que no llegaron a descifrarse. El bot tampoco guarda esos.

## 31 de diciembre de 2026: una sola pestaña para Awards, Pokémon y FIM

- **Qué cambió.** Había cuatro pestañas en el menú. Ahora está solo Awards, con las tres competencias adentro y el histórico de cada una.
- **Un permiso menos.** El histórico tenía el suyo. Ahora lo ve quien puede ver esa competencia: si no, quien jugó un torneo podía quedarse sin ver cómo terminó.
- **Actualización de la base (versión 23).** Borra ese permiso.

## 30 de diciembre de 2026: respuestas de la IA con más gracia

- **Qué cambió.** Contesta con una ocurrencia sobre lo que le preguntaron. Si no tiene que ver con el top, contesta un chiste en lugar de decir que no sabe. El relato de cada top sigue igual.
- **Lo que cambia con el tiempo.** Ante un precio, un resultado o el clima, el modelo daba un número viejo que parecía cierto. Ahora tiene que contestar algo que se note que es en joda. Le llegan la fecha y la hora.
- **Preguntas cortas.** Antes hacían falta más de 10 letras, y `/que onda` decía que ese comando no existía. Ahora alcanza con dos palabras o un signo de pregunta.
- **Cómo se probó.** Con Gemini y Groq de verdad, sobre una copia de la base.

## 30 de diciembre de 2026: awards, FIM y Pokémon

- **Permisos.** Los tiene solo el owner hasta que los reparta. En FIM, "Ser jurado" solo hace que alguien aparezca para elegirlo en cada concurso.
- **El voto secreto de los awards.** Cada voto se guarda cifrado, con la clave y el método en la misma edición. Es para que nadie lo vea sin querer, no para que sea imposible: quien entra a la base lo puede abrir.
- **Quién votó a quién.** Mientras se vota hay que saberlo, para poder cambiar el voto. Al cerrar, el bot borra de quién es cada uno, los mezcla y los cifra de nuevo. Un backup hecho durante la votación sí lo dice.
- **Por qué no se reabre una votación cerrada.** Sin saber quién votó, alguien podría votar dos veces.
- **FIM sin adelantos.** La página pide cada puesto recién al tocar el botón, así que lo que falta mostrar no llega al navegador. El resultado se guarda al llegar al primero: si se corta antes, se empieza de nuevo.
- **Llaves con cantidades que no son justas.** Los que sobran pasan directo a la segunda ronda, repartidos por todo el cuadro. Con las llaves armadas, el que se suma entra contra uno de ellos.
- **Las repeticiones de Showdown son páginas web.** Se descargan y nunca se abren desde la web, porque podrían traer código. Se acepta solo el archivo con el formato de Showdown.
- **Actualización de la base (versión 22).** Las tablas de los tres eventos.

## 30 de diciembre de 2026: lo que sube la gente va a Drive

- **Qué cambió.** Las capturas de los finales y las pruebas de clases suspendidas estaban en la base. Ahora están en Drive, en las carpetas `finales` y `clases`, junto con las de `pokemon`. Las que ya había se pasan solas.
- **El camino.** El archivo entra primero a la base y el bot lo pasa a Drive en menos de un minuto. Así, si Drive no responde o venció el permiso, no se pierde nada: espera y reintenta cada media hora.
- **Los permisos no cambian.** La web lo busca en Drive y lo muestra solo a quien puede verlo. No queda guardado en el navegador.
- **Al borrar** el final, la clase o el combate, el archivo va a la papelera de Drive.
- **Actualización de la base (versión 21).** Tabla `adjuntos`.

## 29 de diciembre de 2026: asistencia

- **Qué se guarda.** Una fila por clase marcada: quién, qué día, qué materia, a qué hora, si fue, faltó o se suspendió, y quién la cargó. De antes no hay datos: solo están los puestos de cada top.
- **Lo que nadie marcó no se guarda.** Pasado el plazo cuenta como falta, pero se calcula al leer. Así, un paro cargado después saca esas faltas solo.
- **Se distingue la falta marcada de la que no se cargó.** La columna "Sin marcar" muestra cuántas son.
- **Correcciones.** Quien tiene "Faltas de todos: editar" corrige la de cualquiera, sin plazo. Desde ahí el dueño no la puede cambiar.
- **Actualización de la base (versión 20).** Tablas `asistencias` y `asistencia_pruebas`.
- **Velocidad.** Las consultas que se repiten por cada persona y día se preparan una sola vez: un cuatrimestre pasó de 240 a 60 ms.

## 29 de diciembre de 2026: relatos y preguntas con inteligencia artificial

- **Qué hace.** Relata cada top que se carga en el chat y contesta las preguntas que empiezan con la barra. Sin ninguna clave cargada, el bot hace lo mismo que antes.
- **Las cuentas las hace el código.** Las rachas, los regresos, los cambios de puesto y la tendencia se calculan antes, y la IA solo los cuenta. Un modelo se equivoca al contar.
- **Un solo pedido por pregunta.** El mismo que contesta decide si es sobre el top, un comando mal escrito u otra cosa. Separarlo en dos pasos gastaba el doble del límite gratis y tardaba más.
- **Las claves.** Las carga el owner en la web, separadas por proveedor, y están en la base. La web muestra solo los últimos cuatro caracteres. Los errores se guardan con un texto propio, porque el del proveedor puede repetir la clave.
- **Por qué no están cifradas ni en `.env`.** El bot necesita la clave original, así que no sirve un hash como el de las contraseñas. El `.env` está en la misma carpeta que la base: quien lee uno puede leer el otro.
- **Pasar de una a otra.** Si una llegó a su límite, falla o tarda más de 15 segundos, sigue la próxima. La que falló queda para el final por 10 minutos, para no esperarla en cada mensaje. Si no queda otra, se prueba igual.
- **Qué le llega al proveedor.** Los nombres del juego, los puntos, los finales, la pregunta y el mensaje al que responde. Nunca los teléfonos. Los finales van solo si quien pregunta los puede ver.
- **Qué puede hacer una pregunta.** Solo obtener un texto: la IA no ejecuta comandos ni toca la base.
- **Actualización de la base (versiones 18 y 19).** Tablas `ia_modelos` e `ia_usos`. Los usos se borran a los 30 días.

## 29 de diciembre de 2026: la captura del Sysacad en los finales

- **La regla.** Un final propio se carga con la captura del Sysacad, o con el permiso "Cargar sin captura", que al principio tiene solo el owner. Mira de quién es el final y no por dónde se carga: vale en la web, con `/final` y también para quien puede cargar los de todos.
- **Al corregirlo** queda la captura que tenía, salvo que se adjunte otra. Uno viejo sin captura la pide al editarlo.
- **Quién la ve.** Su dueño y quien tenga "Ver las capturas". Los demás solo ven que está: una captura puede mostrar más que ese final.
- **Dónde se guarda.** Al principio, en la base. Desde el 30 de diciembre, en Drive.
- **La imagen se achica en el navegador** antes de subirla, así pesa menos y pierde la ubicación y los demás datos del celular. El tope es por superficie, para que una captura larga se siga leyendo.

## 29 de diciembre de 2026: permisos separados, finales propios y tortas

- **Permisos de la web.** Ver, crear, editar y borrar se eligen por separado. Antes "Cargar, corregir y borrar tops" era un solo permiso. Los del chat quedaron igual.
- **Lo propio y lo de todos.** Los finales y las juntadas tienen permisos distintos para lo de cada uno y lo de los demás.
- **Lo que no tiene permiso.** Donde la web no permite hacer algo, como editar un feriado, la pantalla muestra un guion.
- **Actualización de la base (versión 16).** Cada rol sigue pudiendo lo mismo que antes, también los que creó el owner. Lo único que se suma son los finales propios, para los roles que ya podían cargar su horario.
- **Finales.** Cada uno carga, corrige y borra los suyos. Editar es nuevo: antes había que borrar y cargar de nuevo. A los que vinieron del Excel sin día, nota o materia se les puede completar solo lo que se sepa.
- **Estadísticas.** La pestaña "Paros y días" pasó a llamarse así y suma tortas: los días de cada cuatrimestre, y los finales aprobados y desaprobados de todo el grupo, del año y desde siempre. Las tablas siguen abajo.

## Diciembre de 2026: revisión total, juntadas y cuidado del número

Se revisó todo el proyecto, se optimizó, se volvió a revisar y se volvió a optimizar. En el medio se agregaron las juntadas y el control del riesgo de baneo.

### Primera revisión: qué había

**Bot**

- Al cortarse la conexión reintentaba al instante y sin parar, incluso si WhatsApp había baneado el número. Era lo más peligroso.
- `/register` abría chats privados con gente que nunca le había escrito.
- Mandaba los mensajes apenas estaban, sin espacio entre uno y otro ni tope.
- Pedía a WhatsApp los datos del grupo en cada mensaje.
- Para agregar un comando había que tocar cuatro lugares. El manejador tenía 311 líneas.
- La misma lógica de audios e imágenes estaba repetida en unos diez archivos.
- Parte de las reglas y del SQL estaba en el bot, y otra parte en `core`.
- Un `/help` buscaba a la misma persona unas 21 veces en la base.
- La sincronización con Drive no dejaba arrancar hasta terminar.
- No tenía pruebas.

**Base**

- Columnas y tablas sin uso: `jid`, `role` y `banned` en `toperos`, y la tabla `faltas`.
- Un índice repetido en `top_diarios`.
- Nada impedía repetir una persona o un puesto en el mismo top.
- Los chistes estaban en un archivo aparte que la web no veía.
- `points` en los tops parece redundante y no lo es: hay 12 posiciones importadas con puntos distintos a los que daría la cuenta. Se queda.

**Web**

- La barra tenía 11 secciones, todas con el mismo peso.
- `/api/top` devolvía todo para cualquier pestaña.
- Se podían cargar tops en domingo, en el futuro o dos veces.
- Después de iniciar sesión siempre se volvía al inicio, aunque se hubiera entrado por un link.

### Primera optimización

- **Un solo lugar para las reglas.** `packages/core` quedó dividido por tema: `personas`, `facultad`, `top`, `juntadas`, `whatsapp`, `archivos` y `base`. El bot y la web solo reciben, preguntan y muestran.
- **Bot rehecho.** Cada comando se declara en un solo lugar, con su permiso, su ayuda y lo que hace, y devuelve la respuesta en vez de mandarla. Un único módulo manda mensajes.
- **Base limpia** (migración 13): se fue lo que no se usaba y ahora la base rechaza un top con repetidos.
- **La web pide lo que muestra.** Cada pestaña del top trae solo lo suyo.
- **Pruebas** del bot y de las migraciones, además de las que ya había.

### Interfaz

Se partió de qué va a buscar cada uno en cada pantalla.

| Pantalla | Qué se busca | Qué cambió |
|---|---|---|
| Barra | Llegar rápido | Cuatro secciones: Top, Calendario, Juntadas y Horario. Lo de administrar va en un menú |
| Inicio | Qué me falta hacer y qué hay hoy | Pendientes, próximas juntadas para contestar ahí mismo, clases del día y puesto en el top |
| Top | La tabla | Campeones pasó a ser una pestaña. Los finales se cargan desde Pala |
| Calendario | Qué hay tal día | Vista por mes con todo junto: tops, feriados, paros, mesas y juntadas. El top se carga y se corrige tocando el día |
| Usuarios | Aprobar a alguien | Los pendientes van primero, y nombre, topero y roles se eligen de una sola vez |
| Archivos | Audios, imágenes y chistes | Se sumó la pestaña de chistes |
| Ingreso | Entrar | Después de entrar se va a la página que se había pedido |

### Riesgo de baneo

WhatsApp no publica cuántos mensajes son demasiados. Sí dice que no permite los masivos ni los automáticos, y desde 2025 limita cuántos se le mandan a gente que no contesta. El bot usa una biblioteca no oficial, así que el riesgo nunca es cero.

**Decisión: las invitaciones van en un solo mensaje al grupo, mencionando a los invitados. Nunca por privado.** Quince privados iguales son quince chats, varios con gente que no le escribió al bot, y eso es lo que más se castiga. Esperar entre uno y otro lo disimula, no lo resuelve.

Lo que el bot hace ahora:

- Todo sale por una cola: de a uno, con un segundo entre mensajes y con topes por minuto, hora y día.
- No abre chats: solo contesta, o avisa en el grupo.
- Los avisos tienen horario, un máximo por día y diez minutos entre uno y otro. Solo salen si el riesgo está en verde.
- Reconecta cada vez más espaciado. Si WhatsApp banea o bloquea el número, se detiene y no insiste.
- Calcula un índice de 0 a 100 con siete señales: sanciones, restricciones, cupo de chats nuevos, mensajes rechazados, cantidad de mensajes, avisos y desconexiones. Vale la peor, no el promedio. Desde 50 es amarillo y desde 80, rojo.
- En amarillo espera el doble entre mensajes y no manda avisos. En rojo, además, los topes bajan a la mitad.
- Todo se ve en Administrar → WhatsApp y los límites se cambian en Configuración.

Los topes y los pesos del índice son una estimación prudente, no números de WhatsApp.

Fuentes: [mensajes masivos](https://faq.whatsapp.com/5957850900902049/?locale=en_US), [cuentas baneadas](https://faq.whatsapp.com/465883178708358?locale=en_US), [baneos temporales](https://faq.whatsapp.com/1848531392146538?locale=en_US), [límite a mensajes sin respuesta](https://techcrunch.com/2025/10/17/whatsapp-will-curb-the-number-of-messages-people-and-businesses-can-send-without-a-response), [límites que informa Baileys](https://baileys.wiki/features/account-limits), [error 463](https://github.com/WhiskeySockets/Baileys/issues/2441).

### Juntadas

- Se arman en la web con todos los detalles, o en el chat con `/juntada crear viernes 21:00 Asado`.
- Pueden tener varios organizadores, y ser para todos o para algunos.
- Se contesta reaccionando a la invitación, con `/voy` y `/novoy`, o en la web.
- Quien organiza la confirma o la suspende, con el motivo.
- **La puerta:** quien organiza abre una pantalla con un QR y una frase absurda, que cambian cada tres minutos para que nadie se registre desde la casa. Quien llega escanea el QR o manda `/llegue` con la frase, y recibe un carnet con su puesto de llegada, un título según la hora y una consigna para cumplir.
- El historial muestra a cuántas fue cada uno, cuántas organizó y cuántas veces dijo que iba y no apareció.
- La web no le habla al bot: deja el aviso en la base y él lo manda cuando se puede.

### Segunda revisión

Se releyó todo lo nuevo buscando errores y cosas de más. Se encontró y se corrigió:

- El bot habría contestado estados y canales que empezaran con `/`.
- No leía los grupos con mensajes temporales.
- Un grupo nuevo no aparecía en la configuración hasta reconectar.
- Después de editar una juntada se veían los datos viejos.
- El menú se cerraba solo si se abría mientras cargaba una página.
- En el celular, el botón de la tabla de usuarios quedaba fuera de la pantalla.
- Tres funciones que ya no usaba nadie.

### Segunda optimización

- **Compresión.** El servidor mandaba las páginas sin comprimir. Con un cambio en el proxy, la de gráficos pasa de 73 KB a 12 KB y el archivo principal de JavaScript, de 213 KB a 81 KB.
- La tabla con los números de cada gráfico se arma recién al abrirla.
- Se revisó cómo busca la base en cada consulta. Las que recorren una tabla entera son sobre tablas de pocas filas o necesitan todas: no hacía falta ningún índice más.

### Mediciones

Con la misma base, antes y después. Los tamaños son sin comprimir.

| Página | Tiempo antes | Tiempo después | Tamaño antes | Tamaño después |
|---|---|---|---|---|
| Inicio | 17 ms | 22 ms | 4,0 KB | 7,6 KB |
| Top | 54 ms | 18 ms | 45,5 KB | 13,3 KB |
| Pala | 53 ms | 23 ms | 49,8 KB | 24,7 KB |
| Gráficos | 55 ms | 33 ms | 195,5 KB | 72,1 KB |
| Campeones | 43 ms | 24 ms | 7,0 KB | 8,6 KB |
| Calendario | 21 ms | 16 ms | 58,9 KB | 20,5 KB |
| Horario | 15 ms | 15 ms | 13,6 KB | 14,7 KB |
| Usuarios | 17 ms | 15 ms | 11,3 KB | 10,4 KB |

El inicio tarda y pesa un poco más porque ahora muestra más cosas. Por la misma razón, el JavaScript y los estilos que baja la página de ingreso pasaron de 207 KB a 231 KB, sin comprimir.

### Qué se comprobó

- 90 pruebas de las reglas y 12 del bot.
- 149 comprobaciones con un navegador: permisos, flujos completos y errores.
- 28 pantallas en computadora y celular, sin errores ni desbordes.
- 170 mensajes de chat contra el bot anterior: 60 contestan distinto y todos son cambios buscados.
- La actualización de la base sobre una copia armada como la real, sin perder ningún top ni final.

Las invitaciones, las reacciones y el QR todavía no se probaron en un grupo real.

### Cambios que se notan en el chat

- Todos los errores empiezan con ❌, y los inesperados ya no muestran detalles internos.
- No se aceptan tops en fin de semana, en el futuro, fuera del cuatrimestre, en días de paro o feriado, repetidos o con una cantidad de personas que no corresponde.
- No se acepta dos veces el mismo final.
- `/register` en un grupo contesta con un link para pedirlo por privado.
- `/imagen` sin nada elige primero la carpeta, así las carpetas chicas también salen.
- `/falta` ya no existe: la reemplazan los horarios y, más adelante, la asistencia.

### Lo que se dejó a propósito

- El cálculo automático del top (`top/calcular.ts`) hoy lo usan solo las pruebas. Es para la etapa de asistencia.
- `pnpm audit` marca 25 avisos. Son de herramientas para compilar la web y de una parte interna de la biblioteca de imágenes: no quedan expuestos.
