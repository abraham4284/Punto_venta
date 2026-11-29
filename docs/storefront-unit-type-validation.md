# Catálogo público — unitType

Implementado el 2026-11-29 en `dev` sobre `133af63`, con checkout inicial limpio. Extensión aditiva posterior a la sincronización operativa previamente informada por el operador. SQL/backend pendientes de rollout; no se aplicó SQL ni se consultó DB.

## Contrato y alcance

`GET /api/public/catalog/products` devuelve `unitType` en cada `data.items[]`; `GET /api/public/catalog/products/:slug` lo devuelve en `data`. Se reutiliza mediante import type el [ProductUnitType canónico](../server/src/modules/businesses-app/products/types/index.ts): `UNIT | KG | GRAM | LITER | METER`. Sin conversión de mayúsculas ni enum paralelo.

[PublicCatalogProductDbRow](../server/src/modules/storefront-app/catalog/types/catalog.types.ts) requiere `unit_type`; PublicCatalogProductBase requiere `unitType`, heredado por listado y detalle. El [mapper](../server/src/modules/storefront-app/catalog/helpers/catalog.mapper.ts) copia row.unit_type en listado y base.unitType en detalle. Se preservan whitelist, campos anteriores y envelopes.

Ejemplo parcial válido en ambos endpoints:

```json
{
  "idProduct": 10,
  "name": "Auricular X",
  "unitType": "UNIT",
  "price": 15000,
  "priceSale": 15000,
  "priceWholesale": 12000,
  "stockAvailable": 4
}
```

Un producto medido por kilos entrega `"unitType": "KG"`. Esto permite al consumidor externo sumar cantidades UNIT entre productos y excluir KG/GRAM/LITER/METER de la elegibilidad QUANTITY. **catalogo-web sigue pendiente de adaptación** a wholesaleQualificationType, wholesaleMinimumQuantity y unitType; no se modificó ese repo ni la política central de Cajora.

No se cambian stockAvailable, disponibilidad, búsqueda/relevancia/paginación, saleMode, imágenes, precios, política Business, Customers ni Sales. No se agrega UI administrativa, migración manual ni modificación de tabla products. sp_storefront_get_catalog permanece intacto.

## SQL y compatibilidad

En [storefront_catalog.sql](../server/src/db/procedures/storefront_catalog.sql), único cambio de cuerpo: agregar `p.unit_type` al SELECT de producto de:

- sp_storefront_get_products: conserva cinco entradas (`business_slug`, `limit`, `offset`, `search`, `category_slug`).
- sp_storefront_get_product_by_slug: conserva dos entradas (`business_slug`, `product_slug`).

COUNT, WHERE, joins, orden y agregación global quedan intactos. Los [services](../server/src/modules/storefront-app/catalog/services/catalog.service.ts) usan mysql2 con filas objeto y mappers por nombre; los índices de arrays corresponden a resultsets completos, no a posiciones de columnas. No se encontró consumer interno que interprete posicionalmente estas columnas.

Agregar una columna mantiene compatible la aridad del backend anterior y su whitelist la ignora. El backend nuevo requiere la nueva proyección para entregar el campo, por lo que se recomienda importar SQL primero y desplegar backend después. Respaldar/verificar destino y respetar DELIMITER; DROP/CREATE requiere ventana operativa. No instalar baseline/schema/seed completos en DB existente.

## Evidencia ejecutada

- `npm run typecheck` y `npm run build` desde server: aprobados. El typecheck incluye el gate actualizado.
- `node node_modules/vitest/vitest.mjs run --config vitest.storefront-catalog.config.ts --reporter=dot`: **365/365**, diez archivos. Config DB-free sin setup de integración; pools/config simulados. Suites HTTP locales ejecutadas con autorización de loopback, sin DB real.
- [Mapper tests](../server/src/tests/unit/storefront-catalog.mapper.test.ts): cinco casos nuevos para UNIT/KG/GRAM/LITER/METER, con paridad listado/detalle y sin transformar valores.
- [SQL/DTO tests](../server/src/tests/unit/storefront-catalog.stock.test.ts): dos casos nuevos para proyección de unidad y firmas de cinco/dos entradas; claves exactas de listado/detalle actualizadas para incorporar unitType. Se conserva exclusión de campos privados y pruebas de stock/disponibilidad.
- [Transporte/búsqueda](../server/src/tests/unit/storefront-catalog.search.test.ts): fixture y whitelist pública exacta actualizados. Fixture de catálogo de [Wholesale](../server/src/tests/unit/wholesale-pricing.test.ts) agrega la unidad; no cambia lógica ni asserts de Wholesale Core.
- `npm run db:build-baseline`, `npm run db:validate-baseline`: aprobados. [Baseline](../server/src/db/generated/cajora_v1_0_full.sql) regenerado; SHA-256 `e5be8ec95f01334849e754689796fff4614bdc2cc601249049e66eab04c32ef9`. Son operaciones de archivos, no instalación.
- Enlaces/rutas documentales y `git diff --check`, `git status --short`, `git diff --stat`. No se ejecutaron builds frontend, lint frontend ni suites DB reales; no aplican al cambio backend acotado. El backend no tiene script ESLint.

## Gate y rollout pendientes

El [gate combinado de catálogo](../server/src/tests/integration/storefront-catalog/catalog-search.integration.test.ts) conserva preflight de cuerpos SQL y limpieza UUID, actualiza fixtures/keys y agrega dos casos reales preparados (UNIT y KG). Verifican ambas rutas, valor canónico, paridad y ausencia de priceCost/idDeposit/depositName. **PREPARED / NOT RUN**: requiere autorización, DB test loopback verificada y procedures nuevos instalados. No se ejecutó esta suite.

| Ambiente | SQL de esta extensión | Backend | Gate/smoke nuevo |
| --- | --- | --- | --- |
| Local | Pendiente | Pendiente | No ejecutado |
| Test/QA | Pendiente | Pendiente | Preparado, no ejecutado |
| Producción | Pendiente | Pendiente | No ejecutado |

Sin autorización, no se reimportó storefront_catalog.sql en ningún ambiente. La sincronización anterior de migraciones 001..009 y política mayorista sigue registrada; no cubre automáticamente esta proyección nueva. No hay migración 010 ni necesidad de reinstalar tablas/datos.

Después de rollout autorizado en test, comprobar listado y ficha de un producto UNIT y de uno medido, comparar unitType y confirmar que precios/stock/disponibilidad continúan iguales. Luego promover el cambio por ambiente y adaptar catalogo-web en una tarea separada. Riesgo principal: desplegar mapper nuevo antes del SQL y obtener filas sin unit_type. No se afirma verificación directa de producción.

Commit sugerido, solo texto:

```text
feat(storefront): exponer tipo de unidad en productos públicos

- Agregar unitType canónico en listado y detalle sin cambiar firmas ni lógica comercial.
- Actualizar proyecciones SQL, whitelists, fixtures y gate preparado UNIT/KG.
- Regenerar baseline y documentar rollout y adaptación externa pendiente.
```
