# MTG Companion

Aplicación web independiente para gestionar cartas físicas y llevar los contadores de una mesa de 2 a 4 personas. El vídeo y el audio permanecen en Discord. Interfaz en español con navegación en inglés. No necesita servidor propio.

## Campos de batalla adaptativos

No hay dependencias nuevas. Ejecuta npm run rules y despliega ambas reglas de Firebase antes de usar la actualización en red. El catálogo, los perfiles y la selección se implementan en src/scenes.ts, src/analysis.ts y src/Play.tsx. [Créditos, archivos, resolución y efectos](ART.md) · [Mediciones de Chromium](PERFORMANCE.md).

1. En Decks, abre o crea un mazo. La estimación se guarda con el mazo al crearlo o modificarlo. Los mazos antiguos se actualizan al abrir el editor. Reanalizar incorpora datos enriquecidos después del último análisis. La selección múltiple permite corregir el resultado sin perder la estimación original.
2. En Play puedes dejar la selección vacía, elegir un mazo, escribir comandantes o indicar un tema. El resto de jugadores locales pueden elegir un nombre guardado mediante autocompletado. Usa Preparación de mesa para cambiar tu selección y confírmala antes de iniciar. El indicador Listo es informativo. Se sigue requiriendo ocupar las plazas antes de empezar.
3. En red el envío de votos está desactivado inicialmente. Al consentir se comparten hasta tres identificadores de escenarios con intensidad de 1 a 100 en rooms/{id}/lobby/{asiento}. Son visibles para quienes puedan leer la sala y pueden sugerir una temática. La lista y el perfil no se publican. Mostrar nombres de mazo y comandantes es una decisión independiente. Si se omiten, el daño de comandante del rival se identifica por jugador. El nombre del mazo privado se recupera para el historial con la selección de esa pestaña si sigue disponible.
4. Adaptive usa las preferencias disponibles, normalizadas por el mejor escenario de cada participante. El producto escalar se calcula sobre la distribución de afinidades del mazo. La fracción de participantes con votos ajusta el umbral relativo de candidatos del 68 al 80 % y la concentración del sorteo ponderado. Los tres escenarios recientes reciben un factor de 0,61. Random, o Adaptive sin votos, sortea uniformemente. Manual usa el campo elegido. Cambiar el escenario local antes de crear selecciona Manual. El anfitrión guarda el resultado una vez en la acción start, con modo y versión. No se necesita semilla para reproducirlo. El control de sala permite sustituirlo después.
5. Cada dispositivo controla Auto, Low, Medium o High. Canvas 2D usa un único reloj ambiental, sprites reutilizables, 6/20/44 partículas como máximo y 15/20/30 actualizaciones por segundo. El lado mayor del lienzo está limitado a 320/480/720 píxeles. La imagen de fondo se dibuja a resolución independiente. El modo Auto baja con una media exponencial de intervalos superior a 22 ms tras 3 s y recupera detalle con margen tras 12 s. La pestaña oculta y el movimiento reducido detienen el entorno. Los controles funcionan incluso si falla la imagen o el contexto gráfico.
6. La PWA excluye escenarios y miniaturas de la precarga. La galería carga vistas pequeñas al abrirse, los escenarios visitados se almacenan bajo demanda y sin red se usa un degradado si falta la imagen. El dashboard también utiliza Dark Forest. Las once composiciones nuevas son de 824 × 458 px y pueden perder nitidez en pantallas grandes. Para añadir un escenario, incorpora el WebP y su miniatura, declara los datos, actualiza la versión y regenera y publica las reglas.

### Límites del clasificador

Las reglas trabajan con tipos y texto Oracle en inglés, subtipos, cantidades y sinergias. Se ponderan comandante (35 %, con factor 0,75 para secundarios), densidad de cartas relacionadas (55 %) y coincidencia de color (10 %). La coincidencia de color solo refuerza señales existentes. La confianza es heurística, con máximo del 95 %, y no representa una probabilidad calibrada ni un juicio de legalidad. Algunos nombres desconocidos con comas, textos traducidos, combos indirectos y mazos incompletos requieren corrección. La aplicación no solicita datos externos para clasificar.

