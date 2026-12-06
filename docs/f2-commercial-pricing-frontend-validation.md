# F2 comercial — CRUD/UI provisional y gate F1 real

Fecha: 2026-12-06. Rama `dev`, HEAD inicial `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, checkout inicialmente limpio. No commit/push/merge, cambio de rama ni despliegue.

## Estado vigente

**GATE F1 PASS: 21/21 pruebas reales. CRUD/UI provisional implementado y validado con fixtures. F2 completa pendiente de implementación.**

El operador acotó el trabajo a «Dejar el gate bloqueado y avanzar solo CRUD/UI provisional» y luego pidió «no bloquees el gate resolvelo». Se resolvió y ejecutó el gate sin ampliar el destino autorizado. Nueva Venta comercial, agrupación histórica, costos históricos en detalle e impresión comercial siguen sin integrar: no se presenta esta entrega como F2 completa ni lista para promoción a master. Las altas continúan como borradores; activar/publicar no está disponible mientras los consumidores sigan incompletos. Una definición existente puede desactivarse o archivarse, conservando historia.

## Gate F1 real: bloqueo resuelto

La configuración activa de desarrollo apuntaba fuera de loopback y no existía `.env.test`. Una primera conexión local con esas credenciales fue rechazada (`ER_ACCESS_DENIED_ERROR`), sin escrituras. Se identificó un perfil local comentado existente en `.env`, corroborado por los datos aportados por el operador. Credenciales leídas solo en memoria; no se escribieron archivos de entorno ni se registraron secretos. No se utilizó la DB de desarrollo que acompañaba ese perfil: el nombre se forzó a la DB de test autorizada.

Destino verificado antes de fixtures: `127.0.0.1:3306`, **punto_venta_integration_test**, MySQL **8.0.33**, `NODE_ENV=test`, FKs activas y un plan activo preexistente. Las cinco tablas comerciales estaban instaladas. No hubo DDL, reset, migración, seeds globales, conexión remota ni actividad productiva.

Comando desde `server`, con variables de conexión locales inyectadas solo al proceso:

```sh
node node_modules/vitest/vitest.mjs run --config vitest.commercial-integration.config.ts
```

Resultado real: **1 archivo, 21/21 PASS**, duración total 6,46 s. El preflight de la suite aprobó sesión `+00:00`, offset UTC cero, driver `Z`, tablas/columna, constraints/índices, cinco permisos comerciales y cuerpos/firmas canónicas Sales **14/9**. Los casos cubren permisos/tenant, contratos públicos, resolver, quote/commit, revalidación, carreras de stock y claves, rollback, replay, legacy autenticado, costos inmutables, devoluciones/anulación, UTC y cinco consultas EXPLAIN. Los planes se ejecutan y se exige resultado no vacío: no equivale a un benchmark con volumen productivo. El reporter guardado solo conserva el resumen de Vitest, no los planes detallados ni el UUID de consola.

Cleanup de fixtures UUID pasó dentro de `afterAll`. Postflight independiente sobre la misma DB: `fixtureTenants=0`, `fixtureUsers=0` para prefijos commercialtest y `foreign_key_checks=1`. No se modificaron guards, suite, código backend ni SQL para hacer pasar el gate. No se acredita por inferencia el gate histórico UTC ni smokes externos/productivos.

Artefactos locales fuera del repo, bajo `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f2-commercial-admin/`: `f1-real-gate.log` y `f1-real-gate-postflight.json`.

## Implementación administrativa

- Rutas privadas `/admin/bundles` y `/admin/product-promotions`, menú Combos y promociones, labels de permisos sin conceder nuevos grants. `bundles.view/manage`, `product_promotions.view/manage`, `commercial.costs.view`, `products.view` y `deposits.view` se consultan por capacidad efectiva.
- Módulo [commercial](../client/src/views/businesses-app/module/commercial/index.ts): tipos, API BUSINESS, hooks, helpers Decimal/Zod, listado paginado SQL, búsqueda con debounce, detalle y formularios completos de alta/PUT/archivo.
- Combos: componentes UNIT/STOCK activos sin duplicados, cantidades enteras, modos fijo/automáticos, nombre/slug/imagen opcional, costo desconocido distinto de cero, disponibilidad estimativa únicamente del depósito seleccionado. Sin stock paralelo ni productos ficticios.
- Promociones: reglas RETAIL/WHOLESALE independientes, importe o porcentaje, referencia del mismo tier, ahorro real, errores de solapamiento preservando formulario. No batch atómico inventado ni modificación de maestros.
- Ventanas con inicio incluido/fin excluido, opcionales independientes, IANA Tucumán y conversión única a UTC; último día incluido mediante aritmética civil, countdown solo con fin real. Formularios responsive con una columna mobile, scroll interno y footer accesible.
- Estimaciones locales claramente etiquetadas; preview servidor solo de una definición guardada seleccionada, depósito/tier y permiso de costo. Sin N+1 de previews. OWNER tiene acceso implícito; ADMIN no obtiene costos por defecto. Sin endpoint público como fallback de permiso privado.
- Formularios conservados ante errores; consentimiento bajo costo explícito y reinicio al editar. Un resultado de escritura incierto evita reenvío automático con una nueva operación. Abort/secuencias para lecturas y aislamiento por tenant/usuario/permisos; no persistencia global de costos.

Se consumen solo CRUD y preview F1 más lecturas privadas existentes de productos/depósitos. No se exportó ni conectó quote/commit comercial, ni se tocaron Sales/Orders/Returns/caja/impresión. El backend sigue imponiendo permisos y tenant.

## Validación frontend ejecutada

Desde `client`:

```powershell
npm run test:commercial-pricing
$testFiles = @(rg --files scripts -g '*.test.mjs')
node --test $testFiles
npm run build
npm run lint
npx eslint src/views/businesses-app/module/commercial scripts/commercial-pricing.test.mjs src/components/layout/AppSidebar.tsx src/views/businesses-app/module/business-users/helpers/permission-labels.helper.ts src/views/businesses-app/module/index.ts src/views/businesses-app/routes/AdminRoutes.tsx
```

- Suite nueva: **60/60 PASS**. Payloads estrictos, coma/punto, porcentajes, costo/stock desconocidos, ventanas/fechas inválidas, UTC/Tucumán/Tokyo, permisos de costo, paths y React SSR. Ejemplos 9660−6460=3200; margen 33,13%, recargo 49,54%; 14000→13000=7,14%; capacidad 100/40 con cantidad 2 =20.
- Regresiones frontend completas: **475/475 PASS** (60 nuevas +415 previas), incluyendo calculadora, mayorista, manual, returns, impresión, fechas y stock.
- Build TypeScript/Vite: PASS; conserva avisos de chunk grande e imports dinámicos ineficaces existentes.
- ESLint de archivos modificados: PASS. Lint global: **8 errores y 2 advertencias** en LiGeneral, badge/button, useForm, DepositModalForm y PaymentMethodModal; ajenos al diff. No se afirma lint global aprobado.
- QA en Chrome headless, componentes/páginas reales con Axios BUSINESS simulado: 320/390/768/1366 px, altas de combos, dinero/fechas/payload sin tenant/costo, footer/scroll sin overflow, foco/Tab/Escape, ADMIN sin costo/preview, SELLER acceso directo denegado, promo wholesale y error 409 preservado/reintento, paginación servidor, búsqueda fuera de orden, tema oscuro, cambio de tenant, roundtrip de edición UTC/Tucumán/Tokyo y consentimiento bajo costo. Sin excepciones JS. QA mock no es E2E autenticado con backend real.

Harness temporal retirado del repo y guardado con driver/capturas en el directorio de artefactos citado. Procesos propios detenidos. Capturas incluyen `bundle-form-320.png`, `bundle-form-390.png`, `bundle-form-768.png`, `bundle-form-1366.png`, `admin-no-cost.png`, `seller-denied.png`, `wholesale-promo.png`, `promo-overlap-preserved.png`, `dark-list.png`; resultado `qa.json`. Las capturas preceden al cambio de texto del banner tras aprobar el gate: la restricción de consumidores continúa, pero F1 ya no aparece bloqueado en el componente vigente.

## Estado operativo, pendientes y entrega

F1 **DEPLOYED / DB SYNCHRONIZED** Local/Test-QA/Producción según operador: DEV `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, QA `324c023833c2c3d87a4411977f25a4c868ada9ba`, MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol `72d86bb26960767d530769df3f33a555b0d11e00`, PR #200/#201 y Railway SUCCESS de los tres servicios a las 21:23 UTC/18:23 Argentina. Es evidencia aportada, no nueva auditoría remota. El gate local real documentado arriba sí fue ejecutado directamente.

