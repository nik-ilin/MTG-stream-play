# Auditoría gráfica

Chromium headless con Playwright y Vite Preview en macOS, compilación de producción. Una muestra por configuración, en páginas nuevas de 820 px de alto. El ancho de 390 px es un viewport emulado. No se midió Discord, una GPU física ni el consumo total del equipo. Las pruebas son comparaciones locales y tienen variación de ejecución. La prueba de 90 segundos no demuestra estabilidad durante horas.

Reproducción con Node 24, npm run build y node tests/audit.mjs medicion.jsonl. Usa CHROMIUM_BIN para indicar un Chromium instalado, LONG=1 para ejecutar solo la pasada de 90 segundos y ARENA=forge para cambiar Dark Forest. El archivo de salida se amplía con cada pasada. baseline.jsonl corresponde al motor anterior, adaptive.jsonl a la primera versión con Canvas y optimized.jsonl a la versión con resolución reducida. El ajuste posterior del selector de mazos locales no afecta al bucle gráfico.

El guion pulsa incrementos rotativos en los asientos, abre y confirma un editor cada 1,7 s y observa tareas largas con PerformanceObserver. Performance.getMetrics del protocolo DevTools registra tiempo acumulado de tareas, JavaScript, estilos, layout y heap JS. Tracing registra eventos de pintado, raster, composición, DrawFrame y DroppedFrame. Los intervalos de requestAnimationFrame miden disponibilidad del hilo de interfaz, no la tasa de presentación efectiva de pantalla. Los eventos de compositor incluyen capas y no equivalen uno a uno a fotogramas físicos. Los tiempos de raster pueden solaparse en hilos distintos. CPU ×4 significa ralentización por DevTools. La variante flat desactiva filtros, sombras y desenfoques en conjunto.

|Versión|Jug.|Ancho|Modo|CPU|s|rAF/s|p95 ms|p99 ms|DrawFrame/s|DroppedFrame|Tareas >50 ms|Heap MB inicial→final|Animaciones DOM al inicio|
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|
|baseline|2|390|Low |1|5|60.1|16.7|16.8|60.0|2|0|6.197 → 7.08|9|
|baseline|3|1366|Medium |1|5|53.5|33.3|50|53.8|40|0|6.339 → 7.625|22|
|baseline|4|1366|High |1|6|53.0|33.4|49.9|53.3|52|0|6.663 → 7.376|40|
|baseline|4|1366|High |4|6|51.7|33.4|50.1|53.0|62|1|6.609 → 8.465|40|
|baseline|4|1366|High flat|1|6|53.6|33.3|33.4|53.8|45|0|7.284 → 8.025|45|
|baseline|4|1366|Medium long|1|90|53.9|33.3|50|53.9|635|0|6.711 → 6.801|22|
|adaptive|2|390|Low |1|5|59.9|16.8|16.8|52.2|16|0|6.838 → 8.075|2|
|adaptive|3|1366|Medium |1|5|59.9|16.8|16.8|53.4|19|0|7.461 → 8.296|3|
|adaptive|4|1366|High |1|6|59.9|16.7|16.8|54.2|37|0|7.74 → 8.899|3|
|adaptive|4|1366|High |4|6|58.6|16.8|33.3|54.2|37|1|7.668 → 8.227|3|
|adaptive|4|1366|High flat|1|6|59.9|16.8|16.8|54.0|37|0|8.343 → 9.456|8|
|adaptive|4|390|Auto |4|8|59.6|16.8|16.8|54.8|25|1|8.072 → 9.449|3|
|adaptive|4|1366|Auto long|1|90|60.0|16.7|16.8|53.0|589|0|7.645 → 7.689|3|
|optimized|2|390|Low |1|5|60.1|16.7|16.8|53.0|24|0|6.888 → 7.995|3|
|optimized|3|1366|Medium |1|5|59.8|16.8|16.8|54.4|16|0|7.489 → 8.205|4|
|optimized|4|1366|High |1|6|59.8|16.7|16.8|54.7|34|0|7.699 → 9.333|4|
|optimized|4|1366|High |4|6|58.9|16.8|16.8|54.3|34|1|7.766 → 8.82|4|
|optimized|4|1366|High flat|1|6|60.0|16.8|16.8|54.5|34|0|8.379 → 9.469|9|
|optimized|4|390|Auto |4|8|59.5|16.8|16.8|54.9|29|1|7.79 → 8.688|4|
|optimized|4|1366|Auto long|1|90|60.0|16.7|16.8|53.0|588|0|7.923 → 7.339|4|

