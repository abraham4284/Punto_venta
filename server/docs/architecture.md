# Arquitectura interna del backend

[Arquitectura macro](../../docs/architecture.md) delimita componentes y [contratos](../../docs/contracts.md) documenta HTTP. Backend: Node.js, Express 5, TypeScript estricto ESM/NodeNext, mysql2/promise, Zod 4, Decimal.js y JWT; sin ORM ni Clean Architecture formal.

## Montaje

[src/app.ts](../src/app.ts) configura proxy segun config, Helmet, CORS con credenciales, cookies, parsers/limites, CSRF, rate limit, rutas y error handler. [src/modules/index.ts](../src/modules/index.ts) exporta los tres routers principales:

- [businesses-app](../src/modules/businesses-app/index.ts), bajo `/api`: operacion por negocio. Agrupa auth, negocio, usuarios/permisos, suscripcion/legal/notificaciones, maestros, inventario, compras/ventas, pagos, entregas, caja/rendiciones, tickets y dashboard.
- [platform](../src/modules/platform/index.ts), bajo `/api/platform`: auth, negocios, usuarios, suscripciones, dashboard, auditoria y notificaciones SaaS. El router se monta bajo `/api` y agrega `/platform` internamente.
- [storefront-app](../src/modules/storefront-app/index.ts), bajo `/api/public`: catalogo de solo lectura. El negocio se resuelve por `PUBLIC_CATALOG_BUSINESS_SLUG`, no por un tenant elegido libremente desde body. Sin slug valido configurado el catalogo no esta disponible.

[modules/notifications](../src/modules/notifications) aporta infraestructura compartida; los contextos internos mantienen sus rutas/destinatarios separados.

## Flujo representativo

Request -> route -> middleware -> controller -> Zod -> service -> procedure/query -> mapper -> response.

Los modulos suelen separar routes, controllers, validations, services, types, helpers e index.ts. No todos tienen las mismas carpetas ni un mapper externo; no imponer una capa nueva para uniformarlos.

[Customers controller](../src/modules/businesses-app/customers/controllers/customers.controller.ts) toma tenant autenticado, valida y llama [service](../src/modules/businesses-app/customers/services/customers.service.ts), que usa CALL y [mapper](../src/modules/businesses-app/customers/helpers/customer.mapper.ts). Sus imports locales `.js` responden a NodeNext; el archivo fuente es `.ts`.

Services acceden a [pool DB](../src/db/db.ts) con procedures y algunas queries parametrizadas. Tipos separan DB rows de respuestas; helpers resuelven transformaciones/calculos. Los controllers conservan contratos y mapeo de errores del modulo; el error handler global no reemplaza todos los catch locales.

Seguridad y orden exacto de middleware BUSINESS: [security-tenancy](security-tenancy.md). Ownership por flujo, locks y replay: [transactions](transactions.md). Convenciones: [coding-rules](coding-rules.md). Comandos y restricciones de tests: [testing](testing.md).

## Catalogo y futuras fases

[Catalog routes](../src/modules/storefront-app/catalog/routes/catalog.routes.ts) expone GET de negocio/catalogo, categorias, productos y detalle por slug. Listado y detalle usan un agregado SQL por negocio y producto que suma cantidades positivas de todos sus depósitos activos. Los mappers públicos exponen el total y el estado de disponibilidad sin desglose por depósito ni costos. API publica y administrativa son contratos distintos; no reutilizar respuestas privadas.

[Orders](../src/modules/businesses-app/orders/index.ts) implementa pedidos internos DB/backend, montados en BUSINESS despues de sus controles operativos. Create/update/status/cancel usan transacciones del service y procedures Orders; no escriben stock ni entidades economicas. API en [contracts](../../docs/contracts.md), ownership en [transactions](transactions.md) y evidencias en [F3](../../docs/f03-orders-core-validation.md). Frontend Orders F4/F4.1 implementado. F5 incorpora conversion backend READY -> Sale/COMPLETED reutilizando Sales en una transaccion. Frontend de conversion F6 implementado; reservas pendientes.


F8 incorpora [sale-returns](../src/modules/businesses-app/sale-returns/index.ts) despues de la cadena BUSINESS operativa: rutas/permisos -> controllers/Zod -> service transaccional -> queries parametrizadas/helper SQL. Compensaciones inmutables de Sales, sin nuevos estados de Sale/Payment ni frontend F9. Contrato/saldos en Returns, sin redefinir metricas gross de Sales; [ownership](transactions.md) y [validacion F8](../../docs/f08-returns-refunds-core-validation.md).

## Convención temporal UTC (2026-12-06)

Instantes DATETIME son UTC: driver Z y barrera esperada de sesión en cada adquisición. Usar helpers de business-time para rangos IANA y SQL UTC; no reinterpretar SQL como local. SaaS conserva UTC. [Contrato y rollout](../../docs/utc-normalization-validation.md).

## F1 comercial backend (2026-12-06)

F1 agrega [commercial](../src/modules/businesses-app/commercial) en BUSINESS después de controles operativos y antes de Sales, con CRUD/preview/resolver/quote/commit. Storefront reutiliza resolución pura y batch aditivos; no cambia maestros ni Orders. [Contrato/handoff](commercial-pricing.md).

## F2.2 — Lectura POS y resolución versionada

El módulo comercial agrega `pos-catalog.service` para DTOs privados sin costos, búsqueda/COUNT/LIMIT SQL y batches de definición/componentes/productos/ofertas/stock en lectura consistente. quote v2 recibe porcentajes explícitos y resuelve condición por demanda física/política; resolver reutilizado y Sales transaccional mantienen reparto, snapshots, stock, caja, pagos y ascenso. Quote de lectura sin FOR UPDATE de productos/ofertas/stock; commit conserva locks y replay antes de nuevas reglas. No cambia schema/procedures, `/sales`, Orders ni contrato público. [Contrato versionado, permisos y límites](commercial-pricing.md#f22--pos-unificado-versionado).

## Instrumentación y lotes comerciales F2.3

AsyncLocalStorage en commercial-timing.helper mantiene contexto por request en una allowlist fija de rutas privadas. Envuelve conexiones solo con traza activa; UTC sigue inicializándose y esperándose en cada adquisición. Server-Timing separa etapas, espera de pool, sesión, transacciones y contadores driver; no mide SQL interno de CALL ni espera de locks aislada. Logs opcionales no serializan requests, errores SQL ni claves. CORS conserva allowlist.

Sin nueva capa ni persistencia: lotes parametrizados de snapshots dentro de Sales; lote síncrono de notificaciones con transacción propia poscommit; respuesta reutiliza conexión poscommit. [Decisión ADR-017](../../docs/decisions.md#adr-017--f23-reducir-viajes-sin-delegar-la-autoridad-económica-2026-12-06) · [Evidencia y límites](../../docs/f2-3-commercial-performance-validation.md).
