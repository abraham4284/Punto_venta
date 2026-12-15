# Reposición 2.0 — implementación y validación

Antecedente histórico: F2.7 reemplaza storage de sesión v1 y corrige precisión a2 decimales según SQL; ver [estado y migración actuales](f2-7-restock-purchase-planning-validation.md).

> El registro de implementación se conserva como evidencia histórica. Ver el estado operativo vigente en «Actualización operativa posterior — 2026-11-29», al final.

Fecha: 2026-11-29. Base: `9718c51`, rama `dev`. Implementación validada sin DB y en navegador con fixtures; instalación SQL y smoke real pendientes. No se cambió de rama ni se ejecutaron operaciones Git de escritura.

## Alcance y archivos

- [InfoStockCritical](../client/src/views/businesses-app/module/stock/page/InfoStockCritical.tsx) coordina resultados, selección temporal, filtros y ambos carritos. Se retiró el PDF basado en `window.open/document.write`.
- [RestockFilter](../client/src/views/businesses-app/module/stock/components/critical/RestockFilter.tsx) reutiliza StockCategoryPicker y los controles Base UI. [useRestockReport](../client/src/views/businesses-app/module/stock/hooks/useRestockReport.ts) consume el reporte con cancelación, timeout y protección frente a respuestas tardías. Métricas calculadas sobre resultados, nunca sobre el carrito.
- [restockCart.store](../client/src/views/businesses-app/module/stock/store/restockCart.store.ts), [helpers](../client/src/views/businesses-app/module/stock/helpers/restock.helpers.ts) y [RestockCartSheet](../client/src/views/businesses-app/module/stock/components/critical/RestockCartSheet.tsx) implementan preparación local; [auth.store](../client/src/views/businesses-app/module/auth/store/auth.store.ts) lo reinicia al cerrar/expirar sesión junto con los stores existentes.
- [RestockPrintDialog](../client/src/views/businesses-app/module/stock/components/critical/RestockPrintDialog.tsx), [documento](../client/src/views/businesses-app/module/stock/components/critical/RestockPrintDocument.tsx) y [CSS](../client/src/views/businesses-app/module/stock/components/critical/restock-print.css) producen la única salida PDF del flujo. RestockPhoto resuelve fotos fallidas en resultados y carrito.
- [restock-excel.helper](../client/src/views/businesses-app/module/stock/helpers/restock-excel.helper.ts) conserva Excel de todos/selección y los mapeos de PurchaseCart. Se mantienen modal, panel y permiso `purchases.create`; el carrito de reposición no modifica sus cantidades ni importes.
- Backend: [validaciones](../server/src/modules/businesses-app/stock/validations/stock.validations.ts), [controller](../server/src/modules/businesses-app/stock/controllers/stock.controller.ts), [service](../server/src/modules/businesses-app/stock/services/stock.service.ts), tipos y rutas de Stock; middleware de permisos acepta alternativas explícitas solo donde se solicitan. SQL canónico y baseline regenerado; docs tasks/project-state/contracts/database actualizadas.

No se agregaron dependencias, endpoints de carrito, tablas, reglas de pricing ni cambios de Sales/Customers.

## Contrato y SQL

`GET /api/stock/report/critical`: sesión BUSINESS y `stock.view_critical`. Filtros aplicados explícitamente por el usuario: búsqueda nombre/código (máximo 160), depósito, categorías CSV (mismo validador estricto de Stock, hasta 30 IDs), estado crítico y mínimo/máximo no negativos e inclusivos. Mínimo mayor a máximo retorna 400. Combinación OR entre categorías y AND entre filtros.

Respuesta anterior conservada, incluidos imagen y costo; agrega `idProductCategory` y `categoryName` anulables. `idBusiness` siempre proviene de `req.user`, no de query/body. Opciones de categorías permiten `stock.view` **o** `stock.view_critical`, sin conceder otros permisos ni modificar seeds. Inventario completo/exportación siguen requiriendo `stock.view`.

Firma final (siete binds, en orden):

```sql
sp_get_critical_stock_report(
  p_idBusiness INT, p_idDeposit INT,
  p_searchProduct VARCHAR(160), p_alertStatus VARCHAR(30),
  p_maxQuantity DECIMAL(18,2), p_minQuantity DECIMAL(18,2),
  p_categoryIds JSON
)
```