|Versión|Jug.|Modo|CPU|Tareas ms/s|JS ms|Layouts|Estilos|Paint ms|Raster ms|Commits|
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|baseline|2|Low |1|47|18|19|313|22|397|400|
|baseline|3|Medium |1|56|16|19|282|23|468|404|
|baseline|4|High |1|62|21|25|336|28|564|464|
|baseline|4|High |4|246|87|24|330|112|560|460|
|baseline|4|High flat|1|56|24|25|339|16|288|426|
|baseline|4|Medium long|1|53|256|346|5061|418|8400|7616|
|adaptive|2|Low |1|60|27|19|250|27|534|608|
|adaptive|3|Medium |1|91|27|19|252|25|539|610|
|adaptive|4|High |1|155|41|25|291|29|590|730|
|adaptive|4|High |4|607|161|26|293|116|599|710|
|adaptive|4|High flat|1|151|42|25|290|17|314|728|
|adaptive|4|Auto |4|304|153|32|427|226|1062|962|
|adaptive|4|Auto long|1|147|558|355|4252|451|9306|10810|
|optimized|2|Low |1|60|29|19|255|28|504|576|
|optimized|3|Medium |1|73|29|19|260|26|666|610|
|optimized|4|High |1|101|43|25|298|30|713|730|
|optimized|4|High |4|424|169|26|297|135|587|704|
|optimized|4|High flat|1|96|44|25|297|17|313|728|
|optimized|4|Auto |4|249|170|35|431|243|1060|960|
|optimized|4|Auto long|1|94|555|355|4258|457|9184|10808|

## Interpretación

Con cuatro jugadores en High bajaron las animaciones DOM y los intervalos largos de interfaz. La resolución reducida rebajó el tiempo de tarea frente a la primera implementación Canvas. La versión anterior con menos efectos aún utiliza menos tiempo de tareas y, en algunas pruebas, menos raster. Desactivar las sombras y filtros en bloque redujo el coste de raster, especialmente al abrir el editor. Se retiró el desenfoque de fondo del diálogo en la mesa y se mantuvieron las sombras de los retratos. Low no garantiza una mejora en el número de eventos descartados. En equipos que siguen perdiendo fluidez se pueden apagar los efectos ambientales.

En la pasada larga, la frecuencia de callbacks se acercó a 60 por segundo y el compositor registró unos 53 DrawFrame por segundo. El motor Auto acabó en High. La versión inicial carecía de Auto y usó Medium. El heap final es una instantánea sensible a la recolección de basura.

Inspección de React y Firebase: el temporizador actualiza su propio componente cada segundo, Motion se usa en cambios de vida y la cola de impactos avanza por temporizadores. La suscripción RTDB de sala todavía entrega instantáneas de la sala y el reductor vuelve a leer su registro cuando cambian estas instantáneas. El lienzo no suscribe listeners Firebase ni publica fotogramas en React. No se instrumentaron commits internos del reconciliador de React. Commit en la tabla es un evento de Chromium. Las pruebas de emuladores se ejecutan por separado y no están incluidas en estas cifras.

## Prueba de combate en la versión final

Tras separar las colas por asiento y diferenciar los gráficos de runas, portal y engranajes, se ejecutó STRESS=1 ARENA=forge node tests/audit.mjs stress.jsonl. El guion selecciona Infernal Forge mediante el selector local, configura cuatro jugadores en High a 1366 × 820 y solicita un incremento cada 400 ms durante 30 s. El observador contó 73 inserciones de efectos de combate con un máximo simultáneo de tres. El contador mide elementos insertados, no transacciones en Firebase.

- 59,98 callbacks/s, p95 de 16,7 ms y p99 de 16,8 ms. 1802 eventos DrawFrame. No se recibió ningún evento DroppedFrame, lo que no prueba que cada fotograma alcanzase la pantalla.
- Cero tareas largas. Tiempo acumulado en tareas de 6,015 s, incluyendo 440 ms de JS. 395 layouts y 2093 recálculos de estilos.
- Heap JS inicial de 7,27 MB y final de 11,91 MB. La traza incluye ediciones del registro, diálogos y animaciones. Se necesitarían instantáneas de objetos retenidos después de varias horas para evaluar fugas.
- Las comparaciones baseline, adaptive y optimized se tomaron antes de separar las colas de asientos. Su cadencia de 1,7 s ya espaciaba los efectos de 1,08 s. El escenario, la carga y la duración de stress son diferentes.
