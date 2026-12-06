# Auditoría temporal UTC — fuentes locales, 2026-12-06

> Actualización posterior (2026-12-06): DEPLOYED / DB SYNCHRONIZED según operador, con smoke manual reportado. Las secciones originales conservan el estado al implementar; sus pendientes de rollout quedan sustituidos por la actualización operativa al final. Gate real UTC/EXPLAIN, diagnóstico Express y contraste histórico independiente NO ACREDITADOS. F1 comercial nueva no está incluida.


Fuentes primarias: código activo, schema y procedures del checkout e7587bd; baseline derivado regenerado. No es inventario de routines instaladas ni medición de DB. El prompt informa inventario productivo de 103 DATETIME / 43 tablas, 61 defaults y 14 ON UPDATE; el conteo local siguiente se obtiene del schema fuente, sin equipararlo a producción.

**Schema local:** 103 columnas temporales en 43 tablas; 61 DEFAULT CURRENT_TIMESTAMP y 14 ON UPDATE CURRENT_TIMESTAMP.

## Decisiones por finalidad

| Familia/campo | Significado / escritor | Lector y filtros | Anterior → objetivo / decisión | Evidencia y gate |
|---|---|---|---|---|
| sales.sale_date, created_at | Instante de alta del servidor; sp_create_sale | Driver Date/JSON ISO; Sales, tickets, dashboard; rango civil UI | lectura anterior como reloj argentino → UTC explícito; parámetro registrado único y número con día IANA | utc-creation, business-time, utc-secondary; HTTP/DB preparado |
| purchases.purchase_date, created_at | Alta coordinada por service/procedure | Driver Date/ISO; Compras/dashboard/comprobante | Mismo instante para número y persistencia UTC | utc-creation y gate real preparado |
| Orders.created_at y eventos | Instantes de creación/transición; NOW/default | Driver Z; UI IANA, filtros civiles → límites UTC | Cambiar tipos de parámetros del filtro DATE a DATETIME; misma aridad, fin exclusivo | regresiones Orders, gate conversión |
| Caja: opened/closed/settled_at y movimientos | Instantes; procedures NOW/default | Driver Z; filtros BUSINESS y presentación IANA | Entrada civil convertida, upper bound exclusivo; timestamps explícitos inclusivos se preservan con +1ms al bound | utc-secondary/driver; gate real pendiente |
| sale/payments/deliveries/returns/refunds/stock | Eventos independientes; NOW/default/on-update | Driver Z y UI IANA | Mantener NOW y precisión de schema; no copiar fecha histórica de cabecera a pagos posteriores | regresiones F5/F7/F8/wholesale; gate real pendiente |
| scheduled_at | Instante programado; entrada datetime-local BUSINESS o ISO con zona | Backend convierte una vez a Date; driver Z; UI IANA | Eliminar TZ implícita Node/browser; ISO conserva instante; hora local explícita usa IANA, rechaza inválidos/DST ambiguo | helpers frontend y scheduledInstantSchema |
| wholesale_since | Activación comercial como instante, NOW | Driver Z; Clientes fecha comercial IANA | Mantener escritor; corregir formatter sin depender de TZ navegador | regresiones mayoristas y lectura UTC |
| user_sessions.expires_at, revoked/last_used_at | Instantes, expiración por duración; Auth BUSINESS/PLATFORM | NOW UTC contra valores Z | REFRESH_DAYS = días transcurridos de 24h; sin getters locales/DST | expiresAfterDays y codec; sesiones históricas requieren contraste antes de rollout |
| subscription periods / starts/trial/grace/ends | SaaS UTC; fechas civiles de períodos conservan YYYY-MM-DD (inicio 00:00 y fin de pago 23:59:59 existentes) | Driver Z, normalización SQL UTC; UI de períodos UTC | No inferir calendario del comercio. ISO offset → UTC; civil SaaS no se desplaza. Rechazar calendarios inválidos | utc-secondary; semántica histórica manual es bloqueo de despliegue hasta contraste |
| subscription_payments.paid_at | Instante manual/automático SaaS | ISO → SQL UTC; datetime-local SaaS se etiqueta UTC | Nuevo contrato explícito UTC; no reinterpretar históricos manuales desconocidos | schema y UI; verificación histórica obligatoria |
| legal effective/published/accepted_at | Instantes globales/auditoría | Driver Z; metadatos mostrados en BUSINESS IANA o Platform UTC | Mantener escritores UTC y formato explícito; importadores externos deben declarar UTC | auditoría estática; fechas administrativas históricas requieren contraste |
| Maestros / legal / notificaciones / auditoría / importación | Auditoría y expiración; NOW/default/DATE_ADD UTC | Driver Z, JSON Date, formato por contexto | Conservar nullabilidad/precisión; no DDL masivo de defaults | pool barrier + codec; inventario fuente completo abajo |
| Platform dashboard / actividad / numeración SUB | Calendario SaaS UTC, diferente de BUSINESS | SQL CURDATE/DATE_FORMAT/YEAR bajo sesión UTC | Conservar calendario SQL UTC; número SUB usa getters UTC y UI presenta UTC | auditoría y typecheck; no nueva regla de calendario tenant |
| YYYY-MM-DD de filtros y período, etiquetas YYYY-MM | Fechas civiles y buckets, no instantes | Strings; form input date, SQL bounds; calendario aritmético UTC auxiliar | No Date.parse sin contrato, no toISOString de un instante para decidir día BUSINESS | business-date / business-time y QA navegador |

