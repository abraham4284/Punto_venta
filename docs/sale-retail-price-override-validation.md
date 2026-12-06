# Precio manual RETAIL/WHOLESALE por producto — validación

> Actualización posterior (2026-12-06): DEPLOYED / DB SYNCHRONIZED según operador, con smoke manual reportado. Las secciones originales conservan el estado al implementar; sus pendientes de rollout quedan sustituidos por la actualización operativa al final. Gate real UTC/EXPLAIN, diagnóstico Express y contraste histórico independiente NO ACREDITADOS. F1 comercial nueva no está incluida.


**Estado vigente:** desde el ajuste del 2026-12-03, RETAIL y WHOLESALE admiten precio manual temporal por línea. La sección final documenta backend, transiciones bidireccionales y evidencias actuales (340/156 pruebas). Las secciones anteriores conservan la evidencia del primer alcance RETAIL; sus restricciones de WHOLESALE automático y frontend-only quedaron superadas por este ajuste.

Implementado el 2026-12-03 en `dev`, HEAD inicial/final `8cc89bc` (feat(products): ampliar etiquetas e incluir foto del producto), árbol inicialmente limpio. La referencia histórica del prompt era distinta; se usó el checkout actual, sin cambios de rama ni operaciones Git de escritura.

## Alcance y contrato preservado

Frontend solamente, dentro de Nueva Venta. No se modificó server, DB, schema, migration, procedure, baseline, permisos, catálogo, Products ni contratos HTTP; docs/contracts.md permanece intacto. Inspección estática de applyWholesalePricing confirma que la validación mayorista solo aplica a WHOLESALE y mantiene WHOLESALE_PRICE_MISMATCH. El procedure existente recibe p_unit_price y lo inserta en sale_details.unit_price; no se ejecutó SQL ni se comprobó persistencia real.

CartItem agrega **manualUnitPrice: number | null**. null usa precio automático; número positivo representa el precio de esta venta. RETAIL aplica manualUnitPrice ?? priceSale; WHOLESALE aplica exclusivamente priceWholesale válido (sin fallback a minorista) y devuelve manualUnitPrice null. No se modifica priceSale/priceWholesale del producto.

El hook conserva también borradores de texto por idProduct para permitir escribir coma/punto sin perder el input intermedio. Se aceptan precios positivos finitos con hasta dos decimales; se rechazan cero, negativos, NaN, Infinity, exponentes, miles ambiguos y pérdida de precisión al convertir al número requerido por el contrato. No se introduce un máximo comercial arbitrario ni control por costo. Un borrador inválido conserva el último cálculo válido visible, muestra error local y bloquea la venta: nunca se envía silenciosamente ese precio anterior. Blur/Enter retiran solo borradores válidos; Enter no registra la venta.

El importe igual al de lista puede normalizarse a null. Restablecer limpia tanto manual como borrador y recalcula con la referencia vigente. En desktop y tarjeta mobile se comparten los controles de CartUnitPrice, con label, aria-invalid/describedby, precio de lista, estado manual y Restablecer. WHOLESALE muestra precio automático sin editor. Durante procesamiento el control está disabled.

## Recalcular y transiciones

Cantidad, descuento individual/global y volver a agregar el mismo producto conservan el manual RETAIL. Se mantiene la semántica existente de descuentos (porcentaje individual y global sobre bruto); la diferencia respecto de lista no se convierte en descuento. Ejemplos: 4900 × 2 = 9800; descuento individual 10% = 980, total 8820. Con tres unidades: bruto 14700, descuento 1470 y total 13230. El total/pagos se derivan del precio efectivo con Decimal.js existente.

Refresh de productos conserva manual intencional y actualiza priceSale de referencia, stock y mayorista. Si la política/cliente/cantidad hace efectivo WHOLESALE, el hook elimina manuales y borradores antes del commit de esa UI con una actualización de su propio estado condicionada a que existan overrides; la condición queda falsa en el render siguiente, sin effect ni loop. Al volver a RETAIL no resucitan. Calificación AMOUNT/QUANTITY y cliente mayorista se mantienen intactos.

