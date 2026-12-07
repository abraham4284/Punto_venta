# F2 comercial — CRUD/UI provisional y gate F1 real

Fecha: 2026-12-06. Rama `dev`, HEAD inicial `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, checkout inicialmente limpio. No commit/push/merge, cambio de rama ni despliegue.

> Actualización vigente: F2.2 POS unificado y QA real; ver sección F2.2 al final. F2.1 conserva su evidencia histórica. El cierre funcional F2 está implementado; pruebas nuevas y smoke autorizado en la sección «Cierre funcional F2» al final. El registro siguiente conserva la entrega provisional anterior.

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


## F2.1 — UX comercial operativa y publicación independiente — 2026-12-06

**IMPLEMENTED / VALIDATED DB-FREE / QA NAVEGADOR MOCK PASS / READY FOR QA condicionado al gate operativo UI+API antes de master. NOT READY FOR PRODUCTION.** Sin nueva ejecución DB, HTTP real, SQL o despliegue. Gate F1 21/21 y smoke F2 3/3 conservan sus fechas y alcance anteriores; no se vuelven a atribuir a esta fase.

Partida local verificada limpia en `dev/acee6cfb86710cb046f18408b7f8b20754f411df`. Contexto remoto aportado: QA `c96fcd30200e0327fac4c9aaa216a6360109fdd9`, árbol común `458a86a9739a19bf03fa6d7ff36ea202c07b4c80`, PR #203. MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a` conserva F1; operador informa F2 no promovida a producción. No nueva auditoría remota ni Git de escritura.

### Causa y cambios

El banner permanente y el checkbox de publicación limitado a true→false eran una guarda UX de F2, no una restricción de DB ni fallo del endpoint. La autorización de F2.1 supersede esa guarda. Se retiró el banner sin reemplazarlo por avisos de fases. `enabled` y `published` editables en ambos sentidos con manage/estado editable, defaults false e independientes; alta o edición con cambio de cualquiera requiere confirmación puntual. Crear con solo published=true también confirma. Cancelar no escribe ni pierde el borrador. Publicar no habilita la venta y no promete que VITRUNO lo renderice: catálogo conectado compatible, enabled, vigencia y elegibilidad siguen siendo necesarios. Estados distinguen borrador/programado/vigente/vencido y configuración web, sin confundirla con visibilidad efectiva. Recomendación operativa: mantener campañas web apagadas hasta validar F3, sin bloquear la UI por ello ni modificar registros reales automáticamente.

Miniaturas compartidas `CommercialThumbnail` de 48–64px, object-contain/lazy, dimensiones reservadas, fallback accesible por URL nula/rota y reinicio al cambiar URL. Selector/formulario muestra nombre completo, código, modalidad, ambos precios, imagen; componentes seleccionados conservan miniatura, entrada y +/- accesibles, quitar y error de lookup. Alta/edición hidrata referencias fuera de primera página con las lecturas existentes. Stock solo se muestra cuando coincide idDeposit y es conocido; desconocido no se convierte a cero. Imagen propia de combo opcional con preview HTTP(S). No generación de fotos/upload ni fallback público.

Listado/detalle administrativo reutiliza una consulta privada batch de price-labels para nombres/imagen/código: primeros tres componentes por tarjeta y componentes del detalle seleccionado; máximo 90 IDs por lectura de página/detalle, cache acotada a 200. Promociones usa imagen/nombre del producto y ficha con condición, referencia/ahorro del tier y vigencia. Sin previews por fila ni costo nuevo sin permiso. Los históricos no se reescriben ni se consultan maestros para reconstruirlos.

Nueva Venta mantiene opt-in con radios Venta habitual / Combos y promociones y confirmación de reinicio de carrito. Agregar combo contiguo a Buscar productos abre un diálogo paginado al abrir, sin lista permanente. Solo con bundles.view, sin pedir costo; vendedor sin permiso recibe ayuda breve para consultar al administrador. No se finge filtrado SQL por vigencia: se filtra solo la página recibida y se conserva navegación/mensaje de página sin disponibles. Precio fijo rotulado orientativo; automático/disponibilidad se verifican al agregar. Búsqueda/paginación acotadas, refresco al abrir/foco/fronteras conocidas, prevención de doble selección y retorno de foco explícito a Agregar combo.

Carrito único con filas desktop y cards mobile, miniaturas, cantidad +/−/input, precio unitario y total solo desde quote, quitar y composición expandible sin otro ingreso. Intenciones y orden de serialización se conservan; mismo ID numérico PRODUCT/BUNDLE no colisiona. Precio habitual / Oferta / Precio personalizado reemplazan jerga; edición de precio/descuento secundaria y reset Usar precio vigente. Promoción/combo no acumulan descuentos, global solo legacy; conflictos conservan las opciones explícitas previas. Insuficiencia identifica producto conocido, solicitado/disponible y acciones de cantidad/quitar/depósito, sin ajuste automático.

