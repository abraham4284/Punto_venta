# Decisiones que condicionan futuras fases

Fecha de registro: 2026-10-30. Las fechas indican incorporacion a esta base documental, no la fecha original de implementacion. Accepted refleja codigo inspeccionado; Accepted / planned refleja acuerdos de roadmap del prompt F0, aun sin implementacion.

## ADR-001 — idBusiness delimita el tenant

Status: Accepted. Date: 2026-10-30.

Context: una identidad puede operar en negocios diferentes; PLATFORM es otro contexto.

Decision: usar el negocio del contexto BUSINESS autenticado y filtrar las entidades operativas por `idBusiness`, con autorizacion backend y FKs compuestas donde corresponda.

Consequences: body/query no definen el tenant; cada nueva referencia debe comprobar pertenencia. Evidencia: [barrel BUSINESS](../server/src/modules/businesses-app/index.ts), [Customers controller](../server/src/modules/businesses-app/customers/controllers/customers.controller.ts) y [FKs](../server/src/db/schema/004_add_foreign_keys.sql).

## ADR-002 — Procedures y transacciones coordinadas por services

Status: Accepted. Date: 2026-10-30.

Context: operaciones comerciales combinan cabecera, lineas, stock, pagos y eventos.

Decision: mantener stored procedures como limite DB habitual; services poseen transacciones complejas como creacion de Sales. Hay SQL directo parametrizado y procedures con ownership propio; no asumir una regla uniforme sin inspeccion.

Consequences: reutilizar conexion/locks y preservar atomicidad; no introducir ORM/repositories ni commits internos que rompan la transaccion llamadora. Evidencia: [Sales service](../server/src/modules/businesses-app/sales/services/sales.service.ts).

## ADR-003 — Identidad de Customer v2

Status: Accepted. Date: 2026-10-30.

Context: se necesitan nombres separados y documentos opcionales sin perder identidad entre negocios.

Decision: persistir `first_name`/`last_name`, derivar `fullName` y normalizar documento como par opcional unico por negocio. No mantener `Customer.name` legacy; Sales/Tickets conservan sus aliases `customerName`.

Consequences: actualizar consumidores y desplegar schema/procedures/backend/frontend compatibles; no convertir documentos a numero ni inferir apellidos reales. Evidencia y migracion: [Customers v2](../server/src/db/CUSTOMERS_V2.md).

## ADR-004 — Baseline limpio y migraciones manuales separados

Status: Accepted. Date: 2026-10-30.

Context: instalaciones nuevas y bases existentes tienen necesidades diferentes.

Decision: schema/seeds/procedures/publications forman baseline generado; `manual` actualiza instalaciones existentes bajo revision del operador.

Consequences: no ejecutar install sobre datos existentes ni editar generado a mano; mantener ambas rutas cuando cambia el modelo. Evidencia: [DB README](../server/src/db/README.md).

## ADR-005 — Order y Sale son entidades diferentes

Status: Accepted / implemented DB/backend, conversion backend F5. Date: 2026-10-30.

Context: un pedido expresa intencion y preparacion, una venta produce efectos economicos.

Decision: F3 implementa pedidos manuales internos independientes. COMPLETED solo se alcanza mediante conversion atomica Order -> Sale (F5), fuera de los endpoints genericos F3.

Consequences: alta/edicion/preparacion de Orders Core no crean ventas, pagos, caja ni deliveries reales. La conversion explicita F5 si crea los efectos Sales atomicos; UI F6 pendiente. Fuente: roadmap acordado en F0; [evidencia F3](f03-orders-core-validation.md) y [F5](f05-order-to-sale-backend-validation.md).

## ADR-006 — Stock solo informativo en Orders inicial

Status: Accepted / implemented DB/backend. Date: 2026-10-30.

Context: los pedidos iniciales deben admitir disponibilidad insuficiente y productos por encargo.

Decision: F3 no reserva ni descuenta stock; cero/insuficiente y ON_ORDER no bloquean el pedido. Estado actualizado en F3: Accepted / implemented DB/backend; reservas siguen fuera de alcance.

