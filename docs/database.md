# Base de datos canonica

## F2.5 — Migración011 de combos duales (vigente)

[manual/011_bundle_dual_prices.sql](../server/src/db/manual/011_bundle_dual_prices.sql) extiende product_bundles con id_reference_deposit INT NULL y retail_price_override/wholesale_price_override DECIMAL(18,2) NULL. Sin backfill. Índice ix_bundle_reference_deposit (idBusiness,id_reference_deposit) y FK compuesta tenant-safe a deposits, RESTRICT. Reemplaza chk_bundle_mode para admitir CUSTOM_PRICES y agrega chk_bundle_dual_prices (positivos≤9e12, overrides solo en modo nuevo). fixed_price conserva regla previa. Los estados enabled/published y filas legacy quedan intactos.

Operador confirmó011 aplicada en127.0.0.1/punto_venta_integration_test; preflight real verificó las tres columnas y constraints nuevas. No afirma sincronización local/dev ni producción. Agente no ejecutó DDL/reset/seeds ni SQL remoto. Schema002..005 y baseline generado6032e9a7… preparados/validados estáticamente; no sustituir DB con baseline/install/seed. Migración reentrante por existencia; no repara definiciones divergentes, DDL hace commit implícito. Rama MySQL DROP CHECK/MariaDB DROP CONSTRAINT sigue patrón009; MariaDB no fue ejecutado.

Orden por ambiente: verificar destino/backup y010 instalada → detener cambios de definición → operador ejecuta011 completo con DELIMITER → comprobar objetos → backend compatible → frontend compatible → consumidor de catálogo que negocie versión2. **No reimportar procedures** por011. No habilitar nuevos modos con instancias viejas aún atendiendo tráfico. Publicación legacy de nuevos modos queda excluida por contrato; no se cambian campañas reales.

Rollback de aplicación: drenar intentos v3 pendientes, retirar frontend nuevo primero; antes de backend viejo, operador debe identificar CUSTOM_PRICES guardados y elegir mantener backend compatible o deshabilitar y convertir explícitamente cada definición, con aprobación/revisión de precios. Viejo backend ni siquiera entiende filas duales deshabilitadas al listarlas: deshabilitar solo no basta. No conversión automática general (FIXED_PRICE pierde dualidad), no borrar ventas/snapshots/columnas. Referencia/overrides solo quedan preservados por schema aditivo y respaldo. [Evidencia, comandos y límites](f2-5-sales-dual-bundles-validation.md). Los apartados anteriores conservan registros históricos de otras fases.

Estado operativo de la versión previa a la extensión unitType, confirmado el 2026-11-29: DB de **Local**, **Test/QA** y **Producción** sincronizadas según confirmación del operador, incluidas migraciones/procedures de las funcionalidades desplegadas. No es una verificación directa de DB por Codex. Gates/smokes no ejecutados siguen pendientes; las instrucciones de importación y rollback de este archivo se conservan para futuras instalaciones o reaplicaciones autorizadas.

## Catálogo público — extensión unitType

Cambio nuevo posterior a la sincronización informada: [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) agrega únicamente `p.unit_type` al SELECT de producto de `sp_storefront_get_products` y `sp_storefront_get_product_by_slug`. Firmas conservadas: cinco y dos entradas respectivamente. No cambia schema/products, COUNT, agregación, filtros, ranking ni el procedure de política del negocio; no requiere migración 010.

Local, Test/QA y Producción: SQL y despliegue de esta extensión **pendientes**, sin consultas ni SQL ejecutados por Codex. Con destino verificado, respaldo y autorización, reimportar storefront_catalog.sql completo respetando DELIMITER y desplegar el backend compatible. Importar SQL antes del backend permite que el mapper nuevo reciba el campo. El backend anterior ignora la columna adicional por nombre; aridad sin cambios. No instalar baseline/schema/seed completos sobre DB con datos. El DROP/CREATE de procedures sigue requiriendo una ventana controlada por el operador.

Baseline regenerado y validado en archivos; gate real UNIT/KG preparado, no ejecutado. El inventario de migraciones continúa en 001..009. [Contrato, pruebas y límites](storefront-unit-type-validation.md).

## Política mayorista configurable — migración 009

[manual/009_wholesale_qualification_policy.sql](../server/src/db/manual/009_wholesale_qualification_policy.sql) agrega a businesses `wholesale_qualification_type ENUM('AMOUNT','QUANTITY') NOT NULL DEFAULT 'AMOUNT'` y `wholesale_minimum_quantity INT NULL`. Reemplaza `chk_business_wholesale` para exigir el mínimo de la condición activa, validando también mínimos inactivos presentes. Conserva enabled/amount anteriores y no modifica Customers, precios ni ventas históricas. Retomable por existencia de objetos; no repara definiciones incompatibles. DDL hace commit implícito. Incluye DROP CHECK de MySQL y DROP CONSTRAINT de MariaDB según versión.

Schema 002/005, [businesses.sql](../server/src/db/procedures/businesses.sql) y [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) actualizados; baseline generado/validado estáticamente. `sp_get_business_by_id` y `sp_storefront_get_catalog` conservan una entrada, con dos columnas nuevas. `sp_update_business` pasa de 8 a 10 entradas, agregando tipo y cantidad después de minimum_amount; `p_wholesale_enabled IS NULL` preserva toda la política en patches ajenos. Null en el nuevo tipo con enabled presente identifica el par legacy AMOUNT y conserva la cantidad previa. Firmas Sales/Customers sin cambios.

