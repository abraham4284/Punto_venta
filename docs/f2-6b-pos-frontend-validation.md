# F2.6-B — Frontend POS Cajora

Fecha: 2026-12-11, Argentina. Base `dev/5023241abf166cf8c6c7501ee1194f1b50e6d897`, árbol inicial limpio, sin cambio de rama. Se implementó B1–B3 en este workspace. **B4 VITRUNO no implementado**: `catalogo-web` no está en los roots del workspace ni junto a este checkout. No se inventó acceso ni se modificó otro repositorio. [Traspaso B4](f2-6b-vitruno-handoff.md).

## Estado anterior y alcance

Brief del operador: F2.6-A DEV5023241 y QA c7450efd (PR211), API QA SUCCESS; frontend QA PENDING al consultar; master observado976c043 todavía F2.5. DB Local/Test/Producción sincronizadas según operador. Son datos aportados, no inspección remota de Codex ni prueba de producción; HEAD local sí coincide. No se repitieron gates backend, no SQL, migración, DB real, deploy o Git de escritura. La autorización de integración F2.6-A no se reutilizó para B.

## Cambios y motivos

- Modal: borrador separado de término enviado y página. Solo Enter o Buscar consultan, mínimo2 caracteres, normalización trim/espacios/case/acentos existente. limit30; IDs siguen admitiendo100. No debounce ni filtro local sobre páginas autoritativas de producción; el modo sin onSearch conserva lista explícita para consumidores locales/tests históricos. Abrir/escribir/borrar/cerrar no descubre productos. Al editar se ocultan resultados anteriores y se cancela la búsqueda. Retry y paginación explícitos, cache por instancia de sesión/tenant/usuario/permisos/depósito/consulta/página, acotada24 páginas, máximo30s/frontera comercial. Dedupe in-flight y generación/abort contra respuestas viejas.
- Selección a través de páginas/búsquedas; stock restante descuenta demanda de productos y combos. Validación al agregar no hace clamping silencioso. Si el estado actual rechaza la selección, conserva el modal y cantidades. Enter del input solo busca, botones conservan acción nativa, fila enfocada permite agregar, Escape cierra, Tab queda dentro del diálogo, foco vuelve al disparador. Ignora IME y repeat. Footer permanece visible.
- Scanner: Axios BUSINESS a `/sales/pos/products/by-barcode`, solo idDeposit y string barcode. Tipo discriminado found/product; no fallback genérico. Ceros/case conservados, ausencia distinta de stock0, ambigüedad/depósito/error de red. Campo se limpia al aceptar intención; respuesta antigua nunca borra un código nuevo ni mueve foco. Cola FIFO32 incluyendo activa; overflow con aviso, sin debounce. Lecturas iguales siguen siendo intenciones distintas, lookup compartido y caché exacta fresca. Un consumidor serial aplica contra el estado más reciente con flushSync de la mutación: la siguiente lectura ve cantidad, tier y combos actualizados. Sin quote ni GET por cantidad.
- Caché de entidades hasta600, protege seleccionados, compartida por respuestas de modal/combos/IDs/scanner. Frescura por entidad con asOf/frontera y reloj monotónico anclado conservadoramente al inicio de la petición. No se renueva al leer o agregar al carrito. Fallos/ausencias no se cachean. Reset/vaciar/venta completada invalidan; sesión/depósito/caja/epoch y desmontaje cancelan cola y anuncian descartes. Respuestas anteriores no mutan otra venta. Invalidación durante refresh devuelve descarte explícito. Refresh por foco se coalesce y se difiere durante cola; precarga de combos no bloquea scanner. Revisión/F9/confirmación bloqueadas con pendientes, commit/resultado incierto impiden nuevas lecturas.
- Carrito: wrapper único min-w-0/w-full/overflow-x-auto, encabezado y filas en el mismo canvas min880px desde lg, mismas columnas para PRODUCT/BUNDLE. Variante móvil apilada sin duplicar controles. Foco por teclado en región con nombre accesible; scrollbar sin ocultar. Descuento global/avisos fuera. Nombres y códigos wrap, importes conservados. No se cambian pagos, entrega, economía Decimal/v3, idempotencia ni contratos backend.

## Evidencia reproducible

[JSON de navegador y muestras](f2-6b-pos-browser-evidence.json). `client/scripts/f26b-pos-qa.html` y JSX son entrada aislada, no importada por router ni build productivo: Axios adapter sintético,65 productos, códigos alfanuméricos, producto stock0, nombres/montos largos y combo de stock compartido. Sin petición a API/DB real. `?full=1` monta CreateSalePage real con proveedores/router y maestros sintéticos; modo normal monta hooks/componentes reales y checkout de fixture. Runner Chrome CDP local y capturas en artefactos `f26b-pos` de esta sesión; Chrome/Vite detenidos en finally. Se inspeccionaron capturas desktop1366 y móvil375. Copias baseline temporales retiradas del repo tras medir; originales conservados en artefactos y disponibles en SHA base.