Se comprobaron dos [listas publicadas por Wizards](https://magic.wizards.com/en/news/announcements/innistrad-midnight-hunt-commander-decklists), con tres consultas por lotes de validación a Scryfall fuera de la aplicación. Undead Unleashed (Wilhelt, 100 cartas, 75 nombres) produjo Zombies, Tokens y Sacrifice, con Necropolis en primer lugar. Coven Counters (Leinore, 100 cartas, 78 nombres) produjo Humans y +1/+1 Counters, con War-Torn Kingdom y Ancient Grove. Son resultados del algoritmo, no clasificaciones oficiales. No se incorporaron listas ni imágenes de esas cartas al repositorio.

## Avatares y edición de combate

En Profile o Settings elige **Classic Characters** (16 retratos originales de arquetipos de fantasía) o **Fantasy Creatures** (los 18 retratos anteriores) de public/avatars. Los identificadores anteriores se traducen al mostrar el perfil. En **Custom Image** puedes soltar un archivo, abrir la galería o usar la cámara cuando lo admita el dispositivo. Ajusta zoom y posición en los dos ejes, confirma el recorte y pulsa **Guardar**. Cancelar recupera el retrato guardado. Para quitar la foto, elige otro retrato o pulsa Eliminar foto y guarda.

- El procesamiento es local. Se comprueba la firma y la decodificación de PNG, JPEG, WebP y HEIC compatible. Límites de 12 MiB, 36 megapíxeles y 12 000 píxeles por lado. El navegador aplica la orientación y Canvas vuelve a codificar los píxeles sin copiar los metadatos originales. Se guarda un cuadrado de 256 px con máscara circular en pantalla, en WebP o JPEG, inferior a 60 000 bytes antes de Base64.
- El perfil y la foto se guardan juntos en una transacción de IndexedDB para invitados, incluidos los anónimos online. En cuentas permanentes se usa un lote de Firestore con documento privado separado en users/{uid}/avatars/current. La suscripción activa reutiliza la foto mientras navegas. La identidad anónima y el almacenamiento local no sincronizan el perfil entre navegadores.
- En la mesa online cada participante publica solo su retrato en roomAvatars/{roomId}/{uid}. Solo los miembros pueden leerlo. Al desplegar actualiza **firestore.rules y database.rules.json**. Limpiar fotos de salas antiguas requiere retirar también su nodo roomAvatars. Cambiar o eliminar la foto privada no revoca copias compartidas previamente. El historial usa el retrato propio actual y consulta los ajenos al desplegar la partida si sigue teniendo acceso. Si falta la imagen se usa un retrato ilustrado.
- En la mesa, los botones rápidos abren un borrador. Combina variaciones o pulsa la cifra para fijar un valor absoluto. **Apply & Close** confirma, **Cancel** o Escape descartan y **Reset Changes** reinicia el borrador. Enter confirma cuando el foco está en el editor, fuera de controles interactivos. Mostrar y ocultar emblemas es una preferencia visual de la mesa.
- Cada edición genera un evento group con hasta 100 cambios y variaciones enteras de hasta 9999 unidades por campo. En local se relee el estado dentro de la transacción. Online se reserva el siguiente evento inmutable mediante runTransaction sin publicación optimista. Si otra edición ocupa ese lugar se recalculan los incrementos sobre el registro actualizado. Los valores absolutos requieren reconfirmación si cambia la referencia. Deshacer crea una compensación del grupo entero. La crónica y el historial despliegan el detalle. Solo se animan los eventos nuevos.
- Las reglas comprueban membresía, autor, asiento, secuencia, rangos y aritmética. La reproducción del registro comprueba además los saldos reales, los campos duplicados y la compensación completa. Las reglas de RTDB no pueden reproducir todo el historial ni verificar píxeles. La aplicación está pensada para mesas de confianza. Evita mezclar versiones del cliente durante la misma partida. Los historiales antiguos se siguen leyendo.
- No se añaden dependencias ni servicios de pago. Las fotos y los registros consumen cuota de almacenamiento y transferencia. Las pruebas usan Chromium y Firebase Emulator Suite. La captura física y HEIC dependen del navegador y el sistema operativo.

## Actualización visual

La navegación se separa de la mesa en /play/match/:matchId. Usa Play para crear una partida y el icono de ventana para abrir la misma mesa en otra pestaña. En local, el enlace solo identifica la mesa activa en ese navegador y origen. Las pestañas comparten cambios por BroadcastChannel e IndexedDB. Para Discord usa la pantalla completa del navegador o el enlace de una sala online. Las partidas anteriores con cinco o seis personas y las invitaciones antiguas siguen siendo legibles.

- En la mesa, acerca el cursor a HP o enfócalo con Tab para ver ±1 y ±5. Pulsa el valor para editar, con un primer toque de activación en pantalla táctil. El botón + del retrato permite elegir, fijar y ocultar contadores. Monarca e Iniciativa tienen un único titular. Los contadores personalizados se definen en la preparación de la mesa.
- CMD muestra la mayor fuente individual. En Commander el aviso aparece con 21 de una sola fuente. Introduce los comandantes separados por comas. Usa la edición normal si ya descontaste vida, o Aplicar daño y restar vida para anotar las dos cosas juntas.
- Radiación empieza en cero y no elimina a nadie por sí sola. Tras resolver físicamente las cartas, usa Resolver radiación e introduce el número de no tierras. Se descuenta esa cantidad de HP y radiación en un único evento reversible. El reductor rechaza operaciones que dejarían radiación negativa y conserva los eventos sin efecto para auditoría. RTDB valida el tipo y signo de la operación. El saldo se calcula al reproducir el registro ordenado, sin almacenar un segundo contador en el servidor.
- En Match History abre una partida para exportar JSON con acciones y contadores finales. Los efectos de pantalla se deduplican por ID de evento en cada pestaña. No consumen escrituras. Settings y la rueda de la mesa incluyen Low, Medium, High, reducción de movimiento y apagado ambiental. Se respeta la preferencia del sistema. Con el anfitrión se puede cambiar el fondo de la sala. Los fondos personales permanecen en la caché local.
- Los 16 escenarios y los 34 retratos de public/ son ilustraciones originales generadas para este proyecto. Para sustituir un fondo distribuido, conserva el nombre WebP bajo public/scenes/ y recompila. Para uso personal elige Imagen personal y un archivo PNG, JPEG o WebP. No se envía al resto de jugadores.
- Dependencias añadidas: Motion para las transiciones de vida y Cinzel variable de Fontsource, servida localmente. Las partículas usan transformaciones y opacidad CSS. No hace falta un contexto WebGL.
- **Actualiza las reglas de ambas bases de datos** antes de usar este cliente online. Ejecuta npm run rules y sigue la sección de Firebase. No se necesita una migración destructiva. Las fichas anteriores sin el campo metadata siguen admitidas y se completan bajo petición.

## Galería e identificación

La vista de galería agrupa impresiones por identificador, idioma y acabado, manteniendo las fichas individuales. Una ficha sin identificación suficiente se mantiene separada. Pulsa una imagen para ver las ubicaciones, el estado, los mazos, los precios y las caras disponibles. El brillo exterior de foil es decorativo. Para operaciones en bloque usa la vista de inventario. La búsqueda en mi colección nunca consulta Internet.

Al añadir una carta se reutilizan las impresiones ya registradas y la caché local. Usa Buscar otras impresiones para ampliar la consulta, o Actualizar referencia desde la ficha para reparar una imagen. Los campos históricos scryfall, set, number, lang, type, mana, mv, color, identity y text conservan sus nombres. metadata añade un objeto JSON serializado para que XLSX, CSV y JSON conserven el nombre impreso, identificadores, URLs, caras y fecha de identificación. Ninguna imagen se incorpora a Firestore.

La identificación durante una importación es optativa. El archivo se guarda primero. El trabajo posterior puede continuar al navegar dentro de la aplicación. Tras cerrar, cancelar, perder conexión o recibir un error, vuelve a Collection → Completar con Scryfall. Solo se buscan impresiones pendientes con ID o edición y número. No se adivinan ediciones por nombre ni idiomas que no coincidan. Las filas dudosas se conservan para revisión. La API de lotes no acepta idioma en el par edición/número. Para ediciones localizadas, es preferible importar el ID de impresión. Una edición concurrente puede rechazar un lote por revisión obsoleta. Revisa la ficha antes de reintentar.

El [endpoint de colección](https://scryfall.com/docs/api/cards/collection) admite 75 identificadores por petición. La cola respeta los [límites por endpoint](https://scryfall.com/docs/api/rate-limits). Los trabajos grandes deben ejecutarse en una sola pestaña. No se descarga el [catálogo Bulk Data](https://scryfall.com/docs/api/bulk-data) en cada equipo. Para grandes archivos de un catálogo completo conviene preidentificar sin conexión antes de importar. Una importación inicial con identificación posterior puede escribir dos veces cada ficha en Firestore, más un comprobante por lote de importación.

Para las fichas pendientes de otros idiomas, la búsqueda por [edición, número e idioma](https://scryfall.com/docs/api/cards/collector) distingue los identificadores de impresión. Si falta la imagen localizada, se puede usar el escaneo inglés de la misma edición y número. La imagen de referencia se registra por separado en los metadatos. Si Scryfall no tiene una ficha localizada, el resultado inglés no se asigna como su ID. La acción Completar con Scryfall se puede ejecutar sobre fichas ya guardadas. El resumen cuenta fichas, con independencia del número de copias.

Las [imágenes](https://scryfall.com/docs/api/images) se cargan al navegar. La versión de producción añade una caché de hasta 120 imágenes públicas CORS con max-age positivo, con una vigencia máxima de siete días. Los objetos caducados se descartan al acceder y se retiran los más antiguos al superar el límite. Las imágenes que no se han visitado pueden faltar sin conexión. Borrar Cache Storage no modifica ni IndexedDB ni Firestore. Mantén una copia independiente de los datos locales.

## Inicio local

Requisitos recomendados: Node.js 24 LTS, npm, navegador moderno con IndexedDB y contexto seguro (HTTPS o localhost). Para emuladores usa también Java 21 o superior. Las órdenes están escritas para macOS y Linux.

```sh
npm ci
npm run dev
```

Abre la URL de Vite. Sin las cinco variables web de Firebase se activa el modo local. Prueba Collection → Añadir carta, Decks → Crear mazo y Play → Crear local. El primer jugador representa al perfil activo. En la mesa pulsa la cifra para introducir un valor absoluto. El botón − de una ficha con una copia pide confirmación para eliminarla.

El modo local de invitado es **compartido por quienes usen el mismo perfil del navegador y origen**. No sirve de almacén privado en un equipo público. Crea perfiles de navegador distintos en equipos compartidos. Las mesas locales en curso se separan por UID o invitado. La colección de invitado vive en IndexedDB, independiente de cualquier cuenta. La limpieza de datos del sitio la elimina. Haz copias antes de cambiar de dominio.

## Firebase Spark

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/) sin vincular facturación. Registra una app web en Configuración del proyecto. No se necesita Hosting, Storage, Functions ni Analytics.
2. En Authentication → Sign-in method activa Correo electrónico y contraseña, Google (elige correo de soporte) y Anónimo. En Settings → Authorized domains añade localhost para desarrollo real y después el dominio estable de Vercel sin protocolo ni ruta. Revisa las plantillas de verificación y recuperación. El registro envía verificación, se permite usar la cuenta mientras esté pendiente. Vuelve a entrar tras verificar.
3. Crea Cloud Firestore Standard en modo producción, base predeterminada. Elige la región con cuidado, preferiblemente cerca de los jugadores. Crea Realtime Database en modo bloqueado y copia su URL exacta, incluido el sufijo regional.
4. Instala las reglas **antes** de conectar la aplicación. El comando usa la CLI instalada en el proyecto. Sustituye PROJECT_ID por tu identificador. Verifica el destino en consola.

```sh
npx firebase login
npm run rules
npm run security
npx firebase deploy --only firestore:rules,firestore:indexes,database --project PROJECT_ID
```

5. Copia .env.example en .env.local. Asigna VITE_API_KEY, VITE_AUTH_DOMAIN, VITE_PROJECT_ID, VITE_DATABASE_URL y VITE_APP_ID desde apiKey, authDomain, projectId, databaseURL y appId de la app web. Deja VITE_EMULATORS=false. Reinicia Vite. Las variables VITE_ son públicas en el navegador. No introduzcas secretos, claves administrativas ni cuentas de servicio. Limita la clave pública a las APIs y orígenes necesarios tras probar Auth. La autorización se aplica en Firebase.
6. Regístrate en Profile. Settings permite activar la [persistencia oficial de Firestore](https://firebase.google.com/docs/firestore/manage-data/enable-offline) solo para dispositivos de confianza. La sesión de Auth persiste y se debe cerrar al terminar. Desactivar la persistencia no borra datos ya escritos en disco. Para retirarlos borra los datos del sitio después de sincronizar y exportar el contenido local.
7. Si entras con un enlace sin sesión, Auth crea una identidad anónima. En Profile puedes vincularla con un correo nuevo o Google. Entrar con una cuenta existente cambia de identidad y puede perder el acceso a la sala anónima. Usa Migrar colección local tras iniciar sesión para confirmar la copia. Se conservan identificadores locales y se omiten los ya presentes. Las ediciones posteriores en invitado no actualizan lo migrado. No se migran mazos ni historial automáticamente.

## Comprobaciones

```sh
npm test
npm run typecheck
npx playwright install chromium
npm run e2e
npm run security
npm run online
npm run build
npm run preview-test
npm run preview
```

- Las pruebas de dominio usan el soporte de TypeScript de Node 24. Las de navegador aceptan CHROMIUM_BIN si ya tienes un ejecutable compatible. Ejecuta las suites en serie. Los emuladores usan los puertos 8080, 9000 y 9099. Las pruebas web usan 5183 y la de producción 5190. El primer inicio descarga los emuladores oficiales.
- e2e comprueba el modo local en 375 y 1366 px, hojas XLS, XLSX y CSV, reintentos, copia y restauración JSON, mazos, recarga y contadores. security ejecuta reglas con usuarios distintos. online comprueba registro, sincronización multiusuario, aislamiento, importación idempotente, sala con invitado y conversión. Los emuladores usan demo-companion. No apuntan a producción.
- preview-test necesita dist generado sin Firebase para verificar la recarga sin red. LIVE_SCRYFALL=1 npm run preview-test añade una búsqueda real y carga de imagen. El service worker solo se genera en producción. La primera visita necesita conexión y las imágenes externas no se precargan.
- La prueba de 5 000 fichas utiliza respuestas controladas de Scryfall para verificar agrupación en lotes, persistencia y recargas sin consultas. LIVE_SCRYFALL=1 usa la API pública real y necesita acceso a Internet. Comprueba dos ediciones de una carta de doble cara y el caché de una imagen en producción.
- Con Vite activo en 127.0.0.1:5173, ejecuta node tests/frames.mjs para muestrear 180 intervalos de requestAnimationFrame con cuatro jugadores y calidad High. APP_URL permite cambiar el origen. Mide la cadencia del navegador sin interfaz, no los fotogramas físicos presentados en una pantalla ni el rendimiento de Discord.
- Para una sesión manual con emuladores ejecuta npx firebase emulators:start --project demo-companion --only auth,firestore,database. En otra terminal arranca Vite con este .env.local temporal:

```dotenv
VITE_API_KEY=fake-key
VITE_PROJECT_ID=demo-companion
VITE_APP_ID=demo-app
VITE_AUTH_DOMAIN=demo-companion.firebaseapp.com
VITE_DATABASE_URL=https://demo-companion.firebaseio.com
VITE_EMULATORS=true
```

## GitHub → Vercel

Cuando decidas publicar el código en GitHub, comprueba que .env.local y los registros de emulación están excluidos. En Vercel selecciona Add New → Project, importa el repositorio y elige Vite, directorio raíz del proyecto, instalación npm ci, build npm run build, salida dist y Node 24. Configura las cinco variables web para Production y VITE_EMULATORS=false. Deja las previews en local o usa un proyecto separado. Despliega y autoriza el dominio exacto en Auth. Los cambios de variables requieren otro despliegue. vercel.json permite abrir directamente /play/match/:matchId y los enlaces anteriores /play?room=… y otras rutas SPA.

Verifica Google y correo en dos navegadores, el enlace de recuperación, una invitación privada y la conservación del historial después de recargar. Comprueba también un teléfono físico antes de anunciar compatibilidad. [Guía de Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Google Auth](https://firebase.google.com/docs/auth/web/google-signin) · [Firebase CLI](https://firebase.google.com/docs/cli).

## Copias e importación

En Collection pulsa XLSX, CSV o JSON para exportar toda la biblioteca. Usa preferiblemente JSON o XLSX. CSV escapa posibles fórmulas con apóstrofo y puede alterar esos textos. Guarda la copia fuera del navegador. Los archivos contienen notas y ubicaciones privadas. Las copias son de la colección, no de toda la cuenta. Las listas de mazos se exportan aparte en TXT.

Para restaurar selecciona Importar, arrastra un archivo de confianza de hasta 15 MB, elige hoja y revisa el mapa de columnas y las primeras cinco filas. Nombre obligatorio, cantidad entera de 1 a 1 000 000 (1 si falta la columna), precio en EUR, fechas recomendadas AAAA-MM-DD. Usa texto para números de coleccionista con ceros iniciales. Se admiten foil, nonfoil y etched. Se comprueba el formato del nombre, no su existencia en el catálogo. Busca en Scryfall desde la ficha para elegir una impresión y completar datos. No se hace una búsqueda masiva automática de cada fila.

Las coincidencias comparan nombre, edición, número, ID Scryfall, idioma, acabado, conservación y ubicación. Completa edición y número o ID antes de fusionar versiones ambiguas. Separar crea fichas independientes. Sumar conserva la ficha de destino y suma las cantidades. Sustituir reemplaza el contenido coincidente con la última fila. Si hay varias fichas idénticas previas, se usa una de ellas. La restauración no borra el resto ni enlaza de nuevo mazos a fichas recreadas.

Conserva el mismo archivo, asignación y política para reintentar tras un corte. Cada lote de 200 fichas guarda su comprobante en la misma operación atómica. Los lotes anteriores permanecen si falla uno. Forzar otra importación ignora la protección para una restauración deliberada y puede duplicar cantidades. Una importación remota necesita conexión para consultar comprobantes. Procesamiento de hojas en memoria del navegador, sin acceso permanente al archivo.

## Arquitectura y seguridad

- src/store.ts separa el invitado local de Firestore. users/{uid}/settings/profile almacena identidad y preferencias, settings/i… los comprobantes, collection, decks y matches los datos privados. Las reglas comprueban propietario, estructura, rangos y revisión. Las cantidades usan incrementos atómicos. Si dos dispositivos editan una ficha, la revisión obsoleta se rechaza. Reabre la ficha y aplica los cambios sobre la versión actual. El borrado explícito prevalece sobre ediciones concurrentes. Espera al indicador Sincronizado antes de cerrar. La caché en memoria no sobrevive al cierre.
- Firestore mantiene un listener por área privada por sesión para evitar lecturas completas en cada navegación. Se desconectan al cambiar de cuenta o desmontar. El historial usa páginas de 50 para calcular estadísticas completas. La biblioteca se carga entera una vez por sesión para filtros combinados y estadísticas, con grupos de 36 en la galería y páginas de 36 en inventario y carga diferida de imágenes. Una recarga o reconexión puede volver a consumir lecturas. El índice de ended es automático. Se excluyen los mapas payload de la indexación.
- src/Play.tsx y src/game.ts gestionan una mesa. La URL contiene un UUID aleatorio. **Cualquiera con el enlace y una identidad de Firebase, incluso anónima, puede leer la sala**. Comparte el código solo con los participantes. Los datos públicos incluyen UID, alias y código de avatar. El nombre del mazo y los comandantes se comparten solo si se marca la opción correspondiente en este cliente. Las salas antiguas pueden contener esos datos. No uses datos sensibles en esos campos. No se publican correos de Auth ni la lista del mazo.
- rules.mjs genera database.rules.json. Edita el generador y ejecuta npm run rules antes de probar o publicar. RTDB deniega listar salas. La incorporación reserva asiento y UID juntos. El anfitrión inicia con todos los asientos, gestiona turnos, corrige contadores y finaliza. Cada participante modifica solo sus contadores y lanza sus propios dados. La presencia usa onDisconnect por conexión.
- El estado se deriva de acciones inmutables con hora del servidor y desempate por clave. Un nuevo incremento nunca sustituye al anterior. Deshacer compensa el último cambio de contador propio sin alterar el resto. Reiniciar establece una nueva base conservando la cronología. Los dados usan aleatoriedad del navegador, sin arbitraje antitrampas. No se implementa un motor de reglas de Magic. Las comprobaciones de mazos son orientativas.
- Cada dispositivo guarda únicamente su historial privado. No existe un administrador que escriba en cuentas ajenas. Si alguien sale antes del cierre, la app intenta recuperar la sala al volver al mismo navegador con su UID, o puede reabrir el enlace. El historial no se puede garantizar para quien no vuelve a conectarse. El documento final debe caber en 1 MiB. No hay transferencia del anfitrión ni caducidad automática. Retira salas antiguas desde la consola una vez confirmados los historiales.
- Scryfall usa espera de 450 ms, peticiones en serie con al menos 560 ms entre el final de una petición y la siguiente por pestaña, caché de consultas de 24 horas y pausa de al menos 30 segundos ante HTTP 429. Los precios son instantáneas orientativas en euros. Las fichas sin precio quedan excluidas. Se guardan referencias a imágenes sin redistribuir archivos. [Política de acceso](https://scryfall.com/docs/faqs/i-m-having-trouble-accessing-the-scryfall-api-or-i-m-blocked-17).

## Presupuesto operativo

Objetivo de 0 € para uso personal con Spark y Hobby dentro de cuotas. Comprueba el consumo agregado del proyecto antes de invitar más grupos.

| Servicio | Cuotas relevantes |
| --- | --- |
| [Firestore](https://firebase.google.com/docs/firestore/quotas) | 1 GiB, 50 000 lecturas, 20 000 escrituras y 20 000 eliminaciones por día, 10 GiB de salida al mes |
| [Realtime Database](https://firebase.google.com/docs/database/usage/limits) y [tráfico](https://firebase.google.com/docs/database/usage/billing) | Spark permite 100 conexiones simultáneas, 1 GB almacenado y 10 GB descargados por mes |
| [Authentication](https://firebase.google.com/docs/auth/limits) | Hay cuotas separadas para altas, recuperación y verificación. Solo se usan correo, Google y anónimo. No actives SMS ni Identity Platform para esta configuración |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 100 GB de transferencia rápida y 100 despliegues diarios. [Uso personal no comercial](https://vercel.com/pricing) |

Ejemplo de capacidad: diez cargas completas de 5 000 fichas ya sumarían 50 000 lecturas sin contar perfiles, mazos ni historial. Los planes gratuitos pueden interrumpir servicio al agotar cuotas. No actives facturación para resolver errores sin revisar consumo. Las reglas no sustituyen un límite global de frecuencia frente a abuso. Para una apertura pública evalúa App Check, monitorización de cuotas y una política de retención.

Proyecto independiente de aficionados, sin afiliación ni respaldo oficial de Wizards of the Coast. Magic: The Gathering y sus ilustraciones pertenecen a sus titulares. Datos e imágenes consultados mediante [Scryfall](https://scryfall.com).
