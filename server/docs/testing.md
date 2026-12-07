# Validacion backend

Comandos reales desde `server`, fuente [package.json](../package.json):

| Comando | Alcance / configuracion |
| --- | --- |
| `npm run typecheck` | tsc --noEmit; tipado sin ejecutar endpoints. |
| `npm run build` | tsc + tsc-alias; no demuestra comportamiento DB/API. |
| `npx vitest run --config vitest.customers-v2.config.ts` | Unit tests DB-free de Customers v2. |
| `npx vitest run --config vitest.orders-core.config.ts` | Orders Core DB-free: dominio, services/controllers/permisos y contratos SQL estaticos, sin setup de integracion. |
| `npx vitest run --config vitest.orders-integration.config.ts` | Orders HTTP/DB real, exclusivamente loopback + punto_venta_integration_test, fixtures propios y limpieza acotada. Requiere autorizacion DB explicita. |
| `npm run test:security` | Vitest sobre src/tests/security con config general. |
| `npm run test:tenant` | vitest.tenant.config.ts; aislamiento multi-tenant. |
| `npm run test:economic` | vitest.economic.config.ts; flujos economicos. |
| `npm run test:auth` | vitest.auth-permissions.config.ts; auth/permisos. |
| `npm run test:notifications` | vitest.notifications.config.ts; notificaciones. |
| `npm test` | Encadena security, tenant, economic, auth y notifications; no asume ni ejecuta solo unit tests. |

## DB-free frente a integracion

[Config Customers v2](../vitest.customers-v2.config.ts) selecciona un archivo unitario con `setupFiles: []`; [tests](../src/tests/unit/customers-v2.test.ts) mockean pool para importar services/controllers. Verifican validacion, mapper, llamadas, respuestas y estructura SQL; no ejecutan SQL real. Si se agregan imports o tests, volver a comprobar que los mocks intercepten toda conexion.

[Config general](../vitest.config.ts) y configs [tenant](../vitest.tenant.config.ts), [economic](../vitest.economic.config.ts), [auth](../vitest.auth-permissions.config.ts), [notifications](../vitest.notifications.config.ts) cargan [setup](../src/tests/setup.ts). Este configura entorno, valida nombre de DB y toca pool al cerrar; helpers/suites de integracion pueden conectar y modificar datos. No asumir que security es DB-free por su nombre ni que `_test` garantiza host local.

**`npm test` backend NO debe asumirse DB-free.** Antes de ejecutar, revisar setup, imports y efectos. No ejecutar suites conectadas, queries, SQL manual o resets sin autorizacion explicita; politica global en [AGENTS](../../AGENTS.md). Esta fase documental no requiere esas ejecuciones.

### Orders real, sin reset general

[Config Orders real](../vitest.orders-integration.config.ts) comprueba host loopback y nombre exacto antes de cargar setup. Lee credenciales de `.env.test` si existe o solo datos de conexion de `.env`; fuerza la DB de test y nunca hereda DB_NAME de desarrollo. Rechaza overrides incompatibles y usa secretos JWT exclusivos del test. Antes de fixtures verifica `SELECT DATABASE()`/servidor/version y requiere un plan activo existente, sin crear catalogos globales.

[Suite Orders](../src/tests/integration/orders/orders.integration.test.ts) reutiliza app, setup, helpers y fixtures actuales, sin mocks ni segunda arquitectura. Crea tenants/usuarios con prefijo UUID; `afterAll` elimina solo esos datos respetando FKs en una transaccion, con joins de suscripciones cuando no existe idBusiness directo. No llama `resetIntegrationTestData`, no aplica SQL estructural ni modifica grants globales. No ejecutar esta suite sobre hosting remoto o produccion; evidencia y limites en [F3 validation](../../docs/f03-orders-core-validation.md).

## Evidencia y cierre

Elegir validacion segun cambio: tipado/build, tests aislados para comportamiento nuevo y, solo cuando este autorizado, integracion/API. Validar SQL por archivos no demuestra ejecucion en ambos motores: comandos de baseline y checklist del operador en [database](../../docs/database.md). No presentar mocks, build o lint como QA de DB real/E2E.

[TESTING.md](../TESTING.md) conserva detalle operativo de suites de integracion; este documento es la entrada canonica para elegir alcance/seguridad, no repite fixtures ni instrucciones de provisionamiento. Registrar comando, resultado y limites en validation doc de fase; distinguir fallo funcional de un bloqueo de entorno (por ejemplo EPERM). Markdown solo requiere enlaces/paths y checks Git.

### F5 Order -> Sale

