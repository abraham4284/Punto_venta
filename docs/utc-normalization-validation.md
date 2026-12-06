# Normalización temporal UTC integral — validación 2026-12-06

> Actualización posterior (2026-12-06): DEPLOYED / DB SYNCHRONIZED según operador, con smoke manual reportado. Las secciones originales conservan el estado al implementar; sus pendientes de rollout quedan sustituidos por la actualización operativa al final. Gate real UTC/EXPLAIN, diagnóstico Express y contraste histórico independiente NO ACREDITADOS. F1 comercial nueva no está incluida.


## Estado y alcance

| Gate | Estado |
| --- | --- |
| Implementación y auditoría fuente | IMPLEMENTED |
| Tests aislados, typecheck, builds y lint acotado | DB-FREE VALIDATED |
| Navegador con fixtures UTC / Tucumán / Tokyo, 390 y 1366 px | PASSED (sin API/DB) |
| HTTP/MySQL real, sesiones efectivas, defaults y EXPLAIN | PREPARED / NOT RUN |
| QA integrada | READY FOR QA condicionado a entorno y autorización |
| Producción | NOT READY FOR PRODUCTION; bloqueos históricos y gate real |

Checkout inicial limpio: `dev`, HEAD `e7587bd` (`feat(sales): permitir precio manual en ventas minoristas y mayoristas`). No se cambió rama ni se hizo commit/push. La presencia del precio manual en HEAD verifica código local, no su despliegue. Los hashes remotos y mediciones/export del prompt son evidencia de entrada del operador; no se consultó GitHub ni DB. No se ejecutó SQL, migración, suite conectada, reset ni modificación histórica.

## Causa y decisiones

La interpretación argentina de DATETIME provenía de una confirmación anterior del operador (ADR-012), sin medición de Express. NOW de sesión, driver y typeCast local no compartían contrato. El frontend podía volver a cambiar el día usando la zona del navegador. La medición phpMyAdmin UTC y los exports sugieren UTC, pero no certifican históricos completos ni el pool de aplicación. ADR-014 supersede el contrato anterior y conserva esa trazabilidad.

Instantes DATETIME UTC y API ISO Z; calendario BUSINESS `America/Argentina/Tucuman`. Se conservan fechas civiles y calendario SaaS UTC por separado. Sin librería temporal, configuración por tenant, cambio de tipos, defaults ni datos. La [auditoría temporal](utc-temporal-audit.md) registra matriz de campos, writers/readers, semántica, usos conservados, 103 columnas / 43 tablas / 61 defaults / 14 on-update y bloqueos históricos. Es inventario de fuentes, no de routines productivos.

mysql2 instalado 3.22.4: `timezone: 'Z'` gobierna codec/serialización; `SET SESSION time_zone = '+00:00'` gobierna NOW/defaults. La barrera en `utc-pool.ts` espera ese SET en **cada checkout** de query, execute y getConnection; reciclar/reconectar/reset no la saltea. Falla de inicialización destruye conexión y no ejecuta consulta de aplicación. Se inspeccionaron las rutas reales promise pool y codecs mysql2. No se usa listener async fire-and-forget, SET GLOBAL ni dateStrings global. El adaptador `businessDateTimeQuery` conserva nombre por compatibilidad interna y ahora solo pasa `{sql}`: ninguna interpretación argentina oculta.

Sales y Purchases capturan una sola referencia del servidor para número y cabecera/created_at. SQL recibe string UTC con segundos (schema DATETIME(0)); el truncado explícito evita redondeo del driver. El helper admite precisión 3 cuando se pide y rechaza fracciones mayores; no hay DATETIME(6) en schema actual. Pagos, cancelaciones y eventos posteriores conservan su propio reloj. Fingerprint y fecha pública de alta no se alteran, replays no renumeran ni repiten efectos. Número SUB usa calendario UTC SaaS; VTA/CMP usan fecha BUSINESS.

Dashboard pasa fronteras de 12 meses/años IANA a JSON_TABLE; usa rangos en sale_date, sin YEAR/MONTH sobre UTC para clasificar BUSINESS. Una consulta MIN/MAX tenant obtiene extensión histórica; años disponibles mantienen inclusión histórica de estados y año actual. Metrics/top/pagos/actividad conservan reglas económicas. Alternativa CONVERT_TZ rechazada para no requerir tablas de zonas de Hostinger; no se suman tres horas manualmente.

