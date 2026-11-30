# Etiquetas imprimibles de precios

Implementadas el 2026-11-22 en `dev` sobre `c9d7926`, con árbol inicial limpio. La función pertenece a Productos y consulta precios persistidos del negocio autenticado.

## Arquitectura y contrato

`GET /api/products/price-labels` se monta antes de `/products/:id` y usa `products.view`. Valida filtros independientes de la paginación. El service usa SQL parametrizado, relaciona categorías por negocio e ID y lee hasta 2.001 filas para detectar un exceso del límite de 2.000. La proyección devuelve únicamente identidad, nombre, categoría, barcode, imageUrl principal nullable, precios de venta y condición activa. Es una lectura directa y no requiere schema, migración, procedure ni baseline nuevos. [Contrato](contracts.md) · [Backend](../server/src/modules/businesses-app/products/services/products.service.ts).

En Productos, un Set local conserva la selección durante la visita y entre páginas. El checkbox de cabecera afecta solo la página visible. El diálogo elige por defecto los seleccionados si existen o todos los filtrados. Una selección solicita únicamente IDs, mientras que los filtrados envían búsqueda, categoría y estado. La preparación hace una sola petición y conserva una respuesta completa como snapshot. Cambiar contenido o volver a preparar invalida la versión anterior. Cerrar cancela la consulta. La impresión requiere una segunda acción explícita. [Página](../client/src/views/businesses-app/module/products/page/ProductsPage.tsx) · [Diálogo](../client/src/views/businesses-app/module/products/components/price-labels/ProductPriceLabelsDialog.tsx).

## Etiquetas y salida

La plantilla vigente desde 2026-11-30 mide 95,5 × 54 mm por etiqueta, con borde recortable de 0,25 mm y barra superior de 0,8 mm. Una hoja A4 vertical usa márgenes de 8 mm y una grilla de 2 × 5 con separación de 2 mm. Cada página se agrupa explícitamente en 10 productos mediante PRODUCT_PRICE_LABELS_PER_PAGE. El portal se monta directamente en body y aísla la impresión de la UI administrativa.

La marca textual viene de `businessName`. El fondo dominante es blanco. La imagen principal opcional ocupa 28 × 28 mm y usa object-fit contain. El nombre usa 13 pt y hasta dos líneas. Los bloques Minorista/Mayorista ocupan 50/50 y sus importes comparten tamaño adaptable y peso, con texto `#242038`. Ambos bloques usan borde y texto `#242038` sobre fondo blanco, con igual jerarquía. El bloque se oculta si el valor es nulo, no finito o no positivo y Minorista ocupa todo el ancho. Barcode textual y categoría son opcionales. Los productos inactivos llevan su marca. [Documento](../client/src/views/businesses-app/module/products/components/price-labels/ProductPriceLabelsPrintDocument.tsx) · [Estilos](../client/src/views/businesses-app/module/products/components/price-labels/product-price-labels-print.css).

## Verificaciones ejecutadas

| Desde | Comando | Resultado |
| --- | --- | --- |
| server | `node node_modules/vitest/vitest.mjs run --config vitest.product-price-labels.config.ts --reporter=dot` | 28 pruebas aprobadas, con pool simulado. |
| server | `npm run typecheck` y `npm run build` | Aprobados. |
| client | `node --test --test-reporter=dot scripts/product-price-labels.test.mjs scripts/wholesale-price-visibility.test.mjs scripts/stock-inventory.test.mjs` | 67 aprobadas, incluidas 30 nuevas. |
| client | `npm run build` | Aprobado con avisos de tamaño del bundle e imports dinámicos. |
| client | ESLint acotado a fuentes de la fase y su suite | Aprobado. El lint global no se ejecutó. |

Los tests backend cubren filtros y combinaciones, deduplicación y límites de IDs, rechazo de entradas antes de DB, binds por tenant, middleware real de permiso con resolución simulada, DTO sin costos, nulos, conjunto vacío, límite y errores seguros. No ejecutan SQL real. [Tests backend](../server/src/tests/unit/product-price-labels.test.ts).

Los tests frontend cubren URL por IDs/filtros, selección entre páginas, agrupación sin pérdidas, formato ARS, mayorista ausente, toggles, inactivos y render sin costos. [Tests frontend](../client/scripts/product-price-labels.test.mjs).

## QA con fixtures

Chrome headless montó `ProductsPage` con Axios en memoria a 320, 768 y 1440 px. Se comprobó seleccionar un producto, cambiar de página, seleccionar esa página, conservar 21 IDs, elegir scope, preparar y emitir impresión solo mediante el botón. Los diálogos quedaron dentro de cada viewport.