Quitar una línea limpia su borrador; clearCart/reset/completar venta/cambio de depósito confirmado los descartan junto al carrito. Cancelar el cambio de depósito conserva los precios de la venta actual.

El payload existente proyecta únicamente idProduct, quantity, unitPrice, discount y total por línea. No manda manualUnitPrice, isManualPrice ni referencePrice. Se conserva el fingerprint JSON y la clave idempotente de la implementación actual. Pago único implícito acompaña el total; pagos explícitos desbalanceados bloquean confirmación y requieren ajuste.

## Archivos de implementación

- [CartItem](../client/src/views/businesses-app/module/sales/types/index.ts).
- [Parser de precio manual](../client/src/views/businesses-app/module/sales/helpers/sale-price-override.helper.ts) y [cálculo existente](../client/src/views/businesses-app/module/sales/helpers/wholesale-pricing.helpers.ts).
- [useSales](../client/src/views/businesses-app/module/sales/hooks/useSales.ts).
- [Control compartido](../client/src/views/businesses-app/module/sales/components/table/CartUnitPrice.tsx), [CartTable](../client/src/views/businesses-app/module/sales/components/table/CartTable.tsx) y [SaleCartSection](../client/src/views/businesses-app/module/sales/components/create/SaleCartSection.tsx).
- [CreateSalePage](../client/src/views/businesses-app/module/sales/page/CreateSalePage.tsx) y [validación](../client/src/views/businesses-app/module/sales/validations/sales.validations.ts).
- [Suite nueva](../client/scripts/sale-price-override.test.mjs).

## Verificaciones ejecutadas

Desde client:

```text
node --test scripts/sale-price-override.test.mjs scripts/wholesale-pricing.test.mjs scripts/wholesale-price-visibility.test.mjs
npm run build
npx eslint <las nueve fuentes TS/TSX modificadas>
```

**152/152 tests**: 35 nuevos y 117 regresiones. Sin backend/red/DB. Nuevos: precio automático/manual/restablecer, no mutación, cantidad/agregado/descuentos, refresh, payload exacto, transición mayorista sin resurrección, calificación AMOUNT/QUANTITY independiente del manual, gramática coma/punto/finito/positivo/precisión, schema y render accesible RETAIL/WHOLESALE. Las regresiones incluyen política deshabilitada, cliente mayorista, promoción, precio faltante, mínimos AMOUNT/QUANTITY y tratamiento seguro de WHOLESALE_PRICE_MISMATCH; no ejecutan la validación backend.

Build aprobado, con warnings existentes de tamaño de bundle e imports dinámicos compartidos. ESLint acotado aprobado; no se repitió lint global, cuya deuda ajena está documentada en la fase de calculadora. No se ejecutaron suites/comandos backend ni DB.

### Navegador

Chrome headless/Vite, CreateSalePage real con MemoryRouter, sesión BUSINESS fixture y adapter Axios en memoria. Foto no requerida. Productos y pagos/caja/clientes simulados; ninguna llamada a servicios reales.

