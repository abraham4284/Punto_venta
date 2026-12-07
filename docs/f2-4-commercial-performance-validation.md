# F2.4 — Menos latencia de confirmación y buscador correcto

Cierre: **2026-12-07, READY FOR QA**. Inicio/preflight baseline el2026-12-06. Base verificada limpia **dev/4713cfffbffe08cccbcd59df7ddf528ee76478f6**; referencias QA/master del prompt son información aportada, no consulta remota nueva. Sin commit/push/deploy ni cambios a client/text.txt.

## Cambios concretos y compatibilidad

Buscador: texto actual normalizado nombre/barcode, exacto de barcode prioritario y filtrado local inmediato; nunca muestra página previa sin filtrar. Resultados separados de entidades por scope usuario/negocio/permisos/depósito/búsqueda/página, máximo24páginas/600entidades; TTL30s limitado por frontera de vigencia. Remoto≥2caracteres con debounce280ms, paginación incluso con coincidencias locales si cobertura incompleta. Catálogo pequeño completo solo omite remoto si página inicial fresca contiene explícitamente todos los registros contados. Estado pending/error por clave, abort/dedupe y descarte de respuestas/errores tardíos; selección explícita y cantidades conservadas entre consultas. Stock0 se distingue de datos de otro depósito; Enter sobre opción inválida no agrega ni cierra el picker.

Precarga, escáner y búsqueda tienen requests independientes. Una prueba expuso que cancelar el picker podía abortar el refresco de contexto y bloquear cobro: corregido separando preload. Refresco/contexto invalida cache; búsqueda activa vuelve a consultar al finalizar carga sin sustituir texto. Sin carga completa indiscriminada, N+1 ni HTTP por edición del carrito.

Cobro: revisión local explícita y un POST normal **/api/sales/commercial pricingVersion3**. expectedEconomy version1 incluye tier, breakdown, físicos/centavos, reglas/revisiones, composición/asignaciones, stock relevante, descuentos, envío y totales, sin costo/reloj ni firma pretendida. Schema estricto y acotado; comparación canónica no se limita al total. Snapshot persistido proviene únicamente del resolver servidor. Se resuelve una vez bajo la transacción de escritura con los mismos locks/guards Sales, cash, tenant, cliente, mayorista y pagos. Se conservan Decimal.js60/ROUND_HALF_UP y redondeos v2.

Rechazo confirmado revierte claim/economía y puede solicitar quote v2 excepcional para nueva revisión/aceptación. No mantiene locks mientras decide el operador. Incertidumbre conserva cuerpo/UUID exactos y replay previo a reglas actuales, sin quote ni fallback legacy. Conflicto de expectativa/intención con misma key se rechaza. Quote/commit v1/v2 y algoritmos de huellas antiguos sin cambio, igual que Orders, históricos, foto del combo, comprobantes, devoluciones y anulación.

Lecturas POS: barcode ya viene en productos; se retira SELECT extra. Depósito se verifica una vez dentro de la misma lectura consistente, manteniendo validación por defecto en stock() para commit y otros callers. No se cambia barrera UTC ni se paralelizan queries sobre una conexión. Respuesta Sale/metadata poscommit se conserva: la muestra no justifica reemplazar el DTO persistido por una reconstrucción del borrador.