Consequences: consultar disponibilidad no promete entrega ni exclusividad; reservas requieren fase separada justificada por uso real. No existe implementacion de reservas Orders en este checkout.

## ADR-007 — VITRUNO permanece fuera del flujo administrativo de Orders

Status: Accepted / planned (acuerdo de integracion). Date: 2026-10-30.

Context: Cajora expone catalogo publico y VITRUNO pertenece a otro proyecto.

Decision: mantener consumo de `/api/public`, cierre por WhatsApp y sin creacion automatica de Orders ni consumo de endpoints administrativos.

Consequences: F3 no toca VITRUNO/storefront ni agrega checkout publico. El limite publico de Cajora esta implementado; el comportamiento externo de VITRUNO se toma del acuerdo aportado, no de una inspeccion de su repo/despliegue.

## ADR-008 — Conversion atomica con Sales como unico vinculo persistido

Status: Accepted / implemented backend F5. Date: 2026-10-31.

Decision: sales.idOrder nullable con unicidad/FK por negocio; nunca orders.idSale. READY -> COMPLETED solo tras crear Sale y efectos Sales en la misma conexion/transaccion. createSaleWithinTransaction no posee transaccion; caller directo o conversion controla ownership. Cancelar Sale no reabre Order ni libera el vinculo unico. delivery_fee forma parte del total Sales, default 0 para POS existente.

Consequences: lock Order, permisos orders.convert + sales.create, keys de POS/otro Order son conflicto, no replay. Valores incompatibles con Sales se rechazan sin cambiar precios ni relajar reglas. Observacion larga permanece solo en Order. expectedPaymentMethodId es expectativa; pagos reales son explicitos. Sin reservas, F6 o API publica. [Contrato](contracts.md), [ownership](../server/docs/transactions.md), [evidencias](f05-order-to-sale-backend-validation.md).

## ADR-009 — Proveedor de entrega y limite de anulacion

Status: Accepted / implemented F7, gate real test 15/15 aprobado; SQL local/test/produccion confirmado por operador. Date: 2026-10-31.

Decision: providerType null (sin asignar), INTERNAL (usuario DELIVERY activo del negocio) o THIRD_PARTY (nombre libre sin usuario). No crear maestro ni users ficticios para Uber u otros. externalCost es informativo y distinto de sales.deliveryFee; no genera caja, cuentas por pagar ni settlement externo. Tercero no puede salir con efectivo pendiente ni participar de cash_settlements de empleados.

Anulacion != devolucion/reembolso: Sales DELIVERY solo se anula en PENDING/ASSIGNED/FAILED, sin pagos cobrados/confirmados/rendidos. En camino se resuelve estado operativo; entregada o cobrada requiere futura F8, no restauracion automatica de stock. Mantener atomicidad de la anulacion y Order COMPLETED aun si Sale se anula. Migration clasifica usuario existente como INTERNAL y ausencia de usuario como NULL, sin inferir terceros. Compatibilidad de requests legacy solo infiere INTERNAL desde user omitido providerType; nuevos clientes usan el modelo explicito. [Contrato](contracts.md), [evidencia](f07-delivery-providers-cancellation-validation.md).


## ADR-010 — Returns inmutables y reembolsos compensatorios

Status: Accepted / implemented Core F8; SQL/gate real pendientes del operador. Date: 2026-10-31.

Decision: Sale y Order permanecen COMPLETED, Payment CONFIRMED; no agregar estados REFUNDED/RETURNED ni reescribir settlements historicos. Returns, items y refunds se registran separados e inmutables. Se exige resolver PENDING/COLLECTED y cobertura confirmada original. Refund exacto de mercaderia calculada server-side mas envio opcional, contra pagos originales y con limites acumulados. Parciales usan Decimal local de precision 40 y residual exacto al completar linea.