Migración 009 aplicada/sincronizada en Local, Test/QA y Producción según confirmación del operador. businesses.sql y storefront_catalog.sql compatibles sincronizados, con backend/frontend desplegados según operador. Gate HTTP/MySQL ampliado y smoke real pendientes. Para futuras instalaciones: respaldo y destino verificados, migración 009, reimportación de ambos archivos y despliegue coordinado; el procedure de diez entradas no es compatible con el backend anterior de ocho binds. No instalar baseline sobre una DB existente. El ejemplo manual por slug conserva ROLLBACK por defecto; se recomienda la UI.

Codex no conectó ni aplicó SQL durante la implementación ni durante esta actualización documental; la aplicación posterior es confirmación del operador. [Firma exacta, evidencia y gate pendiente](wholesale-qualification-policy-validation.md).

## Reposición 2.0

Sin cambios de schema, tablas ni migración estructural. Único procedure modificado en [stock.sql](../server/src/db/procedures/stock.sql):

```sql
sp_get_critical_stock_report(
  p_idBusiness INT,
  p_idDeposit INT,
  p_searchProduct VARCHAR(160),
  p_alertStatus VARCHAR(30),
  p_maxQuantity DECIMAL(18,2),
  p_minQuantity DECIMAL(18,2),
  p_categoryIds JSON
)
```

Los cinco parámetros anteriores conservan orden; mínimo y categorías JSON se agregan al final. El service serializa IDs o envía NULL sin categorías. Se incorporan categoría y nombre mediante LEFT JOIN con negocio, sin alterar la selección crítica/activa ni los estados. El carrito solo utiliza sessionStorage del frontend.

sp_get_critical_stock_report de siete parámetros sincronizado en Local, Test/QA y Producción, con backend/frontend compatibles desplegados según confirmación del operador. Smoke HTTP/MySQL real pendiente. Para futuras reaplicaciones autorizadas, respaldar la definición y reimportar el bloque completo DROP/DELIMITER/CREATE desde stock.sql, coordinando con el backend de siete binds: mezclar firmas viejas/nuevas falla. El baseline fue validado estáticamente para instalaciones limpias; no instalarlo sobre DB existente. [Evidencias y actualización posterior](restock-v2-validation.md).

## Convención temporal UTC — rollout confirmado por operador

Instantes DATETIME se leen/escriben UTC con `timezone: 'Z'` de mysql2 y `SET SESSION time_zone = '+00:00'` esperado antes de cada adquisición del pool. No cambiar GLOBAL, tipos, defaults ni históricos. NOW/default/on-update permanecen válidos bajo esa sesión. El adaptador local argentino anterior dejó de convertir lecturas. IANA BUSINESS define filtros/números/presentación; SaaS mantiene UTC.

Esta entrega reemplaza la interpretación anterior de DATETIME argentino de ADR-012. La confirmación histórica del operador no era medición de Express; phpMyAdmin UTC no demuestra todos los escritores/históricos. Aplicación SQL/backend/frontend **confirmada por operador** en Local, Test/QA y Producción al 2026-12-06. No se ejecutó SQL por Codex ni se acreditaron gate real/EXPLAIN, sesión Express, escritores externos o semántica histórica independiente. Ver actualización operativa posterior; F1 comercial es un cambio nuevo no aplicado.

Scripts de actualización: reimportar los seis archivos canónicos completos, con sus DELIMITER, en este orden: [sales.sql](../server/src/db/procedures/sales.sql), [purchases.sql](../server/src/db/procedures/purchases.sql), [dashboard.sql](../server/src/db/procedures/dashboard.sql), [orders.sql](../server/src/db/procedures/orders.sql), [cash_sessions.sql](../server/src/db/procedures/cash_sessions.sql), [cash_settlements.sql](../server/src/db/procedures/cash_settlements.sql). No hay migración 010 estructural ni runner nuevo. Cada archivo incluye DROP/CREATE; requiere autorización, respaldo y ventana coordinada sin tráfico incompatible. Aridades nuevas: create_sale 14, create_purchase 11, charts_and_lists 6; types Orders p_from/p_to pasan a DATETIME. Restaurar definiciones instaladas respaldadas junto al código compatible para rollback; nunca aplicar desplazamientos de datos.

Baseline regenerado/validado para instalaciones limpias; **no importarlo en DB existente**. JSON_TABLE mantiene requisito MySQL 8 / MariaDB 10.6+; versión/permisos reales y planes aún sin validar. [Diagnóstico SQL manual de lectura](../server/src/db/manual/utc_normalization_verify.sql), diagnóstico del pool y pasos exactos en [validación UTC](utc-normalization-validation.md). No se ejecutó SQL ni consulta contra DB en esta entrega.

## Fuentes y operacion

La fuente SQL vigente esta en [server/src/db](../server/src/db/README.md). El detalle de instalacion permanece alli; [BASELINE_AUDIT](../server/src/db/BASELINE_AUDIT.md) conserva auditoria historica, no sustituye el schema actual.

Este documento conserva operacion/modelo de DB a nivel sistema. Los patrones de ejecucion backend viven en [transactions](../server/docs/transactions.md) y [security-tenancy](../server/docs/security-tenancy.md); la documentacion tecnica proxima a DB permanece en su ubicacion.

