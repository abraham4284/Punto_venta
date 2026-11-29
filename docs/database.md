# Base de datos canonica

## Política mayorista configurable — migración 009

[manual/009_wholesale_qualification_policy.sql](../server/src/db/manual/009_wholesale_qualification_policy.sql) agrega a businesses `wholesale_qualification_type ENUM('AMOUNT','QUANTITY') NOT NULL DEFAULT 'AMOUNT'` y `wholesale_minimum_quantity INT NULL`. Reemplaza `chk_business_wholesale` para exigir el mínimo de la condición activa, validando también mínimos inactivos presentes. Conserva enabled/amount anteriores y no modifica Customers, precios ni ventas históricas. Retomable por existencia de objetos; no repara definiciones incompatibles. DDL hace commit implícito. Incluye DROP CHECK de MySQL y DROP CONSTRAINT de MariaDB según versión.

Schema 002/005, [businesses.sql](../server/src/db/procedures/businesses.sql) y [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) actualizados; baseline generado/validado estáticamente. `sp_get_business_by_id` y `sp_storefront_get_catalog` conservan una entrada, con dos columnas nuevas. `sp_update_business` pasa de 8 a 10 entradas, agregando tipo y cantidad después de minimum_amount; `p_wholesale_enabled IS NULL` preserva toda la política en patches ajenos. Null en el nuevo tipo con enabled presente identifica el par legacy AMOUNT y conserva la cantidad previa. Firmas Sales/Customers sin cambios.

Rollout pendiente en local/test/producción: respaldo y verificación del destino, aplicar manual 009, reimportar completos businesses.sql y storefront_catalog.sql, desplegar backend/frontend compatibles, configurar el modo desde Mi Empresa y ejecutar smoke/gate autorizado. Coordinar ventana: el procedure de diez entradas no es compatible con el backend anterior de ocho binds. No instalar baseline sobre una DB existente. El ejemplo manual por slug fue actualizado para AMOUNT después de 009 y conserva ROLLBACK por defecto; se recomienda la UI.

No se conectó ni aplicó SQL a ninguna DB en esta fase. [Firma exacta, evidencia y gate pendiente](wholesale-qualification-policy-validation.md).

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

Baseline regenerado y validado estáticamente; no instalado. Con autorización explícita y destino verificado, respaldar la definición anterior y reimportar el bloque completo de `sp_get_critical_stock_report` (DROP, DELIMITER, CREATE, cierre) desde `stock.sql`. Coordinar una ventana con despliegue del backend de siete binds: mezclar backend/procedure viejos y nuevos produce error de aridad. No ejecutar el baseline sobre una DB existente. Local, test/QA y producción: aplicación pendiente, sin conexión ni SQL ejecutados en esta tarea. Ver [evidencias y smoke pendiente](restock-v2-validation.md).

## Calendario comercial de Ventas y Dashboard

El operador confirmó DATETIME guardados en hora argentina. Sales/Purchases usan NOW() y el pool no declara timezone. La corrección mantiene los writes y aplica conversión explícita solo en lecturas afectadas. Los límites se pasan como strings SQL argentinos, con inicio inclusivo y fin exclusivo.

Con autorización y destino confirmado, respaldar definiciones y coordinar una ventana para reimportar completos [sales.sql](../server/src/db/procedures/sales.sql), [purchases.sql](../server/src/db/procedures/purchases.sql) y [dashboard.sql](../server/src/db/procedures/dashboard.sql) y desplegar backend/frontend compatibles. `sp_get_sales` y `sp_get_purchases_by_business` conservan sus 12 y 9 entradas, pero `p_endDate` pasa a ser exclusivo. `sp_get_dashboard_metrics` pasa de 1 a 5 entradas (negocio, inicio de hoy, mañana, mes y mes siguiente). `sp_get_dashboard_charts_and_lists` pasa de 2 a 5 (negocio, año seleccionado, inicio del mes, mes siguiente y año comercial actual).

Verificar las definiciones instaladas y ejecutar el gate autorizado de test antes de promover local/test → QA → producción. Para revertir, restaurar procedures y backend/frontend previos en la misma ventana. El DDL de procedures tiene commits implícitos. El baseline regenerado corresponde a instalaciones limpias. No se necesita migración estructural ni actualización de históricos. SQL pendiente de aplicación por ambiente. [Validación](sales-dashboard-business-date-validation.md).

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