## Inventario de columnas (schema fuente)

Todas las columnas siguientes mantienen tipo físico, precisión y nullabilidad. Escritores SQL fuente listados solo si contienen INSERT/UPDATE de la tabla; pueden coexistir queries parametrizadas del service. Convención objetivo de instantes: UTC bajo la barrera del pool; cualquier writer externo requiere sesión UTC. Esta lista no autoriza reinterpretar históricos.

| Tabla | Columnas | Escritores SQL fuente | Semántica/decisión |
|---|---|---|---|
| businesses | `created_at`, `updated_at` | auth.sql, businesses.sql, platform_businesses.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| users | `created_at`, `updated_at` | auth.sql, business_users.sql, platform_auth.sql, platform_businesses.sql, platform_users.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| subscription_plans | `created_at`, `updated_at` | subscriptions.sql | SaaS UTC: períodos civiles/instantes/expiraciones según matriz. Históricos manuales pendientes. |
| permissions | `created_at`, `updated_at` | Defaults / service parametrizado | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| role_permissions | `created_at` | Defaults / service parametrizado | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| business_users | `created_at` | auth.sql, business_users.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| platform_users | `created_at`, `updated_at` | platform_auth.sql, platform_users.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| legal_documents | `created_at`, `updated_at` | Defaults / service parametrizado | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| legal_document_versions | `published_at`, `effective_at`, `created_at`, `updated_at` | Defaults / service parametrizado | Efectividad/publicación global UTC; históricos de administración pendientes. |
| legal_acceptances | `accepted_at`, `created_at` | auth.sql, legal.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| business_user_permissions | `created_at`, `updated_at` | business_users.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| business_subscriptions | `starts_at`, `trial_starts_at`, `trial_ends_at`, `current_period_start`, `current_period_end`, `grace_period_ends_at`, `cancelled_at`, `suspended_at`, `expired_at`, `created_at`, `updated_at` | auth.sql, subscriptions.sql | SaaS UTC: períodos civiles/instantes/expiraciones según matriz. Históricos manuales pendientes. |
| subscription_events | `created_at` | auth.sql, subscriptions.sql | SaaS UTC: períodos civiles/instantes/expiraciones según matriz. Históricos manuales pendientes. |
| subscription_payments | `paid_at`, `period_start`, `period_end`, `created_at`, `updated_at` | subscriptions.sql | SaaS UTC: períodos civiles/instantes/expiraciones según matriz. Históricos manuales pendientes. |
| platform_audit_logs | `createdAt` | platform_audit.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| user_sessions | `created_at`, `expires_at`, `revoked_at`, `last_used_at` | auth.sql, business_users.sql, platform_businesses.sql, platform_users.sql | Instantes UTC; expiración por duración. Históricos bloquean rollout hasta contraste. |
| notifications | `resolved_at`, `expires_at`, `created_at`, `updated_at` | notifications.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| notification_recipients | `read_at`, `archived_at`, `created_at`, `updated_at` | notifications.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| customers | `wholesale_since`, `created_at`, `updated_at` | customers.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| suppliers | `created_at`, `updated_at` | suppliers.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| deposits | `created_at`, `updated_at` | deposits.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| payment_methods | `created_at` | auth.sql, payment_methods.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| cash_registers | `created_at`, `updated_at` | auth.sql, cash_registers.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| cash_sessions | `opened_at`, `closed_at`, `created_at`, `updated_at` | cash_sessions.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| cash_movements | `created_at` | cash_movements.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| cash_session_payment_summaries | `created_at` | cash_sessions.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| product_categories | `created_at`, `updated_at` | product-categories.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| products | `created_at`, `updated_at` | products.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| product_images | `created_at`, `updated_at` | products.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| stock | `updated_at` | products.sql, purchases.sql, sales.sql, sale_returns.sql, stock.sql, stock_movements.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| purchases | `purchase_date`, `created_at` | purchases.sql | Alta UTC parametrizada; anulaciones/eventos separados. |
| sales | `sale_date`, `created_at` | sales.sql | Alta UTC parametrizada; eventos posteriores UTC independientes. |
| sale_payments | `collected_at`, `confirmed_at`, `cancelled_at`, `created_at`, `updated_at` | sales.sql, sale_payments.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| sale_payment_events | `created_at` | sales.sql, sale_payments.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| sale_deliveries | `scheduled_at`, `assigned_at`, `out_for_delivery_at`, `delivered_at`, `failed_at`, `cancelled_at`, `created_at`, `updated_at` | deliveries.sql, sales.sql | scheduled_at convierte IANA local → UTC en entrada; resto eventos UTC. |
| delivery_events | `created_at` | deliveries.sql, sales.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| cash_settlements | `settled_at`, `created_at` | Defaults / service parametrizado | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| orders | `created_at`, `updated_at` | orders.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| order_events | `created_at` | orders.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |
| stock_movements | `created_at` | purchases.sql, sales.sql, sale_returns.sql, stock.sql, stock_movements.sql | Instantes de auditoría/eventos UTC; NOW/default/on-update conservados. |