La config Orders DB-free tambien selecciona orders-core-conversion.test.ts, con pool y notificaciones mockeados: validacion, rollback/call order, compatibilidad Sales, permisos/replay y SQL estatico. No valida locks reales.

Suite real preparada en [order-to-sale.integration.test.ts](../src/tests/integration/orders/order-to-sale.integration.test.ts), comando `npx vitest run --config vitest.order-to-sale-integration.config.ts`. Reutiliza guardas loopback/DB exacta de Orders, setup y fixtures existentes; requiere SQL F5 aplicado y permiso explicito para DB real. No ejecutada durante F5. Limpia solo tenants/usuarios UUID propios, borra sales antes de orders por la nueva FK, sin reset ni desactivar FKs. Config Orders anterior queda acotada a su archivo original para no incorporar esta suite implicitamente. [Validacion F5](../../docs/f05-order-to-sale-backend-validation.md).

### F7 providers/cancellation

DB-free: npx vitest run --config vitest.delivery-providers.config.ts (setupFiles vacio, pool mockeado; incluye regresiones Orders/F5 y delivery-providers.test.ts). Integracion preparada: npx vitest run --config vitest.delivery-providers-integration.config.ts, hereda loopback + DB exacta de Orders y fixtures/limpieza UUID propios; no ejecutar hasta SQL F7 y autorizacion expresa. En la implementacion inicial F7 solo se preparo/typecheckeo; gate posterior autorizado 15/15 aprobado en test loopback y cleanup correcto, sin pruebas productivas. [Evidencia](../../docs/f07-delivery-providers-cancellation-validation.md).


### F8 Returns / Refunds Core

DB-free desde server: `npx vitest run --config vitest.sale-returns.config.ts`. Hereda config F7 sin setup de integracion; incluye dominio/calculo/schema F8, service con pool mockeado, invariantes SQL estaticas y regresiones Orders/F5/F7. 191 tests aprobados (49 F8 + 142 previos). No valida engine/locks reales. Typecheck incluye la suite real preparada sin ejecutarla.

Real preparado: `npx vitest run --config vitest.sale-returns-integration.config.ts`, 24 casos en [suite](../src/tests/integration/sale-returns/sale-returns.integration.test.ts). **No ejecutado F8**. Operador debe aplicar primero manual/006 y procedures sale_returns/sales y autorizar gate. Hereda loopback, DB exacta punto_venta_integration_test y NODE_ENV=test de Orders; preflight tablas F8/helper/plan, fixtures UUID y cleanup transaccional restringido, sin reset ni desactivar FKs. Limpia refunds/items/returns antes de Sales; pagos antes de settlements y Sale antes de Order. Casos de historia rendida/mixed usan fixtures economicos acotados, no cambian datos ajenos. Incluye live/cierre de caja y carrera de keys distintas, ademas del contrato principal. Nunca produccion. [Evidencias/limites](../../docs/f08-returns-refunds-core-validation.md).

## F10.1 — Wholesale Pricing Core

DB-free: `node node_modules/vitest/vitest.mjs run --config vitest.wholesale-pricing.config.ts`. Config hereda regresiones F8, agrega Customers/catalog mapper y wholesale-pricing; setupFiles vacio, pool/notificaciones/config publica mockeados. 280 tests aprobados: 52 nuevos y 228 regresiones. EPERM del cache Vitest dentro del sandbox: corrida fuera del sandbox, sin conexion DB. Typecheck/build y baseline aprobados. Backend no tiene script/dependencia/config ESLint: no se informa lint backend como ejecutado.

Gate de 19 casos: `npx vitest run --config vitest.wholesale-pricing-integration.config.ts`. Ejecutado con autorizacion al iniciar F10.2: 19/19 PASS, incluido afterAll/cleanup UUID con FKs preservadas. Operador confirma SQL local/test sincronizado. Sin migraciones/DDL por el agente ni suite productiva; configuracion fuera del sandbox tras EPERM de cache. Requiere autorizacion expresa para repetir y manual 007 + businesses/customers/sales/storefront_catalog completos aplicados. Hereda config Orders: loopback, DB exacta punto_venta_integration_test, NODE_ENV=test y secretos exclusivos. Preflight comprueba DB, cinco columnas y firma sp_update_business; requiere plan activo previo. Fixtures UUID y limpieza restringida por tenant/usuario en transaccion, conservando FKs y sin reset. Cubre precios/limites, persistencia, replay, aislamiento, rollback, cancelacion/refund y carrera con dos cajas diferentes. Typecheck no prueba SQL ni locks reales. [Evidencia](../../docs/f10-1-wholesale-pricing-core-validation.md).

## Buscador publico por categoria y relevancia