Resumen concentra importes, envío incluido una vez, estado de verificación y acción Revisar y confirmar. Diálogo breve muestra líneas/totales/pagos y requiere clic explícito Confirmar y registrar venta; ninguna aceptación por effect/timer/request. Aceptación verifica la firma/contexto revisados y se registra sin depender de un render posterior; commit mantiene revalidación inmediata. Cambio detectado con misma intención muestra antes/después/diferencia incluso si total no cambia por stock/origen, requiere nueva confirmación. Agregar líneas/cambiar cantidad no se presenta falsamente como una variación inesperada de precios. Mientras carga/falla, importes no cobrables son guiones o total anterior rotulado no vigente, nunca cero cobrado; pagos se conservan. Bajo costo permanece explícito en revisión y no expone importes de costo.

Se conserva CommercialAttempt, mutex/latch, firma validada, frozen body/key, replay sin quote previo para inciertos, guards de navegación/reset y ausencia de fallback legacy. Recuperación abre **/admin/sales/history**, ruta corroborada en SalesRoutes; solo con sales.view. Sin ese permiso se indica consultar al encargado. No abre otra Nueva Venta. F9 comercial abre revisión y no cobra por saltearla; diálogos bloquean atajos de venta con aviso contextual. F9/barcode legacy y caja/pagos/entrega permanecen.

### Pruebas ejecutadas

Desde client:

```powershell
npm run test:commercial-pricing
$testFiles = @(rg --files scripts -g '*.test.mjs')
node --test $testFiles
npm run build
npm run lint
```

**112/112 pruebas comerciales PASS**, **527/527 en todas las suites frontend PASS**. Se conservan las 100 comerciales previas y se suman 12: matriz de handlers/payload/confirmación de flags independientes, read-only, web configurada sin prometer visibilidad, miniatura/fallback, cambios de importe o solo firma, ruta y términos de operación. Se reemplazó la expectativa antigua de publicación bloqueada. Regresiones incluyen precios/calculadora, mayorista/manual, devoluciones, impresión, fechas y stock.

Build TypeScript/Vite PASS, con avisos conocidos de chunk grande e imports dinámicos ineficaces. Lint del diff/nuevos componentes PASS; lint global mantiene **8 errores y 2 advertencias** ajenos (LiGeneral, badge/button, useForm, DepositModalForm y PaymentMethodModal). No se presenta como lint global aprobado. Enlaces/rutas y `git diff --check` revisados al cierre.

QA Chrome headless con páginas/componentes reales + Axios BUSINESS simulado: **19 escenarios PASS**, sin excepciones JS. 320/390/768/1366 px, tema claro/oscuro, sin overflow, diálogos, Escape/foco, imágenes cargadas/rotas/nulas/cambio de URL, productos de nombres similares fuera de primera página, ADMIN sin costo, read-only, SELLER sin selector ni códigos/permisos en pantalla. Carrito dos combos49+suelto20=118 con ID coincidente; consentimiento/cancelación y recotización antes de cobrar; quote pendiente no cobrable; selector acotado con página sin vigentes y siguiente página; publicación sola enabled=false y alta con ambos true explícitos; promoción wholesale 14000→13000/7,14%; manual coma/reset; bajo costo tras rechazo; pagos10+10; envío5,50 una vez; stock insuficiente por nombre; barcode/F9 legacy; timeout poscommit conserva body/key sin recotizar y ruta de recuperación correcta; cajero sin sales.view no recibe enlace.

Capturas/driver/resultados bajo `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f21-commercial-ux/`: `qa.json`, `qa.mjs`, harness HTML/JSX, `cashier-cart-{320,390,768,1366}.png`, `cashier-review-{320,390,768,1366}.png`, `changed-price-review.png`, `pending-total-not-payable.png`, `admin-components-images.png`, `independent-web-confirmation.png`, `promotion-visual-tier.png`, `seller-offer.png`. Capturas revisadas. Imágenes de QA: PNG existente del repo servido como fixture de imagen, más URL rota y null; no se consultaron fotos productivas ni se generaron fotos. La implementación usa imageUrl de las lecturas privadas reales. Harness propio retirado; procesos propios detenidos.

### Límites y gate operativo pendiente