- Página real a **320, 390, 768 y 1366 px**: agregar por código, editar 5000 → 4900, Enter sin enviar, agregar de nuevo (qty 2, bruto 9800), descuento 10% (8820), lista/manual/restablecer, precio 4900,50 y registro explícito. Cuatro POST simulados verificaron unitPrice 4900.5, quantity 2, discount 980.1 y total 8820.9; sin nuevos campos. No hay overflow del viewport; desktop/tablet conservan el scroll horizontal interno de la tabla existente. Capturas mobile y desktop revisadas.
- Hook real useSales + SaleCartSection: 4900 en qty 1/2/3, descuentos individual/global, actualización de lista a 5200 manteniendo 4900, Restablecer a 5200 y entrada igual a lista normalizada a null.
- Borradores 0, -1, 1.001, Infinity y 4900, mostraron errores y submitSale retornó false sin POST.
- Cliente WHOLESALE, promoción por AMOUNT y promoción por QUANTITY: al entrar a mayorista se eliminó manual, unitPrice 4000 y editor ausente. Al bajar a RETAIL se aplicó lista 5200, sin recuperar 4900. Intento directo al handler en WHOLESALE ignorado.
- Pagos: único implícito balanceado al variar precio; dos pagos explícitos quedaron desbalanceados al variar 4900 → 4800 y bloquearon submit. Restablecer a único implícito recuperó balance.
- Idempotencia ante fallo de red simulado: mismo payload repitió clave; cambiar 4800 → 4700 generó otra. Éxito vació carrito; nueva venta volvió a lista 5200 sin manual.
- Cambio de depósito cancelado conservó manual; confirmado vació carrito/borradores. Volver a agregar tomó lista vigente.
- Fixture de producto maestro mantuvo priceSale 5000 y priceWholesale 4000 (costo 6000: precio manual menor permitido). No hubo requests a /products ni escrituras fuera de /sales. Sin excepciones JavaScript.

Artefactos externos: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/retail-price-override/`, con capturas, qa.json y fixture/script reproducible. Los primeros intentos requirieron corregir el harness (sintaxis, isActive del fixture y lectura del subtotal desde inputs desktop); no requirieron cambios funcionales en la implementación. Temporales retirados del repo y procesos propios detenidos.

Enlaces/rutas documentales, git diff --check, status --short y diff --stat revisados. Sin add/commit/push ni cambio de HEAD.

## Límites y próximos pasos

Despliegue frontend y smoke autenticado con API real pendientes. El unitPrice enviado fue comprobado; el valor persistido real, ticket, histórico y devoluciones no se probaron contra DB. La infraestructura existente consume unit_price, sin modificaciones en esta fase. No se certifican producción ni motores distintos de Chrome. Los límites DECIMAL(18,2) existentes siguen siendo autoridad backend/DB; no se aplicó un nuevo tope comercial frontend.

Evoluciones posibles, sin código ni permisos nuevos: permiso específico, motivo/auditoría, referencia histórica de lista, margen mínimo y eventual override WHOLESALE.

Commit sugerido, solo texto:

```text
feat(sales): permitir precio manual en ventas minoristas