[Contrato estricto y códigos](contracts.md#f24--confirmación-directa-aditiva-y-búsqueda-pos) · [ADR-018](decisions.md#adr-018--confirmación-directa-con-expectativa-del-operador-2026-12-07).

## Mediciones comparables

Observaciones del operador: F2.2~16,58s hosting; F2.3~10s Railway/Hostinger y~5–7s entorno local. **No son benchmarks controlados ni Server-Timing remoto**. No atribuimos esos10s a Decimal, locks o proveedor. Test loopback/MySQL pequeño no representa DB WAN ni el entorno local observado por el operador.

Perfil enfocado, misma configuración/escenario,3ventas frescas por caso más1replay por caso, una caja/un pago/stock normal. Antes: quote v2 +commit v2. Después: commit v3. El quote de preparación del fixture después se usa para construir una expectativa conocida **fuera del intervalo medido**, no se presenta como flujo frontend sin quote; el navegador independiente prueba ese flujo con datos precargados. No se repitió matriz histórica1/3/10/30×crítico×pagos ni todas las capturas.

| Escenario | HTTP de confirmación | Driver SQL confirmación | p50 antes→después ms | p95 antes→después ms |
| --- | --- | --- | --- | --- |
| 1físico normal/1pago | 2→1 | 44→31 | 23,53→18,25 | 25,92→18,87 |
| 3físicos normales/1pago | 2→1 | 46→33 | 24,15→18,94 | 24,38→20,34 |

Antes suma duración HTTP quote+commit del mismo intento; después solo confirmación directa. **n3 por celda; p95 vecino superior = máximo3**, no percentil estable. Commit aislado antes16,57/17,74ms frente a18,25/18,94ms después: no afirmamos aceleración intrínseca del commit; ahorro verificable de una resolución/HTTP y13llamadas en camino de confirmación. Driver incluye SET UTC y BEGIN/COMMIT, CALL cuenta una invocación sin sus instrucciones internas ni paquetes de prepare.

Etapas p50 del **commit de3físicos** (ms), no incluye quote antes:

| Etapa | Antes | Después |
| --- | --- | --- |
| http_backend | 15,82 | 16,72 |
| prepare | 1,50 | 1,76 |
| decimal (anidado) | 0,19 | 0,23 |
| details_stock (incluye snapshots) | 2,34 | 2,31 |
| transaction_total | 10,29 | 10,25 |
| notifications | 1,70 | 1,68 |
| response_sale | 0,97 | 0,99 |
| response_metadata | 0,35 | 0,37 |
| pool_wait | 0,08 | 0,09 |

Etapas anidadas/inclusivas, no sumarlas. SQL execution mezcla servidor/red/esperas; no mide locks aislados. RTT aproximado SELECT1 con pool+UTC, antes0,6117/0,4441/0,4310ms; después0,9174/0,4947/0,7762ms, no socket RTT puro. No se introdujo latencia SQL simulada.

Catálogo POS autenticado: productos16→14llamadas driver (8→6lecturas propias), bundles20→18 (12→10lecturas propias), eliminando barcode separado y chequeo de depósito duplicado; antes registrado en evidencia F2.3, después en browser-results.json. Son contadores, no comparación controlada de latencia histórica de carga. Commit conserva31/33llamadas; no se descartan guards por ahorrar consultas.

## Navegador enfocado y gate real

Autorización nueva F2.4 explícita del operador, exclusivamente127.0.0.1:3306 / punto_venta_integration_test / NODE_ENV=test, preflight, UUID/cleanup acotado, sin DDL/reset/remoto. Sandbox inicial devolvió EACCES antes de fixtures; la misma ejecución autorizada se reintentó con permiso de red local. No se cambiaron .env/.env.test ni se publicaron secretos. Preflight MySQL8.0.33, sesión+00:00/driverZ, FK1, SQL/permisos/procedures instalados y plan activo. Cleanup verificó cero tenants/usuarios del prefijo y FKs preservadas.

Chrome headless +CDP, API/MySQL reales, harness existente/Vite loopback4206. Fixture102productos (100precargados),2depósitos y combos. No mocks de Axios. CDP introduce2s de latencia HTTP en búsquedas y confirmación; también retiene respuesta A e inyecta un503 de búsqueda para probar retry. Resultados finales:

- Texto auriculares muestra solo coincidencia local en **36,01ms** (incluye despacho+2requestAnimationFrame); remoto añade producto fuera de primera página aun existiendo coincidencia local. Local vacío/remoto existente muestra Buscando productos, no falso vacío.
- A→B con respuesta A retenida, borrar texto, error/retry y selección explícita preservada: PASS. DepósitoB muestra mismo producto con stock0 y Enter no lo agrega; regresar aA recupera stock correcto. Barcode exacto/Enter: PASS. Captura product-search-local.png inspeccionada, sin rediseño general.
- Confirmación normal automatizada revisión→éxito **2105,51ms**, una muestra con2s HTTP simulados, un POST v3,0quote/current previos. Incluye acciones automatizadas de revisión, sin tiempo humano de decisión. No es p95 ni hosting remoto; post-éxito puede refrescar Customers.
- Precio20→21 tras precarga: POST409 sin venta, quote excepcional, revisión explícita; no cobra otro total automáticamente. Pérdida de respuesta del commit aceptado y retry conservan body/key exactos, sin quote adicional; nueva key solo tras rechazo confirmado. DB final dos ventas20/21, sin duplicados. Sin excepciones JS.

Gate económico nuevo cubre simple, promoción+línea/global, combo+producto, pesables, primera compra mayorista QUANTITY con precio manual y ascenso atómico, cambios compensados de maestros (total igual), composición/regla/revisión, stock, costos/consentimiento, caja, pago inválido, tenant ajeno y concurrencia/replay/conflicto. Regresiones existentes v1/v2/legacy, snapshots/retornos/anulación y permisos permanecen en la misma suite. Orders no fue modificado ni se reejecutó su gate independiente.

## Checks y reproducción

| Check | Resultado |
| --- | --- |
| Client node --test scripts/*.test.mjs | PASS575/575 |
| Server npx vitest run --config vitest.commercial.config.ts | PASS551/551,19archivos; configuración/imports DB-free inspeccionados |
| Builds npm run build client/server | PASS; avisos Vite de chunks/imports dinámicos previos |
| ESLint archivos frontend TS/TSX modificados+nuevos helpers | PASS; lint global ajeno no repetido |
| Gate vitest.commercial-integration.config.ts +perfil+navegador | PASS38/38,21,92s de runner final; cleanup/FKs PASS |
| Diff/check, status/stat, enlaces/rutas | PASS al cierre; sin Git de escritura |
| SLA Railway/Hostinger, revisión operativa QA | NOT RUN / pendiente operador |

Pruebas cliente incluyen equivalencia real contra resolve/directExpectation del servidor (25combinaciones válidas de tier/modo/cantidad y5incompatibles), pesables/promoción/manual, descuentos/asignaciones y cambios compensados. Nuevas unit backend validan schema sin costos/firma, límites, mismatch sin Sales, replay previo a stock/costo y consentimiento. Los reintentos del runner previos detectaron selector Cancelar ambiguo, precarga abortada y Enter inválido cerrando el modal; corregidos antes del PASS final, no se cuentan como aprobados.

Para repetir **con autorización vigente y credenciales locales privadas cargadas en proceso**, desde server:

```powershell
$env:NODE_ENV='test'
$env:DB_HOST='127.0.0.1'
$env:DB_PORT='3306'
$env:DB_NAME='punto_venta_integration_test'
$env:FRONTEND_URL='http://127.0.0.1:4206'
$env:FRONTEND_URL_LOCAL='http://127.0.0.1:4206'
$env:F24_FOCUSED='true'
$env:F23_PROFILE='true'
$env:F23_PROFILE_LABEL='after'
$env:F22_BROWSER_QA='true'
$env:F22_QA_ROOT='<directorio absoluto privado de evidencia>'
npx vitest run --config vitest.commercial-integration.config.ts
```

DB_USER/DB_PASSWORD y secretos test se cargan privadamente; no usar destino remoto activo de .env. SQL instalado/plan activo requeridos: el gate no instala/repara schema. El label before sobre código nuevo no reconstruye baseline. Evidencia fuera de Git en `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f24-commercial/`: profile-before.json/profile-after.json, final.log, browser-results.json, gate-results.json, client-tests.log y product-search-local.png. No cookies, cuerpos/keys de venta ni clientes reales en reportes.

DevTools: preservar Network y filtrar pos/products/current/commercial-quote/commercial; buscar y teclear rápido, comprobar coincidencias actuales/partial y pagination; confirmar venta tras revisión local:1POST v3,0quote/current previo. Rechazo confirmado puede generar quote; retry incierto debe repetir body/key sin quote. Inspeccionar Server-Timing/X-Operation-Id por request, sin sumar etapas anidadas ni compartir HAR con datos sensibles.

## Decisión SQL, rollout y límites

**Sin sincronización adicional**: ningún schema/procedure/baseline/manual SQL modificado ni ejecutado. Batch de detalles no preparado: details_stock~2,31ms en3líneas no domina; el caso histórico30líneas F2.3 indica crecimiento, pero no justifica ampliar esta mejora habitual sin perfil remoto. Outbox no implementada: notifications~1,68ms local, falta medición remota para justificar persistencia. Se mantiene await, dedupe y limitación de recuperación durable ante caída poscommit documentada en F2.3. Relectura de Sale preservada por fiabilidad de DTO/replay.

Desplegar coordinadamente backend que admitev3 **antes** de frontend, sin mezclar instancias viejas durante activación. QA operador debe repetir simples/combos calientes con muestra representativa y revisar Server-Timing/RTT reales; objetivo habitual≤5s y p95≤5s no acreditado por loopback. Si no alcanza, identificar etapa dominante antes de decidir batch/outbox/co-localización. Firefox/Safari, volumen/contención productiva e impresión física no certificados aquí; combo tiene validación funcional, sin benchmark antes/después equivalente de latencia en esta fase.

Rollback: retirar frontend v3 primero y restaurar pareja backend compatible con v1/v2, sin borrar ventas/snapshots ni alterar datos. Conservar backend v3 hasta drenar/reintentar intentos pendientes v3: volver antes a backend viejo impediría resolverlos desde ese cliente. No promover master ni desplegar automáticamente. Preview original Perfumería/Laly sigue sin status/code confirmado y no se atribuye a WHOLESALE_REQUIRED. No F3 ni campañas públicas.
