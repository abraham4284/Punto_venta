# F1 comercial backend — validación 2026-12-06

> Actualización vigente 2026-12-06: gate real F1 **21/21 PASS**, MySQL 8.0.33 local de test y cleanup verificado. F1 desplegado/sincronizado según operador. La tabla siguiente conserva el estado histórico de entrega original; ver actualización F2 al final.

## Estado histórico de entrega

| Gate | Estado / evidencia |
| --- | --- |
| Persistencia, dominio, APIs y flujo económico | IMPLEMENTED |
| Pruebas aisladas | DB-FREE VALIDATED: 520/520, 17 archivos |
| Typecheck/build backend | PASS |
| Baseline canónico | Generado y validado estáticamente |
| HTTP/MySQL, migración, locks, EXPLAIN y cleanup | REAL GATE PREPARED / NOT RUN |
| QA | READY FOR QA condicionado a preparación/autorización de DB test y despliegue |
| Producción/master | NOT READY FOR PRODUCTION; sin SQL F1 aplicado/despliegue/gate real |

Checkout inicial limpio, rama dev, HEAD `5930181` coincide con referencia aportada. No Git de escritura/commit/push/cambio de rama, SQL ejecutado, conexión DB, migración, reset o despliegue. `client/` y catálogo externo no cambiaron. No se afirma que build/mocks demuestren motor ni QA autenticada.

## Cierre anterior y discrepancias resueltas

El contexto del operador informa auditoría remota DEV5930181 / QA1d9dd65 / MASTER0a34fbe, tree común827e50b, PR198/199 promovidos y Railway SUCCESS de Cajora API/frontend/API VITRUNO. El operador confirma UTC y precio manual DEPLOYED, DB Local/Test/QA/Producción sincronizadas y smoke manual satisfactorio. Se registra como evidencia aportada, sin consulta remota/DB por Codex ni inventar resultados. Checkout local sí verificado. Se actualizaron tasks, state, UTC validation/audit, override validation, contracts, DB README/database y ADR conservando evidencia original.

Gate UTC HTTP/MySQL/EXPLAIN, diagnóstico efectivo de Express, contraste histórico y fronteras reales NO ACREDITADOS; no se cerraron. Los 439/245 tests anteriores no se atribuyen a la auditoría remota; esta fase volvió a ejecutar backend como regresión, sin ejecutar frontend. Confirmación de sincronización anterior NO incluye F1, migración010 ni nuevo cuerpo Sales. ADR-014 sigue vigente: UTC/driverZ/barrera +00:00 e IANA BUSINESS, sin refactor temporal.

## Auditoría y decisiones efectivas

Anclajes revisados: schema002..005, seeds/permisos/roles, Sales shared helper/validaciones/mappers/procedures, precio manual/mayorista AMOUNT/QUANTITY, Orders/conversión, Returns/pricing, caja/pagos/delivery/cancelación, ticket/dashboard, notificaciones y Storefront/config/public DTOs. Único writer de detalles activo es sp_create_sale_detail_and_discount_stock; fixture sale.fixture escribe detalles sintéticos con costo nullable deliberado. No otros writers productivos sin cubrir encontrados.

