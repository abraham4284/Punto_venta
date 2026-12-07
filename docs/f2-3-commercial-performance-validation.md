# F2.3 — Rendimiento transaccional y UX comercial

Fecha: 2026-12-06 (Argentina). Checkout inicial limpio: **dev / d98e9e741df1b1c88d582b19782a8bda4b2f15c4**. Estado: **READY FOR QA**; gate local aprobado, revisión operativa y latencia remota pendientes. Sin commit/push/despliegue, DDL/reset, SQL estático ni sincronización nueva de DB.

## Alcance y autoridad

La solicitud F2.3 autorizó optimización backend/frontend y posteriormente un gate nuevo exclusivamente HTTP/MySQL/navegador en 127.0.0.1:3306, punto_venta_integration_test, NODE_ENV=test, fixtures UUID y limpieza acotada, sin DDL/reset ni destino remoto. No se reutilizó autorización F2.2. Se extrajo en memoria el perfil local comentado de server/.env, se forzó el destino permitido y se verificó preflight; no se modificaron .env/.env.test ni se imprimieron credenciales.

El prompt y capturas son contexto de alcance/operador. Código, tests y documentación vigente gobiernan implementación. Referencias remotas aportadas por operador no fueron consultadas ni promovidas en esta fase. No se conectó a Railway/Hostinger. No se habilitaron campañas web ni comenzó F3.

## Cambios y compatibilidad

- Instrumentación por request de rutas privadas: middleware, espera de pool, barrera UTC, transacción, claim, contexto, prepare/productos/definiciones/ofertas/stock/Decimal, cabecera, detalle/stock, snapshots, pagos, delivery, commit, notificaciones, respuesta y serialización. Server-Timing y X-Operation-Id; logs opcionales sanitizados. CORS mantiene allowlist, con exposición de headers y Timing-Allow-Origin para origen ya autorizado.
- Contexto cliente/política reutilizado solo dentro de la misma transacción; guarda mayorista final y locks conservados. Replay continúa antes de reglas actuales. Versiones/fingerprints v1/v2, Decimal60 HALF_UP, centavos, legacy/Orders y snapshots históricos conservados.
- CALL de detalle secuencial; recoge ID real para cada fila, incluyendo particiones del mismo producto. INSERT de snapshots parametrizado por lotes de hasta50 filas o64KiB JSON, conservando atomicidad. No suposición de IDs contiguos; una fila individual no se divide si supera el umbral.
- Notificaciones esperadas después del commit: IDs físicos únicos, stock actual bloqueado y ordenado, resolución de keys en lote, destinatarios una vez, procedures/dedupe existentes. Transacción propia, rollback y un retry por deadlock/lock-timeout. Replay no repite. Un fallo de avisos no invalida la venta.
- Una conexión poscommit para leer Sale y metadata, secuencial; omite existencia redundante solo tras lectura tenant-safe de Sale. Endpoint HTTP de detalles conserva su comprobación.
- Caja cargada inicialmente; sin GET current adicional antes de quote/commit. Backend conserva lock/validación final; 409 OPEN_CASH_SESSION_REQUIRED permite refrescar solo tras rechazo confirmado. Respuesta incierta mantiene body/key congelados, sin nueva cotización.
- POS combos: caché hasta24 páginas por depósito/búsqueda/página, TTL30s limitado por frontera servidor, dedupe inflight/cancelación y descarte tardío; apertura precargada sin GET redundante. Búsqueda mínimo2/debounce300ms. Diálogo permanece abierto al agregar/editar/quitar A/B; residual físico compartido con sueltos/combos, límites de intenciones/cantidad; cierre Listo/X/Escape y foco restaurado. Sin HTTP de carrito.
- Alta/edición combo: depósito previo a componentes, selección automática solo si único activo, stock real contextual, cantidades/borrador conservados al cambiarlo, desconocido distinto de0 y retry. Selector utilizable en solo lectura. Promociones conservan su hook independiente.