Se verificaron recuperación de 400/401/403/422/500, resultado vacío y cancelación con respuesta tardía. La impresión de prueba se obtuvo mediante el motor PDF de Chrome a escala 1 y tamaño CSS A4. Se probaron 1, 2, 3, 20, 21, 22, 42, 43 y 100 etiquetas. `pdfinfo` confirmó 1, 1, 1, 1, 1, 2, 2, 3 y 5 páginas, respectivamente, y tamaño A4 en todas.

La salida de 21 etiquetas y el salto a la segunda hoja del caso de 22 se renderizaron con `pdftoppm` para inspección visual. Se ajustaron precios grandes y nombres extensos. La repetición verificó que cada precio cabe en su celda en modo print, con importes de $990 a $12.500.000, y el nombre ocupa dos líneas. Los archivos de prueba quedaron fuera del repositorio en el directorio de visualizaciones de la sesión.

Microsoft Edge headless repitió el flujo a 1440 px, los errores y la cancelación. Su motor PDF produjo A4 y la misma secuencia de páginas para los nueve tamaños. La primera hoja de 21 se renderizó y revisó visualmente. También se inspeccionó la tercera hoja de 43 en Chrome para comprobar el salto. Las pruebas interceptan `window.print()` y usan CDP para obtener la salida del motor, sin impresora física.

## Ajuste de etiquetas y consulta rápida F8

Implementado sobre `dfa31f9` en `dev`, con árbol inicial limpio. La tarjeta de F8 usa los mismos colores e importes con notoriedad equivalente, apilados en móvil y en dos columnas desde 640 px. Reutiliza el formato ARS de las etiquetas, omitiendo decimales cero y conservando centavos reales. Mayorista se muestra solo si existe, es finito y positivo. El render de la tarjeta se separó del modal para comprobarlo mediante SSR. [Tarjeta F8](../client/src/components/global/PriceCheckerProductCard.tsx).

Validación desde `client/`: `node --test --test-reporter=dot scripts/product-price-labels.test.mjs scripts/wholesale-price-visibility.test.mjs` aprobó 59 tests (9 nuevos). Build y ESLint acotado a ambos componentes de F8 y la suite aprobados, con los avisos de bundle/imports ya informados. Lint global no ejecutado.

Chrome headless con componentes reales y Axios en memoria verificó 320/375/768/1440 px, F8, autofocus, búsqueda con `limit=6`/`isActive=true`, barcode exacto prioritario, Escape y reapertura. Comprobó importes de $990, $12.500 y $1.250.000 sin overflow, igualdad de tamaño/peso, mayoristas nulos/cero/no finitos, centavos y metadata. Capturas de móvil y desktop inspeccionadas. La impresión de 1/21/22 etiquetas mantuvo 1/1/2 páginas A4 según `pdfinfo`. La hoja de 21 se renderizó con `pdftoppm` e inspeccionó visualmente. El listener, el store, la búsqueda, backend, DB, schema, procedures y contratos API conservan su implementación. Smoke contra API real e impresora física pendientes.

## Pendientes de despliegue

Para el ajuste visual y F8, desplegar el frontend y hacer smoke autenticado en QA con productos reales. Verificar impresión física a escala 100%, con encabezados/pies del navegador desactivados para aprovechar los márgenes. No se consultó DB real ni se aplicó SQL en esta fase.

## Evolución a etiquetas grandes con foto — 2026-11-30

Rama `dev`, HEAD inicial `32a75f1` (calculadora y formulario responsive), árbol inicialmente limpio. El HEAD observado difiere del histórico mencionado en el prompt; se trabajó sobre el checkout actual sin cambiar ramas ni asumir despliegues.

### Contrato e implementación

`GET /api/products/price-labels` conserva permiso products.view, tenant autenticado, filtros, orden, colección completa y límite 2.000. La única extensión HTTP es `imageUrl: string | null`. Query suma `p.image_url`; ProductPriceLabelRow incorpora image_url y mapper/DTO backend/frontend lo exponen explícitamente. ProductResponse, CRUD, galería, stock, costos y relaciones internas no cambian. Ningún archivo DB/schema/migration/procedure/baseline fue modificado ni ejecutado.

DTO final: idProduct, name, barcode nullable, categoryName, imageUrl nullable, priceSale, priceWholesale nullable, isActive. [Contrato canónico](contracts.md).

A4 vertical, margen 8 mm, grilla útil 193 × 278 mm, dos columnas de 95,5 mm, cinco filas de 54 mm y gaps 2 mm: ancho 193 mm y alto 278 mm, dentro de 194 × 281 mm imprimibles. Paginación y contador usan una constante de 10. Marca businessName dinámica; foto a la izquierda del nombre (hasta dos líneas), precios inferiores equivalentes 50/50, metadata opcional e INACTIVO conservados. Importes adaptables hasta 22 pt en doble columna/30 pt individual; formato ARS y mayorista positivo/finito sin cambios. Sin diferenciación morada.