No DB/API reales ni campañas de demostración en F2.1; autorización del smoke F2 anterior no se reutiliza. Navegador autenticado conectado a API/DB aislada: **NOT RUN**, pendiente autorización específica de nueva ejecución y configuración verificada, o revisión manual del operador. Antes de master comprobar venta habitual y comercial, caja/pagos/stock, comprobante, devolución, retry seguro y permisos desde navegador real. QA mock no reemplaza ese gate ni prueba física de impresión. F1 gate y F2 smoke/QA anteriores conservan evidencia histórica, no certifican esta combinación final UI+API.

Persisten limitaciones de contrato: vendedor sin bundles.view no lista combos; páginas administrativas se filtran localmente por vigencia sin barrido ilimitado; preview servidor solo persistido; stock orientativo no reserva; cambio de firma manda revisión; recuperación incierta solo en memoria de pestaña; global comercial deshabilitado; Orders legacy; fotos ausentes/cargadas fallidas tienen fallback. Ningún contrato/endpoints, backend runtime, SQL, política mayorista, impresión/histórico/Returns ni catálogo externo se modificó en esta fase. Deuda SQL Commercial no bloqueante permanece pendiente sin conversión ni migración.

Promoción por operador dev→qa y gate operativo antes de master, sin commit/push/deploy de Codex. Recomendar mantener publicación real apagada hasta F3 compatible, aunque el control ya esté disponible. Rollback a frontend anterior conservando datos/snapshots F1 y coordinando flags reales; no borrar historia. F3 separado en catalogo-web; no implementado ni placeholder creado.

Commit sugerido (texto):

```text
feat(commercial-ui): refine cashier UX and independent catalog publication

Separate sale availability and web publication with explicit confirmation.
Add authorized thumbnails, compact cart and paginated combo dialog.
Review live server prices before checkout and fix permission-aware recovery history.
Validate frontend regressions and responsive fixture QA; document pending real UI/API gate.
```

## F2.2 — POS unificado y QA real (2026-12-06)

Base inspeccionada: dev/6cd78775e443e1d93fc6df82443287c013535189, checkout inicialmente limpio. Alcance full-stack de esta solicitud, sin SQL, Git de escritura, deploy ni cambios en catalogo-web/client/text.txt. El prompt histórico F2.1 no limita el alcance autorizado F2.2. Autorización nueva del operador: gate actualizado y navegador autenticado exclusivamente loopback, DB punto_venta_integration_test, NODE_ENV=test, fixtures UUID y cleanup acotado, sin DDL/reset/producción.

### Implementación y contraste económico

Una sola Nueva Venta v2, sin radios ni fallback legacy; precarga privada por depósito con ambos tiers/ofertas, combos completos y búsqueda/paginación SQL antes de agregar. Cálculo local Decimal.js precisión60/HALF_UP, revisión final de cambios de economía/origen/revisión/composición/tier/stock. Quote explícito al registrar, aceptación de cambios y congelamiento del intento; reintento incierto conserva cuerpo/UUID sin recotizar. Contexto refresca por foco/frontera/botón, nunca por cada cantidad/descuento. Cache acotado y selected IDs en batch; selección de modal conserva productos entre páginas.

Línea porcentual también sobre precio promocional; global sobre neto después de línea solo BASE/MANUAL. Producto17000/línea10%/global10%=13770; oferta10000→9000/línea5%=8550 sin global; dos combos49+suelto20=118. Ahorro promocional no se resta otra vez. Combo sin descuentos extra y con cliente activo; demanda propuesta permite primera compra AUTO_WHOLESALE. Nuevos combos anónimos se rechazan en quote/commit v1/v2; replay histórico precede la regla. Contrato/fingerprint v1 y Orders/legacy conservados. V2 rechaza intenciones duplicadas kind/id.

V2 valida suma de gross redondeado por físico, no modifica procedure: dos pesables0.03×0.50 persisten0.02+0.02=0.04 y cabecera0.04 en MySQL. Detalle/A4 usa subtotal almacenado para no reinterpretar v1 ni v2. Vaciar/última eliminación reinicia totales, porcentajes, drafts, consentimientos, importes de pago y envío; conserva cliente/depósito/caja/catálogo. El intento incierto bloquea esta acción. Sin precio0 ficticio ni stock paralelo.

### Verificaciones ejecutadas