Falta el resto funcional de F2: modalidad comercial en Nueva Venta, cotización reactiva/autoritativa, checkout/replay seguro con pagos/delivery, detalle histórico/agrupación/costos e impresión, y su matriz de QA. SELLER sin bundles.view no lista definiciones; no existe preview servidor para borrador sin guardar; Orders conserva precios pactados legacy. F3 catálogo externo no implementado ni modificado. Mantener campañas reales apagadas hasta validar consumidores compatibles.

Deuda no bloqueante: evaluar estandarización SQL Commercial considerando duplicación, planes/índices/locks/permisos y round-trips, sin migración ni conversión de queries a procedures en esta fase. Resolver Decimal/TypeScript y Sales vigentes se preservan.

Despliegue de este alcance: revisión del diff y QA administrativa en dev→qa por el operador; no promoverlo como F2 completa. No SQL nuevo requerido. Rollback frontend a versión previa conservando datos/metadata F1 y campañas deshabilitadas; no borrar historia.

Texto de commit propuesto, sin ejecutarlo:

```text
feat(commercial-ui): add provisional bundles and promotions administration

- Add permission-aware CRUD, pricing estimates and UTC windows.
- Cover administrative UI with isolated tests and responsive fixture QA.
- Record the successful 21-case F1 HTTP/MySQL gate and pending sales integration.
```

Referencias: [estado](project-state.md), [tareas](tasks.md), [contratos](contracts.md), [F1](f1-commercial-pricing-backend-validation.md), [contrato técnico](../server/docs/commercial-pricing.md).
