# F2 comercial — CRUD/UI provisional y gate F1 real

Fecha: 2026-12-06. Rama `dev`, HEAD inicial `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, checkout inicialmente limpio. No commit/push/merge, cambio de rama ni despliegue.

> Actualización vigente: cierre funcional F2 implementado; pruebas nuevas y smoke autorizado en la sección «Cierre funcional F2» al final. El registro siguiente conserva la entrega provisional anterior.

## Estado histórico de la entrega provisional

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


## Cierre funcional F2 — 2026-12-06

### Estado y referencias

**IMPLEMENTED / VALIDATED DB-FREE / QA NAVEGADOR MOCK PASS / SMOKE HTTP REAL PASS / READY FOR QA.** No se certifica producción ni se ejecutó promoción/despliegue. El alcance provisional anterior queda supersedido en funcionalidad, conservando sus pruebas e historia.

Partida verificada limpia en `dev/2325737cc646a92f96d8dada82286ada798b2eb7`. Contexto remoto aportado: QA `38fdbbc337406657aee680ea0f8bdf46258b23d9`, árbol común `d652c8799afa20cadd0e84dc3b5e24cfe49400b2`, PR #202 dev→qa. MASTER F1 `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol `72d86bb26960767d530769df3f33a555b0d11e00`; F2 provisional no promovida a master según operador. No se consultaron remotos ni se actualizaron ramas. El gate F1 **21/21 PASS** previo se conserva y no se repitió por rutina.

### Comportamiento implementado

- Nueva Venta conserva el endpoint `/sales` para legacy y agrega modalidad explícita **Usar combos y promociones**, dentro de la misma página. Cambiar con carrito exige confirmación de reinicio; cliente, caja, pagos y entrega se conservan para revisión. No existe fallback automático al legacy. Orders sigue pactado/legacy.
- Productos por barcode/búsqueda existentes; selector privado de combos paginado, con búsqueda y `bundles.view`, sin previews de costo por fila. SELLER con sales.create puede vender productos AUTO/promocionados, pero necesita un grant personalizado view para listar combos. No se conceden permisos ni se usa catálogo público como fallback.
- Identidad de productos y combos separada; producto y combo pueden compartir ID numérico. PRODUCT admite AUTO/MANUAL explícito y restablecer; un manual igual al maestro sigue siendo manual. Cambios de tier restablecen overrides y se notifican. BUNDLE admite solo AUTO, cantidad entera y composición cotizada del snapshot, sin cobrar componentes otra vez.
- Mayorista reutiliza `getWholesalePricing` con demanda física expandida desde componentes/maestros del depósito; QUANTITY suma unidades reales, AMOUNT usa maestro wholesale antes de promociones/manual/envío. Si faltan datos de componentes se bloquea la estimación/contexto; quote/commit sigue siendo autoridad. Cliente persistente conserva su condición. Datos o errores WHOLESALE se pueden actualizar con el flujo de contexto existente.
- `/sales/commercial-quote`: debounce, AbortController/secuencia, identidad por contexto/sesión y descarte de tardíos. Invalida de inmediato al editar; foco y fronteras conocidas del snapshot revalidan. Sin quote vigente/canCommit no hay cobro. Una futura promoción aún no informada por quote se detecta al volver al foco o en la revalidación obligatoria previa al cobro; no se inventa una frontera pública ni un TTL.
- El operador acepta la cotización explícitamente. Antes de confirmar se recotiza; cambios de firma/precios/composición/stock requieren revisión nueva. Total comercial siempre desde quote e incluye envío una sola vez. Se reutilizan validadores y builders de caja, pagos, metadata de entrega/proveedor y observación; pagos múltiples o único implícito deben sumar el total exacto.
- Decisión de descuentos: **global deshabilitado solamente en modo comercial**, para evitar distribuirlo sobre promociones o crear ciclos de recotización. BASE/MANUAL admiten descuento de línea monetario calculado desde su porcentaje; PROMOTION/BUNDLE quedan protegidos. Conflicto de descuento anterior conserva carrito y permite retirar descuento o elegir manual; no se elimina silenciosamente. Legacy conserva descuento global/línea.
- Commit congela JSON completo, orden y UUID en `CommercialAttempt` antes del request. Mutex y latch de venta completada evitan segundo cobro. Red/5xx conserva body/key y bloquea mutaciones/reset/navegación; retry directo sin quote previo aunque cambie oferta o stock. 409 REQUOTE invalida y exige revisión; BELOW_COST exige consentimiento nuevo explícito; RETRY permite repetir el intento controladamente; conflicto de clave no cambia UUID ni se declara éxito. Historial se puede revisar en otra pestaña sin abandonar el intento.
- Recuperación **en memoria de la pestaña**, sin persistir PII/costos. BrowserRouter/history y beforeunload se protegen mientras se procesa o hay resultado incierto. Cerrar forzosamente la pestaña o terminar/cambiar sesión pierde la recuperación automática: se advierte y debe resolverse en historial antes de iniciar otra operación; no se promete recuperación tras cierre ni entre dispositivos.
- Detalle obtiene metadata y costo por endpoints separados; costos solo con sales.view + commercial.costs.view. Sesión/tenant/permisos limpian el alcance y lecturas tardías se descartan. Grupos por groupKey se verifican contra físicos/centavos/composición, con fallback físico y aviso si son inconsistentes. Nombre de combo desde snapshot, componentes desde detalles de la operación, sin consultar maestros actuales. NULL de costo es desconocido; utilidad original excluye envío y no representa neto posdevolución.
- A4 agrupa combo una vez y conserva composición física, importes, fecha, subtotal y total; no imprime costos. Metadata no disponible → físicos correctos. Ticket de éxito conserva template físico backend, sin nueva consulta de costos ni privilegios; detalle solo se ofrece con sales.view. Popup helper permanece intacto.
- Returns sigue por idSaleDetail/cantidad/neto/cap real y agrega indicación del combo de origen cuando está disponible; no existe entidad de devolución de combo ni recálculo por maestro. Anulación, caja y Orders backend no cambian.
- Administración: enabled se puede cambiar explícitamente con confirmación, default false; published independiente conserva true existente o permite despublicar, pero bloquea false→true por guarda UX hasta F3. Habilitar no publica. Se retiraron textos provisionales y se explica el alcance operativo. Oferta inválida no muestra una ganancia promocional ficticia.