- Dos definiciones separadas (bundle/promotion), sin products ficticios, stock propio o cambio de maestros. Defaults enabled/published false; sin activar campañas antes de consumidores compatibles.
- Resolver puro Decimal con acceso DB parametrizado reusable desde quote/venta y helpers públicos. Clock servidor único; ventanas UTC semiabiertas, no cron ni offset manual.
- Quote valida tier/stock sin promover cliente/reservar. Commit revalida bajo locks, exige referencia de precio/stock, y llama createSaleWithinTransaction. Precio manual solo explícito y conserva prioridad; no reinterpretar payload legacy.
- Mayoristas reutilizan applyWholesalePricing con dryRun que mantiene checks/locks y omite todos los writes. Umbrales usan cantidades físicas y maestros, nunca importe cobrado. No segunda calificación por metadata.
- Reparto por mayores restos, desempate idProduct y hasta dos unitarios centesimales por componente. No descuento contable artificial; suma neta exacta, incluidos qty>1/sobrantes. Expansión máxima100, componentes30. Si no representable con positivos, error claro. Conflicto de redondeo de carrito pesable se rechaza en el contrato nuevo, no altera legacy.
- Snapshots por detalle/grupo/regla y costo de catálogo bajo lock en todo detalle nuevo (legacy/nuevo/Order). Históricos NULL desconocido, sin backfill. Costo de grupo derivable de sus filas físicas, sin duplicar asientos. Nuevo GET protegido agrega metadata/costo; GET legado conserva físicos y no filtra costo.
- Idempotencia comercial tiene huella de intención y claim propio; no se inventa fingerprint legacy. Replay precede a resolver, no depende de hora/costo/quote nuevo. Claves comerciales no se recuperan desde legacy/Order. Sin catch genérico de duplicado que enmascare otro error.
- Público conserva precios maestros y agrega ofertas separadas/tiempo servidor. Capacidad suma armado completo por depósito; ningún desglose/costo privado. Consultas batch y paginación SQL, no N+1 público; combos leen definición/componentes en snapshot REPEATABLE READ de una sola transacción y preservan orden SQL de página. Cache-Control:no-store; F3 debe respetarlo en SSR/CDN y revalidar antes de WhatsApp.

Decisión ADR-015 y [contrato/handoff F2/F3](../server/docs/commercial-pricing.md) documentan endpoints/JSON/errores/permisos, flags, precisión, ventanas, snapshots y limitación deliberada de Orders. No se creó placeholder de F2/F3.

## Mapa de archivos y SQL

| Grupo | Cambios |
| --- | --- |
| `server/src/modules/businesses-app/commercial` | Tipos, Zod estricto, resolver/helpers, CRUD/previews, acceso batch, quote/commit, DTO público, controllers/rutas |
| BUSINESS index | Montaje después de auth/context/password/subscription y antes de Sales; permisos por endpoint |
| Sales service/types/wholesale helper | Metadata interna rechazada por Zod HTTP legacy, mismo now para alta comercial, dryRun de validación, namespace de replay |
| Sales SQL | Costo de catálogo bajo lock por detalle; idSaleDetail adicional interno; veto de replay comercial desde legacy |
| Storefront router/service/types | Nuevos GET bundles, no-store, enriquecimiento por página sin reemplazar campos base |
| schema002/004/005 + seed002 | Cinco tablas, costo nullable, FKs/checks, índices de tablas nuevas inline, grants aditivos |
| manual010 y commercial_pricing_verify | Aplicación revisable/reanudable y lectura pre/post separadas |
| generated baseline | Regenerado exclusivamente por tooling oficial; sin nuevas entradas de manifest/install porque se modifican fuentes existentes |
| diagnose-utc / utc verify | Incluye también detalle9, diez routines vigentes, sin ocultar checks UTC previos |
| Tests/configs y docs | Tres suites nuevas aisladas, gate real separado; cierre anterior y documentación canónica |

Nuevas tablas: product_bundles, product_bundle_items, product_promotions, commercial_sale_requests, sale_commercial_lines. FKs compuestas con tenant hacia producto/bundle/Sale/detail y actor business_users, sin cascadas de venta. Slug/componente/claim/grupo-detail únicos. Columnas JSON contienen definición congelada, nunca autoridad enviada por cliente. CHECKs de precio/modo/ventana/tier/cantidades/origen; costo nullable >=0. Índices principales (business,slug), (business,enabled,published,starts_at,ends_at,idBundle), (business,product,tier,enabled,starts_at,ends_at), componentes por bundle/producto, claims por key/Sale y metadata por detail. No índice especulativo sobre Sales/Stock.

### Firmas y callers

No nuevas routines runtime ni aridades incompatibles. Se reimporta sales.sql completo; parámetros en orden:

```text
sp_create_sale(14):
 p_idBusiness INT, p_idUser INT, p_sale_number VARCHAR(50),
 p_idempotency_key VARCHAR(64), p_idCustomer INT, p_idDeposit INT,
 p_idCashSession BIGINT, p_subtotal DECIMAL(18,2),
 p_discount_total DECIMAL(18,2), p_total DECIMAL(18,2),
 p_observation VARCHAR(255), p_idOrder INT, p_delivery_fee DECIMAL(18,2),
 p_recorded_at_utc DATETIME

sp_create_sale_detail_and_discount_stock(9):
 p_idBusiness INT, p_idUser INT, p_idSale INT, p_idProduct INT,
 p_idDeposit INT, p_quantity DECIMAL(18,2), p_unit_price DECIMAL(18,2),
 p_discount DECIMAL(18,2), p_total DECIMAL(18,2)
```

Los VARCHAR mantienen charset/collation fuente. Header devuelve contrato previo; detalle conserva idSale y agrega idSaleDetail interno. Único caller directo de9 es Sales service, compartido por POS/Order/newcommercial; pruebas y diagnóstico actualizados. Other Sales reads/cancel/payment/delivery routines se reimportan sin cambiar firma ni regla. Backend previo sigue usando14/9 e ignora campo adicional, pero no mezclar flujo comercial nuevo con instancias antiguas: drenar/reemplazar antes de habilitar.

## Matriz de requisitos/evidencia

| Requisito | DB-free ejecutado | Real preparado / límite |
| --- | --- | --- |
| Tier independiente, 17000/14000→13000, fixed/percent, base inválida, null | Resolver/validaciones, redondeo7,14%, ambas prioridades manuales | Publicación/ocultación y tier sobre datos test |
| Ventanas, inicio/fin exactos, abiertas/adyacentes/solapadas, countdown | TZ UTC/Tucumán/Tokyo, fechas inválidas, estado, intersección | Carrera solapada serializada, vencimiento quote→commit; no motor ejecutado |
| Costos/margen/recargo cero/bajo costo, retail<wholesale | Costo0, warning/consentimiento, draft preview sin activar, costo cambiado no cambia signature | Columna/snapshots SQL/costo protegido e inmutable; sin costo contable/FIFO |
| UNIT/STOCK, duplicados/inactivos/categoría/tenant, expansión | Domain/schema/errores y límites, solicitudes falsas rechazadas | TenantA/B y definiciones; no garantía de restricciones DDL por mocks |
| Capacidad100/100/40 con C×2→20, filas faltantes/reparto | Resolver/capacidad, stocks negativos/faltantes→0 | Depósitos separados0 y suma de capacidades completas, disminución real por ventas |
| AUTO_RETAIL/WHOLESALE/fijo, bases faltantes/eligibilidad | Modos/referencias, warning por retail peor, base wholesale requerida incluso fijo | Autoridad en commit y regresiones F10; sin auto migrar tier en quote |
| 9900×2, sobrante1centavo, positivo/exacto/límites | Largest remainder, grupos físicos separados, límite monetario y casos grandes, mixed demand | SUM detalles/header y stock neto, sin segunda facturación |
| AMOUNT/QUANTITY/cliente persistente/manual, override/descuentos/envío | Regresiones F10/UTC/Orders/Returns + dryRun AMOUNT y expansión física | Repetición/ascenso real depende gate; no nueva política ni descuento global |
| Requote/precio/stock/definición/expiración | Mocks revalidación y rechazo, composición incluida en signature, sin clock/cost | 409 reales antes de efectos y stock concurrente no negativo |
| Idempotencia/replay/conflicto/carrera/rollback | Hash estable, replay antes de precios, fallos pagos/delivery/snapshot y respuesta perdida poscommit | Carreras misma clave/distintas claves, claim atómico y protección legacy |
| Costos legacy/Order y snapshots sin backfill | Fuente SQL/caller9/adapter/replay, paths previos sin metadata ni reprice | Legacy manual y Order→Sale con precio pactado y costo actual |
| Returns/refunds/restock/cancelación/caja | Reutilización F8 + neto parcial/final y cap centavos, restock sí/no, regresiones | Componente individual, pagos/caja, anulación bloqueada tras return; cancelación simple restaura físicos y conserva snapshot |
| Detalle/ticket/dashboard/UTC | Contratos previos y regresiones439, solo metadata fuera de economía | Totales únicos y misma fecha/header/número real bajo clock test |
| Privacidad/tenant/permisos/compatibilidad | Zod estricto, DTO allowlist sin costo, precios maestros intactos, old payload real de service | Autenticación, seller403, owner, A/B, frontend legacy vía HTTP; client no editado |
| Batch/cache/SQL | One-query enrichment100/empty0, no-store por router, paginación/count/bounds | EXPLAIN de SQL público real extraído de fuente + lecturas de overlap/stock; revisar cardinalidad representativa |
| Migración y compatibilidad motores | Baseline/constraints/DDL fuente y hash validados | Aplicación reanudable/baseline limpio/integridad sobre DB aislada no ejecutados; permisos/motor pendientes |

