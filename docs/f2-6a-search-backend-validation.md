# F2.6-A — Búsqueda POS y pública: validación backend

Fecha: 2026-12-11 (Argentina). Base inicial limpia `dev/6d2c2fcb906654d4761bc6e43b8812f760921f23`. F2.5 y VITRUNO v2 desplegados según el brief del operador; sustituye pendientes de rollout anteriores sin acreditar inspección remota independiente.

## Implementación

POS general conserva filtros, máximo100, orden barcode exacto/nombre/ID, DTO, promociones internas R/W, stock del depósito y lectura REPEATABLE READ sobre conexión UTC. La página recupera columnas explícitas del producto/categoría y stock con LEFT JOIN tenant/deposito; UNIQUE de stock impide multiplicación. COUNT usa el mismo universo sin stock. Se eliminan la relectura de productos y stock separados: seis → cuatro queries de datos con resultados; vacío usa dos. No se lee costo; el mapper privado recibe costo0 solo para construir el tipo interno compartido, nunca para resolver una venta. `posProduct` compartido mantiene las reglas y relojes existentes. Bundles conserva sus lecturas y economía.

Nueva ruta exacta: contrato y ejemplos en [contracts](contracts.md#f26-a--búsqueda-exacta-pos-y-búsqueda-pública). Tres queries con producto (depósito/producto/promociones), dos sin coincidencia; no COUNT, paginación, LIKE de nombre ni lista general. La consulta usa igualdad parametrizada/indexada, LIMIT2 y falla con409 ante ambigüedad. El índice único real `(idBusiness,barcode)` impide duplicados según su collation; el postfiltro exige igualdad de strings con trim y case sensible, preservando el scanner actual. Ceros iniciales conservados. Agotado sigue siendo un producto encontrado.

Público: firma de cinco parámetros y DTO conservados, tokens AND entre campos originales; ocho términos máximo, 150 caracteres, whitespace normalizado, `%`, `_` y `!` escapados como literales con ESCAPE `!`. No fuzzy ni equivalencia Stratech/Extratech. Categoría explícita siempre AND. Un término mantiene los ocho rangos históricos; múltiples: nombre exacto, prefijo de frase, frase contenida, todos los tokens en nombre, categoría exacta, resto; desempate nombre/ID antes de paginar. SELECT/COUNT comparten WHERE. No se modifica stock global positivo de depósitos activos, imagen secundaria ni enriquecimiento batch de promociones.

## Baseline y medición real

Entorno expresamente autorizado en este chat: loopback, DB exacta `punto_venta_integration_test`, NODE_ENV=test. Sin DDL/reset, seeds globales ni DB remota. Operador instaló manualmente el procedure y confirmó; el gate público verificó SHOW CREATE contra el canónico antes de fixtures. Fixtures UUID y limpieza acotada con FKs preservadas. Una corrida descartada por fixture con enum inexistente ON_DEMAND fue corregida a ON_ORDER; cleanup también ejecutado. No fallo de implementación económica.

Perfil reproducible opt-in `F26A_PROFILE=true`, `F26A_LABEL=before|after`, `F22_QA_ROOT` para JSON, config `vitest.commercial-integration.config.ts`, filtro `F2.6-A search baseline`. Antes corresponde al código previo a la optimización. Cada corrida crea150 productos:30 Auricular/Bluetooth/Stratech y120 Base QA, más fixtures auxiliares de la suite. Se descarta un warmup por escenario y se mide n5 HTTP locales con Supertest, sin latencia artificial. [JSON persistido](f2-6a-search-metrics.json) contiene conteos driver, payload, medianas y EXPLAIN; logs completos locales en la carpeta `f26a-search` de artefactos de esta sesión. No p95 por muestra insuficiente.

| Escenario | Mediana HTTP ms antes → después | Llamadas driver | Bytes | Items |
| --- | --- | --- | --- | --- |
| pos-search | 9.04 → 7.59 | 14 → 12 | 14395 → 14395 | 30 → 30 |
| legacy-barcode | 7.6 → 6.24 | 14 → 12 | 620 → 620 | 1 → 1 |
| public-single | 5.2 → 7.52 | 6 → 6 | 13052 → 13052 | 24 → 24 |
| public-multiple | 3.86 → 13.94 | 4 → 6 | 174 → 13052 | 0 → 24 |
| public-category | 5.2 → 6.59 | 6 → 6 | 13052 → 13052 | 24 → 24 |
| public-empty | 3.65 → 5.94 | 4 → 4 | 174 → 174 | 0 → 0 |
| exact-barcode (nuevo) | — → 4.87 | — → 11 | — → 565 | — → 1 |

Público múltiple pasa de0 a24 items de una página con30 coincidencias; comparar su tiempo como si fuera el mismo resultado sería incorrecto. Público single/categoría/vacío añade unos ms por evaluación de tokens; no se afirma aceleración pública. POS reduce dos viajes con payload idéntico. Código exacto es una ruta nueva, menor payload y un viaje adicional eliminado respecto al general optimizado. Metas hosting <1s búsqueda/<500ms código NO certificadas por local.

EXPLAIN real: barcode usa `uk_product_business_barcode`, tipo const, una fila. Público conserva aggregate stock con acceso por índice de stock e imagen secundaria con índice por tenant/producto y filesort local; tokens son tablas pequeñas. La muestra pequeña no prueba costo material que justifique reescribir hidratación o crear índices. No se cambian índices, schema ni UTC por velocidad.

## Verificación ejecutada

- DB-free: `npx vitest run --config vitest.commercial.config.ts`: 565 PASS en21 archivos. Casos nuevos: esquema barcode estricto/ceros/alfanuméricos, DTO, agotado, ausencia, collation, ambigüedad, rollback, depósito inválido, límites/normalización pública y presupuesto de queries.
- HTTP/MySQL comercial: 38 PASS /4 omitidos (perfiles históricos, focal F2.5 y navegador opt-in); perfil F2.6-A incluido. Regresiones checkout/replay/stock/precios/combos existentes aprobadas.
- Focal HTTP/MySQL F2.6-A final: 2 PASS /41 omitidos por filtro. Incluye autorización401/403, negocio/deposito ajeno/inactivo, activo/categoría/STOCK, duplicado bloqueado por UNIQUE, agotado, promociones internas R/W, igualdad de DTO y fronteras UTC [inicio inclusivo, fin exclusivo].
- Público HTTP/MySQL: 39 PASS. Incluye ocho rangos históricos, case/acentos, orden vacío, tokens separados/invertidos, intersección incompleta, categorySlug, paginación/COUNT, literales, stock global y privacidad. Se actualiza allowlist de privacidad de la suite antigua para incluir los tres campos ya existentes desde F1 (`asOf`, `nextPriceChangeAt`, `promotions`), conservando exclusión de costos.
- Perfil final focal: 1 PASS /42 omitidos por filtro; máximo100 preservado,120 resultados en dos páginas, COUNT120 y sin duplicados; límite101 rechazado.
- `npm run typecheck`, `npm run build`, generación y validación estática del baseline. Sin script/config de lint backend; typecheck y pruebas aplicables, sin instalar herramientas nuevas. `git diff --check` PASS, rama dev y estado/diff revisados;252 rutas Markdown locales verificadas sin faltantes, SQL mínimo idéntico al bloque canónico.

## SQL, despliegue y rollback

Cambio de procedure, SIN migración de schema. [Instalación mínima](../server/src/db/manual/f2_6a_storefront_search.sql) y [rollback exacto anterior](../server/src/db/manual/f2_6a_storefront_search_rollback.sql). Canónico `storefront_catalog.sql` y baseline generado sincronizados; no importar baseline completo en una DB existente.

Por ambiente, operador verifica destino/backup/SHOW CREATE y versión compatible (gate real MySQL8; MariaDB no ejecutado). Backend de validación admite hasta ocho tokens; coordinar despliegue para que esa validación esté activa antes de aceptar tráfico con el nuevo procedure (o ventana de mantenimiento). Reemplazar solo sp_storefront_get_products con DELIMITER, verificar firma y cuerpo, correr gate aislado y smoke del consumidor. DROP/CREATE tiene ventana de indisponibilidad y requiere privilegios; no es una transacción de datos. Restaurar únicamente el procedure anterior con rollback si hace falta y volver al backend verificado; no borrar datos. El operador ya instaló SOLO test para esta evidencia; otros ambientes requieren su intervención.

## Cierre y alcance siguiente

Backend listo para revisión/QA; gates locales acreditados. Sin commit/push/deploy ni prueba productiva. F2.6-B pendiente: adoptar ruta exacta, cola de scanner, búsqueda explícita,30 por página, cache/contexto y UI/scroll. Ningún cambio frontend pertenece a esta fase. Documentación histórica permanece como evidencia de su fecha.
