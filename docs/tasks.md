# Roadmap operativo

- [x] F2.7 — bloques A–E: presupuesto/costos de reposición, persistencia local v2 autorizada/migración v1, edición compartida de compras, impresión A4 con fotos y transferencia reconciliable.638 tests frontend (31 nuevos incluidos), build/lint acotado y9 grupos Chrome con API simulada aprobados. Sin backend/SQL/DB real. [Evidencia](f2-7-restock-purchase-planning-validation.md).
- [ ] F2.7 rollout — revisión del operador, smoke autenticado autorizado, backup de claves locales legítimas y despliegue coordinado; no validación productiva ni impresión física.
- [x] F2.6 POS Cajora — desplegado según operador al iniciar F2.7. No consulta remota nueva ni cierre inferido de catalogo-web/B4.

- [x] F2.6-A backend — POS paginado con stock directo (6→4 queries), ruta exacta barcode (3 con resultado), tokens AND públicos con relevancia y literales. 565 DB-free, gate comercial38 PASS y focal2 PASS, público39 PASS, builds/baseline aprobados. Procedure instalado por operador solo en test y cuerpo verificado. [Evidencia y límites](f2-6a-search-backend-validation.md).
- [x] F2.6-A SQL — DB Local/Test/Producción sincronizadas según brief del operador F2.6-B; no nueva inspección DB por Codex. QA PR211/API SUCCESS informados; no se infiere master desplegado.
- [ ] F2.6-A rollout backend/master — confirmar versión compatible antes de frontend B; hosting/volumen real y smoke remoto pendientes.
- [x] F2.6-B Cajora B1–B3 — modal explícito30/cache/selección, scanner exacto FIFO32 con frescura por entidad/estado actual/cancelación, carrito con scroll compartido y móvil apilado.607 pruebas DB-free, build/lint acotado y QA Chrome mock16+5 escenarios aprobados. [Evidencia](f2-6b-pos-frontend-validation.md).
- [ ] F2.6-B VITRUNO B4 — catalogo-web no está en este workspace; implementar alcance global/categoría explícita y URL/validaciones en su propio repo. [Traspaso](f2-6b-vitruno-handoff.md). Fase global parcial.
- [ ] F2.6-B rollout — smoke autenticado de frontend/backend compatible y mediciones hosting; sin nuevo gate HTTP/MySQL B ni despliegue de Codex.

- [x] F2.5 — selector de productos bajo demanda y footer notebook visible; referencia administrativa persistida y CUSTOM_PRICES dual, contrato público2 negociado. Migración011/baseline preparados; operador aplicó011 solo en test y preflight/gate verificó objetos. 588frontend/558backend DB-free, builds/lint acotado, gate39 PASS/1perfil histórico omitido y focal2 PASS aprobados. [Evidencia](f2-5-sales-dual-bundles-validation.md).
- [x] F2.5 rollout — F2.5 y catálogo VITRUNO v2 desplegados según brief del operador F2.6-A; sustituye el pendiente anterior. Sin inspección remota independiente de Codex.
- [ ] Optimización operativa posterior — conservar backlog de latencia/volumen real, sin reabrir F2.4: p95 remoto no certificado.

- [x] F2.4 — buscador local-first con resultados por consulta/contexto y confirmación directa versionada. 575 frontend/551 backend DB-free, builds/lint acotado y gate HTTP/MySQL+navegador38/38 aprobados en loopback/test autorizado. Un POST normal, sin quote/current previo; sin SQL adicional. [Evidencia](f2-4-commercial-performance-validation.md).
- [x] F2.4 promoción — ramas dev/qa/master sincronizadas y aceptación operativa informadas por operador en el brief F2.5: pequeñas3–5s, grandes5–10s o menos, sin p95 certificado. HEAD dev auditado coincide; no consulta remota independiente ni nueva prueba productiva. Backlog de optimización conservado; preview original Perfumería/Laly sin status/code específico.

- [x] F2.3 rendimiento y UX comercial — snapshots por lotes, notificaciones agrupadas, contexto/lectura de respuesta reutilizados, trazas seguras, combos con caché y carrito persistente, depósito previo en administración. Frontend542/backend541 DB-free, builds/lint acotado, gate real32/32 y repetición navegador31 PASS/1 perfil omitido aprobados. Sin SQL/deploy/Git de escritura. [Evidencia y comparación](f2-3-commercial-performance-validation.md).
- [ ] F2.3 promoción — revisión operativa QA y medición representativa Railway/Hostinger (objetivo orientativo habitual <3s/p95 <5s), decisión del operador y despliegue coordinado backend/frontend. Local no certifica producción; preview original Perfumería/Laly sigue sin status/code. Sin SQL que sincronizar.