La matriz distingue ejecutado de preparado; no transforma regresiones genéricas en demostración de locks reales. Compatibilidad MySQL8/MariaDB10.6+ sigue siendo objetivo fuente del repo, sin certificar cada sentencia en hosting. No se ensayaron CDN, F2/F3, impresión física, smoke productivo ni nuevas métricas/envíos/cupones.

## Comandos realmente ejecutados

Desde server:

```powershell
npm run typecheck
npm run build
node node_modules/vitest/vitest.mjs run --config vitest.commercial.config.ts --reporter=dot
npm run db:build-baseline
npm run db:validate-baseline
```

520/520 tests, 17 archivos: 439 regresiones anteriores +81 nuevos casos. Config hereda suites DB-free verificadas con pool/config/notificaciones mocks y setupFiles vacío. No se ejecutó npm test ni ninguna config conectada. Typecheck incluye gate preparado, no lo ejecuta. Backend no tiene ESLint/script/config de lint; no se informa lint inexistente. No build/lint/test frontend: client intacto por alcance.

Baseline SHA-256 `486790ca3a11fc964f3afac212204cb23008aa4a0c37900fa18e244dcee63790`. Validación de archivos, no SQL runtime. Fallos intermedios de tipado de tests/expectativas DTO aditivas fueron corregidos; corridas finales verdes, sin ocultar fallos. Hubo un intento de npm en raíz sin package.json (ENOENT), corregido ejecutando desde server; sin cambios de dependencias/lockfiles. En una repetición final, el launcher npm de db:validate-baseline falló con «El sistema no puede ejecutar el programa especificado»; el mismo validador ejecutado directamente con `node src/db/tools/validate-db-baseline.mjs` pasó y confirmó el mismo SHA-256. Git diff --check, status/stat y 351 enlaces/rutas documentales verificados al cierre.

## Gate real — PREPARED / NOT RUN (21 casos)

Después de autorización separada y SQL preparado por operador, desde server:

```powershell
node node_modules/vitest/vitest.mjs run --config vitest.commercial-integration.config.ts
```

Config hereda guardas Orders: solo loopback localhost/127.0.0.1/::1, DB exacta punto_venta_integration_test, NODE_ENV=test, límites de test y credenciales administradas fuera de evidencia. Setup solo reinicia rate-limit en memoria y cierra pool, no reset/DDL. No inferir destino por nombre o app local.