| Fuente | Responsabilidad |
| --- | --- |
| [schema/002_create_tables.sql](../server/src/db/schema/002_create_tables.sql) | Tablas finales, columnas y primary keys; InnoDB, utf8mb4, utf8mb4_unicode_ci. |
| [schema/003_add_indexes.sql](../server/src/db/schema/003_add_indexes.sql) | Indices y unicidad, incluida idempotencia por tenant. |
| [schema/004_add_foreign_keys.sql](../server/src/db/schema/004_add_foreign_keys.sql) | Relaciones y FKs compuestas por negocio donde corresponda. |
| [schema/005_add_constraints.sql](../server/src/db/schema/005_add_constraints.sql) | CHECKs de dominio. |
| [procedures](../server/src/db/procedures) | Logica SQL actual, incluido catalogo publico. |
| [seeds](../server/src/db/seeds) / [publications](../server/src/db/publications) | Planes, permisos y catalogo legal / publicaciones oficiales versionadas. |
| [manual](../server/src/db/manual) | Cambios revisados para bases existentes; no forman parte de la instalacion limpia. |
| [generated/cajora_v1_0_full.sql](../server/src/db/generated/cajora_v1_0_full.sql) | Baseline completo generado, importable sin SOURCE; no editar a mano. |
| [tools](../server/src/db/tools) | Builder/validator de archivos y herramientas de DB local. |

[install.sql](../server/src/db/install.sql) y [db-baseline.manifest.mjs](../server/src/db/tools/db-baseline.manifest.mjs) fijan el orden: schema 002..005 -> seeds -> procedures -> publications. El instalador requiere base vacia previamente seleccionada; no crea, selecciona ni elimina una DB. No reproducirlo sobre una instalacion existente.

Desde `server`:

```sh
npm run db:build-baseline
npm run db:validate-baseline
```

Son operaciones de archivos. El builder regenera el SQL completo; el validator compara generado/manifest/instalador y consistencia estatica. Un resultado aprobado no demuestra ejecucion ni compatibilidad efectiva de cada sentencia en MySQL/MariaDB. Usar el [checklist manual](../server/src/db/MANUAL_BASELINE_TEST.md) con un operador autorizado para pruebas reales.

## Cambios y restricciones

Para instalaciones nuevas, actualizar schema/procedures/seeds segun corresponda y regenerar baseline por tooling. Si cambian archivos de entrada, mantener manifest e instalador alineados. Para bases existentes, preparar ademas migracion aditiva/manual revisada; no reemplazarla con el instalador limpio ni recrear carpetas historicas `fixed`/`tables`.

Inventario canónico de nueve migraciones manuales (001..009). DB de Local, Test/QA y Producción sincronizadas según confirmación del operador; 009 aplicada y 008 sincronizada con la funcionalidad desplegada. Esto no agrega evidencia de gates reales:

| Archivo | Alcance |
| --- | --- |
| [001](../server/src/db/manual/001_slugs_sale_mode_public_catalog.sql) | Slugs, sale mode y catálogo público |
| [002](../server/src/db/manual/002_customers_v2.sql) | Customers v2 |
| [003](../server/src/db/manual/003_orders_core.sql) | Orders Core |
| [004](../server/src/db/manual/004_order_to_sale.sql) | Order → Sale |
| [005](../server/src/db/manual/005_delivery_providers.sql) | Delivery Providers |
| [006](../server/src/db/manual/006_returns_refunds.sql) | Returns/Refunds |
| [007](../server/src/db/manual/007_wholesale_pricing.sql) | Wholesale Pricing inicial |
| [008_stock_transfer_reference_lookup.sql](../server/src/db/manual/008_stock_transfer_reference_lookup.sql) | Índice de referencias de transferencia |
| [009_wholesale_qualification_policy.sql](../server/src/db/manual/009_wholesale_qualification_policy.sql) | Condición inicial AMOUNT/QUANTITY |

El historial de aplicación y pruebas por fase se conserva en sus validaciones. Orders 003 es aditiva sobre una base compatible con Customers v2; luego se importan procedures/orders.sql completos. Para futuras instalaciones: backup, DB/destino verificados y revisión del operador; no ejecutar install ni el seed completo sobre DB con datos.

Actualizacion posterior a la entrega inicial: el operador confirma SQL F3 aplicado/sincronizado en local, test y produccion. La [validacion real F3](f03-orders-core-validation.md) comprobo HTTP/procedures en MySQL 8.0.33 test local; el agente no ejecuto migraciones ni consulto produccion. No equivale a validar MariaDB/hosting remoto ni a reinstalar el baseline.

Toda aplicacion SQL real requiere autorizacion del operador, backup, confirmacion de base/ambiente y ventana de mantenimiento cuando corresponda. DDL puede hacer commits implicitos; no prometer rollback integral. No deshabilitar FKs/safe updates para sortear errores. Respetar DELIMITER al importar archivos completos, tambien en DROP PROCEDURE. No ejecutar automaticamente SQL, migraciones ni `db:local:create/reset`. Ver [AGENTS](../AGENTS.md).

## Modelo resumido actual

| Area | Entidades |
| --- | --- |
| Identidad y SaaS | businesses, users, business_users, platform_users, permissions, role_permissions, business_user_permissions, user_sessions, subscription_plans, business_subscriptions, subscription_events, subscription_payments, legal_documents, legal_document_versions, legal_acceptances |
| Maestros | customers, suppliers, product_categories, products, product_images, deposits, payment_methods |
| Inventario | stock, stock_movements |
| Compras | purchases, purchase_details |
| Pedidos internos | orders, order_details, order_events; referencia inversa via sales.idOrder |
| Ventas y entregas | sales, sale_details, sale_payments, sale_payment_events, sale_deliveries, delivery_events |
| Caja | cash_registers, cash_sessions, cash_movements, cash_settlements, cash_session_payment_summaries |
| Notificaciones y auditoria | notifications, notification_recipients, platform_audit_logs; eventos de pagos, entregas y suscripciones en sus propias tablas |