### Validaciones finales ejecutadas

Desde `client`, todas las suites `scripts/*.test.mjs`: **515/515 PASS**, de las cuales **100** corresponden a `commercial-pricing.test.mjs` (60 anteriores +40 de cierre). Cubren intenciones/payloads, identidad, demanda física, copia congelada/retry, errores seguros, centavos/grupos, composición inconsistente, costo desconocido/cero y permisos/render escapado, además de pricing/wholesale/manual/returns/print/fechas/stock vigentes. Sin DB/red en estas suites.

```powershell
npm run test:commercial-pricing
$testFiles = @(rg --files scripts -g '*.test.mjs')
node --test $testFiles
npm run build
npm run lint
```

Build TypeScript/Vite PASS. Avisos previos de chunk grande e imports dinámicos ineficaces permanecen. ESLint de archivos del diff PASS; global conserva **8 errores/2 advertencias ajenos**, mismos archivos documentados antes. `git diff --check`, revisión de estado/stat y enlaces/rutas aplicables forman parte del cierre. No se marca lint global aprobado.

QA Chrome headless con páginas/componentes reales y Axios BUSINESS simulado: **18 escenarios PASS**, sin excepciones JS. 320/390/768/1366 px sin overflow; checkout mixto A×2+B por49, dos combos y suelto20 =118, mismo ID de producto/bundle; timeout poscommit/replay idéntico con precio/stock cambiados; SELLER sin selector ni costos; promo mayorista 14000→13000, manual coma y reset AUTO; quote tardío descartado; recotización previa con revisión; insuficiencia; consentimiento bajo costo; pagos10+10, checkout con latencia; entrega5,50 incluida una vez; activación interna enabled=true/published=false con confirmación; barcode/F9 legacy; cambio tenant; conflicto de key bloquea nuevo intento/navegación. Medio de impresión emulado: dos filas comerciales por118 y sin costo; no prueba física A4/térmico ni PDF paginado ni Safari/Firefox. Capturas inspeccionadas de mobile, histórico, impresión y confirmación. F8 global de consulta de precios no se reimplementa ni se valida aquí fuera del layout completo.