| Verificación | Resultado / alcance |
| --- | --- |
| Frontend `node --test scripts/*.test.mjs` | 537/537 PASS, incluye10 casos nuevos puros de proyección/identidad/0/1/10/50/100 líneas. |
| Backend `npx vitest run --config vitest.commercial.config.ts` | 536/536 PASS,18 archivos, DB-free tras inspección de setup/mocks. Contratos económicos, v1/replay, v2, porcentajes inválidos, promoción interna, manual y pesables. |
| Frontend `npm run build` | PASS; advertencias existentes de chunks grandes/imports dinámicos. |
| Backend `npm run build` | PASS, tsc y tsc-alias. |
| ESLint acotado | PASS sobre todos los archivos src frontend modificados/nuevos; no se certifica lint global ajeno. |
| Gate HTTP/MySQL + navegador | 27/27 PASS,21 históricos actualizados con cliente para combos +5 casos v2 HTTP +1 caso navegador real. |
| Documentación | Enlaces/rutas locales, diff --check, status y stat revisados al cierre. |

Preflight real: MySQL8.0.33,127.0.0.1:3306,punto_venta_integration_test,NODE_ENV=test,sesiónUTC+00:00/driverZ, tablas/costo/constraints/índices/permisos F1 y cuerpos/firmas Sales14/9; plan activo preexistente. Sin crear catálogos globales. El perfil local se usó solo en memoria; .env/.env.test no se editaron y no se imprimieron credenciales. Las suites generales npm test del backend no se ejecutaron.

La suite conserva cleanup con tenant/usuario de prefijo UUID, joins y orden de dependencias, FK activas; assertions finales cero tenants/usuarios de esa ejecución y foreign_key_checks=1. Sin resetIntegrationTestData, DDL, migración, TRUNCATE, FK disable ni conexión remota. La primera ejecución encontró una fixture de restauración con mínimo0 incompatible; se corrigió aNULL, cleanup comprobado. Se corrigieron también expectativas del driver sobre texto/capitalización; no fueron fallos económicos ocultados. El último gate vuelve a ejecutar todo.

### Navegador real y rendimiento

Chrome headless con CreateSalePage/componentes/hooks/Axios reales, login/cookies BUSINESS de fixtures y API Express efímera loopback respaldada por la DB autorizada. Vite solo hace proxy del API; **no hay adaptador mock de Axios ni respuesta económica inventada**. El driver interrumpe una respuesta de commit ya emitida para simular pérdida de red; verifica retry exacto con misma key/body, sin quote adicional, y la suite contrasta una sola venta por21 en DB.

Escenarios: alta local progresiva1/10/50/100;20 ediciones con latencia2s; viewport inicial1366×768 y capturas de390/768/1366/1920px; sin overflow horizontal; vaciar/última eliminación; consumidor con combo deshabilitado; combo precargado + cantidad + suelto118; global excluye combo; cambio maestro20→21 después de precarga fuerza revisión sin cobrar; respuesta perdida y replay. SELLER sales.create puede leer productos y no combos sin bundles.view, probado HTTP; no grants nuevos. Backend además prueba promociones internas/persistencia/pagos/ticket, primera compra mayorista y tenant/deposito ajeno; gate F1 cubre concurrencia/stock, histórico, anulación, devolución, Orders y caja.

Comparación medida en este host, misma API/producto: el hook useCommercialQuote de F2.1 sin cambios se monta como baseline separado;20 ediciones espaciadas350ms iniciaron20 HTTP quote (los anteriores se cancelan), con2s de latencia y estabilización final alrededor2.3s. **No es benchmark histórico de toda la página ni prueba de20 transacciones SQL completadas.** En F2.2 las mismas20 ediciones de descuento iniciaron0 HTTP al API. Añadir los productos ya cargados1/10/50/100 y seleccionar/agregar/editar/quitar el combo cargado tampoco llama al API; búsqueda/precarga/registro son operaciones separadas. Conteo excluye recursos estáticos/Vite/imágenes.

Muestra de la última ejecución guardada (ms, medición del driver):

| Operación | HTTP API durante edición/alta | Latencia observada |
| --- | --- | --- |
| Alta con 1 líneas resultantes | 0 | 59.4 ms |
| Alta con 10 líneas resultantes | 0 | 78.9 ms |
| Alta con 50 líneas resultantes | 0 | 120.1 ms |
| Alta con 100 líneas resultantes | 0 | 305.8 ms |
| 100 altas progresivas | 0 por alta | p50 126.6 / p95 219.3 ms |
| 20 ediciones F2.2, red con 2000ms | 0 | p50 83.8 / p95 183.1 ms |
| Baseline hook F2.1, 20 ediciones | 20 iniciadas | estabilización tras última edición 2315.7 ms |

Lectura POS products: `pos;dur=2.91;desc="8 queries"`. Lectura POS bundles: `pos;dur=3.82;desc="12 queries"`.