Orders guarda snapshots de cliente/productos; alta/edicion/preparacion no reservan ni descuentan stock. La conversion F5 crea Sales y sus efectos atomicos con un vinculo unico. `idBusiness` delimita las entidades del negocio; existen catalogos/identidades de plataforma globales. Stock es por negocio/producto/deposito. `purchase_details` posee `idDeposit`; no la cabecera de compra. `payment_methods` es unico por `(idBusiness, name)`, permite repetir code. Cantidades y montos usan DECIMAL segun schema; revisar precision concreta antes de ampliar contratos.

## Customers v2 y despliegue

Schema: `first_name`/`last_name` NOT NULL, documento opcional como par, UNIQUE `(idBusiness, document_type, document_number)` y CHECK del par. `uk_customer_business_id` mantiene la relacion tenant-safe con Sales. `fullName` es derivado; Customers no tiene columna `name`.

La [guia especifica Customers v2](../server/src/db/CUSTOMERS_V2.md) contiene el orden exacto: estructura manual 002, luego customers, sales, tickets, cash_settlements, dashboard y platform_businesses procedures, seguido de backend/frontend compatibles. La guia fue redactada en la fase backend y su advertencia de frontend es historica: el frontend compatible ya existe; no prueba que este desplegado.

La llamada actual `CALL sp_migrate_customers_v2(1)` SOLO sirve para datos descartables: conserva IDs/relaciones, usa nombre legacy recortado y apellido temporal `Sin apellido`. Puede perder caracteres; no reconstruye identidades reales. Con argumento 0 bloquea filas legacy antes de ALTER. No se aplico en F0; para clientes reales el operador debe preparar una migracion revisada.

## Ambientes

El contexto operativo aportado indica backend/frontend separados en Render, DB alojada MariaDB/Hostinger y desarrollo MySQL local. F0 no certifica configuracion ni despliegues activos. No inferir que una conexion es local por ejecutar localmente la app.

Para el frontend estatico, la referencia operativa es raiz `client`, build `npm ci && npm run build`, salida `dist` y rewrite SPA `/* -> /index.html`. `VITE_BACKEND_URL` se incorpora en build. Verificar destino por ambiente, CORS, cookies y configuracion de produccion antes de desplegar; no copiar secretos entre QA y produccion.

## F5 — Vinculo y entrega en Sales

`sales.idOrder INT NULL`, UNIQUE `(idBusiness,idOrder)` y FK a orders por las mismas columnas: POS usa NULL y un Order tiene como maximo una Sale, aun cancelada. No existe orders.idSale. `sales.delivery_fee DECIMAL(18,2) NOT NULL DEFAULT 0.00`; checks no negativo y total = subtotal - discount_total + delivery_fee. El baseline anterior no tenia un CHECK de total Sales que hubiera que eliminar.

Orden de despliegue F5 (aplicado segun operador, no ejecutado por el agente): revisar backup, ambiente y totales existentes; detener escrituras; aplicar [manual/004_order_to_sale.sql](../server/src/db/manual/004_order_to_sale.sql), luego importar completos [sales.sql](../server/src/db/procedures/sales.sql) y [orders.sql](../server/src/db/procedures/orders.sql), y desplegar backend compatible antes de reanudar escrituras. sp_create_sale pasa de 11 a 13 parametros; requiere coordinar procedures/backend, incluido POS directo. La migracion agrega permiso orders.convert y grant ADMIN sin resetear otros grants. DDL no es atomico; si falla un check, revisar datos con el operador, no corregirlos silenciosamente. No aplicar baseline/seed completos sobre una DB existente.

Sin nuevos archivos de procedures, manifest/install conservan su orden. Baseline regenerado con tooling oficial. F4.1 orders.sql aplicado/probado en local/test/produccion segun operador; no es verificacion del agente ni incluye SQL F5. [Validacion F5](f05-order-to-sale-backend-validation.md) registra el gate real F5 11/11 ejecutado al iniciar F6, sin verificar produccion.

## F7 — Proveedor logistico

sale_deliveries agrega provider_type ENUM(INTERNAL,THIRD_PARTY) nullable, external_provider_name(120), external_reference(150), external_contact_name(160), external_contact_phone(80) y external_cost DECIMAL(18,2) nullable. CHECK exige combinaciones no ambiguas y costo no negativo. Se conserva la FK existente assigned_to_user_id -> users.idUser; esa FK sola no comprueba pertenencia al negocio. El helper SQL exige business_users activo del mismo idBusiness, rol DELIVERY y usuario activo antes de asignar. No se agregan indices/FKs ni otro archivo de procedures; schema 003/004 y manifest/install conservan su estructura. Schema 002/005, procedures y baseline reflejan el modelo nuevo.

[005_delivery_providers.sql](../server/src/db/manual/005_delivery_providers.sql) es la numeracion libre siguiente. Backfill user no-null -> INTERNAL; sin user queda NULL y no se asume tercero. Conserva estados historicos (no convierte registros antiguos ni inventa proveedor); los checks son de combinacion de campos, sin imponer PENDING retroactivamente a toda fila sin usuario. La migracion es retomable por presencia de columnas/constraint, no una reparacion de objetos preexistentes modificados manualmente.