Preflight antes de fixtures verifica DB/host, driverZ/sesión+00:00/offset0, cinco tablas/columna/grants, constraints/índices requeridos, cuerpos canónicos y firmas ordenadas14/9, plan activo previamente instalado. Operador debe provisionar schema/procedures/010 y plan con autorización; no lo crea el gate. Dos tenants/usuarios UUID, productos/cajas/cliente/depósitos propios; configuración pública temporal apunta a tenant fixture y se restaura. Cleanup transaccional restringido al prefijo UUID, metadata/claims/defs antes de padres, FKs activas; no TRUNCATE/reset/desactivarFK. Cuenta tenant/user cero al finalizar, salida de cleanup necesaria para acreditar ejecución.

Casos preparados: auth/seller/costos, default flags y producto legacy, tenant, overlap concurrente/adyacencia, publicación/tiers/futuras, capacidad y co-ubicación, venta mixta/costo/stock/grupos, replay y conflicto, requote, stock y clave concurrentes, rollback pago, manual legacy, componente-return/veto de anulación, fecha/número UTC, cancelación/snapshot inmutable, Dashboard/ticket, Order→Sale sin reprice, expiración quote→commit y planes. EXPLAIN usa batch/list/COUNT público extraído de fuente y queries overlap/stock con binds; ALL puede ser legítimo en fixtures pequeños, no prueba necesidad de índice. Ningún plan fue ejecutado.

Gate typechecked únicamente. No se afirma aprobación de engine/DDL, transacciones/concurrencia, locks, FKs/cleanup, HTTP/auth reales, SQL reanudable o motores. Adjuntar versión/permisos, preflight, firmas, resultados/planes y cleanup tras ejecución; no recomendar master antes de esa evidencia y smoke autenticado legacy.

## Aplicación SQL y rollout por operador

1. Revisar dev→QA. Confirmar DB elegida/host/versión, UTC efectivo de aplicación y backups verificables de datos, definiciones **instaladas** y grants/definer. Guardar conteos/importes previos (verify script), no usar HEAD como supuesto backup instalado. Permisos operador: crear/alterar tablas/índices/FKs/checks/routines; API: DML/SELECT nuevas tablas y EXECUTE routines existentes, sin conceder DDL por conveniencia.
2. En cada ambiente explícitamente autorizado, importar **solo** `server/src/db/manual/010_commercial_pricing.sql` completo con DELIMITER. El script fija únicamente su sesión +00:00 para timestamps nuevos, crea tablas/checks/FKs/columna nullable y grants nuevos; no backfill/reset. Reanudable por existencia, no repara definición incompatible. Seleccionar DB correcta previamente. DDL commit implícito, no promesa de rollback transaccional.
3. Reimportar `server/src/db/procedures/sales.sql` completo. No otros SQL de procedures modificados. No importar schema002..005, seed completo, install o baseline sobre DB con datos (seed histórico resetea roles, 010 no). No nueva rutina runtime, aridades14/9 preservadas y sin nuevo entry de manifest/install. Para instalación limpia sí usar baseline oficial bajo sesión UTC y validación autorizada aparte.
4. Desplegar backend compatible. Primero Local/Test/QA autorizados; drenar/suspender writes durante DROP/CREATE y reemplazo de instancias antes de usar contrato comercial, aunque aridades permitan backend anterior para legacy. No usar nuevo flujo junto con backend previo: recovery antiguo no conoce su huella/metadata. Defaults de ofertas/combos deshabilitados; no activar/publicar campañas hasta F2/F3 compatibles. F1 con frontend legacy debe seguir cobrando su precio explícito sin promo silenciosa.
5. Ejecutar pre/post de lectura `server/src/db/manual/commercial_pricing_verify.sql` (separar secciones que requieren010 instalada), diagnóstico backend `npx tsx src/db/tools/diagnose-utc.ts` autorizado y gate real en DB test exacta. Comparar conteos/importes e históricos costoNULL; verificar flags/grants/firma y que no existan claims incompletos/overlaps inválidos. Gate y diagnóstico no ejecutados por Codex. Revisar planes y smoke legacy/conversión/ticket/devolución. Validar ambos servicios API si comparten DB, y cache externo antes de F3.
6. Solo con evidencia real, auditoría QA y aprobación operador promover QA→master/ventana producción coordinada. Repetir respaldo/preflight. Smoke inicial de lectura y próxima venta/compra real del operador, sin crear pruebas productivas automáticas; UTC/otros pendientes anteriores siguen separados. No crear campaigns reales para probar consumidores viejos. F2 comienza después de backend QA validado, F3 después de F2.