| sale_returns | `created_at` | sale_returns.sql | Instante compensatorio UTC independiente de la venta original; default conservado. |
| sale_return_items | `created_at` | sale_returns.sql | Instante compensatorio UTC independiente de la venta original; default conservado. |
| sale_refunds | `created_at` | sale_returns.sql | Instante compensatorio UTC independiente de la venta original; default conservado. |

## Expresiones conservadas en routines

Cada NOW/CURRENT_TIMESTAMP restante genera un instante de un evento independiente o una auditoría. Es seguro **solo** con inicialización UTC antes de cualquier query/execute/transacción; defaults/on-update se ejecutan en esa misma sesión. Se evita un reemplazo mecánico y no se cambia DDL de columnas. DATE_ADD/SUB de auth/importación son duraciones y de suscripciones son períodos SaaS UTC. CURDATE/DATE_FORMAT de Platform conservan su calendario UTC explícito; DATE_FORMAT de buckets devuelve strings civiles. Los slots dateFrom/dateTo de notifications no están expuestos por la UI/esquema actuales y se envían nulos; sus filtros de instante no se reinterpretan como días BUSINESS.

| Fuente SQL | Funciones temporales conservadas (ocurrencias) | Justificación |
|---|---|---|
| auth.sql | NOW: 11, DATE_ADD: 1 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| businesses.sql | NOW: 1 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| business_users.sql | NOW: 2 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| cash_sessions.sql | NOW: 2 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| customers.sql | NOW: 7 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| deliveries.sql | NOW: 10 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| deposits.sql | NOW: 4 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| legal.sql | NOW: 8 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| notifications.sql | NOW: 16 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| orders.sql | NOW: 3 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| platform_businesses.sql | NOW: 17, CURDATE: 5, DATE_SUB: 13 | Calendario SaaS UTC y auditoría UTC; no zona de comercio. |
| platform_dashboard.sql | NOW: 9, CURDATE: 10, DATE: 1, DATE_FORMAT: 12, DATE_ADD: 2, DATE_SUB: 9 | Calendario SaaS UTC y auditoría UTC; no zona de comercio. |
| platform_users.sql | NOW: 7 | Calendario SaaS UTC y auditoría UTC; no zona de comercio. |
| product-categories.sql | NOW: 5 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| products.sql | NOW: 8 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| purchases.sql | NOW: 4 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| sales.sql | NOW: 7 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| sale_payments.sql | NOW: 6 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| sale_returns.sql | NOW: 2 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| stock.sql | NOW: 2 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| stock_movements.sql | NOW: 3 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |
| subscriptions.sql | NOW: 37, DATE_ADD: 3 | Calendario SaaS UTC y auditoría UTC; no zona de comercio. |
| suppliers.sql | NOW: 3 | Eventos/auditoría UTC bajo sesión inicializada; rangos BUSINESS parametrizados donde aplica. |