DB-free desde server: `node node_modules/vitest/vitest.mjs run --config vitest.storefront-catalog.config.ts`. Hereda las regresiones Wholesale y agrega [storefront-catalog.search.test.ts](../src/tests/unit/storefront-catalog.search.test.ts), con pool/config mockeados y setupFiles vacio: 305/305 PASS (25 nuevos + 280 previos). Comprueba filtro SQL estatico compartido, campos/ranking/AND/limites/tenant/collation, forwarding de terminos, offset/COUNT/totalPages, envelope/DTO publico y orden conservado por service. No ejecuta SQL ni simula un motor de busqueda; no demuestra matches/ranking reales. EPERM de cache en sandbox requirio corrida DB-free fuera del sandbox. Typecheck/build y baseline aprobados; backend sigue sin lint configurado.

Gate real combinado de búsqueda y T3. Desde `server/`, ejecutar `node node_modules/vitest/vitest.mjs run --config vitest.storefront-catalog-integration.config.ts`. La [suite](../src/tests/integration/storefront-catalog/catalog-search.integration.test.ts) conserva 20 casos de búsqueda y agrega 9 de stock en listado y detalle. Solo admite loopback y `punto_venta_integration_test`. Antes de insertar fixtures verifica los cuerpos instalados de ambos procedures contra el SQL canónico mediante `SHOW CREATE PROCEDURE`. Restaura la configuración pública en memoria y limpia los fixtures propios de stock, productos, categorías, depósitos y negocios con FKs activas. **Pendiente** de instalación de procedures por el operador y ejecución autorizada. [Búsqueda](../../docs/storefront-catalog-search-category-validation.md) · [Stock T3](../../docs/storefront-global-stock-validation.md).

## Convención temporal UTC (2026-12-06)

UTC DB-free: `npx vitest run --config vitest.business-time.config.ts` sin setup conectado. Gate real `npx vitest run --config vitest.business-time-integration.config.ts` requiere autorización y DB loopback test exacta; no ejecutarlo por inferencia. Diagnóstico/rollout y evidencias: [validación UTC](../../docs/utc-normalization-validation.md).

## F1 comercial backend (2026-12-06)

DB-free `node node_modules/vitest/vitest.mjs run --config vitest.commercial.config.ts --reporter=dot` hereda UTC/regresiones con pool/config mocks y setupFiles vacío. Gate real separado `node node_modules/vitest/vitest.mjs run --config vitest.commercial-integration.config.ts` PREPARED / NOT RUN; exige autorización loopback/DB test exacta y 010 + sales.sql aplicados por operador. Sin reset/DDL automático, fixtures UUID/cleanup FK. [Evidencias](../../docs/f1-commercial-pricing-backend-validation.md).

## Validación comercial F2.3

[Evidencia F2.3](../../docs/f2-3-commercial-performance-validation.md) distingue DB-free, gate HTTP/MySQL autenticado, navegador real y latencia simulada. Perfil opcional F23_PROFILE=true amplía el gate existente; F22_QA_ROOT y F23_PROFILE_LABEL definen salida. F22_BROWSER_QA=true mantiene el nombre del runner compartido, no significa evidencia histórica reutilizada. Ejecutar integración solo con autorización nueva y preflight loopback/test; nunca npm test backend por defecto. La evidencia incluye comparación comparable64 operaciones antes/después y8 adicionales solo después, más límites de muestra/hosting.

## Validación enfocada F2.4

[Evidencia F2.4](../../docs/f2-4-commercial-performance-validation.md): suite DB-free comercial, equivalencia cliente/servidor y gate existente extendido. F24_FOCUSED=true limita perfil a1/3líneas y usa rama de navegador F2.4, sin repetir todas las capturas/matriz histórica. F23_PROFILE/F23_PROFILE_LABEL y F22_BROWSER_QA/F22_QA_ROOT conservan nombres del harness compartido. Integración solo con autorización nueva, preflight loopback/test y fixtures UUID; no ejecutar contra conexión remota activa ni aplicar SQL. Comparativa distingue preparación del fixture de peticiones del cobro medido.

## Gate F2.5

[Evidencia F2.5](../../docs/f2-5-sales-dual-bundles-validation.md): F25_FOCUSED=true añade preflight011 antes de fixtures, casos duales/referencia/legacy público y rama de navegador bajo demanda. F22_BROWSER_QA/F22_QA_ROOT mantienen nombres compartidos. Esquema actualizado **por operador** y autorización nueva obligatorios. Perfil histórico se omite deliberadamente; no repetir matriz F2.3. Fixture selector=1 del entrypoint QA no autentica ni usa DB: solo comprueba layout con datos sintéticos, separado de navegador/API real.