Toggle **Foto del producto** activo por defecto; desactivarlo elimina el contenedor y deja ancho para el nombre. Foto 28 × 28 mm, contain, fondo blanco; ausencia, URL vacía, error o timeout muestran **Sin imagen**, sin URL ni ícono roto. Preview reducido solo en pantalla pequeña; tamaño físico print inalterado. F8 permanece intacto.

[Preparación de imágenes](../client/src/views/businesses-app/module/products/helpers/price-label-images.helper.ts): deduplica URLs, crea Image y espera load/decode; una fecha límite global de 8 s resuelve pendientes como fallidos. Error de carga/decode también produce fallback. Abort al cerrar limpia handlers y timer; callbacks tardíos no publican snapshot. Mientras prepara, el botón muestra Preparando imágenes… y está disabled; la acción Imprimir / Guardar PDF aparece al resolver el snapshot. No hay canvas, requisitos CORS, almacenamiento de copias ni dependencias nuevas. El documento usa un Set de fallos, evitando búsquedas cuadráticas.

### Validación ejecutada

- Backend: `node node_modules/vitest/vitest.mjs run --config vitest.product-price-labels.config.ts --reporter=dot`: **29/29**. Config sin setup de integración y pool mockeado. Incluye URL normal/null, proyección exacta sin privados, selección p.image_url y regresiones tenant/filtros/permisos/límite. Primer intento bloqueado por EACCES en loopback de Supertest; repetición fuera del sandbox aprobada, sin DB real.
- `npm run typecheck` y `npm run build` backend: aprobados. Backend no tiene lint configurado.
- Frontend: `node --test scripts/product-price-labels.test.mjs`: **51/51**. Paginación 0/1/2/9/10/11/20/21/100/2000 sin pérdidas/duplicados; toggles, imagen/fallback, nombre/precios, ARS, privacidad y regresiones F8. Helper con fakes, sin URLs reales: cero imágenes, carga/decode, duplicados, error, decode rechazado, timeout y abort. Contrato físico comprobado con dimensiones y límites A4.
- `npm run build` frontend y ESLint acotado a componentes/helpers/tipo/suite modificados: aprobados. Se conservan warnings existentes de imports dinámicos y bundle. Lint global no repetido; deuda ajena registrada en la fase de calculadora.
- Chrome headless/Vite con diálogo real, Axios simulado y foto SVG local de fixture: preview a 320/390/768/1366 px, sin overflow horizontal; toggle default activo, contador 11 etiquetas/2 hojas y llamada a print solo mediante botón. Sin excepciones JavaScript. No prueba CDN/HTTP/DB reales.
- PDF mediante Page.printToPDF, preferCSSPageSize, scale 1, color y headers/footers desactivados. `pdfinfo` confirma A4 en seis casos: **1 → 1, 10 → 1, 11 → 2, 20 → 2, 21 → 3, 100 → 10 hojas**. Sin páginas fantasma. Medidas DOM print 95,5 × 54 mm y precios dentro de sus celdas.
- Poppler renderiza primera hoja de 10, segunda de 11 y tercera de 21 para inspección. Foto contain, nombres cortos/largos, ausencia/URL inválida con fallback, centavos, precios $990 a $12.500.000, inactivos y metadata comprobados. Se corrigió un defecto de recorte multipágina de Chromium usando clip-path local en lugar de contenedores con overflow; repetir paginación y render forma parte del gate. El harness espera fuentes/pintura y crea documento nuevo por caso para evitar estado de impresión previo.
- Artefactos, PDF, capturas, qa.json y fixture/script reproducible en `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/labels-photo/`. Archivos temporales de QA retirados del repo y procesos propios detenidos. Enlaces/rutas, diff --check, status y diff --stat comprobados.

### Rollout y límites

Desplegar backend y frontend; no hay SQL a sincronizar. Smoke autenticado de QA con imágenes reales/CDN e impresión física A4 a 100% pendientes. No se verificaron Safari/Firefox. Hasta 2.000 fotos únicas pueden consumir memoria y red; se mantiene el límite contractual y la fecha límite global, usando fallback para pendientes. Esta QA usa fixtures, no certifica producción.

Commit sugerido (texto, no ejecutado):

```text
feat(products): ampliar etiquetas e incluir foto del producto

- Exponer imageUrl principal en el DTO de etiquetas sin datos privados.
- Pasar A4 a diez etiquetas 2×5 de 95,5×54 mm con foto opcional.
- Preparar imágenes con deduplicación, decode, timeout y fallback seguro.
- Conservar precios equivalentes, filtros, selección y aislamiento por negocio.
- Actualizar pruebas, contrato y evidencias de QA responsive/PDF.
```