Los JSON guardan muestras exactas, p50/p95 de automatización y Server-Timing. Tiempos incluyen CDP/input/React/frames, no representan solo CPU Decimal ni SLA de hosting. La precarga de100 productos usa8 consultas de datos batch y un combo con componentes12, sin N+1 por producto; el quote v2 del escenario registrado usa8 lecturas de datos. Los contadores excluyen SET/conexión/begin/commit; no se deducen tiempos de lock ni costo SQL total a partir de ellos.

Siete EXPLAIN reales, incluidos listados POS nuevos. En la fixture pequeña el optimizador puede elegir ALL/filesort sobre products (40 filas) y eq_ref en categoría, con índices tenant candidatos; no equivale a auditoría de cardinalidad productiva ni justifica índices/DDL adicionales. No se atribuye la latencia a Hostinger/Railway por suposición. Revalidar desempeño con volumen real en QA antes de escalar.

Evidencia local fuera de Git: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f22-pos/`: browser-results.json, gate-results.json, gate-final.log, client-tests.log y pos-{390,768,1366,1920}.png. Incluye baseline y muestras, SQL/planes sin secretos, preflight y métricas. Capturas390/1366 revisadas. Procesos propios de Vite/Chrome/API cerrados por finally.

Drivers persistentes: [suite guardada](../server/src/tests/integration/commercial/commercial.integration.test.ts), [driver Chrome](../server/scripts/f22-browser-qa.mjs), [entrada QA real/baseline](../client/scripts/f22-pos-qa.jsx), [tests de proyección](../client/scripts/pos-pricing.test.mjs). La entrada de QA vive en scripts y no está en el router/build de la app. Para repetir, preparar conexión de test por mecanismo existente, autorización vigente, F22_BROWSER_QA=true y F22_QA_ROOT absoluto; ejecutar vitest.commercial-integration.config.ts. La prueba de navegador solo se habilita con esa variable, exige Chrome instalado y puertos4206/9258 libres; no hay endpoint de fixtures en runtime productivo.

### Límites, rollout y estado

Implementación y validación aislada completadas: READY FOR QA. No se declara READY FOR PRODUCTION ni promoción realizada. Backend/frontend deben desplegarse coordinados por soporte v2/DTO; F2.2 no tiene SQL para ejecutar. Conservar flujo dev→qa→master bajo operador y campañas web reales apagadas hasta consumidor F3 compatible. No se tocó ese consumidor ni se activó ninguna campaña operativa. Rollback coordinado conserva físicos/snapshots y nunca reescribe históricos.

**Pendiente específico:** el caso original Combo Perfumería / Laly no tiene status/code real ni acceso autorizado a esos datos; WHOLESALE_REQUIRED no se presenta como causa confirmada. Preview AUTO_WHOLESALE propone WHOLESALE, promociones usan su tier y errores conocidos son específicos; fixtures equivalentes pasan. Falta reproducir/contrastar el caso original con evidencia operativa. La impresión física y pruebas de hosting/producción tampoco se certifican con este gate aislado.

## Corrección — Imagen del combo en comprobante (2026-12-06)

Reporte: al imprimir desde el detalle de venta, la fila agrupada del combo no mostraba su foto. Causa confirmada por inspección: SalePrintDocument pasaba src=null explícitamente para BUNDLE; groupCommercialHistory tampoco conservaba bundle.imageUrl en HistoryGroup, aunque ya existe en el snapshot recibido.

Se agregó imageUrl a la proyección agrupada: para combos se usa la imagen histórica del snapshot, para productos la del detalle. SalePrintDocument usa esa URL y la misma clave para restablecer el estado de error si cambia la imagen. Se preserva PrintImage con carga eager, dimensiones y fallback existente; no se toma la foto de un componente como si fuera la del combo ni se consulta la definición actual. Históricos sin imagen/URL fallida siguen mostrando Sin imagen. Sin cambios de API/backend/DB, precios, totales o agrupación económica.

Validación ejecutada: node --test scripts/sale-print.test.mjs scripts/commercial-pricing.test.mjs, **133/133 PASS**. Incluye tres regresiones nuevas: URL histórica del combo y alt correctos, una sola fila y entradas inmutables; snapshot imageUrl=null y ausente mantienen fallback sin usar fotos de componentes. ESLint acotado al helper/componente PASS; npm run build frontend PASS con las advertencias existentes de chunks/imports dinámicos. Diff --check y rutas documentales comprobados. No se ejecutó DB, navegador ni impresión física para esta corrección; render estático y build no prueban disponibilidad de una URL remota real.

Se integró sobre el trabajo F2.2 ya existente, preservando los otros cambios. Sin commit/push/deploy. Commit sugerido: fix(sales): mostrar imagen histórica del combo en comprobantes.