Antes/después usan el mismo adaptador y fixture. Secciones originales de hook/modal/panel para baseline, no una reconstrucción histórica de toda la página. Por ello las mediciones del helper lookup **no equivalen** al tiempo total del scanner viejo (que también podía usar products.find local sin TTL).

| Medición local simulada | Antes | Después |
| --- | --- | --- |
| Escribir término y esperar420ms, sin submit | 1 GET descubrimiento | 0 GET |
| Submit nuevo | Consulta legacy≤100 | 1 GET limit30 |
| Página anterior fresca | — | 0 GET |
| Lookup frío n5, demora artificial80ms | mediana82,60ms /1 GET | mediana83,30ms /1 GET |
| Bytes lookup de un producto (fixture) | 641 | 586 |
| Dos lookups simultáneos de mismo código, sin caché | 2 GET | 1 GET |
| Helper nuevo con entidad exacta fresca | — | 0 GET, muestra0ms a resolución del reloj |

No se declara mejora de latencia fría: el mock impone el mismo retraso. No se interpreta0ms como latencia física nula. En página completa, un Enter→incremento frío midió274,95ms con220ms artificiales (n1, incluye sondeo/frames del driver); no es baseline comparable ni p95. No hay Server-Timing de servidor en un adaptador en memoria. Objetivos hosting cache<100ms/búsqueda<1s/scanner<500ms pendientes de medición representativa del operador.

## Pruebas ejecutadas

- `node --test scripts/pos-search-scanner.test.mjs`:19 PASS, sin DB/red. Transporte exacto, FIFO/duplicados, límite32, formato/ceros, cancelación/late response/nueva venta, fallo sin retry automático, rechazo sin éxito falso, estado actual, TTL/fronteras monotónicas y residual Decimal de varios combos.
- `node --test scripts/*.test.mjs`:607 PASS. Incluye suites económicas, precios manuales, mayorista, contratos comerciales e idempotencia anteriores. No se cambiaron expectativas históricas para aprobar.
- Chrome headless, componentes reales+Axios mock:16 escenarios agrupados PASS. Incluye0GET al teclear, submit30, caché/página/selección, Enter no agrega, respuesta tardía, vacío/error/retry, doble submit1GET, FIFO repetidos/distintos, stock0/case/409, reset/red no cacheada, residual compartido combo y perfil de lookup.
- Chrome página CreateSalePage real+Axios mock:5 escenarios agrupados PASS. FIFO y refresh por foco coalescido; sin robo de foco al abrir modal; F9 no cotiza/confirma carrito parcial; vaciar aborta respuesta tardía; scan frío. Cero POST en esa ejecución. Fixtures no constituyen gate autenticado de API ni venta real.
- Matriz modal/carrito:1280×720,1366×768,1280×600, equivalente CSS zoom125% (1024×480),1920×1080 y375×812. Footer alcanzable, documento sin overflow horizontal; encabezado y filas alineados; región desplazable cuando no cabe y quitar/total accesibles; controles manuales expandidos. Mobile apilado sin remount por ancho. No lector HID físico ni Safari/Firefox.
- `npm run build` PASS (tsc -b + Vite); warnings previos de chunk grande e imports dinámicos inefectivos conservados. ESLint acotado a fuentes modificadas y test nuevo:0 errores; JSX del harness ignorado por configuración existente (no se declara lint de ese archivo). No lint global ni backend innecesarios.

## Límites, despliegue y rollback

Cajora B1–B3 listo para revisión/QA; fase F2.6-B global permanece parcial por B4. Gate HTTP/MySQL autenticado nuevo de B no ejecutado ni autorizado; QA local usa mocks. Compatibilidad real API/backend, caja/permisos con sesión real y hosting deben verificarse antes del rollout. Evidencia backend A conserva su propia fecha/alcance y no se suma como suite B.

Operador confirma backend F2.6-A disponible y compatible antes de servir scanner nuevo; API antigua no tiene degradación automática. Coordinar despliegue manual backend A → frontend Cajora → catálogo B4 cuando esté implementado; QA/master y despliegue los realiza operador. No SQL para B. Rollback frontend a SHA verificado anterior mantiene ruta general soportada por A; si se revierte A/procedure, coordinar primero consumidores y SQL mínimo del operador. No reset, caché persistente ni datos a migrar.

Archivos principales: modal, usePosCatalog, API/types, helpers cola/frescura/residual, useScanQueue, useSales, ProductEntrySection, CreateSalePage y CommercialPOSPanel. [Contrato de consumo](contracts.md#f26-b--consumo-pos-cajora). Cierre verificado en dev:15 archivos tracked modificados y8 nuevos sin agregar (23 archivos), sin cambios en server/ ni client/text.txt. Diff tracked227 inserciones/182 eliminaciones, más los nuevos helpers/hooks/tests/harness/evidencias. `git diff --check` PASS;263 rutas Markdown locales sin faltantes y JSON válido. Sin commit/push.