Categorías llegan como JSON serializado o NULL. Se preservan los joins tenant-safe de producto/depósito y se agrega LEFT JOIN de categoría con `pc.idBusiness = p.idBusiness`. JSON_TABLE compara IDs con esa categoría. Continúan `p.is_active = 1`, `d.is_active = 1` y `s.quantity <= p.stock_min`. Estados sin cambios: cero tiene precedencia; bajo mínimo requiere cantidad positiva inferior al mínimo; igualdad corresponde a en el mínimo. No se incluyen productos sin fila de stock registrada.

Sin cambios de schema/migración estructural. Solo cambió `sp_get_critical_stock_report` en [stock.sql](../server/src/db/procedures/stock.sql). Baseline SHA-256: `254b432ab4481b20beb9b0b7d8d17514ca05ef8f2353bcfeea2c46b30116e5f2`.

## Carrito y cantidades

Zustand con persistencia sessionStorage (`cajora-restock-cart`, formato versión 1). Snapshot independiente de filtros/resultados: negocio, producto, depósito, nombre, código, foto, categoría, unidad, stock actual, mínimo, faltante y cantidad propuesta/editada. No hay refresco silencioso de snapshots.

Clave de deduplicación `idProduct-idDeposit`. Agregar una selección solo incorpora líneas nuevas y comunica agregadas/ya presentes; no suma duplicados ni pisa cantidades editadas. El mismo producto en dos depósitos son dos líneas. Limpiar/aplicar filtros solo limpia selección temporal. Navegar, cerrar el panel y refrescar la pestaña mantienen el carrito de la sesión.

El estado lleva negocio y usuario; no se muestra si no coincide con la sesión autenticada. Cambiar cualquiera descarta las líneas anteriores y agregar rechaza filas de otro negocio. Logout/expiración ejecutan reset. Hydration valida versión, estructura, unidades canónicas, cantidades, negocio y claves únicas mediante Zod; storage corrupto/incompatible se descarta. Storage deshabilitado/cuota agotada conserva funcionalidad en memoria, sin garantía de persistencia tras recarga.

Cantidad inicial: `max(stockMin-currentStock, 0)` normalizado a tres decimales; si el faltante es cero se propone 1. Edición conserva el texto inválido y representa cantidad inválida como NULL, sin restaurarla silenciosamente. Se exige valor finito positivo, entero seguro para UNIT; unidades medidas admiten hasta tres decimales, siguiendo el control de cantidades de Compras. Cantidades inválidas bloquean imprimir. Se puede eliminar cada línea o vaciar con confirmación.

## Impresión

Único CTA principal desde el carrito completo. Apertura del diálogo congela copia de sus líneas/cantidades y fecha; no vuelve a consultar el reporte. Portal de impresión aislado del resto de la app; A4 vertical, fotos 15 mm con contain, blanco/negro para textos/bordes, categorías/depósitos y cantidades de referencia/a comprar. Cabecera de tabla repetida, filas sin partir y observaciones.

Reutiliza `prepareInventoryImages`: load/error/cache y timeout global de seis segundos, con cancelación al cerrar. El botón Imprimir/Guardar PDF solo se habilita al terminar preparación. Null, 404 o timeout pasan a “Sin imagen”; no bloquean toda la planilla. Imprimir vacío o con cantidad inválida permanece deshabilitado. No se agrega generación PDF en backend ni dependencia externa.

## Evidencia ejecutada