- Permitir editar el precio unitario por línea en ventas RETAIL.
- Conservar manuales durante cantidad, descuentos y refresh del carrito.
- Mostrar lista, estado manual y acción Restablecer en desktop/mobile.
- Limpiar overrides al pasar a WHOLESALE o iniciar otra venta.
- Mantener backend, DB, payload HTTP, catálogo y pricing mayorista intactos.
- Agregar pruebas y evidencias de regresión, pagos y QA responsive.
```

## Ajuste vigente — precio manual también WHOLESALE, 2026-12-03

Integrado sobre el trabajo RETAIL existente sin reemplazarlo: rama dev, HEAD inicial/final 8cc89bc, estado inicial con 9 archivos versionados modificados y 4 nuevos de la fase anterior. Sin commit, push ni cambio de rama.

### Regla final

CartItem conserva manualUnitPrice number/null, exclusivamente local. unitPrice = manualUnitPrice ?? referencia: priceSale para RETAIL, priceWholesale para WHOLESALE. En mayorista, una referencia ausente/no finita/no positiva sigue bloqueando venta y editor, aunque exista manual; no hay fallback a minorista. No se modifica precio maestro, catálogo ni CRUD de Products. El API recibe solo unitPrice efectivo y los campos anteriores, sin flags/referencePrice/motivos nuevos.

El mismo editor funciona en tabla y tarjeta mobile. Muestra Lista o Lista mayorista según el pricing efectivo. Restablecer aplica la referencia vigente del contexto y limpia borrador/manual. Cantidad, descuentos individual/global, mismo producto añadido de nuevo y refresh conservan el manual si el tipo no cambia.

useSales recuerda el contexto de pricing del carrito. Cuando cambia RETAIL → WHOLESALE o WHOLESALE → RETAIL, limpia todos los manuales/borradores antes de confirmar esa UI y actualiza el contexto. La condición queda falsa en el render siguiente; editar luego en WHOLESALE no vuelve a eliminar el override. No hay effect/loop. Nueva venta, finalización y cambio de depósito confirmado siguen limpiando el carrito.

### Backend y elegibilidad

[applyWholesalePricing](../server/src/modules/businesses-app/sales/helpers/wholesale-pricing.helper.ts) deja de comparar item.unitPrice con products.price_wholesale y elimina el código/mensaje WHOLESALE_PRICE_MISMATCH. Se retiró también su mensaje frontend y las expectativas obsoletas de las suites unitarias y del caso de integración existente. No se agregó otra igualdad restrictiva.

Se mantienen negocio mayorista habilitado, cliente activo del tenant, producto activo del tenant con mayorista válido/finito/positivo, cantidad válida y política activa. AMOUNT suma cantidades por mayorista de catálogo DB, redondeado por línea; QUANTITY suma cantidades UNIT. Precio manual y descuentos no entran en elegibilidad. Cliente ya WHOLESALE no repite mínimo; cliente RETAIL que califica sigue siendo promovido en la transacción actual.

Caso crítico aprobado: mínimo 50000, catálogo 25000 × 2, manual 20000. Candidato 50000 califica/promueve; bruto cobrado 40000. Aumentar manual a 100000 con una sola unidad no permite superar un candidato insuficiente de 25000. Cliente WHOLESALE existente permite manual 8500 contra catálogo 10000 con una unidad.

El schema HTTP existente permanece intacto: unitPrice positivo, finito, máximo dos decimales, total por línea consistente, totales/pagos consistentes. Pruebas agregadas para 0/-1/NaN/Infinity/1.001, total incorrecto y pagos desbalanceados. El service existente pasa unitPrice efectivo al bind del procedure de detalle, sin reescribir catálogo. La prueba DB-free verificó el bind completo con 20000/40000 y el producto maestro intacto. Es evidencia de la llamada, no de persistencia real.

No hay modificaciones de DB/schema/migration/procedure/baseline ni operaciones DB. No hay permisos, aprobación, motivos o auditoría nuevos. [Contrato semántico actualizado](contracts.md) y enmienda [ADR-011](decisions.md).

### Evidencias de este ajuste

- Backend: `node node_modules/vitest/vitest.mjs run --config vitest.wholesale-pricing.config.ts --reporter=dot`: **340/340**, 8 archivos DB-free, sin setup de integración y con pool mockeado. Cobertura de manuales/eligibilidad/promoción/tenant/rollback/replay y regresiones. Typecheck y build backend aprobados. Backend no tiene lint configurado.
- Frontend: suite combinada sale-price-override, wholesale-pricing y wholesale-price-visibility: **156/156**. Precio automático/manual de ambos tipos, descuentos, cantidad, refresh/restablecer, payload exacto, referencia correcta, editor sin mayorista bloqueado y casos AMOUNT/QUANTITY/existing tier. Retirado el caso del error obsolete; ninguna expectativa normal mantiene WHOLESALE_PRICE_MISMATCH.
- Build frontend y ESLint de las nueve fuentes TS/TSX modificadas aprobados. Warnings existentes de bundle/imports compartidos conservados. Lint global no repetido, con deuda ajena ya registrada.
- Chrome headless/Vite: **CreateSalePage real con Axios simulado**, modos RETAIL y WHOLESALE a **320/390/768/1366 px**, ocho escenarios. Se eligió cliente mayorista mediante el diálogo real, editó 5000 → 4800, agregó otra unidad (9600), aplicó 10% (8640), restableció a 5000 y registró precio 4800,50 (total 8640.9). Los cuatro POST WHOLESALE incluyeron pricingType WHOLESALE, unitPrice 4800.5 y solamente los cinco campos de línea existentes. RETAIL repitió su regresión 4900/8820.9. Sin overflow del viewport, con scroll interno de tabla existente. Capturas mobile/desktop inspeccionadas.
- Hook real + UI real: RETAIL manual → WHOLESALE limpia y aplica catálogo; luego permite nuevo manual 4800. Tres unidades/10% dan 14400/1440/12960; global adicional usa el manual. Añadir nuevamente conserva override. Refresh actualizó referencia mayorista a 5200 conservando 4800; Restablecer tomó 5200. Volver a RETAIL descartó manual y borrador inválido; reingresar a WHOLESALE no lo recuperó.
- QA de AMOUNT: producto catálogo 25000 y cantidad 2 calificó con candidato 50000; al editar a 20000 se cobró 40000 sin perder calificación. QUANTITY promovió al alcanzar tres unidades, conservó el manual de 24000 mientras permaneció mayorista y lo descartó al bajar de mínimo. Cliente mayorista no repitió mínimo. Precio mayorista nulo tras refresh bloqueó editor/submit aunque hubiera manual, sin escrituras.
- QA de precios inválidos en WHOLESALE: 0/-1/1.001/Infinity/4800, bloquearon guardar. Pago implícito acompañó el total; pagos explícitos desbalanceados bloquearon submit al cambiar manual. Un único pago implícito permitió finalizar con unitPrice 4700; nueva venta empezó en mayorista 5000, sin override. Producto maestro fixture conservó priceSale/priceWholesale y no se llamaron endpoints Products. Sin excepciones JavaScript.
- Artefactos fuera del repo: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/wholesale-price-override/`, con qa.json, capturas y fixture/script de reproducción. Temporales retirados y procesos propios detenidos.