Contrato aditivo: **GET /api/bundles/component-products**, bundles.view AND products.view, sin sales.create. Depósito propio/activo, search/page/limit/ids; maestros y stock, costos solo OWNER o permiso efectivo commercial.costs.view. Sin elevar permisos predeterminados ni persistir depósito en definición. [Contrato completo](contracts.md#f23--lectura-administrativa-de-componentes-y-observabilidad) · [Decisión](decisions.md#adr-017--f23-reducir-viajes-sin-delegar-la-autoridad-económica-2026-12-06).

## Baseline aportado y mediciones comparables

| Fuente | Medición | Alcance |
| --- | --- | --- |
| Captura de operador, hosting | current 995ms; quote2600ms; commit12980ms; products2960ms; bundles2840/2830ms | No repetida aquí; suma current+quote+commit16575ms no es E2E instrumentado. Commit representa aproximadamente78,3% de esa suma. No prueba que Decimal ni locks sean la causa. |
| Baseline instrumentado local | 64 operaciones, antes de optimizar | Misma API/DB de test, 1/3/10/30 físicos, normal/crítico, 1/2pagos, 3 ventas +1replay por combinación. |
| Final local | 72 operaciones | Mismas64 comparables +8 combo/con y sin delivery solo después. |

HTTP medido desde Supertest hasta respuesta completa, milisegundos. Cada celda fresca tiene **n=3**, p50 mediana y p95 rango vecino superior (máximo de3); es una muestra exploratoria, no un percentil estable de hosting. Llamadas driver incluye adquisición SET UTC, SQL y BEGIN/COMMIT; CALL cuenta una invocación, **no SQL interno del procedure**. No equivale necesariamente a paquetes/protocolos MySQL (execute puede preparar).

| Físicos / condición / pagos | Llamadas antes→después | HTTP p50 antes→después ms | HTTP p95 antes→después ms |
| --- | --- | --- | --- |
| 1 / normal /1 | 34→31 | 18,58→17,82 | 21,06→19,19 |
| 3 / normal /1 | 50→33 | 22,42→17,95 | 25,32→20,97 |
| 10 / normal /1 | 106→40 | 41,69→24,51 | 46,82→25,84 |
| 30 / normal /1 | 266→60 | 89,90→38,67 | 104,56→40,12 |
| 1 / crítico /2 | 37→34 | 19,78→17,85 | 21,07→21,94 |
| 3 / crítico /2 | 57→38 | 24,73→21,53 | 26,57→21,72 |
| 10 / crítico /2 | 127→52 | 49,82→28,10 | 52,98→29,69 |
| 30 / crítico /2 | 327→92 | 112,11→53,16 | 125,05→59,60 |

Las restantes combinaciones están en JSON crudo. Replay comparable n16: p50 8,78→7,66ms y máximo9,65→9,41ms, 15→12 llamadas sin efectos repetidos. Combo+sueltos n3: p50 20,88ms; con delivery n3:22,58ms; replay respectivos7,22/7,57ms. **Sin baseline previo comparable de esas dos variantes**.

RTT aproximado a través de SELECT1 con pool+barrera UTC (no RTT de socket puro), tres muestras: antes0,4895/0,3183/0,3135ms; después0,5949/0,3283/0,3229ms. No se simuló RTT SQL WAN ni contención/volumen productivo.

Etapas p50 del caso normal30 físicos/1pago, n3 (ms):

| Etapa | Antes | Después |
| --- | --- | --- |
| UTC acumulada | 15,61 | 0,88 |
| Contexto | 0,49 | 0,54 |
| Prepare | 3,58 | 2,84 |
| Detalles + stock (incluye snapshots) | 26,37 | 17,59 |
| Snapshots (subetapa) | No aislada | 0,65 |
| Notificaciones | 43,14 | 2,57 |
| Lectura Sale | 1,33 | 1,11 |
| Metadata comercial | 1,05 | 0,52 |
| Decimal (dentro de prepare) | 1,39 | 0,96 |
| Transacción económica total | No aislada | 27,39 |
| Serialización | No aislada | 0,15 |
| HTTP backend | 87,54 | 36,45 |

Etapas anidadas/inclusivas: no sumar columnas. sql_execution mezcla servidor/red/esperas; no acredita tiempo de locks aislado. La instrumentación final agrega claim/serialización/transaction_total y mueve inicio antes de CORS; HTTP externo/counters sí son comparables. Decimal no domina este caso; la reducción observada se concentra en viajes redundantes de avisos/snapshots/lecturas. El coste crítico todavía crece por alertas individuales y los30 CALL de detalle permanecen.

## Navegador autenticado y usabilidad

API y MySQL reales aislados; Chrome headless mediante CDP, no mocks de Axios. Vite de prueba solo en loopback4206; fixture100 productos,2 combos,2 depósitos, cliente y usuario de lectura, autenticación real. Escenarios PASSED:

- Alta precargada1/10/50/100:0HTTP por agregar. Veinte cambios con100 líneas y2s de latencia simulada:0HTTP, p50 120,24ms/p95 266,31ms. Con1 línea:0HTTP, p50 49,63ms/p95 51,45ms. La meta <100ms se observa en carrito pequeño, no se acredita para100 líneas.
- Hook anterior F2.1 aislado conservado como baseline:20cambios→20requests de quote iniciados/cancelados, espera tras último2280,74ms con2s simulados. No se presenta como benchmark histórico de página completa ni latencia real de red.
- Abrir combo precargado sin GET nuevo; agregar A/B, aumentar/quitar, mantener diálogo abierto, capacidad compartida, búsqueda1char0requests y2+debounced, limpiar restaura caché. Combo+sueltos118 y global excluye combo116; cliente final bloqueado.
- Listo y Escape cierran con transición y devuelven foco; mobile390 y dark revisados con colores asentados. POS a390/768/1366/1920 sin overflow horizontal en aserciones. Capturas reales archivadas.
- Administración elige depósito antes de resultados, stock A vsB, mantiene nombre/componentes/cantidades al cambiar a depósito sin stock. Usuario solo lectura cambia contexto sin guardar ni ver costo. No grants permanentes.
- Maestro cambia20→21: revisión explícita antes de commit; pérdida de respuesta tras commit, retry exacto sin quote extra; DB contiene una sola Sale21. Solo un GET current inicial durante flujo de cobro, ninguno redundante al confirmar.

## Validaciones ejecutadas

| Check | Resultado y límite |
| --- | --- |
| Frontend node --test scripts/*.test.mjs | PASS542/542, incluida capacidad residual/límites y regresión impresión |
| Backend npx vitest run --config vitest.commercial.config.ts | PASS541/541,19archivos, setupFiles vacío/DB-free inspeccionado |
| Builds client y server | PASS; Vite mantiene avisos de chunk grande/import dinámico inefectivo |
| ESLint frontend archivos TS/TSX/JSX modificados y nuevo hook | PASS; lint global ajeno no reejecutado |
| Gate comercial actualizado con perfil+navegador | PASS32/32,39,50s de runner |
| Repetición navegador con medición pequeña/dark asentado | PASS31, SKIP1 (perfil desactivado deliberadamente);46,35s |
| Git diff --check, rutas/enlaces y status/stat | PASS al cierre; sin escrituras Git |
| Hosting Railway/Hostinger y operación QA/producción | NOT RUN; sin autorización remota ni certificación |

Gate preflight: MySQL8.0.33, sesión+00:00, driverZ, FK checks1, schema/constraints/permisos/procedures Sales14/9 instalados y plan activo. Fixtures UUID/cleanup específico con comprobación de residuos; sin reset ni DDL. Incluye regresiones tenant/permisos, caja ausente/cerrada al commit, v1/v2/legacy, descuentos/tiers/manual/under-cost, devoluciones/anulación, replay/concurrencia, metadata/costos, promociones y EXPLAIN7. Pruebas nuevas verifican IDs no contiguos15/37/80, particiones del mismo producto, chunk100filas, batch normal/crítico/sin stock/concurrencia y fallo seguro poscommit. CORS permitido requiere CSRF, origen denegado no recibe ACAO/TAO.

## Reproducción autorizada e inspección

Desde server, con credenciales **locales privadas** preparadas en el entorno, sin usar la conexión remota activa de .env:

```powershell
$env:NODE_ENV='test'
$env:DB_HOST='127.0.0.1'
$env:DB_PORT='3306'
$env:DB_NAME='punto_venta_integration_test'
$env:FRONTEND_URL='http://127.0.0.1:4206'
$env:FRONTEND_URL_LOCAL='http://127.0.0.1:4206'
$env:F22_QA_ROOT='<directorio absoluto privado de evidencia>'
$env:F23_PROFILE='true'
$env:F23_PROFILE_LABEL='after-final'
$env:F22_BROWSER_QA='true'
npx vitest run --config vitest.commercial-integration.config.ts
```

DB_USER/DB_PASSWORD y secretos test se cargan privadamente, no por chat/log. Requiere SQL F1 ya instalado y plan activo; preflight aborta ante destino incompatible, no instala ni repara schema. El runner existente levanta/cierra API efímera/Vite/Chrome y limpia sus fixtures; el nombre F22 de variables/runner se conserva por compatibilidad. Perfil escribe profile-after-final.json dentro de F22_QA_ROOT. Baseline before se capturó con código anterior instrumentado: ejecutar hoy LABEL=before no reconstruye ese código.

DevTools Network: preservar registro, filtrar current/commercial-quote/commercial y pos/bundles. Carga inicial current1; agregar/editar/borrar carrito0HTTP; apertura con caché0; búsqueda≥2 una llamada tras300ms. Quote solo en validación explícita y commit tras aceptación; error incierto reintenta mismo body/key sin quote. Inspeccionar Server-Timing y X-Operation-Id y correlacionar métricas, sin exportar cookies, datos de clientes ni claves de idempotencia a HAR compartido. COMMERCIAL_TIMING_LOGS=true es opcional; no necesario para headers.

## Artefactos y límites de promoción

Evidencias locales fuera de Git: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f23-commercial/`: profile-before.json, profile-after-final.json, gate-results.json (EXPLAIN/DTO/preflight), gate-final.log, browser-final.log, browser-results.json, client-tests.log y capturas combo-modal-390-dark.png/combo-modal-1366.png/admin-deposit-390.png/POS responsive. Sin credenciales ni cuerpos/keys de venta en reportes; SQL estático EXPLAIN y datos sintéticos no son logs productivos.

Sin SQL nuevo, migración, procedure ni baseline modificado: **no sincronizar DB por F2.3**. Promover primero backend compatible y luego frontend coordinados mediante dev→qa→master con revisión del operador, no automáticamente. Smoke QA con permisos reales, preview/commit/replay y foto histórica; medir hosting caliente con muestra representativa (simple habitual <3s/p95<5s orientativos; combos aparte). Si sigue lento, usar etapas/RTT reales para decidir co-localización/batch posterior, sin asumir Decimal ni introducir procedures nuevos en esta fase.

Rollback coordinado: retirar primero frontend dependiente de component-products y después backend a la pareja anterior; no eliminar ventas/snapshots ni tocar DB. Avisos siguen síncronos y pueden fallar sin revertir venta; **no existe outbox/reconciliación durable ante caída entre commit y aviso**. Locks de avisos pueden competir con operaciones y se reintentan una vez. Caché no reserva stock y commit revalida;100líneas supera meta UX pequeña en esta muestra. Preview original Combo Perfumería/Laly conserva correcciones anteriores pero sigue **sin status/code original confirmado**; no atribuirlo a WHOLESALE_REQUIRED. QA operativa, contención/volumen real, Firefox/Safari e impresión física no certificados por este gate.
