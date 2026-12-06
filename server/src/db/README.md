# Cajora Database v1.0

`server/src/db` contains the canonical database baseline for Cajora / Punto_Venta v1.0.

The clean-install baseline is for an already selected EMPTY database. It is not a migration runner and must not be replayed over an existing production database.

## Final Structure

### Orders Core F3

El baseline incluye orders, order_details y order_events, permisos y [procedures/orders.sql](procedures/orders.sql). Para una base existente compatible con Customers v2, revisar/aplicar por operador [manual/003_orders_core.sql](manual/003_orders_core.sql) y luego importar el archivo de procedures completo. La migracion agrega solo tablas/constraints/grants Orders, sin reset de roles ajenos. No ejecutar el instalador limpio ni el seed completo sobre esa base. Evidencias y limites: [F3 validation](../../../docs/f03-orders-core-validation.md). SQL real no ejecutado durante esta entrega.

### Order -> Sale F5

Sales agrega idOrder nullable (unique/FK por negocio) y delivery_fee default 0. Para una DB existente, backup/revision de totales y parada de escrituras; aplicar [manual/004_order_to_sale.sql](manual/004_order_to_sale.sql), luego [procedures/sales.sql](procedures/sales.sql) y [procedures/orders.sql](procedures/orders.sql) completos, y backend compatible antes de reanudar operaciones. sp_create_sale cambia de 11 a 13 parametros, tambien para POS. No aplicar install/baseline/seed completos sobre datos existentes. No se ejecuto DB F5; [evidencias y suite real pendiente](../../../docs/f05-order-to-sale-backend-validation.md).

### Delivery Providers F7

Nueva migracion [manual/005_delivery_providers.sql](manual/005_delivery_providers.sql), pendiente del operador. Con backup/DB confirmada y escrituras detenidas, aplicar 005, luego importar completos [deliveries.sql](procedures/deliveries.sql), [sale_payments.sql](procedures/sale_payments.sql) y [sales.sql](procedures/sales.sql), y desplegar backend/client compatibles antes de reanudar. sp_delivery_create pasa de 10 a 16 parametros y sp_delivery_assign de 4 a 10. No aplicar install/baseline sobre DB existente. Backfill solo INTERNAL para user existente; nunca inferir tercero desde NULL. [Evidencias F7](../../../docs/f07-delivery-providers-cancellation-validation.md).

### Customers v2

El baseline incluye identidad de clientes con nombre/apellido separados y documento opcional unico por negocio. Ver [CUSTOMERS_V2.md](CUSTOMERS_V2.md) para el contrato, el breaking change de frontend y el orden exacto de actualizacion de bases existentes mediante `manual/002_customers_v2.sql` y los seis archivos de procedures afectados. No ejecutar el instalador limpio sobre una base existente.

```text
server/src/db/
├── db.ts
├── README.md
├── install.sql
├── BASELINE_AUDIT.md
├── MANUAL_BASELINE_TEST.md
├── RELEASE_CANDIDATE.md
├── schema/
├── seeds/
├── publications/
├── procedures/
├── manual/
├── generated/
├── tools/
└── local/
```

## Canonical Baseline

Clean v1.0 installs are built from these directories only:

1. `schema/`
2. `seeds/`
3. `procedures/`
4. `publications/`

Conceptual roles:

- `schema/`: final current table structure, indexes, foreign keys and constraints.
- `seeds/`: required system catalog data.
- `procedures/`: current stored procedure logic.
- `procedures/storefront_catalog.sql`: public read-only catalog procedures for Storefront deployments.
- `publications/`: official versioned publications such as legal documents.
- `manual/`: data-preserving SQL update scripts for pre-release databases. These scripts are not part of clean install and must be reviewed before use.
- `generated/`: generated importable full SQL. Do not edit manually.
- `tools/`: file-only builder, validator and localhost-only DB tooling.
- `local/`: documentation for local development helpers.

Historical migrations were squashed into baseline v1.0 before first release; history remains available in Git.
Manual scripts are only for existing databases created before a baseline change, such as adding public slugs or product sale modes without losing data.

## Clean Install - MySQL/MariaDB CLI

1. Create an empty database manually.
2. Select it manually.
3. From `server/src/db`, run:

```sql
USE your_empty_database;
SOURCE install.sql;
```

`install.sql` does not create, drop or select a database.

## Clean Install - phpMyAdmin / Hostinger

1. Create an empty database from the hosting panel.
2. Select that database in phpMyAdmin.
3. Import:

```text
server/src/db/generated/cajora_v1_0_full.sql
```

The generated file contains schema, seeds, procedures and the official legal publication v1.0 in a single SQL file without `SOURCE` statements.

## Local Development

The local tooling uses the same environment variables as the backend database connection:

```text
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=cajora_local
```

Only local hosts are allowed:

- `localhost`
- `127.0.0.1`
- `::1`

Create a local database and install the baseline:

```bash
npm run db:local:create
```

Reset the local database destructively:

```bash
npm run db:local:reset -- --yes
```

The reset command requires `--yes` and refuses remote hosts before attempting any connection.

## Build Baseline

From `server`:

```bash
npm run db:build-baseline
```

This regenerates:

```text
src/db/generated/cajora_v1_0_full.sql
```

Generated files are versioned but must not be edited manually.

## Validate Baseline

From `server`:

```bash
npm run db:validate-baseline
```

The validator is file-only. It does not connect to MySQL/MariaDB.

It verifies:

- manifest files exist;
- generated SQL matches the builder output;
- install order matches the manifest;
- active baseline has no development database name dependency;
- active baseline does not reference historical folders;
- generated SQL has no `SOURCE` statements;
- legal v1.0 hashes and publication metadata are present;
- database creation/drop statements are absent from the canonical baseline.

## Install Order

`install.sql` runs:

1. `schema/002_create_tables.sql`
2. `schema/003_add_indexes.sql`
3. `schema/004_add_foreign_keys.sql`
4. `schema/005_add_constraints.sql`
5. `seeds/001_subscription_plans.sql`
6. `seeds/002_permissions_and_role_permissions.sql`
7. `seeds/003_legal_documents.sql`
8. all canonical files listed in `tools/db-baseline.manifest.mjs#procedureFiles`
9. `publications/001_cajora_legal_v1_0.sql`

## Publications

`publications/001_cajora_legal_v1_0.sql` publishes the official Cajora legal documents:

- `TERMS` version `1.0`
- `PRIVACY` version `1.0`

Expected SHA-256 hashes:

- TERMS 1.0: `5430d5d3870113f25f00d98f29ba85b14e78b6591f4f0809c3214b27ed021ab4`
- PRIVACY 1.0: `9cd13785522dac3e837b54f1eb988e936f110ad6805dcf6063b88fcf7930f222`

Future legal versions should be published deliberately as new publication files, not by editing historical v1.0 content.

## Audit And Release Candidate

- Static audit: `BASELINE_AUDIT.md`
- Manual validation checklist: `MANUAL_BASELINE_TEST.md`
- Release candidate notes: `RELEASE_CANDIDATE.md`


### F8 Returns / Refunds — actualizacion existente (pendiente del operador)

Aplicar [manual/006_returns_refunds.sql](manual/006_returns_refunds.sql) con backup, ambiente confirmado y escrituras detenidas; importar completos [procedures/sale_returns.sql](procedures/sale_returns.sql) y [procedures/sales.sql](procedures/sales.sql), luego backend compatible. No baseline/install/seed completo sobre datos existentes. DDL tiene commits implicitos; no apagar FKs ni modificar historia economica. Enum SALE_RETURN y reference_id BIGINT, PAYMENT_REFUNDED, tablas/constraints y permisos se incluyen en 006. Helper de items requiere transaccion del service, no invocarlo aisladamente. No se aplico SQL F8 por el agente. Gate real test autorizado debe preceder F9; [evidencias](../../../docs/f08-returns-refunds-core-validation.md).

## Wholesale Pricing Core F10.1 — actualizacion preparada

[manual/007_wholesale_pricing.sql](manual/007_wholesale_pricing.sql) agrega politica businesses, tier/fecha Customers y pricing_type Sales sin tablas nuevas ni backfill historico de Sales. SQL local/test aplicado segun operador; el agente no ejecuto migraciones/DDL. Para otro ambiente: backup, ambiente/DB confirmada y parada de escrituras; aplicar 007, luego reimportar completos [businesses](procedures/businesses.sql), [customers](procedures/customers.sql), [sales](procedures/sales.sql) y [storefront_catalog](procedures/storefront_catalog.sql), y desplegar backend compatible. sp_update_business pasa de 6 a 8 parametros. No usar instalador limpio ni seed completo sobre datos existentes.