No se encontraron CREATE TRIGGER/CREATE EVENT ni CONVERT_TZ en schema/procedures primarios. La ausencia en fuentes no acredita ausencia de objetos instalados: SHOW CREATE/metadata forma parte del diagnóstico/gate autorizado.

## Usos JavaScript conservados

| Grupo | Interpretación segura |
|---|---|
| new Date() / Date.now() en infraestructura, stock, impresión, notificación optimista y timestamps de UI | Instante actual, no fecha civil de negocio. Se formatea con zona explícita según contexto. |
| Date ISO de API en mappers/formatters | JSON con Z; driver Z, sin typeCast local. Programación usa helper explícito. |
| UTC getters/setters e ISO slices de helpers de calendario | Objetos auxiliares construidos como calendarios UTC, o serialización SQL UTC explícita; no se usa el día UTC para clasificar un instante BUSINESS. |
| subscriptions normalizador | ISO con zona usa Date como instante; strings civiles/SaaS se validan y mantienen en UTC. No getters locales ni Date de SQL con espacio para comparar. |
| SaleReturnsHistory sort por new Date(ISO).getTime | Ordena instantes absolutos, sin extraer día. |
| hooks notificación optimista readAt = new Date().toISOString | Instante efímero UTC del cliente, nunca write de reloj civil al servidor. |
| Copyright PublicFooter getFullYear | Año decorativo del navegador, sin persistencia, filtros ni numeración; conservado. |
| toLocaleString de cantidades/precios | Formato numérico, no temporal; no tocar. |

Números VTA/CMP usan currentBusinessDate del mismo instante UTC del alta; SUB usa calendario UTC SaaS. Orders no tiene generador diario nuevo. Constante BUSINESS_TIME_ZONE canónica por runtime (server helper y client helper), probadas con la misma matriz; no configuración por tenant ni librería nueva.

## Verificación histórica pendiente (bloquea producción)

La sesión phpMyAdmin UTC y los exports descritos por el operador son evidencia de entrada, no medición de Express ni prueba de todos los históricos. Sales/Purchases se implementan contra hipótesis UTC y fixtures anonimizados. Antes de activar el pool global deben verificarse también user_sessions.expires_at, fechas de período/pago manual de suscripciones, scheduled_at y legal effective_at/importadores. Si hubo valores locales/mixtos, no desplegar estos consumidores: entregar reconciliación separada con evidencia independiente. No se aplicó ni propone un UPDATE heurístico por horas.

## Actualización operativa informada — 2026-12-06

Según el contexto de auditoría remota aportado para F1: DEV `5930181819e4919c06e9d387a9f893c2a0d11551`, QA `1d9dd65bbdd4346904601200817d84ca6777fc10` y MASTER `0a34fbecd003cdbd17114155878866279e388364`, árbol común `827e50bbee6a7226d5e58602c8046fd74f6ddbde`; PR #198/#199 promovidos y Railway SUCCESS de Cajora API/frontend y API VITRUNO. No es una consulta remota ejecutada por Codex en esta fase. El checkout local inicial F1 limpio en dev / 5930181 sí fue verificado.

Operador confirma UTC y precio manual RETAIL/WHOLESALE **DEPLOYED**, pruebas manuales satisfactorias y DB Local / Test/QA / Producción **DB SYNCHRONIZED**, incluidos sales, purchases, dashboard, orders, cash_sessions y cash_settlements UTC. Sustituye los pendientes anteriores de aplicación/despliegue de esas dos funcionalidades. No acredita gate HTTP/MySQL/EXPLAIN UTC, medición de sesión Express, contraste histórico independiente ni fronteras reales: **NO ACREDITADOS**, permanecen pendientes. Pruebas DB-free/builds/QA de la implementación anterior conservan sus evidencias y fechas originales; esta confirmación no significa que se repitieron. ADR-014 sigue vigente. F1 comercial nueva no está desplegada ni sincronizada por esta confirmación.