Actualmente existen manual/001 y 002, [003 Orders](../server/src/db/manual/003_orders_core.sql), [004 Order -> Sale](../server/src/db/manual/004_order_to_sale.sql), [005 Delivery](../server/src/db/manual/005_delivery_providers.sql), [006 Returns](../server/src/db/manual/006_returns_refunds.sql) y [007 Wholesale](../server/src/db/manual/007_wholesale_pricing.sql). 007 esta aplicada local/test segun operador y gate real 19/19 aprobado al iniciar F10.2; sin aplicacion de migraciones por el agente ni evidencia productiva. El historial de las anteriores figura por fase. Orders 003 es aditiva para un baseline existente compatible con Customers v2: crea tablas/indices/FKs/checks Orders y agrega sus permisos sin resetear grants ajenos. Luego importar [procedures/orders.sql](../server/src/db/procedures/orders.sql) completo antes de desplegar backend. Backup, DB seleccionada y revision del operador obligatorios; no ejecutar install ni el seed completo para esta actualizacion. No se aplico SQL real durante F3.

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

Despliegue pendiente del operador: backup/DB confirmada, detener escrituras y aplicar [manual/006_returns_refunds.sql](../server/src/db/manual/006_returns_refunds.sql) (siguiente numero libre verificado), luego importar completos [procedures/sale_returns.sql](../server/src/db/procedures/sale_returns.sql) y [procedures/sales.sql](../server/src/db/procedures/sales.sql), y desplegar backend compatible antes de reanudar. 006 crea estructura/indices/FKs/checks, amplia enums/reference_id y agrega permisos/grant ADMIN sin resetear grants ajenos. DDL tiene commits implicitos; es retomable por existencia de tablas/objetos, sin reparar estructuras divergentes. No importar seeds/baseline/install completos sobre DB existente ni desactivar FKs. No requiere reimportar procedures Payments/Delivery/Cash/Orders por F8.

Schema 002..005, seeds, manifest/install y baseline generados reflejan el mismo modelo. Helper sp_sale_return_apply_item participa en la transaccion del service: no invocarlo aislado. No hay migraciones, SQL ni suites reales F8 ejecutados por el agente. Despues de aplicar SQL y autorizar el gate: suite F8 en DB exacta test loopback, antes de F9. [Validacion](f08-returns-refunds-core-validation.md).

## F10.1 — Politica mayorista y despliegue pendiente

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

Con destino confirmado y autorización, respaldar las definiciones instaladas, coordinar una ventana de actualización, reimportar `customers.sql` completo respetando `DELIMITER` y desplegar la versión compatible del backend antes de reabrir tráfico. Las firmas anteriores no aceptan las llamadas nuevas. Para revertir, restaurar las definiciones previas y el backend anterior coordinadamente. Los roles y datos guardados conservan su estructura. Aplicación y [gate autorizado de test](customer-manual-pricing-tier-validation.md) pendientes. El baseline corresponde a instalaciones limpias.

## Buscador publico — actualizacion exclusiva de procedure

[storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) amplia search a nombre/slug de categoria y agrega ranking antes de LIMIT/OFFSET en sp_storefront_get_products. Firma, DTO, schema, indices y collation no cambian. El baseline generado refleja el cambio para instalaciones limpias; no se agrega migracion de tablas ni se cambia manifest/install.

Para DB existentes, operador debe confirmar host/ambiente/DB, backup y ventana de actualizacion, y revisar/importar completo ese archivo respetando DELIMITER. Contiene DROP/CREATE de procedures y un DROP legacy ya existente; DDL no tiene rollback transaccional integral. No usar install/baseline/seed completos sobre DB con datos. Repetir por ambiente: local/test -> QA -> produccion; cada aplicacion requiere autorizacion y verificacion de definicion instalada. Guardar la definicion previa para recuperacion revisada si falla el import.

El agente solo edito archivos y genero/valido baseline; no aplico ni consulto DB. El [gate HTTP/DB preparado](../server/vitest.storefront-catalog-integration.config.ts) admite solo loopback y punto_venta_integration_test, comprueba que SHOW CREATE PROCEDURE coincida con el cuerpo canonico antes de crear fixtures UUID y limpia solo esos fixtures sin desactivar FKs. No instala SP ni prepara schema. Aplicacion local/test, QA y produccion pendientes; [evidencias y limites](storefront-catalog-search-category-validation.md).