Orders y Caja transforman filtros civiles a límites UTC, con fin exclusivo. Caja conserva fin inclusivo de un instante explícito mediante +1 ms; día civil incluye todo el último día. `scheduledAt` local BUSINESS se convierte una vez a ISO; backend admite ISO con zona o legado datetime-local y rechaza fechas/horas inválidas, gaps y ambigüedades. Auth calcula refresh por duración de días de 24h. Suscripciones conservan períodos civiles UTC y validación de calendario; pago manual muestra UTC. Histórico manual sin referencia independiente sigue bloqueando activación.

## Archivos por módulo

- Núcleo: `server/src/db/db.ts`, `utc-pool.ts`, helpers business-time/business-datetime-query y validaciones temporales compartidas.
- Sales/Purchases: services, tipos internos, numeradores y procedures; tickets HTML usa zona explícita. El camino compartido de alta cubre Order → Sale.
- Dashboard, Orders, Caja/rendiciones: límites, agrupación y firmas SQL coordinadas.
- Auth BUSINESS/Platform, SaaS: duración UTC, validación de períodos y entrada/presentación explícita.
- Frontend: helpers comunes; Sales/Orders/Delivery transforman programaciones; Caja, Stock/comprobantes, Customers, legal/notificaciones/importación y Platform presentan zona explícita conservando layout y formato previo.
- SQL: seis fuentes y baseline derivado; diagnóstico operador, script manual de verificación y gate real preparado. Sin DDL de tablas ni updates de datos.

No cambian importes, descuento, stock, política AMOUNT/QUANTITY, overrides RETAIL/WHOLESALE, tenant/actor, permisos, estados ni catálogo-web separado. Los mappers continúan recibiendo Date y JSON conserva nombres/nulls. Fechas ISO públicas cambian a la interpretación UTC correcta: todo consumidor externo de esas fechas debe respetar Z, sin offset adicional.

## Matriz mínima comprobada sin DB

| Instante UTC | Calendario Tucumán |
| --- | --- |
| 2026-12-04 23:59:59Z | 04/12 20:59:59 |
| 2026-12-05 00:00:00Z | 04/12 21:00 |
| 2026-12-05 02:59:59Z | 04/12 23:59:59 |
| 2026-12-05 03:00:00Z | 05/12 00:00 |
| 2026-12-05 03:30:00Z | 05/12 00:30 |
| 2026-12-01 02:59:59Z / 03:00:00Z | Noviembre / Diciembre |
| 2027-01-01 02:59:59Z / 03:00:00Z | 2026 / 2027 |
| 00:07:52Z / 01:12:38Z / 15:38:24Z del 05/12 | 04/12 21:07:52 / 22:12:38 y 05/12 12:38:24 |

También: bisiestos/inválidas, nulos, rangos abiertos/invertidos, fracciones, mismo reloj/número, replay tras medianoche, calendario SaaS y expiración, scheduled local/ISO, política DST de rechazo (helper con America/New_York). Procesos Node TZ UTC / America/Argentina/Tucuman / Asia/Tokyo, tanto core como codec mysql2 texto/binario y front. Inicialización con sesión simulada +09:00, espera, fallo, reciclado/reset y reconexión; esto **no prueba** una sesión MySQL real.

## SQL y firmas exactas

Los seis archivos canónicos son los scripts manuales de actualización: reimportación completa, sin runner nuevo ni migración estructural 010. Conservar DELIMITER. Baseline generado para DB limpia, nunca sobre una base con datos. Las firmas afectadas/verificadas por diagnóstico son:

```sql
sp_create_sale(
IN p_idBusiness INT,
  IN p_idUser INT,
  IN p_sale_number VARCHAR(50),
  IN p_idempotency_key VARCHAR(64),
  IN p_idCustomer INT,
  IN p_idDeposit INT,
  IN p_idCashSession BIGINT,
  IN p_subtotal DECIMAL(18,2),
  IN p_discount_total DECIMAL(18,2),
  IN p_total DECIMAL(18,2),
  IN p_observation VARCHAR(255),
  IN p_idOrder INT,
  IN p_delivery_fee DECIMAL(18,2),
  IN p_recorded_at_utc DATETIME
)
```

```sql
sp_get_sales(
IN p_idBusiness INT,
  IN p_limit INT,
  IN p_offset INT,
  IN p_idDeposit INT,
  IN p_idPaymentMethod INT,
  IN p_status VARCHAR(20),
  IN p_saleNumberSearch VARCHAR(50),
  IN p_startDate DATETIME,
  IN p_endDate DATETIME,
  IN p_paymentStatus VARCHAR(30),
  IN p_deliveryStatus VARCHAR(30),
  IN p_settlementStatus VARCHAR(30)
)
```