Cash refund es EXPENSE SALE_REFUND en caja actual abierta/activa, aun para pago rendido; noncash solo evidencia sin caja. Restock opcional usa movimiento SALE_RETURN al deposito original. Full pre-dispatch cancela Delivery/evento; delivered se conserva, in-transit bloquea. Anular Sale con Returns bloquea doble reversion. Una conexion/transaccion, lock Sale y lecturas actuales de saldos protegen concurrencia; UNIQUE tenant/key + hash canonico diferencian replay/conflicto. API Returns concentra summary/saldos sin duplicar metricas Sales gross. No guardar snapshots inexistentes de producto en Sale: descripcion desde relaciones vigentes, importes desde linea original. [Contrato](contracts.md), [transacciones](../server/docs/transactions.md), [evidencia](f08-returns-refunds-core-validation.md).

## ADR-011 — Politica mayorista global y promocion comercial persistente

Status: Accepted / implemented F10.1; gate real local/test 19/19 aprobado al iniciar F10.2, sin certificacion productiva. Date: 2026-11-05.

Decision: minimo unico configurable por negocio para todas las categorias, sin tablas nuevas ni reglas por categoria/promociones. Mayorista requiere Customer activo del tenant y productos con precio mayorista positivo. Minimo inicial se calcula a precio mayorista DB antes de descuentos/envio. Cliente ya mayorista no repite minimo. Promocion y fecha se confirman en la misma transaccion de Sale; ni replay, cancelacion ni devolucion degradan al Customer o reescriben wholesaleSince. La gestión manual posterior permite cambiar el tier con los permisos vigentes de Clientes. La fecha la deriva SQL y representa el inicio de la condición mayorista actual. [Contrato](contracts.md).

Sales guarda pricingType historico; antiguas NULL sin backfill. Requests omitidos usan RETAIL para conservar precios explicitos/manuales y consumidores previos. WHOLESALE es explicito. Enmienda 2026-12-03: RETAIL y WHOLESALE admiten precio unitario manual temporal, con los permisos de venta vigentes; no se exige igualdad con catálogo ni se altera el producto maestro. La elegibilidad mayorista sigue usando precio mayorista DB para AMOUNT y cantidades UNIT para QUANTITY, antes de manuales/descuentos. El frontend limpia manuales al cambiar de tipo de venta en ambos sentidos. Descuentos existentes se conservan y no contribuyen al candidato minimo. No se infiere una venta mayorista desde su importe. La UI previa a F10.2 no enviaba pricingType; la integracion explicita se implementa en F10.2.

Consequences: defaults negocio false/null; settings existentes business.update reciben par enabled/minimum. Cabecera bloquea Customer antes de FK/INSERT y service valida/promueve en misma conexion sin cambiar ownership; persistencia comercial independiente de cancelaciones/refunds. Orders y su conversion quedan sin nuevas reglas (Sales RETAIL), no se agrega orders.pricing_type. Catalogo publico agrega precios/politica del slug configurado y mantiene price alias; sin costos ni login publico Customers. VITRUNO sigue externo, sin cambios en su repo/UX/WhatsApp. [Contratos](contracts.md), [despliegue](database.md), [evidencia](f10-1-wholesale-pricing-core-validation.md).

## ADR-012 — Calendario comercial y DATETIME argentino (supersedido por ADR-014)

Estado al implementar: código completado, con aplicación SQL y gate real pendientes. Fecha 2026-11-25. Actualización operativa 2026-11-29: procedures sincronizados en Local, Test/QA y Producción y versión desplegada según confirmación del operador; gate real pendiente.

El operador confirmó que Sales/Purchases guardan el reloj argentino en DATETIME. La zona comercial canónica es America/Argentina/Tucuman. Los filtros de días se validan como calendario y producen límites SQL inclusivo/exclusivo en ese mismo marco. Dashboard calcula una vez el período y lo pasa a SQL, sin usar el reloj de la sesión para definir hoy/mes. Los reads afectados convierten explícitamente DATETIME a instantes ISO y el frontend los representa en la zona comercial. El pool y los writes existentes conservan su configuración. [Contrato](contracts.md) · [Validación](sales-dashboard-business-date-validation.md).

## ADR-013 — Condición mayorista inicial por importe o cantidad

Estado al implementar: validado sin DB, rollout SQL pendiente. Fecha 2026-11-29. Amplía ADR-011. Actualización operativa posterior del mismo día: migración 009 y procedures sincronizados en Local, Test/QA y Producción, con versión desplegada según confirmación del operador; gate ampliado pendiente.