## T1 — Actualización de procedures de stock

Para una DB existente, aplicar [stock_movements.sql](../server/src/db/procedures/stock_movements.sql) completo respetando `DELIMITER`, con ambiente confirmado y autorización del operador según el procedimiento de despliegue. Coordinar la actualización antes de habilitar el backend batch. El archivo define el helper `sp_apply_stock_transfer_item` y el wrapper individual de seis entradas. El baseline generado incorpora ambos para instalaciones limpias.

T1 reutiliza `uk_stock_product_deposit` y las FKs por negocio. El ID autoincremental del primer movimiento de salida agrupa el lote en el `reference_id` existente. El cambio requiere solo reemplazar procedures y el gate de test preparado. [Validación T1](stock-batch-transfer-backend-validation.md).

## T2.2 — Índice y búsqueda de referencias de transferencia

El índice `idx_stock_movements_business_reference` cubre `(idBusiness, reference_type, reference_id)`. Figura en [schema canónico](../server/src/db/schema/003_add_indexes.sql) y en el baseline regenerado. Las FKs de movimientos conservan los IDs de producto, depósitos y usuario. El endpoint histórico usa joins por negocio para producto y depósitos, con lectura del usuario por su ID persistido. El grupo se consulta en un SELECT parametrizado, sin locks.

Para bases existentes, con autorización y destino confirmado, aplicar [manual/008_stock_transfer_reference_lookup.sql](../server/src/db/manual/008_stock_transfer_reference_lookup.sql) y reimportar completo [procedures/stock_movements.sql](../server/src/db/procedures/stock_movements.sql) para activar la búsqueda por referencia. La migración agrega el índice por nombre de forma idempotente y preserva las filas. La firma del procedure de listado sigue vigente. Promover local/test, QA y producción por ambiente según el flujo del operador. SQL preparado en archivos y pendiente de aplicación. [Validación T2.2](stock-transfer-history-reprint-validation.md).

## T3 — Stock público global

`sp_storefront_get_products` y `sp_storefront_get_product_by_slug` suman cantidades positivas por negocio y producto en todos los depósitos activos. Ambos enlazan depósito por negocio e ID y el agregado por negocio y producto. El baseline generado incluye estas definiciones para instalaciones limpias.

Para bases existentes, el operador autorizado debe reimportar completo [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql) respetando `DELIMITER` y verificar la definición instalada de ambos procedures. El archivo incluye la mejora de búsqueda. T3 conserva schema, índices, firmas e instalación y no requiere una migración. Aplicación pendiente en local/test, QA y producción. El [gate combinado de búsqueda y stock](storefront-global-stock-validation.md) verifica ambos cuerpos antes de crear fixtures y se ejecuta únicamente en la base de integración autorizada.

## INV-CAT-P1 — Procedures de inventario administrativo

En [stock.sql](../server/src/db/procedures/stock.sql), `sp_get_advanced_stock_inventory` pasa de 9 a 10 argumentos. El orden es `idBusiness, search, idDeposit, quantity, minQuantity, maxQuantity, alertStatus, categoryIds, limit, offset`. `sp_get_stock_inventory_export` usa los primeros 8 y lee hasta 2.001 filas para detectar un resultado mayor a 2.000 sin traer la colección completa. El driver recibe un array JSON serializado como parámetro bind o SQL `NULL`. `JSON_TABLE` ya se usa en el repo y es compatible con MySQL 8.0.33, versión registrada en el gate F3. La ejecución de estos procedures y su plan siguen pendientes de prueba en cada motor de destino. T3, tablas e índices quedan intactos.

Con autorización independiente, promover en orden local/test → QA → producción. Guardar primero las definiciones instaladas y la versión del backend. En cada ambiente, coordinar una ventana sin tráfico hacia el backend durante el reemplazo de procedures y la actualización de Node. Reimportar el archivo canónico completo respetando `DELIMITER`, verificar las firmas instaladas y desplegar el backend de la misma versión. La firma de 9 argumentos es incompatible con la llamada nueva, incluso si `categoryIds` se omite. Validar contrato, tenant, límites y plan antes de reabrir tráfico. Para revertir, con la ventana aún abierta restaurar la definición de 9 argumentos y el backend previo, retirar el SP nuevo si se instaló y verificar el listado previo. El baseline generado corresponde a instalaciones limpias. [Validación y pendientes](inv-cat-p1-validation.md).