```sql
sp_create_purchase(
IN p_idBusiness INT,
  IN p_idUser INT,
  IN p_purchaseNumber VARCHAR(50),
  IN p_idempotencyKey VARCHAR(64),
  IN p_idSupplier INT,
  IN p_subtotal DECIMAL(18,2),
  IN p_discountTotal DECIMAL(18,2),
  IN p_total DECIMAL(18,2),
  IN p_observation VARCHAR(255),
  IN p_details JSON,
  IN p_recorded_at_utc DATETIME
)
```

```sql
sp_get_purchases_by_business(
IN p_idBusiness INT,
  IN p_limit INT,
  IN p_offset INT,
  IN p_status VARCHAR(20),
  IN p_idSupplier INT,
  IN p_idDeposit INT,
  IN p_purchaseNumberSearch VARCHAR(80),
  IN p_startDate DATETIME,
  IN p_endDate DATETIME
)
```

```sql
sp_get_dashboard_metrics(
IN p_idBusiness INT,
  IN p_todayStart DATETIME,
  IN p_tomorrowStart DATETIME,
  IN p_monthStart DATETIME,
  IN p_nextMonthStart DATETIME
)
```

```sql
sp_get_dashboard_charts_and_lists(
IN p_idBusiness INT,
  IN p_monthBoundaries JSON,
  IN p_monthStart DATETIME,
  IN p_nextMonthStart DATETIME,
  IN p_currentYear INT,
  IN p_yearBoundaries JSON
)
```

```sql
sp_order_list(
IN p_business INT, IN p_status VARCHAR(20), IN p_customer INT, IN p_deposit INT, IN p_fulfillment VARCHAR(20),
  IN p_search VARCHAR(160), IN p_from DATETIME, IN p_to DATETIME, IN p_limit INT, IN p_offset INT
)
```

```sql
sp_cash_session_list(
IN p_idBusiness INT,
  IN p_limit INT,
  IN p_offset INT,
  IN p_idCashRegister INT,
  IN p_idUser INT,
  IN p_status VARCHAR(20),
  IN p_startDate DATETIME,
  IN p_endDate DATETIME
)
```

```sql
sp_cash_settlements_list(
IN p_idBusiness INT,
  IN p_limit INT,
  IN p_offset INT,
  IN p_collectorUserId INT,
  IN p_startDate DATETIME,
  IN p_endDate DATETIME
)
```

| Cambio | Caller vigente | Compatibilidad |
| --- | --- | --- |
| create_sale 13 → 14; append p_recorded_at_utc | sales.service createSaleWithinTransaction; alta directa y conversión Orders | Incompatible con callers anteriores |
| create_purchase 10 → 11; append p_recorded_at_utc | purchases.service createPurchaseService | Incompatible con callers anteriores |
| charts 5 → 6; p_year reemplazado por p_monthBoundaries, append p_yearBoundaries | dashboard.service | Incompatible con caller anterior |
| order_list 10, p_from/p_to DATE → DATETIME | orders.service | Nueva semántica de límites UTC exclusivos |
| cash_session_list 8 / cash_settlements_list 6 | cash-sessions / cash-settlements services | Misma aridad; fin exclusivo y binds UTC |
| get_sales 12 / get_purchases 9 / metrics 5 | services correspondientes | Aridad igual; límites ahora UTC |

Tests/fixtures de callers actualizados; no existe contrato de fecha cliente nueva. La suite de conversión verifica la aridad y efectos compartidos. No se infiere compatibilidad de instancias backend antiguas por firmas de lectura estables.

## Pruebas ejecutadas

Desde `server`:

- `npm run typecheck` y `npm run build`: PASS.
- `node node_modules/vitest/vitest.mjs run --config vitest.business-time.config.ts --reporter=dot`: **439 tests, 14 archivos, PASS**. Config DB-free verificada sin setup de integración, pool/config mocks. Incluye regresiones mayoristas/override, devoluciones, conversión/idempotencia/rollback y catálogo; no reemplaza suites económicas/auth conectadas.
- `npm run db:build-baseline` y `npm run db:validate-baseline`: PASS estático. SHA-256 generado `8572a10bbeecc6a6579f665e042c642002a827d5b3cec4539c3bb38bf958d3cc`. No ejecución/sintaxis SQL validada contra motor real.

Desde `client`:

- `npm run build`: PASS; avisos Vite de tamaño de bundle e imports dinámicos inefectivos conservados.
- ESLint invocado con los `.ts/.tsx` modificados obtenidos por `git diff --name-only`: PASS, sin lint global ni ocultar deuda ajena.
- `node --test scripts/business-date.test.mjs scripts/sale-price-override.test.mjs scripts/wholesale-pricing.test.mjs scripts/wholesale-price-visibility.test.mjs scripts/sale-print.test.mjs scripts/sale-returns.test.mjs`: **245 tests, PASS**.
- Chrome headless real + Vite y Axios simulado: seis combinaciones (3 zonas × mobile 390 / notebook 1366). Componentes reales SaleFilters, SaleTable desktop/cards, RecentSalesTable, PurchaseTable, SalePrintContent y PurchasePrintDocument con fixtures ficticios. Horas 21:07/22:12/12:38 estables, filtro date cambia y request conserva YYYY-MM-DD, datetime-local 04/12 21:15 emite exactamente 05/12 00:15Z, sin overflow horizontal ni excepciones JS. Es QA de componentes, no navegación end-to-end autenticada ni API/DB.

Artefactos de QA fuera del repo: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/utc-normalization/` (qa.json, seis PNG, harness y script CDP). Harness temporal removido del checkout después de validar; procesos propios detenidos. No se verificó papel físico, Safari/Firefox, impresión desde API real ni fuente de imágenes real.

Validación final documental: enlaces relativos/rutas, `git diff --check`, `git status --short` y `git diff --stat`. No se modificó client/text.txt ni archivos de secretos.

## Diagnóstico y gate real — PREPARED / NOT RUN

Solo tras autorización explícita y destino verificado. El diagnóstico no es endpoint público. Desde server y con variables del ambiente ya configuradas por operador, sin imprimirlas:

```powershell
npx tsx src/db/tools/diagnose-utc.ts
```

Usar fuente tsx: dist no copia SQL. El script abre el pool real nuevo, registra ISO/zona Node y driver real, mide query/execute/getConnection, destruye su propia conexión y readquiere para probar reconexión. SQL de lectura mide NOW/UTC_TIMESTAMP/session/global/system, offset, versión y coincidencia de DB esperada; SET SESSION solo afecta sus conexiones. Compara cuerpos normalizados y nombres/tipos ordenados (JSON usa alias LONGTEXT solo si VERSION identifica MariaDB) de nueve routines con fuente; falta de permisos/mismatch no se presenta como éxito. No revela credenciales, SQL completo instalado ni config íntegra. Antes del cambio, capturar también medición equivalente **desde la versión Express actualmente instalada**, sin cambiar su sesión, para establecer evidencia de origen: el nuevo pool demuestra su propia convención, no la del backend anterior. [SQL de lectura manual](../server/src/db/manual/utc_normalization_verify.sql) complementa pero phpMyAdmin no sustituye el pool.

Gate aislado autorizado, desde server:

```powershell
npx vitest run --config vitest.business-time-integration.config.ts
```

Prerrequisitos: loopback explícito (localhost/127.0.0.1/::1), DB exacta `punto_venta_integration_test`, NODE_ENV=test impuesto por config; credenciales administradas fuera de evidencia pública. No copiar producción ni inferir destino por nombre. Operador prepara DB de test con schema/procedures actuales, permisos y plan de suscripción activo que requieren fixtures. Es preparación separada autorizada; el gate no crea/reset DB ni aplica DDL.

Preflight rechaza DB/host incorrectos, exige driver Z, sesión +00:00/offset cero y nueve firmas/cuerpos vigentes antes de fixtures. Fixtures UUID, dos tenants y cleanup restringido a sus IDs con FKs activas. Altas HTTP Sales/Purchases con clock de test controlado, valor persistido/ISO/número, replay tras medianoche, venta por conversión/replay, rollback de stock insuficiente y aislamiento. Dataset UTC sintético con COMPLETED/CANCELLED y fronteras mantiene pruebas de conteos/paginación/paridad de dashboard, historial y meses. Conexión ensuciada +09:00, múltiples adquisiciones, destroy/reconexión y defaults/on-update UTC se comprueban contra DB.

EXPLAIN extrae SELECT exactos de fuentes de historial y dashboard, reemplaza parámetros por binds y registra key/possible_keys/type/rows/Extra, incluidos COUNT, pagos y JSON_TABLE mensual/anual. Fixtures pequeños pueden elegir ALL legítimamente; revisar planes y cardinalidad representativa antes de sugerir índices. Índices actuales por tenant/fecha se conservan; no se agrega índice sin evidencia. Ningún plan ha sido ejecutado aquí.

El gate preparado fue typechecked, pero motor/versión/permisos, HTTP real, FKs/cleanup, locks/concurrencia, SQL runtime y planes **siguen sin demostrar** hasta ejecución autorizada. Adjuntar salida, versión, timezone efectiva, firmas, resultados y cleanup como evidencia cuando se ejecute; no convertir el estado a PASSED por compilación.

## Rollout y rollback coordinados

1. Revisar conjunto en dev → QA. Confirmar por ambiente históricos de Sales/Purchases contra registros independientes de la hora de creación, en distintos períodos y fronteras (referencias del operador o equivalentes). NOW de phpMyAdmin y coincidencia número/fecha no bastan; un pago posterior no demuestra hora de registro. Revisar también sesiones/expiraciones, períodos y pagos SaaS manuales, scheduled_at y legal effective_at, además de escritores/importadores externos. Históricos locales/mixtos bloquean consumidores: diagnóstico y reconciliación aparte, sin UPDATE heurístico.
2. Verificar versión MySQL 8 / MariaDB 10.6+ (JSON_TABLE), permisos y fuente de verdad de routines. Respaldo verificable de datos **y definiciones realmente instaladas** (incluidas características/definer/grants). Backup basado solo en HEAD no prueba versión instalada.
3. Con autorización y DB test verificada, suspender tráfico incompatible y drenar procesos/jobs en vuelo. Importar seis fuentes completas en orden sales, purchases, dashboard, orders, cash_sessions, cash_settlements; desplegar backend/frontend compatibles como unidad y reanudar tras diagnóstico/gate. DROP/CREATE tiene commit implícito: no prometer rollback transaccional ni cero interrupción. No desplegar primero el pool global aislado ni mezclar instancias de aridad anterior.
4. Ejecutar gate real, revisar planes, QA autenticada y contrato de ambos servicios API si comparten DB. catalogo-web externo no fue cambiado: verificar consumidores temporales si usan timestamps; no inventar ajuste comercial adicional.
5. Solicitar aprobación del operador para ventana productiva solo después de evidencia histórica y QA. Repetir respaldo/destino/sesión y cambio coordinado, sin GLOBAL timezone. Primero smoke de lectura de operaciones conocidas: historial/dashboard/ticket. Observar próxima venta/compra real del operador; no crear operaciones productivas de prueba automáticamente. Frontera comercial no observada queda pendiente.
6. Si falla, detener tráfico y restaurar **definiciones instaladas respaldadas y código compatible juntos**. No desplazar fechas ni renumerar, y conservar nuevas operaciones. Código anterior puede volver a presentar UTC como argentino: restaurar versión no garantiza corrección temporal. Si hay mezclas, aislar y resolver con evidencia separada; no declarar rollback completo hasta validar compatibilidad temporal.

## Commit propuesto (texto; no ejecutado)

`fix(core): normalize UTC persistence and business timezone handling`

Normaliza driver y sesiones MySQL a UTC con inicialización esperada y fail-closed. Comparte instante servidor en Sales/Purchases y numeración comercial; traduce filtros y agrupación Dashboard por límites IANA. Unifica presentación y programación, preserva períodos SaaS y duraciones auth. Actualiza procedures/baseline, auditoría, ADR y documentación de rollout. Agrega regresiones DB-free, QA multi-zona y gate HTTP/MySQL preparado, pendiente de autorización y contraste histórico antes de producción.

## Actualización operativa informada — 2026-12-06

Según el contexto de auditoría remota aportado para F1: DEV `5930181819e4919c06e9d387a9f893c2a0d11551`, QA `1d9dd65bbdd4346904601200817d84ca6777fc10` y MASTER `0a34fbecd003cdbd17114155878866279e388364`, árbol común `827e50bbee6a7226d5e58602c8046fd74f6ddbde`; PR #198/#199 promovidos y Railway SUCCESS de Cajora API/frontend y API VITRUNO. No es una consulta remota ejecutada por Codex en esta fase. El checkout local inicial F1 limpio en dev / 5930181 sí fue verificado.

Operador confirma UTC y precio manual RETAIL/WHOLESALE **DEPLOYED**, pruebas manuales satisfactorias y DB Local / Test/QA / Producción **DB SYNCHRONIZED**, incluidos sales, purchases, dashboard, orders, cash_sessions y cash_settlements UTC. Sustituye los pendientes anteriores de aplicación/despliegue de esas dos funcionalidades. No acredita gate HTTP/MySQL/EXPLAIN UTC, medición de sesión Express, contraste histórico independiente ni fronteras reales: **NO ACREDITADOS**, permanecen pendientes. Pruebas DB-free/builds/QA de la implementación anterior conservan sus evidencias y fechas originales; esta confirmación no significa que se repitieron. ADR-014 sigue vigente. F1 comercial nueva no está desplegada ni sincronizada por esta confirmación.