No activa VITRUNO ni todos los negocios: defaults false/null. Configurar tenant con PATCH /businesses/me (business.update); alternativa opcional [SQL de ejemplo](manual/configure_wholesale_business.example.sql), slug NULL y ROLLBACK por defecto, separado de baseline/007. Gate real 19/19 aprobado al iniciar F10.2 en test loopback, con cleanup UUID verificado. SQL local/test sincronizado segun operador; sin migraciones/DDL por el agente ni prueba productiva. [Operacion/constraints](../../../docs/database.md), [evidencia](../../../docs/f10-1-wholesale-pricing-core-validation.md).

## Actualización operativa informada — 2026-12-06

Según el contexto de auditoría remota aportado para F1: DEV `5930181819e4919c06e9d387a9f893c2a0d11551`, QA `1d9dd65bbdd4346904601200817d84ca6777fc10` y MASTER `0a34fbecd003cdbd17114155878866279e388364`, árbol común `827e50bbee6a7226d5e58602c8046fd74f6ddbde`; PR #198/#199 promovidos y Railway SUCCESS de Cajora API/frontend y API VITRUNO. No es una consulta remota ejecutada por Codex en esta fase. El checkout local inicial F1 limpio en dev / 5930181 sí fue verificado.

Operador confirma UTC y precio manual RETAIL/WHOLESALE **DEPLOYED**, pruebas manuales satisfactorias y DB Local / Test/QA / Producción **DB SYNCHRONIZED**, incluidos sales, purchases, dashboard, orders, cash_sessions y cash_settlements UTC. Sustituye los pendientes anteriores de aplicación/despliegue de esas dos funcionalidades. No acredita gate HTTP/MySQL/EXPLAIN UTC, medición de sesión Express, contraste histórico independiente ni fronteras reales: **NO ACREDITADOS**, permanecen pendientes. Pruebas DB-free/builds/QA de la implementación anterior conservan sus evidencias y fechas originales; esta confirmación no significa que se repitieron. ADR-014 sigue vigente. F1 comercial nueva no está desplegada ni sincronizada por esta confirmación.

## F1 comercial backend (2026-12-06)

Nueva [manual/010_commercial_pricing.sql](manual/010_commercial_pricing.sql), luego procedures/sales.sql completo y backend coordinado. No ejecutar baseline ni seed completo en DB existente; 010 conserva grants personalizados y no hace backfill. Cinco tablas/columna de costo nullable; firmas14/9 conservadas. [Verificación de lectura](manual/commercial_pricing_verify.sql) y [rollout/gate real pendiente](../../../docs/f1-commercial-pricing-backend-validation.md). Ningún SQL F1 ejecutado; sincronización UTC anterior no incluye F1.

## Actualización operativa F2 — 2026-12-06

El contexto aportado por el operador informa DEV `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, QA `324c023833c2c3d87a4411977f25a4c868ada9ba`, MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol común `72d86bb26960767d530769df3f33a555b0d11e00`, PR #200/#201 promovidos y Railway SUCCESS de Cajora API/frontend/API VITRUNO a las 21:23 UTC (18:23 Argentina). F1 **DEPLOYED / DB SYNCHRONIZED** Local/Test-QA/Producción con 010 + sales.sql según operador; no es verificación independiente de DB ni una consulta remota de Codex. Checkout inicial F2 limpio en dev/fa1e27e sí inspeccionado.

Gate real F1 resuelto y ejecutado el 2026-12-06: **21/21 PASS** en MySQL **8.0.33**, `127.0.0.1:3306`, `NODE_ENV=test`, DB exacta `punto_venta_integration_test`. El bloqueo inicial de configuración se resolvió con el perfil local existente, corroborado por el operador; credenciales solo en memoria, sin modificar .env ni crear .env.test. Preflight de la suite validó sesión UTC +00:00/driver Z, tablas, columna de costo, constraints/índices, cinco permisos, cuerpos/firmas Sales 14/9 y plan activo. Incluye HTTP autenticado, legacy, concurrencia/idempotencia, devoluciones/anulación y cinco EXPLAIN. Cleanup de fixtures UUID aprobado; postflight independiente: cero tenants/usuarios commercialtest y FK checks=1. Sin DDL/reset/migraciones, conexión remota ni datos productivos. Los gates históricos UTC y smokes externos no se certifican por este resultado.

F2 implementa el CRUD/UI independiente provisional solicitado por el operador. El gate F1 ya no bloquea: está aprobado. Nueva Venta comercial, agrupación histórica, costo histórico en detalle e impresión siguen pendientes de implementación; F2 completa todavía no está entregada ni lista para promoción. No activar campañas reales con consumidores incompletos. [Evidencias y alcance pendiente](../../../docs/f2-commercial-pricing-frontend-validation.md).