Orden de despliegue F7 (aplicado segun operador): backup/DB confirmada, parar escrituras, aplicar 005 y luego importar completos procedures/deliveries.sql, procedures/sale_payments.sql y procedures/sales.sql antes de backend/client compatibles. sp_delivery_create: 10 -> 16 parametros; sp_delivery_assign: 4 -> 10. No correr baseline/install/seed completos sobre DB existente. DDL tiene commits implicitos; revisar datos antes de aplicar, no relajar constraints ni desactivar FKs. Actualizacion: operador confirma aplicado local/test/produccion y gate F7 real 15/15 aprobado en test loopback, sin pruebas productivas; el agente no aplico SQL. Detalle: [evidencias](f07-delivery-providers-cancellation-validation.md).


## F8 — Returns y Refunds compensatorios

Tres tablas nuevas: sale_returns (importes, motivo, actor, request_hash para replay), sale_return_items (linea original/producto/cantidad/restock/importe) y sale_refunds (pago original/importe/IDs caja y movimiento opcionales). UNIQUE negocio/UUID, negocio/numero y claves tenant/ID. Indices por Sale/fecha, linea y pago; FKs compuestas tenant-safe a Sale, Return, Sale Detail, Product, Payment, Cash Session y Cash Movement; actor FK a users y pertenencia activa verificada por service. CHECKs de cantidades/restock/importes/totales y par caja/movimiento. No son tablas editables desde API.

stock_movements agrega SALE_RETURN en movement_type/reference_type; reference_id se amplia INT -> BIGINT para IDs Return sin truncamiento. sale_payment_events agrega PAYMENT_REFUNDED; payment.status no cambia. No se agregan estados a Sales ni se cambian metricas gross. Cash refund usa EXPENSE SALE_REFUND; live summary/cierre existentes ya restan todos los EXPENSE sin filtrar categoria, sin tocar contadores manualmente.

Despliegue y SQL F8 sincronizados en Local, Test/QA y Producción según confirmación del operador. Para futuras instalaciones autorizadas: backup/DB confirmada, detener escrituras y aplicar [manual/006_returns_refunds.sql](../server/src/db/manual/006_returns_refunds.sql) (siguiente numero libre verificado), luego importar completos [procedures/sale_returns.sql](../server/src/db/procedures/sale_returns.sql) y [procedures/sales.sql](../server/src/db/procedures/sales.sql), y desplegar backend compatible antes de reanudar. 006 crea estructura/indices/FKs/checks, amplia enums/reference_id y agrega permisos/grant ADMIN sin resetear grants ajenos. DDL tiene commits implicitos; es retomable por existencia de tablas/objetos, sin reparar estructuras divergentes. No importar seeds/baseline/install completos sobre DB existente ni desactivar FKs. No requiere reimportar procedures Payments/Delivery/Cash/Orders por F8.

Schema 002..005, seeds, manifest/install y baseline generados reflejan el mismo modelo. Helper sp_sale_return_apply_item participa en la transaccion del service: no invocarlo aislado. Durante la implementación F8 el agente no ejecutó migraciones, SQL ni suite real. Al iniciar F9 el operador informó gate F8 24/24 aprobado en DB test loopback, con cleanup/FKs preservados; no es una suite productiva ni una nueva ejecución en esta tarea documental. [Validacion](f08-returns-refunds-core-validation.md).

## F10.1 — Política mayorista inicial (registro de implementación)

La evidencia siguiente conserva el historial F10.1. Estado operativo al 2026-11-29: cambios SQL sincronizados en Local, Test/QA y Producción y versión desplegada según confirmación del operador; la política actual se amplía con 009, documentada al inicio de este archivo.

Nueva [manual/007_wholesale_pricing.sql](../server/src/db/manual/007_wholesale_pricing.sql), numero libre verificado tras 001..006. Aplicada local/test segun operador al iniciar F10.2; agente no ejecuto migraciones/DDL. Gate real 19/19 aprobado en test loopback, sin verificacion productiva. No crea tablas, indices, FKs ni permisos; schema 003/004 y manifest/install mantienen orden. Baseline regenerado con tooling oficial; no sustituye la migracion.

| Tabla | Columnas agregadas originalmente por 007 (009 amplía businesses) |
| --- | --- |
| businesses | wholesale_enabled TINYINT(1) NOT NULL DEFAULT 0; wholesale_minimum_amount DECIMAL(18,2) NULL |
| customers | pricing_tier ENUM(RETAIL,WHOLESALE) NOT NULL DEFAULT RETAIL; wholesale_since DATETIME NULL |
| sales | pricing_type ENUM(RETAIL,WHOLESALE) NULL sin backfill. sp_create_sale inserta RETAIL para nuevas cabeceras; service valida/persiste WHOLESALE en la misma transaccion. |

Checks originales de manual 007 (ampliados por 009/schema 005): enabled 0/1, minimo null o positivo y obligatorio al habilitar; RETAIL exige since null y WHOLESALE exige fecha; Sale WHOLESALE exige Customer. ENUM limita valores. Historia Sales mantiene NULL; Customers existentes comienzan RETAIL/null. No se infiere clasificacion desde ventas previas. SQL directo fuera del backend no reemplaza validacion mayorista del service.

Orden para DB existente compatible con 001..006:

1. Operador confirma host, ambiente y DB seleccionada, toma backup y detiene escrituras/coordina ventana.
2. Revisar/aplicar manual 007 completo. DDL tiene commits implicitos; reejecucion omite columnas/checks existentes, no repara definiciones discrepantes. Revisar incompatibilidades sin cambios silenciosos ni desactivar FKs.
3. Reimportar completos [businesses.sql](../server/src/db/procedures/businesses.sql), [customers.sql](../server/src/db/procedures/customers.sql), [sales.sql](../server/src/db/procedures/sales.sql) y [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql), respetando DELIMITER. sp_update_business cambia 6 -> 8 argumentos; Sales/Customers mantienen firmas.
4. Desplegar backend F10.1 compatible antes de reanudar escrituras. No aplicar install/baseline/seed completos sobre esa DB.
5. Gate autorizado ejecutado al iniciar F10.2: 19/19 aprobado en DB test loopback, nunca produccion. Config y casos: [evidencia](f10-1-wholesale-pricing-core-validation.md). Luego confirmar despliegue por ambiente.

VITRUNO no se activa desde la migracion. Con business.update, PATCH /businesses/me permite true/50000 en el tenant autenticado. Alternativa separada actualizada para 009 [configure_wholesale_business.example.sql](../server/src/db/manual/configure_wholesale_business.example.sql): slug inicial NULL, UPDATE por slug unico activo, revision de fila y ROLLBACK por defecto. Requiere configurar/revisar manualmente; no se ejecuta automaticamente ni figura en manifest/install. No se verifico ni modifico configuracion real de VITRUNO.

Cabecera Sales bloquea Customer por tenant despues de caja y antes de INSERT/FK; evita upgrades concurrentes de locks FK al promover desde cajas diferentes. Service reutiliza conexion, lee politica con lock compartido y productos ordenados FOR UPDATE. Fallos economicos revierten promocion y fecha. Cancelar/devolver no degrada. [Decision](decisions.md), [contrato](contracts.md).

## Gestión manual de condición comercial de Clientes

El [SQL canónico](../server/src/db/procedures/customers.sql) usa las columnas de F10.1. `sp_create_customer` pasa de 9 a 10 entradas al agregar `p_pricing_tier` al final. `sp_update_customer` pasa de 15 a 17 al agregar `p_pricing_tier, p_update_pricing_tier` al final. En UPDATE un flag de 0 preserva los campos. Con flag de 1 se calcula `wholesale_since` desde el valor actual dentro del mismo UPDATE por negocio e ID. No hay cambio de esquema ni nueva migración estructural.

customers.sql compatible y gestión manual de condición comercial desplegados/sincronizados en Local, Test/QA y Producción según confirmación del operador. [Gate ampliado de test](customer-manual-pricing-tier-validation.md) pendiente. Para futuras reaplicaciones, verificar destino, respaldar definiciones y reimportar customers.sql completo respetando DELIMITER, coordinado con el backend: las firmas anteriores no admiten las llamadas nuevas. Rollback restaura definiciones y backend juntos. Sin cambio de roles/datos; baseline solo para instalaciones limpias.

## Buscador publico — actualizacion exclusiva de procedure

[storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) amplia search a nombre/slug de categoria y agrega ranking antes de LIMIT/OFFSET en sp_storefront_get_products. Firma, DTO, schema, indices y collation no cambian. El baseline generado refleja el cambio para instalaciones limpias; no se agrega migracion de tablas ni se cambia manifest/install.

Para DB existentes, operador debe confirmar host/ambiente/DB, backup y ventana de actualizacion, y revisar/importar completo ese archivo respetando DELIMITER. Contiene DROP/CREATE de procedures y un DROP legacy ya existente; DDL no tiene rollback transaccional integral. No usar install/baseline/seed completos sobre DB con datos. Repetir por ambiente: local/test -> QA -> produccion; cada aplicacion requiere autorizacion y verificacion de definicion instalada. Guardar la definicion previa para recuperacion revisada si falla el import.

El agente solo edito archivos y genero/valido baseline; no aplico ni consulto DB. El [gate HTTP/DB preparado](../server/vitest.storefront-catalog-integration.config.ts) admite solo loopback y punto_venta_integration_test, comprueba que SHOW CREATE PROCEDURE coincida con el cuerpo canonico antes de crear fixtures UUID y limpia solo esos fixtures sin desactivar FKs. No instala SP ni prepara schema. Procedures sincronizados en Local, Test/QA y Producción según confirmación del operador; gate combinado de búsqueda/stock pendiente; [evidencias y limites](storefront-catalog-search-category-validation.md).

## T1 — Actualización de procedures de stock

stock_movements.sql compatible sincronizado en Local, Test/QA y Producción según confirmación del operador, con backend batch desplegado. Gate HTTP/MySQL de T1 pendiente.

Para una DB existente, aplicar [stock_movements.sql](../server/src/db/procedures/stock_movements.sql) completo respetando `DELIMITER`, con ambiente confirmado y autorización del operador según el procedimiento de despliegue. Coordinar la actualización antes de habilitar el backend batch. El archivo define el helper `sp_apply_stock_transfer_item` y el wrapper individual de seis entradas. El baseline generado incorpora ambos para instalaciones limpias.

T1 reutiliza `uk_stock_product_deposit` y las FKs por negocio. El ID autoincremental del primer movimiento de salida agrupa el lote en el `reference_id` existente. El cambio requiere solo reemplazar procedures y el gate de test preparado. [Validación T1](stock-batch-transfer-backend-validation.md).