Una sola condición activa por negocio (`wholesale_qualification_type`): AMOUNT conserva candidato monetario actual; QUANTITY suma cantidades de productos UNIT entre líneas, sin mezclar unidades medidas. Se almacenan ambos mínimos para alternar sin perder valores, pero solo se compara el activo. Configuración inválida falla cerrado. Clientes WHOLESALE existentes o manuales no repiten la condición inicial; conservan validaciones de negocio/cliente/productos y no se reescribe wholesale_since. Promoción sigue dentro de la transacción actual y replay no reevalúa condiciones.

Migración 009 asigna AMOUNT a negocios existentes sin backfill de Customers/Sales. PATCH moderno envía política completa; par legacy enabled/amount selecciona AMOUNT y conserva quantity, y cambios ajenos a política no la tocan. Cantidad configurable limitada a 2147483647 por el INT firmado de MySQL, además de ser entero seguro de JavaScript. Catálogo expone ambos mínimos y el discriminante; consumidor externo debe usar el discriminante. Sin AND/OR de condiciones, nuevos permisos ni columnas Customer. [Contrato](contracts.md) · [Validación](wholesale-qualification-policy-validation.md).

## ADR-014 — Instantes UTC y calendario comercial explícito

Fecha: 2026-12-06. Estado original al implementar: IMPLEMENTED / DB-FREE VALIDATED; gate real PREPARED / NOT RUN, rollout entonces bloqueado por verificación histórica/entorno. Actualización posterior: DEPLOYED / DB SYNCHRONIZED según operador; gate real y verificación independiente siguen NO ACREDITADOS. Supersede ADR-012 como contrato activo; su evidencia y confirmación original del operador se conservan, sin atribuirles una medición del agente.

DATETIME contiene instantes UTC por convención. mysql2 driver Z y barrera de sesión +00:00 son controles distintos; query/execute/getConnection esperan la inicialización en cada adquisición y descartan la conexión si falla. Evita listeners async sin espera y cubre reconexión/reset. No dateStrings global ni offset manual de tres horas. NOW/default/on-update conservados bajo sesión UTC evitan DDL innecesario.

Un instante servidor por alta Sales/Purchases comparte cabecera/created_at/número, sin afectar fingerprint ni replay. IANA America/Argentina/Tucuman define días, números, filtros y límites mensuales/anuales generados en backend; SQL compara rangos sobre columnas. ISO Z para API y zona explícita para presentación. Períodos SaaS conservan calendario UTC; programaciones locales se convierten una vez, expiraciones conservan duración. No nueva librería, timezone por tenant ni migración de históricos.

Medición phpMyAdmin y export sugieren históricos UTC, pero no demuestran Express ni campos manuales/sesiones. No activar globalmente el pool hasta contrastar históricos/escritores y ejecutar gate autorizado. Firmas incompatibles requieren ventana, respaldo y rollback conjunto de código/procedures, sin desplazamientos de datos. [Auditoría](utc-temporal-audit.md) · [Evidencia, alternativas y despliegue](utc-normalization-validation.md).

## Actualización operativa informada — 2026-12-06

Según el contexto de auditoría remota aportado para F1: DEV `5930181819e4919c06e9d387a9f893c2a0d11551`, QA `1d9dd65bbdd4346904601200817d84ca6777fc10` y MASTER `0a34fbecd003cdbd17114155878866279e388364`, árbol común `827e50bbee6a7226d5e58602c8046fd74f6ddbde`; PR #198/#199 promovidos y Railway SUCCESS de Cajora API/frontend y API VITRUNO. No es una consulta remota ejecutada por Codex en esta fase. El checkout local inicial F1 limpio en dev / 5930181 sí fue verificado.