- Backend: `npm run typecheck`, `npm run build`.
- Backend DB-free: `node node_modules/vitest/vitest.mjs run --config vitest.stock-inventory.config.ts --reporter=dot`: **102/102**, incluye 27 nuevos casos de Reposición y regresiones de inventario/transferencias. Pool simulado, setup vacío. Cubren binds exactos, filtros/rangos/categorías inválidos, DTO, permisos y predicados SQL estáticos. La primera corrida fue bloqueada por EACCES loopback del sandbox; repetida con permiso de ejecución local y aprobada, sin conexión MySQL.
- Frontend: `node scripts/restock.test.mjs`: **11/11**; `node scripts/stock-inventory.test.mjs`: **17/17**. Serialización, acumulación/snapshots, depósitos, edición, persistencia/hydration, aislamiento, storage fallido, fotos y render, mapeo a compra y Excel todos/selección.
- Frontend: `npm run build` y ESLint acotado sobre los archivos TS/TSX modificados de Stock y auth. Build conserva avisos existentes de tamaño de bundle e imports dinámicos compartidos.
- SQL estático: `npm run db:build-baseline`, `npm run db:validate-baseline`: aprobado. No instala ni consulta DB.
- Navegador Chrome headless con Vite local y Axios simulado: Perfumería 2 + Tecnología 3 + Iluminación 1 = seis líneas; cantidad 12 conservada al cerrar, limpiar filtros y recargar. Cantidad UNIT 1.5 bloquea impresión. Confirmación de vaciado cancelada conserva las líneas. Selección de dos categorías envía un CSV; editar borrador no consulta; mínimo 2/máximo 1 se rechaza antes de HTTP. Sin excepciones JS.
- Responsive: 320, 375, 768 y 1440 px; formulario sin overflow de documento y campos de edición dentro del panel. La tabla conserva scroll horizontal. Capturas de página/carrito revisadas.
- PDFs de fixtures generados con Page.printToPDF y verificados con pdfinfo/Poppler: seis líneas en **una página A4** y 45 líneas en **cuatro páginas A4**. Revisión visual de primera página y segunda de multipágina: fotos, categorías, cantidad 12, cabecera repetida y filas completas. Foto válida SVG de fixture, null, URL local 404 y URL interceptada sin respuesta hasta timeout. No equivale a verificar imágenes de CDN real.
- Artefactos locales de QA: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/restock-v2/` (PDFs, capturas, qa.json y copia de fixture/script). Los archivos temporales de QA se retiraron del repo.
- Cierre: rutas/enlaces documentales, `git diff --check`, `git status --short` y `git diff --stat`.

## Pendientes y despliegue

Estado vigente al 2026-11-29: SQL y despliegue cerrados según confirmación del operador. sp_get_critical_stock_report de siete parámetros sincronizado en Local, Test/QA y Producción, con backend/frontend compatibles desplegados. Durante la implementación Codex no conectó ni aplicó SQL; la sincronización es confirmación posterior del operador, no una verificación directa del agente.

Para futuras reaplicaciones autorizadas, con destino verificado y respaldo de la definición actual, reimportar el bloque completo DROP/DELIMITER/CREATE de `sp_get_critical_stock_report` desde stock.sql. Coordinar su instalación y el backend de siete binds en una ventana: combinar versiones de cinco y siete entradas falla. No instalar el baseline sobre una DB existente.

Después, smoke autenticado HTTP/MySQL con filtros combinados, categoría ajena y permisos reales; confirmar comportamiento de índices/tiempo con volúmenes reales y fotos del CDN. La suite actual verifica SQL como fuente y no certifica ejecución ni planes de consulta de MySQL/MariaDB. Impresión física A4 y prueba sobre Safari/Firefox pendientes. Implementación y rollout confirmados; estas validaciones reales continúan abiertas.

Commit sugerido (solo texto):

```text
feat(stock): agregar reposición acumulable con filtros y PDF con imágenes

- Ampliar reporte crítico con categorías y rango de stock por negocio.
- Incorporar carrito de reposición por sesión con cantidades editables.
- Imprimir planilla A4 con fotos y preservar Excel y carrito de compras.
- Agregar pruebas DB-free, baseline y documentación de despliegue.
```

## Actualización operativa posterior — 2026-11-29

El operador confirma sp_get_critical_stock_report de **siete parámetros** sincronizado en **Local**, **Test/QA** y **Producción**, y backend/frontend compatibles promovidos en dev/qa/master y desplegados en producción. Estado: **DEPLOYED / DB SYNCHRONIZED**.

Esta confirmación reemplaza el pendiente operativo de aplicación SQL; no cambia la evidencia de implementación sin DB ni certifica ejecución del smoke HTTP/MySQL real. Continúan pendientes smoke con sesión/permisos reales, planes de consulta, fotos CDN reales, impresión física A4 y Safari/Firefox. Codex solo actualizó Markdown en esta tarea; no conectó a DB, ejecutó SQL ni realizó despliegues.