## T2.2 — Índice y búsqueda de referencias de transferencia

El índice `idx_stock_movements_business_reference` cubre `(idBusiness, reference_type, reference_id)`. Figura en [schema canónico](../server/src/db/schema/003_add_indexes.sql) y en el baseline regenerado. Las FKs de movimientos conservan los IDs de producto, depósitos y usuario. El endpoint histórico usa joins por negocio para producto y depósitos, con lectura del usuario por su ID persistido. El grupo se consulta en un SELECT parametrizado, sin locks.

Para bases existentes, con autorización y destino confirmado, aplicar [manual/008_stock_transfer_reference_lookup.sql](../server/src/db/manual/008_stock_transfer_reference_lookup.sql) y reimportar completo [procedures/stock_movements.sql](../server/src/db/procedures/stock_movements.sql) para activar la búsqueda por referencia. La migración agrega el índice por nombre de forma idempotente y preserva las filas. La firma del procedure de listado sigue vigente. Promover local/test, QA y producción por ambiente según el flujo del operador. Migración 008 e índice/procedure sincronizados en Local, Test/QA y Producción, con funcionalidad desplegada según confirmación del operador; gate HTTP/MySQL pendiente. [Validación T2.2](stock-transfer-history-reprint-validation.md).

## T3 — Stock público global

`sp_storefront_get_products` y `sp_storefront_get_product_by_slug` suman cantidades positivas por negocio y producto en todos los depósitos activos. Ambos enlazan depósito por negocio e ID y el agregado por negocio y producto. El baseline generado incluye estas definiciones para instalaciones limpias.

Para bases existentes, el operador autorizado debe reimportar completo [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) respetando `DELIMITER` y verificar la definición instalada de ambos procedures. El archivo incluye la mejora de búsqueda. T3 conserva schema, índices, firmas e instalación y no requiere una migración. Procedures sincronizados en Local, Test/QA y Producción según confirmación del operador; gate combinado real pendiente. El [gate combinado de búsqueda y stock](storefront-global-stock-validation.md) verifica ambos cuerpos antes de crear fixtures y se ejecuta únicamente en la base de integración autorizada.

## INV-CAT-P1 — Procedures de inventario administrativo

Procedures/backend sincronizados en Local, Test/QA y Producción según confirmación del operador; rollout desplegado. Validación HTTP/MySQL y planes de consulta pendientes. Las instrucciones de promoción/rollback siguientes aplican a futuras instalaciones autorizadas.

En [stock.sql](../server/src/db/procedures/stock.sql), `sp_get_advanced_stock_inventory` pasa de 9 a 10 argumentos. El orden es `idBusiness, search, idDeposit, quantity, minQuantity, maxQuantity, alertStatus, categoryIds, limit, offset`. `sp_get_stock_inventory_export` usa los primeros 8 y lee hasta 2.001 filas para detectar un resultado mayor a 2.000 sin traer la colección completa. El driver recibe un array JSON serializado como parámetro bind o SQL `NULL`. `JSON_TABLE` ya se usa en el repo y es compatible con MySQL 8.0.33, versión registrada en el gate F3. La ejecución de estos procedures y su plan siguen pendientes de prueba en cada motor de destino. T3, tablas e índices quedan intactos.

Con autorización independiente, promover en orden local/test → QA → producción. Guardar primero las definiciones instaladas y la versión del backend. En cada ambiente, coordinar una ventana sin tráfico hacia el backend durante el reemplazo de procedures y la actualización de Node. Reimportar el archivo canónico completo respetando `DELIMITER`, verificar las firmas instaladas y desplegar el backend de la misma versión. La firma de 9 argumentos es incompatible con la llamada nueva, incluso si `categoryIds` se omite. Validar contrato, tenant, límites y plan antes de reabrir tráfico. Para revertir, con la ventana aún abierta restaurar la definición de 9 argumentos y el backend previo, retirar el SP nuevo si se instaló y verificar el listado previo. El baseline generado corresponde a instalaciones limpias. [Validación y pendientes](inv-cat-p1-validation.md).

## Actualización operativa informada — 2026-12-06

Según el contexto de auditoría remota aportado para F1: DEV `5930181819e4919c06e9d387a9f893c2a0d11551`, QA `1d9dd65bbdd4346904601200817d84ca6777fc10` y MASTER `0a34fbecd003cdbd17114155878866279e388364`, árbol común `827e50bbee6a7226d5e58602c8046fd74f6ddbde`; PR #198/#199 promovidos y Railway SUCCESS de Cajora API/frontend y API VITRUNO. No es una consulta remota ejecutada por Codex en esta fase. El checkout local inicial F1 limpio en dev / 5930181 sí fue verificado.

Operador confirma UTC y precio manual RETAIL/WHOLESALE **DEPLOYED**, pruebas manuales satisfactorias y DB Local / Test/QA / Producción **DB SYNCHRONIZED**, incluidos sales, purchases, dashboard, orders, cash_sessions y cash_settlements UTC. Sustituye los pendientes anteriores de aplicación/despliegue de esas dos funcionalidades. No acredita gate HTTP/MySQL/EXPLAIN UTC, medición de sesión Express, contraste histórico independiente ni fronteras reales: **NO ACREDITADOS**, permanecen pendientes. Pruebas DB-free/builds/QA de la implementación anterior conservan sus evidencias y fechas originales; esta confirmación no significa que se repitieron. ADR-014 sigue vigente. F1 comercial nueva no está desplegada ni sincronizada por esta confirmación.