Operador confirma UTC y precio manual RETAIL/WHOLESALE **DEPLOYED**, pruebas manuales satisfactorias y DB Local / Test/QA / Producción **DB SYNCHRONIZED**, incluidos sales, purchases, dashboard, orders, cash_sessions y cash_settlements UTC. Sustituye los pendientes anteriores de aplicación/despliegue de esas dos funcionalidades. No acredita gate HTTP/MySQL/EXPLAIN UTC, medición de sesión Express, contraste histórico independiente ni fronteras reales: **NO ACREDITADOS**, permanecen pendientes. Pruebas DB-free/builds/QA de la implementación anterior conservan sus evidencias y fechas originales; esta confirmación no significa que se repitieron. ADR-014 sigue vigente. F1 comercial nueva no está desplegada ni sincronizada por esta confirmación.

## ADR-015 — Comercial opt-in, físicos como única economía y snapshots inmutables

Fecha: 2026-12-06. Estado original: implementado backend, DB-free validado; SQL/rollout entonces pendientes. Actualización vigente al final: rollout confirmado por operador y gate real F1 21/21 aprobado.

Combos y promociones son definiciones tenant-safe independientes de Products. Nunca productos ficticios, stock separado ni cambio de maestros. Publicación/habilitación default false permite desplegar F1 con consumidores legacy; no activar antes de F2/F3 compatibles y validación. Legacy/Orders conserva precios explícitos/pactados. Nuevo quote/commit comercial directo resuelve autoridad servidor y revalida bajo una transacción, reutilizando Sales y checks mayoristas (dry-run sin efectos en quote).

Asignación de combo por mayores restos en centavos y grupos de unidades con precios positivos exactos, referidos a maestros RETAIL o WHOLESALE según modo. No descuento artificial ni segunda fila de facturación. Físicos siguen en sale_details: devoluciones parciales/cancelación/caja/ticket/dashboard mantienen sus invariantes. Costos de catálogo capturados bajo lock para toda nueva venta, incluido legacy/Order; históricos NULL sin backfill. Grupos/reglas/asignación conservan snapshots, costo de grupo derivable de físicos.

Idempotencia comercial usa claim/huella de intención propio y namespace protegido ante legacy/Order; replay precede a re-cotización y no depende de costos/reloj actuales. No refactorizar idempotencia legacy por conveniencia. Conserva firmas SQL 14/9; detalle devuelve idSaleDetail adicional interno. API pública aditiva sin costos ni sustitución de precios base; no-store y revalidación por servidor. Capacidad global de combo suma capacidades por depósitos completos, no min de stock agregado. Sin reserva ni garantía conjunta de carrito global.

Decisiones/límites, errores, locks y handoff reales en [contrato comercial](../server/docs/commercial-pricing.md); SQL/rollback y evidencia en [validación F1 comercial](f1-commercial-pricing-backend-validation.md). ADR-014 no se modifica en su contrato temporal.

## Actualización operativa F2 — 2026-12-06