El caso de integración existente fue actualizado para comprobar unit_price manual y catálogo intacto, pero **no se ejecutó**: solo se verificó su tipado. No hay gate DB real nuevo ni certificación productiva. Desplegar backend compatible primero y luego frontend; no hay SQL que aplicar. Pendientes: gate autenticado HTTP/DB de esta regla, histórico/ticket/devolución e impresión/dispositivos reales. Las precondiciones del gate existente se revisarán al autorizar esa tarea separada.

Commit sugerido para el alcance acumulado, solo texto:

```text
feat(sales): permitir precio manual en ventas minoristas y mayoristas

- Editar el precio efectivo por línea sin cambiar catálogo ni precios maestros.
- Conservar manuales con cantidad, descuentos y refresh; restablecer según pricing.
- Limpiar overrides al cambiar RETAIL/WHOLESALE en ambos sentidos.
- Admitir unitPrice mayorista manual manteniendo elegibilidad por catálogo/unidades.
- Retirar WHOLESALE_PRICE_MISMATCH y actualizar pruebas, contrato y evidencias.
```

## Actualización operativa informada — 2026-12-06

Según el contexto de auditoría remota aportado para F1: DEV `5930181819e4919c06e9d387a9f893c2a0d11551`, QA `1d9dd65bbdd4346904601200817d84ca6777fc10` y MASTER `0a34fbecd003cdbd17114155878866279e388364`, árbol común `827e50bbee6a7226d5e58602c8046fd74f6ddbde`; PR #198/#199 promovidos y Railway SUCCESS de Cajora API/frontend y API VITRUNO. No es una consulta remota ejecutada por Codex en esta fase. El checkout local inicial F1 limpio en dev / 5930181 sí fue verificado.

Operador confirma UTC y precio manual RETAIL/WHOLESALE **DEPLOYED**, pruebas manuales satisfactorias y DB Local / Test/QA / Producción **DB SYNCHRONIZED**, incluidos sales, purchases, dashboard, orders, cash_sessions y cash_settlements UTC. Sustituye los pendientes anteriores de aplicación/despliegue de esas dos funcionalidades. No acredita gate HTTP/MySQL/EXPLAIN UTC, medición de sesión Express, contraste histórico independiente ni fronteras reales: **NO ACREDITADOS**, permanecen pendientes. Pruebas DB-free/builds/QA de la implementación anterior conservan sus evidencias y fechas originales; esta confirmación no significa que se repitieron. ADR-014 sigue vigente. F1 comercial nueva no está desplegada ni sincronizada por esta confirmación.