- [x] Comprobante de combos — imagen del snapshot histórico conservada en la agrupación y utilizada en A4; fallback sin foto, sin sustituirla por la de componentes. 133 pruebas de impresión/comercial, lint acotado y build aprobados. [Evidencia](f2-commercial-pricing-frontend-validation.md#corrección--imagen-del-combo-en-comprobante-2026-12-06).

- [x] F2.2 Nueva Venta unificada — precarga privada ambos tiers, cálculo local Decimal.js, descuentos v2, combos con cliente y validación final/retry congelado. Frontend537/backend536 DB-free, builds/lint acotado y gate HTTP/MySQL+navegador27/27 aprobados en test autorizado; sin SQL/deploy/Git de escritura. [Evidencia y métricas](f2-commercial-pricing-frontend-validation.md#f22--pos-unificado-y-qa-real-2026-12-06).
- [ ] F2.2 operación — reproducir preview original Combo Perfumería/Laly con status/code; revisión QA/volumen real, promoción coordinada backend/frontend y aceptación operativa antes de master. Campañas públicas F3 separadas.

- [x] F2.1 UX comercial — flags independientes con confirmación, sin banner de fase; miniaturas/selección visual, carrito compacto y revisión previa al cobro; recuperación hacia /admin/sales/history según permiso. 527 pruebas frontend/112 comerciales, QA mock 19 escenarios, build y lint acotado aprobados. READY FOR QA condicionado a gate operativo navegador+API antes de master; sin nueva DB/SQL/rollout. [Evidencias](f2-commercial-pricing-frontend-validation.md).

- [x] F2 comercial — cierre funcional implementado y READY FOR QA: POS opt-in/quote/commit idempotente, histórico/costos/impresión, contexto de devolución y activación interna separada de publicación web. 515 pruebas frontend, QA mock 18 escenarios y smoke HTTP/MySQL autorizado 3/3 aprobados. Sin rollout; revisión final UI+API en QA pendiente antes de master. [Evidencias](f2-commercial-pricing-frontend-validation.md).
- [ ] Deuda no bloqueante: evaluar estandarización SQL del módulo Commercial (duplicación, planes/índices/locks/permisos/round-trips), preservando resolver Decimal y Sales. No convertir queries a procedures ni crear migración en F2.


- [x] F1 comercial backend — combos/promociones, resolver Decimal, quote/commit opt-in, costo histórico de nuevas ventas y contratos públicos aditivos implementados; pruebas aisladas/build/baseline y documentación. [Evidencia F1 comercial](f1-commercial-pricing-backend-validation.md).
- [x] F1 comercial — DEPLOYED / DB SYNCHRONIZED en Local/Test-QA/Producción según operador al iniciar F2 (010 + sales.sql). No implica gate real aprobado.
- [x] F1 comercial — gate HTTP/MySQL/EXPLAIN: 21/21 PASS, MySQL 8.0.33 en loopback/test autorizado; preflight y cleanup con cero residuos verificados. Smoke legacy autenticado incluido en el gate; no certifica otros gates/smokes históricos.


- [x] Normalización UTC integral — código, auditoría, regresiones DB-free, builds/lint y QA navegador multi-zona implementados. Sin cambios de históricos, SQL ejecutado ni despliegue. [Evidencia y matriz](utc-normalization-validation.md).
- [x] UTC y precio manual — DEPLOYED / DB SYNCHRONIZED Local, Test/QA y Producción según operador al 2026-12-06, con smoke manual satisfactorio reportado; no medición independiente de DB.
- [ ] UTC — gate HTTP/MySQL/EXPLAIN, sesión Express efectiva, contraste histórico y fronteras reales NO ACREDITADOS; pendientes separados de rollout confirmado.

- [x] Precio manual RETAIL/WHOLESALE por producto — override temporal, referencia del tipo aplicado y Restablecer; conservado en cantidad/descuentos/refresh, descartado al cambiar pricingType en ambos sentidos. Backend admite precio cobrado distinto de catálogo y conserva elegibilidad AMOUNT/QUANTITY. 340 tests backend DB-free, 156 frontend, builds/typecheck/lint acotado y QA responsive con API simulada aprobados. [Evidencias](sale-retail-price-override-validation.md).
- [ ] Precio manual — smoke de histórico/ticket/devolución con evidencia HTTP/DB independiente pendiente; despliegue y pruebas manuales confirmados por operador el 2026-12-06.

- [x] Etiquetas grandes con foto — DTO aditivo imageUrl, A4 2 × 5 de 95,5 × 54 mm, foto de 28 mm activa por defecto, precarga/decode y fallback con timeout. Tests DB-free, builds, lint acotado y QA PDF con fixtures aprobados. [Evidencias](product-price-labels-validation.md).
- [ ] Etiquetas con foto — desplegar backend/frontend y ejecutar smoke con imágenes reales e impresión física a escala 100%; sin SQL que aplicar.

- [x] Calculadora auxiliar de precios por recargo — Decimal.js, coma/punto y dos decimales en alta/edición y ajuste rápido de Productos; aplicación explícita y edición posterior. Flujo de precios costo → calculadora opcional → precios finales editables. ProductModalForm responsive por secciones, columnas desde md y footer sticky; QA a 390/768/1366/1920 px. Pruebas, build, lint acotado y QA con API simulada aprobados. Frontend solamente; lint global conserva deuda ajena. [Evidencias](product-price-calculator-validation.md).

- [x] Catálogo público unitType — extensión aditiva en listado/detalle, tipado canónico y pruebas DB-free aprobadas. Sin cambio de firma, schema ni migración. [Evidencias](storefront-unit-type-validation.md).
- [ ] Catálogo público unitType — reimportar storefront_catalog.sql y desplegar backend compatible en Local, Test/QA y Producción con autorización; ejecutar gate/smoke real. Cambio nuevo, no cubierto por la sincronización anterior.

- [x] Política mayorista AMOUNT/QUANTITY — implementación y rollout promovidos en dev/qa/master y producción desplegada; migración 009 y procedures sincronizados en Local, Test/QA y Producción según confirmación del operador. [Evidencias](wholesale-qualification-policy-validation.md).
- [ ] Política mayorista — ejecutar gate ampliado HTTP/MySQL y smoke autenticado; adaptar consumidor externo catalogo-web a wholesaleQualificationType, wholesaleMinimumQuantity y unitType por separado.

- [x] Reposición 2.0 — implementación y rollout desplegados; procedure crítico de siete parámetros sincronizado en Local, Test/QA y Producción según confirmación del operador. [Evidencias](restock-v2-validation.md).
- [ ] Reposición 2.0 — smoke HTTP/MySQL, fotos CDN real, impresión física A4 y Safari/Firefox pendientes.

Revisado: 2026-12-06. `[x]` indica cerrado el alcance expresado en cada tarea; implementación/rollout se separan de gates pendientes y no implican certificación de pruebas productivas. Estado tecnico y limites: [project-state](project-state.md).

- [x] Calendario comercial de Ventas, Compras y Dashboard — implementación y rollout desplegados; procedures sincronizados en Local, Test/QA y Producción según confirmación del operador. [Evidencias](sales-dashboard-business-date-validation.md).
- [ ] Calendario comercial — gate/paridad HTTP/MySQL, EXPLAIN y smoke temporal 00:30 / después de 21:00 pendientes.

- [x] F0 — Canonical documentation foundation. Validacion documental completada; evidencias en [f00-documentation-validation](f00-documentation-validation.md).
- [x] F0.1 — Hierarchical documentation by subsystem. Validacion documental completada; [evidencias](f00-1-documentation-hierarchy-validation.md).
- [x] F1 — Customers v2 DB/backend. Implementacion corroborada en schema/procedures/modulo/tests. Traspaso previo informa typecheck, build, baseline y 33 tests DB-free aprobados; no se repiten en F0. SQL sincronizado en Local, Test/QA y Producción según confirmación posterior del operador; no implica nueva prueba de integración.
- [x] F2 — Customers v2 frontend. Implementacion corroborada en tipos, validacion, formulario, busqueda y consumidores Sales. Traspaso previo informa build, lint acotado y 35 comprobaciones ad hoc aprobadas; no equivalen a suite persistente. Sin QA E2E real informado.
- [x] F3 — Orders Core DB/procedures/backend. Implementacion/DB-free y 11 pruebas HTTP/DB reales aprobadas en MySQL test local; [evidencias](f03-orders-core-validation.md). Operador confirma SQL sincronizado en local/test/produccion; produccion no sometida a pruebas por el agente.
- [x] F4 — Orders Admin frontend. Implementacion, build y lint acotado aprobados; 51 comprobaciones aisladas. QA navegador/API real pendiente por indisponibilidad de herramientas; [evidencias](f04-orders-admin-frontend-validation.md).
- [x] F4.1 — Pulido operativo de Orders. Modal Customer, selects UI, deposito default, autofill DELIVERY, imagenes actuales y hoja de preparacion. Build/lint aplicable y pruebas aisladas aprobados; QA navegador/impresion pendientes; operador confirma procedures aplicados en local/test/produccion. [Evidencias](f04-1-orders-ui-polish-validation.md).
- [x] F5 — Order -> Sale backend. Conversion atomica READY -> Sale + COMPLETED, link unico por tenant, deliveryFee y permisos. Typecheck/build/baseline y 115 tests DB-free aprobados. Operador confirma SQL aplicado en local/test/produccion; gate real F5 11/11 aprobado en DB test loopback, sin prueba productiva; [evidencias](f05-order-to-sale-backend-validation.md).
- [x] F6 — Order -> Sale frontend. Gate F5 real 11/11 aprobado antes de implementar. Checkout reducido, caja/pagos/metadata, key estable y venta vinculada. Build/lint acotado y 35 comprobaciones aisladas aprobados; QA navegador pendiente por entorno. [Evidencias](f06-order-to-sale-frontend-validation.md).
- [x] F7 — Delivery Providers & Cancellation Hardening. Tres modos de proveedor, costo externo informativo y anulación segura. F7 CLOSED: builds/baseline, 142 tests DB-free y comprobaciones frontend aprobados; gate real 15/15 aprobado en localhost / punto_venta_integration_test, cleanup correcto. SQL local/test/produccion aplicado segun operador; produccion no sometida a suite. [Evidencias](f07-delivery-providers-cancellation-validation.md).
- [x] F8 — Returns & Refunds Core DB/backend. Devoluciones inmutables, reingreso opcional, reembolsos contra pagos originales y compensacion de caja; 191 tests DB-free/regresion, typecheck/build y baseline aprobados. [Evidencias](f08-returns-refunds-core-validation.md).
- [x] Gate real F8 — 24/24 aprobado en localhost:3306 / punto_venta_integration_test, NODE_ENV=test, cleanup OK y FKs preservadas, segun confirmacion del operador al iniciar F9. SQL local/test/produccion sincronizado; sin suite productiva. F8 CLOSED.
- [x] F9 — Returns & Refunds Frontend. CLOSED: detalle Sale con summary/historial, registro y detalle Return, allocations/caja/idempotencia y permisos. Build/lint aplicable y 52 tests aislados aprobados; QA visual con API en memoria en desktop/mobile/tablet, sin DB real. [Evidencias](f09-returns-refunds-frontend-validation.md).
- [x] Roadmap actual Orders -> Sales -> Delivery -> Returns COMPLETED, con limites de validacion documentados; sin certificar produccion.
- [x] Rediseño SalePrintDocument — comprobante compacto con branding del negocio y datos operativos; resumen solo subtotal/descuento/total a la derecha, sin pagos ni linea de envio; impresion aislada del layout. Build/lint acotado y 18 tests aprobados; QA A4 escenarios A..G (10 productos en 1 pagina, 25 en 2), desktop/mobile con fixtures, sin backend/DB. [Evidencias](f10-sale-print-document-validation.md).
- [x] F10.1 — Wholesale Pricing Core DB/backend/API publica implementado: politica global por negocio, tier Customer persistente y pricingType historico; migración manual 007 preparada en esa fase y hoy sincronizada según confirmación del operador. Typecheck/build/baseline y 280 tests DB-free aprobados; sin frontend ni SQL ejecutado. [Evidencias](f10-1-wholesale-pricing-core-validation.md).
- [x] Gate real F10.1 — 19/19 HTTP/DB aprobados al iniciar F10.2 en loopback / punto_venta_integration_test, cleanup UUID verificado. SQL local/test sincronizado segun operador; sin migraciones ejecutadas por el agente ni suite productiva. [Evidencia actualizada](f10-1-wholesale-pricing-core-validation.md).
- [x] F10.2 — Wholesale Pricing Admin Frontend CLOSED: Mi Empresa configura politica, Clientes muestra tier/fecha, POS deriva precios y envia pricingType, detalle muestra historico. 71 tests nuevos + 70 regresiones, build/lint acotado y QA local 32/32 desktop/tablet/mobile aprobados; [evidencia](f10-2-wholesale-pricing-admin-frontend-validation.md).
- [x] Gestión manual de condición comercial en Clientes — implementada y desplegada, con procedures sincronizados en Local, Test/QA y Producción según confirmación del operador. [Evidencias](customer-manual-pricing-tier-validation.md).
- [ ] Clientes RETAIL/WHOLESALE manual — gate ampliado MySQL/HTTP y smoke autenticado pendientes.
- [x] F10.2.1 — Wholesale Price Visibility Polish CLOSED: modal de Nueva Venta muestra ambos precios y badge aplicado; Productos distingue costo/minorista/mayorista. Ausencia clara, bloqueo mayorista y pricing preservados. 91 tests, build/lint acotado y QA local 15/15 aprobados; [evidencias](f10-2-1-wholesale-price-visibility-validation.md).
- [x] Buscador público por producto/categoría/relevancia — implementado, desplegado y procedures sincronizados en Local, Test/QA y Producción según confirmación del operador. Gate combinado pendiente según tarea separada. [Evidencias](storefront-catalog-search-category-validation.md).
- [x] CORS multi-storefront — allowlist exacta con `STOREFRONT_URLS`, compatible con las tres variables previas. 25 pruebas aisladas, typecheck y build aprobados. [Evidencias](storefront-cors-validation.md).
- [x] T1 — Transferencia múltiple de stock backend implementada y desplegada según confirmación del operador. 24 pruebas DB-free, typecheck, build y baseline aprobados. El operador confirma bases local, de test y de producción sincronizadas. Gate HTTP/MySQL preparado; ejecución pendiente según tarea separada. [Evidencias](stock-batch-transfer-backend-validation.md).
- [x] T2 — Transferencia múltiple de stock frontend. Acción con permiso `stock.transfer`, selector por origen y borrador local con revalidación tras 409. Ajuste individual admite destino sin fila. 22 pruebas aisladas, build, lint acotado y 29 comprobaciones de navegador con fixtures aprobados. El gate HTTP/MySQL de T1 sigue pendiente. [Evidencias](stock-batch-transfer-frontend-validation.md).
- [x] T2.1 — Comprobante provisional de transferencia. Abre con respuesta confirmada y permite imprimir en A4 o reabrir durante la visita a Stock. Protege el borrador ante resultado incierto. 46 pruebas aisladas y de regresión, build, lint acotado y 25 comprobaciones de navegador e impresión con fixtures aprobados. [Evidencias](stock-transfer-receipt-frontend-validation.md).
- [x] T2.2 — Historial y reimpresión desde Movimientos implementados y validados con pruebas aisladas y fixtures. 45 pruebas backend DB-free, 52 frontend y 19 comprobaciones de navegador. Migración 008 y procedure de búsqueda sincronizados en Local, Test/QA y Producción, con rollout desplegado según confirmación del operador; gate separado más abajo. [Evidencias](stock-transfer-history-reprint-validation.md).
- [x] T3 — Stock público global implementado y desplegado según confirmación del operador en listado y detalle. 315 pruebas sin DB, typecheck, build y baseline aprobados. Procedures sincronizados en Local, Test/QA y Producción según confirmación del operador; gate combinado HTTP/MySQL de 29 casos separado más abajo. La siguiente fase es T4 QA VITRUNO. [Evidencias](storefront-global-stock-validation.md).
- [x] INV-CAT-P1 — Filtro multicategoría, exportación y opciones de categorías implementados y desplegados; procedures/backend sincronizados según confirmación del operador. Validación HTTP/MySQL y plan de consulta separados más abajo. [Evidencias](inv-cat-p1-validation.md).
- [ ] Transferencias T1/T2.2, búsqueda/T3 e INV-CAT-P1 — ejecutar gates HTTP/MySQL y revisar planes de consulta pendientes; rollout ya confirmado por operador.
- [ ] INV-CAT-P2 — Selector multicategoría y planilla A4 con fotos implementados en Stock. Pendiente smoke autenticado e impresión con imágenes reales de QA. [Evidencias](inv-cat-p2-validation.md).
- [ ] Etiquetas de precios — Endpoint de lectura con `products.view`, selección entre páginas, impresión de todos los filtrados y planilla A4 de 21 etiquetas implementados. Pendiente smoke con API de QA y prueba física de impresión. [Evidencias](product-price-labels-validation.md).
- [x] Pulido de etiquetas y F8 — Paleta VITRUNO y precios minorista/mayorista equivalentes. 59 tests, build, lint acotado y QA con fixtures a 320/375/768/1440 px aprobados. [Evidencias](product-price-labels-validation.md).
- [ ] Future — Stock reservations. Solo si el uso real justifica una fase especifica.

Fuera de alcance actual: creacion automatica de Orders desde VITRUNO, checkout publico e integracion automatica de pedidos.

## F3 — Contrato implementado (DB/backend, sin frontend)

Implementados `orders`, `order_details`, `order_events`, procedures y modulo backend para pedidos manuales internos de Cajora. API/payload y permisos por rol: [contracts](contracts.md). SQL aplicado en local/test/produccion segun confirmacion del operador; validacion directa limitada a MySQL test local, sin certificar despliegue productivo.

- Order != Sale. Cliente y deposito obligatorios; metodo esperado de pago opcional. Tomar snapshots de cliente/productos desde DB, no confiar en snapshots del body.
- Estados: PENDING -> CONFIRMED -> PREPARING -> READY; CANCELLED desde no terminales con motivo obligatorio. COMPLETED existe como estado reservado a futura conversion atomica, nunca asignable por endpoint generico.
- Edicion completa solo en PENDING/CONFIRMED con transaccion y row lock. Eventos auditables para cambios relevantes; no borrar historia silenciosamente.
- Create con `Idempotency-Key`, UNIQUE por negocio y manejo de replay/carreras sin duplicar details/eventos. Tenant/actor autenticados, referencias del mismo negocio.
- Decimal.js, validacion de totales, 1..100 productos sin IDs repetidos; cantidades segun unidad y precision actual de DB.
- Stock informativo: cero/insuficiente y ON_ORDER no bloquean pedidos. No reservar ni descontar stock; no crear ventas, pagos, movimientos de caja, deliveries reales ni settlements.
- Consulta propia de productos por deposito que incluya stock cero. Listado con paginacion SQL, filtros y metricas del conjunto filtrado completo.
- Permisos backend: `orders.view`, `orders.create`, `orders.update`, `orders.change_status`, `orders.cancel`, con `requirePermission`.
- SQL canonico, manifest/install y baseline actualizados; migracion manual `003_orders_core.sql` aplicada por operador. Tests DB-free y suite real especifica, typecheck/build y baseline aprobados; limites en [validacion F3](f03-orders-core-validation.md).
- Scope excluye `client/src`, storefront/VITRUNO, conversion a venta y reservas.

F4 consume el contrato actual y preserva COMPLETED reservado, stock informativo y permisos; no implementa conversion/reservas. Mantener validacion de ambiente y fixtures acotados antes de repetir pruebas reales; [database](database.md).

## F4 — Orders Admin frontend implementado

Modulo con listado, metricas del conjunto filtrado, filtros explicitos y paginacion SQL; alta/PUT completo, detalle snapshot/timeline y acciones de siguiente estado/cancelacion segun useCan. Rutas `/admin/orders`, `/new`, `/:idOrder` y `/:idOrder/edit` protegidas, navegacion y labels de permisos integrados. Create conserva Idempotency-Key por payload/reintento y la invalida al editar; stock cero/ON_ORDER no bloquean. Sin nuevos stores globales, librerias UI, endpoints o cambios backend. Alcance de validacion y deuda global de lint en [F4 validation](f04-orders-admin-frontend-validation.md). F5 backend implementado posteriormente; F6 implementa posteriormente el checkout de conversion; reservas siguen fuera de alcance.

## Mantenimiento

Al cerrar cada fase, actualizar este roadmap, [project-state](project-state.md) y su validation doc; [decisions](decisions.md) solo ante decisiones nuevas. Separar implementado, validado en archivos/tests aislados y comprobado contra DB/API real.

## Actualización documental posterior — 2026-11-29

Estado operativo conciliado con la confirmación del operador, conservando evidencia histórica y gates no ejecutados. Ramas promovidas/deploy según operador; referencias locales qa/master no actualizadas en esta tarea. Solo Markdown: enlaces/rutas y diff revisados; sin código, SQL, DB, builds, suites ni despliegues. Detalle de alcance y verificación local en [project-state](project-state.md).