Artefactos fuera del repo bajo `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f2-commercial-close/`: `qa.json`, `qa.mjs`, harness HTML/JSX, `mixed-pos-{320,390,768,1366}.png`, `commercial-history.png`, `commercial-print.png`, `administrative-activation-confirmation.png`, `seller-promotion.png`, `insufficient-dark.png`, `idempotency-conflict-guard.png`. Harness temporal retirado del repo; procesos propios detenidos. QA mock no se presenta como E2E contra API real.

### Smoke HTTP real autorizado de F2

El operador autorizó expresamente un nuevo smoke solo en **127.0.0.1:3306 / punto_venta_integration_test / NODE_ENV=test**, sin DDL/reset. No se reutilizó por inferencia la autorización del gate F1 ni se usó DB de desarrollo. Perfil local solo en memoria, sin modificación de archivos de entorno ni publicación de secretos.

Se preparó suite/config fuera del repo (`f2-smoke.test.ts`, `vitest.f2-smoke.config.ts` en el directorio de artefactos). Importa helpers reales del cliente de intención, intento congelado y agrupación/costo histórico; usa la aplicación Express real con Supertest, auth BUSINESS/cookies y MySQL real. Hereda el preflight F1 de sesión UTC/driverZ, SQL y plan activo; fixtures UUID y cleanup acotado con FKs activas.

Comando desde server, con destino test inyectado al proceso:

```text
node node_modules/vitest/vitest.mjs run --config <directorio-de-artefactos>/vitest.f2-smoke.config.ts
```

**3/3 PASS**, 1 archivo, 4,47 s:

1. Combo habilitado/privado, carrito mixto118 construido con helpers client, commit, agrupación2 grupos/costo70/ganancia48; replay original tras archivar definición y cambiar stock, una sola Sale por key.
2. Ticket físico HTTP, devolución de componente por neto realmente asignado/restock y veto a anular tras devolución.
3. ADMIN con lectura histórica y costo403 por defecto.

Postflight independiente: MySQL **8.0.33**, DB exacta, `fixtureTenants=0`, `fixtureUsers=0`, `foreign_key_checks=1`. Logs `f2-http-smoke.log`, `f2-smoke-postflight.json`. Sin cambios en runtime server/SQL, sin DDL/reset, sin campañas/ventas de demostración en producción. Esta prueba HTTP no es navegador autenticado contra API: se acredita aparte de QA mock y del gate21 previo. La suite usa config de artefactos TS y Vite informa un aviso de carga ESM futura; no afectó ejecución ni se cambió herramienta global.

### Promoción, límites y handoff

Listo para revisión final de QA en `dev→qa`; no master/producción automático. Antes de promover: probar desde navegador conectado al entorno aislado la venta comercial, impresión, stock, devolución y replay con sesión real; esa combinación UI+API **no se ejecutó** en esta entrega. Verificar también permisos operativos elegidos y revisión de diff. Mantener campañas web despublicadas; uso interno solo tras aprobación operativa de QA.

Rollback: desplegar frontend previo y mantener campañas deshabilitadas/no publicadas durante coordinación; conservar tablas, ventas y snapshots F1. No SQL nuevo, borrado de historia ni restauración de importes. No hubo commit/push/deploy.

Handoff F3: conservar price/priceSale/priceWholesale maestros con promotions.retail/wholesale, asOf/nextPriceChangeAt/endsAt/showCountdown, bundles/slug, disponibilidad por depósitos completos y no-store/revalidación WhatsApp. No modificar catálogo externo, publicar campañas, crear Orders públicos/pagos/reservas ni implementar F3 aquí. Restricciones conocidas: SELLER sin bundles.view, preview servidor solo persistido, Orders legacy, global comercial no disponible y recuperación incierta limitada a la pestaña. Deuda SQL Commercial no bloqueante permanece sin conversión/migración.

Commit sugerido (solo texto):

```text
feat(commercial-ui): complete commercial POS, history and administrative activation

Integrate server quotes and idempotent commercial checkout in Nueva Venta.
Render immutable commercial groups, protected historical costs and print/returns context.
Allow explicit internal activation while retaining web publication until F3.
Validate isolated tests, responsive fixture QA and authorized HTTP/MySQL smoke.
```