## F1 comercial — migración 010 aplicada según operador; gate pendiente

[010_commercial_pricing.sql](../server/src/db/manual/010_commercial_pricing.sql) aditiva/reanudable por existencia: cinco tablas nuevas product_bundles, product_bundle_items, product_promotions, commercial_sale_requests y sale_commercial_lines; columna nullable sale_details.unit_cost_snapshot sin backfill; índices/constraints/FKs tenant y permisos/grants nuevos conservadores. Código F1 no queda sincronizado por confirmaciones de UTC/009 anteriores.

Orden por ambiente autorizado: respaldar/verificar destino y definiciones → ejecutar 010 completo con DELIMITER → reimportar [sales.sql](../server/src/db/procedures/sales.sql) completo → desplegar backend compatible/drenar instancias anteriores antes de usar flujo nuevo → preflight/smoke/gate de test. No seed completo, baseline ni schema sobre DB con datos. Firmas conservadas sp_create_sale(14) y sp_create_sale_detail_and_discount_stock(9); este último devuelve idSaleDetail adicional y captura costo. No nuevos procedures de runtime; manifest/install no necesitan nuevas entradas. Baseline actualizado para instalación limpia.

[Verificación manual de lectura](../server/src/db/manual/commercial_pricing_verify.sql), [contrato](../server/docs/commercial-pricing.md), [gates y rollback](f1-commercial-pricing-backend-validation.md). MySQL8/MariaDB10.6+ como repo; no ejecución de motor/SQL por Codex. Rollback desactiva nuevas ofertas y vuelve a código/procedures verificados compatibles sin DROP/backfill ni borrar ventas/snapshots; DDL commit implícito.


## Actualización operativa F2 — 2026-12-06

El contexto aportado por el operador informa DEV `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, QA `324c023833c2c3d87a4411977f25a4c868ada9ba`, MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol común `72d86bb26960767d530769df3f33a555b0d11e00`, PR #200/#201 promovidos y Railway SUCCESS de Cajora API/frontend/API VITRUNO a las 21:23 UTC (18:23 Argentina). F1 **DEPLOYED / DB SYNCHRONIZED** Local/Test-QA/Producción con 010 + sales.sql según operador; no es verificación independiente de DB ni una consulta remota de Codex. Checkout inicial F2 limpio en dev/fa1e27e sí inspeccionado.

Gate real F1 resuelto y ejecutado el 2026-12-06: **21/21 PASS** en MySQL **8.0.33**, `127.0.0.1:3306`, `NODE_ENV=test`, DB exacta `punto_venta_integration_test`. El bloqueo inicial de configuración se resolvió con el perfil local existente, corroborado por el operador; credenciales solo en memoria, sin modificar .env ni crear .env.test. Preflight de la suite validó sesión UTC +00:00/driver Z, tablas, columna de costo, constraints/índices, cinco permisos, cuerpos/firmas Sales 14/9 y plan activo. Incluye HTTP autenticado, legacy, concurrencia/idempotencia, devoluciones/anulación y cinco EXPLAIN. Cleanup de fixtures UUID aprobado; postflight independiente: cero tenants/usuarios commercialtest y FK checks=1. Sin DDL/reset/migraciones, conexión remota ni datos productivos. Los gates históricos UTC y smokes externos no se certifican por este resultado.

F2 implementa el CRUD/UI independiente provisional solicitado por el operador. El gate F1 ya no bloquea: está aprobado. Nueva Venta comercial, agrupación histórica, costo histórico en detalle e impresión siguen pendientes de implementación; F2 completa todavía no está entregada ni lista para promoción. No activar campañas reales con consumidores incompletos. [Evidencias y alcance pendiente](f2-commercial-pricing-frontend-validation.md).

## F2.6-A — Procedure de búsqueda pública

Sin migración de schema ni índices nuevos. UNIQUE `uk_product_business_barcode (idBusiness,barcode)` y stock `uk_stock_product_deposit (idBusiness,idProduct,idDeposit)` existentes soportan la lectura POS; SHOW INDEX/EXPLAIN real verificó barcode const/una fila en test autorizado. Cinco parámetros de sp_storefront_get_products conservados. Tokens AND hasta8, whitespace normalizado y LIKE literal con ESCAPE `!`; SELECT/COUNT mismo WHERE. Requiere JSON_TABLE/REGEXP_REPLACE; ejecución acreditada solo MySQL8 del gate, no MariaDB.

Operador instaló [procedure mínimo](../server/src/db/manual/f2_6a_storefront_search.sql) en loopback/test confirmado en chat; gate comprobó SHOW CREATE contra canónico. Código/baseline generado sincronizados. No instalar baseline completo ni reimportar otros procedures para este cambio. Preparados [rollback anterior](../server/src/db/manual/f2_6a_storefront_search_rollback.sql), [orden, preflight y límites](f2-6a-search-backend-validation.md#sql-despliegue-y-rollback). Otros ambientes requieren instalación del operador con backup/destino/privilegios verificados y despliegue coordinado; agente no ejecutó DDL/reset ni DB remota.

### Confirmación operativa al iniciar F2.6-B

El brief del operador informa DB Local/Test/Producción sincronizadas para F2.6-A y QA PR211/API SUCCESS. Sustituye el pendiente de instalación de A en otros ambientes; no es verificación independiente ni confirmación de master/backend productivo actualizado. B es frontend: no migración ni SQL nuevos, no reinstalar procedure. No hubo conexión DB ni DDL por Codex en B.