### Rollback sin pérdida de datos

Suspender uso del flujo comercial y desactivar/publicación de definiciones mediante operaciones autorizadas; retirar consumidores nuevos. Respaldar y restaurar código/procedures previamente verificados compatibles como unidad. No DROP de tablas/columna con ventas, no borrar claims/snapshots ni cambiar importes/costos/históricos; conservar físicos y metadata para auditoría. Los lectores legacy muestran físicos correctos sin agrupación ni costos. Código/procedure anterior puede dejar de capturar costo en nuevas ventas: registrar límite, no reconstruir luego. Evitar mezclar backend anterior con tráfico comercial/replays nuevos, restaurar código compatible o mantener servicio suspendido hasta revisar. DDL no deshace ventas ni permite rollback de datos por desplazamiento. Una instalación existente incompatible o gate bloqueado requiere diagnóstico separado, no reparación heurística.

## Commit propuesto (texto)

`feat(commercial): add bundles, product promotions and effective pricing core`

Agrega definiciones tenant-safe, resolver Decimal compartido y quote/venta comercial opt-in con revalidación, stock físico agregado e idempotencia por intención. Conserva precios maestros, payloads legacy y Orders; captura costo/snapshots inmutables para nuevas ventas y expone ofertas públicas aditivas sin costos/cache compartido. Incluye migración010/baseline/permisos, regresiones DB-free, gate HTTP/MySQL preparado y documentación F1/handoff. Sin SQL aplicado ni despliegue; requiere gate real y QA antes de master.

## Actualización operativa F2 — 2026-12-06

El contexto aportado por el operador informa DEV `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, QA `324c023833c2c3d87a4411977f25a4c868ada9ba`, MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol común `72d86bb26960767d530769df3f33a555b0d11e00`, PR #200/#201 promovidos y Railway SUCCESS de Cajora API/frontend/API VITRUNO a las 21:23 UTC (18:23 Argentina). F1 **DEPLOYED / DB SYNCHRONIZED** Local/Test-QA/Producción con 010 + sales.sql según operador; no es verificación independiente de DB ni una consulta remota de Codex. Checkout inicial F2 limpio en dev/fa1e27e sí inspeccionado.

Gate real F1 resuelto y ejecutado el 2026-12-06: **21/21 PASS** en MySQL **8.0.33**, `127.0.0.1:3306`, `NODE_ENV=test`, DB exacta `punto_venta_integration_test`. El bloqueo inicial de configuración se resolvió con el perfil local existente, corroborado por el operador; credenciales solo en memoria, sin modificar .env ni crear .env.test. Preflight de la suite validó sesión UTC +00:00/driver Z, tablas, columna de costo, constraints/índices, cinco permisos, cuerpos/firmas Sales 14/9 y plan activo. Incluye HTTP autenticado, legacy, concurrencia/idempotencia, devoluciones/anulación y cinco EXPLAIN. Cleanup de fixtures UUID aprobado; postflight independiente: cero tenants/usuarios commercialtest y FK checks=1. Sin DDL/reset/migraciones, conexión remota ni datos productivos. Los gates históricos UTC y smokes externos no se certifican por este resultado.

F2 implementa el CRUD/UI independiente provisional solicitado por el operador. El gate F1 ya no bloquea: está aprobado. Nueva Venta comercial, agrupación histórica, costo histórico en detalle e impresión siguen pendientes de implementación; F2 completa todavía no está entregada ni lista para promoción. No activar campañas reales con consumidores incompletos. [Evidencias y alcance pendiente](f2-commercial-pricing-frontend-validation.md).