El contexto aportado por el operador informa DEV `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, QA `324c023833c2c3d87a4411977f25a4c868ada9ba`, MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol común `72d86bb26960767d530769df3f33a555b0d11e00`, PR #200/#201 promovidos y Railway SUCCESS de Cajora API/frontend/API VITRUNO a las 21:23 UTC (18:23 Argentina). F1 **DEPLOYED / DB SYNCHRONIZED** Local/Test-QA/Producción con 010 + sales.sql según operador; no es verificación independiente de DB ni una consulta remota de Codex. Checkout inicial F2 limpio en dev/fa1e27e sí inspeccionado.

Gate real F1 resuelto y ejecutado el 2026-12-06: **21/21 PASS** en MySQL **8.0.33**, `127.0.0.1:3306`, `NODE_ENV=test`, DB exacta `punto_venta_integration_test`. El bloqueo inicial de configuración se resolvió con el perfil local existente, corroborado por el operador; credenciales solo en memoria, sin modificar .env ni crear .env.test. Preflight de la suite validó sesión UTC +00:00/driver Z, tablas, columna de costo, constraints/índices, cinco permisos, cuerpos/firmas Sales 14/9 y plan activo. Incluye HTTP autenticado, legacy, concurrencia/idempotencia, devoluciones/anulación y cinco EXPLAIN. Cleanup de fixtures UUID aprobado; postflight independiente: cero tenants/usuarios commercialtest y FK checks=1. Sin DDL/reset/migraciones, conexión remota ni datos productivos. Los gates históricos UTC y smokes externos no se certifican por este resultado.

F2 implementa el CRUD/UI independiente provisional solicitado por el operador. El gate F1 ya no bloquea: está aprobado. Nueva Venta comercial, agrupación histórica, costo histórico en detalle e impresión siguen pendientes de implementación; F2 completa todavía no está entregada ni lista para promoción. No activar campañas reales con consumidores incompletos. [Evidencias y alcance pendiente](f2-commercial-pricing-frontend-validation.md).

### ADR-015 — decisiones de consumo F2 (2026-12-06)

Modo comercial explícito en Nueva Venta; quote único como autoridad y revisión previa al cobro. Descuento global solo legacy: en comercial se mantiene línea BASE/MANUAL para evitar acumulación o reparto sobre protegidos. Intento incierto congela body/key en memoria de pestaña y bloquea nueva venta/navegación, sin PII/costos persistidos; no promete recuperación tras cierre. Histórico agrupa snapshots solo cuando coincide con físicos/centavos/composición, costo NULL sigue desconocido y el ticket backend conserva físicos. Enabled interno confirmado, published nuevo retenido por UX hasta F3; habilitar no publica. [Evidencia, riesgos y rollout F2](f2-commercial-pricing-frontend-validation.md). No cambia resolver/backend/SQL ni ADR-014.

### ADR-015 — F2.1, publicación independiente y revisión operativa (2026-12-06)

La autorización funcional F2.1 supersede la guarda UX anterior que impedía published false→true hasta F3. Enabled/published son independientes, default false y cambios confirmados incluso al crear; publicar no habilita ni acredita visualización en VITRUNO. Recomendar campañas web apagadas hasta consumidor compatible, sin banner de fases ni bloqueo de Cajora. Revisión de precios explícita en diálogo antes del cobro conserva revalidación y frozen body/key; al cargar muestra total anterior no vigente o guiones, sin aceptación automática ni cero cobrable. Sin cambio backend/SQL/contrato. [Evidencia y gate operativo](f2-commercial-pricing-frontend-validation.md).

## ADR-016 — POS único, cálculo local y economía v2 (2026-12-06)

F2.2 supersede el opt-in y la prohibición de global/promo adicional de ADR-015 únicamente para Nueva Venta v2. Precarga privada de ambos tiers, cálculo instantáneo Decimal.js y validación final autoritativa; cambios de precio/origen/composición/tier/stock exigen revisión. Línea porcentual sobre efectivo, global sobre neto de línea BASE/MANUAL; BUNDLE/PROMOTION excluidos del global. Subtotal v2 suma gross redondeado por físico; `/sales`, Orders y v1 conservan fórmula/fingerprints. Sin nueva persistencia ni SQL; demanda física y snapshots F1 siguen siendo la economía única.

Combos nuevos exigen cliente activo, con regla backend v1/v2 después del replay histórico. AUTO_WHOLESALE se evalúa con demanda propuesta, sin exigir tier persistente anterior. Lecturas privadas bajo sales.create y bundles.view para combos, sin elevar grants ni exponer costos. Cache local no autoriza cobro; UUID/body se congelan después de validación aceptada y sobreviven inciertos solo en memoria de pestaña. [Contrato](../server/docs/commercial-pricing.md#f22--pos-unificado-versionado) · [evidencia y límites](f2-commercial-pricing-frontend-validation.md#f22--pos-unificado-y-qa-real-2026-12-06).

## ADR-017 — F2.3, reducir viajes sin delegar la autoridad económica (2026-12-06)

Se conservan procedimientos de detalles secuenciales, locks económicos, validación mayorista final, huellas y replay anterior a reglas nuevas. Solo snapshots derivados se insertan en lotes acotados usando idSaleDetail devuelto por cada CALL; nunca IDs contiguos supuestos. Contexto ya validado se reutiliza dentro de la misma transacción y la respuesta usa una conexión adquirida después del commit.

Notificaciones permanecen esperadas: lote único por demanda física, productos/stock ordenados bajo locks, destinatarios una vez y dedupe existente. Rollback propio y un retry por deadlock/lock-timeout; fallo posterior al commit no invalida la venta. Sin outbox no hay recuperación durable garantizada ante caída entre commit y aviso: se documenta, no se sustituye por una cola en memoria. Los antiguos callers de un producto delegan al mismo helper bloqueado.

Caché/borrador solo mejoran interacción: el commit mantiene autoridad sobre caja, precios, permisos y stock. El contexto de depósito administrativo es UI y lectura, no parte de la definición global. Lectura administrativa separada del permiso sales.create, sin elevar grants. Métricas locales y llamadas driver no certifican hosting ni SQL interno de procedures. [Evidencias y límites](f2-3-commercial-performance-validation.md).

## ADR-018 — Confirmación directa con expectativa del operador (2026-12-07)

F2.4 agrega contrato de commit v3 sin modificar economía ni huellas v1/v2. La proyección cliente incluye el reparto físico determinista en centavos y una allowlist versionada comparable; no es firma servidor. Autoridad única en prepare/Sales bajo la transacción de escritura. Comparar reglas/revisiones/composición/asignación/stock además del total detecta cambios compensados. Equivalencia cliente/servidor cubierta con ambos tiers/modos de combo, incompatibilidades, pesables, promoción/manual y descuentos.

Revisión local explícita antecede a un único POST normal. Error confirmado revierte claim/economía y permite quote excepcional y nueva clave/aceptación; incertidumbre congela el intento exacto, sin quote/fallback legacy. No se crea otro motor backend ni persistencia nueva. Lotes de detalles/outbox se difieren: el perfil local habitual1/3líneas no acredita dominancia; faltan etapas/RTT del hosting para justificar SQL o infraestructura nuevos. Notificaciones mantienen await/garantías y limitación durable de ADR-017. [Contrato](contracts.md#f24--confirmación-directa-aditiva-y-búsqueda-pos) · [Evidencia](f2-4-commercial-performance-validation.md).

## ADR-019 — Dual por tier y publicación negociada (2026-12-07)

F2.5 conserva modos anteriores y agrega CUSTOM_PRICES con null=maestro dinámico y overrides explícitos. Reparto nuevo pondera maestros del tier efectivo; referencia administrativa tenant-safe no se incluye en snapshots ni aumenta revisión económica por sí sola. Toda escritura sigue validación/lock del servicio existente y Sales único. Omisión en update conserva referencia y overrides existentes; no se congela automático al abrir/guardar.

No se puede demostrar consumo del cuarto enum por catalogo-web cerrado: se negocia contractVersion2, manteniendo legacy con forma/enum idénticos y nuevas definiciones fuera de esa vista. No se disfraza como FIXED_PRICE ni se infiere compatibilidad por ignorar claves. commercialSavings es ventaja condicional entre tiers; savings sigue siendo ahorro contra base propia. UI futura mayorista principal/minorista vigente secundario sin tachar. [Contrato](contracts.md#f25--referencia-administrativa-y-precios-duales) · [Evidencia](f2-5-sales-dual-bundles-validation.md).

## ADR-020 — Borradores de reposición y compra locales vinculados (2026-12-15)

F2.7 requiere recuperación al cerrar el navegador sin crear pedidos de servidor. Se usa localStorage v2 por business/user, con autorización previa, validación y borrado al logout/revocación. El carrito de compra completo se persiste para no duplicar contribuciones tras recarga, junto con UUID/payload congelado de intentos inciertos y un marcador de éxito para cleanup idempotente. No tokens, nueva API/SQL, historial de pedidos backend ni sincronización entre dispositivos. Web Locks y revisión/eventos bloquean escritores obsoletos; no se promete atomicidad distribuida de localStorage. Coincidencias/revisiones se reconcilian con preview y decisión; costos/descuentos existentes se conservan. Rollback requiere preservar claves legítimas y resolver intentos inciertos, no limpiar todo storage. [Contexto, pruebas y límites](f2-7-restock-purchase-planning-validation.md).
