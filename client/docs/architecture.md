# Arquitectura interna del frontend

La [arquitectura de sistema](../../docs/architecture.md) define limites y [contracts](../../docs/contracts.md) define HTTP. Este documento describe la SPA React 19/TypeScript/Vite 8, React Router, Tailwind 4, Base UI/shadcn, Zustand, Axios y Zod.

## Routing y layouts

[src/routes/AppRoutes.tsx](../src/routes/AppRoutes.tsx) dirige `/admin/*` a businesses-app, `/platform/*` a platform y el resto a [home](../src/views/home). Los modulos viven bajo `views/<contexto>/module` y suelen separar page, components, hooks, api, types, validations y routes.

- [PrivateRoute](../src/views/businesses-app/middlewares/PrivateRoute.tsx) usa estado de sesion BUSINESS (`checking`/authenticated) y redirige a home si falta sesion.
- [AdminRoutes](../src/views/businesses-app/routes/AdminRoutes.tsx) compone modulos y [PermissionRoute](../src/views/businesses-app/components/PermissionRoute.tsx), que comprueba cualquiera de los permisos solicitados mediante hooks de permisos.
- [AdminLayout](../src/components/layout/AdminLayout.tsx) provee sidebar, header, consulta de precios, notificaciones y restricciones visuales por suscripcion/cambio de contrasena; permite rutas de recuperacion como perfil/legal/suscripcion segun estado.
- [PlatformRoutes](../src/views/platform/routes/PlatformRoutes.tsx) mantiene login publico y vistas protegidas mediante [PlatformProtectedRoute](../src/views/platform/middlewares/PlatformProtectedRoute.tsx). Este verifica sesion y contexto PLATFORM; [PlatformLayout](../src/views/platform/components/layout/PlatformLayout.tsx) contiene navegacion/notificaciones propias, menu movil y logout.

Estos controles visuales complementan la autorizacion backend; no reemplazan comprobaciones de tenant/permiso del API.

## Flujo y estado

Flujo habitual: Route -> Page -> Hook -> API -> Backend. Ejemplo: [useCustomers](../src/views/businesses-app/module/customers/hooks/useCustomers.ts) mantiene lista/loading/metricas locales y llama API del modulo. Las validaciones de formulario y helpers no se concentran en la page.

Zustand se usa para estado compartido: [auth BUSINESS](../src/views/businesses-app/module/auth/store/auth.store.ts), [auth PLATFORM](../src/views/platform/module/auth/store/platformAuth.store.ts), [suscripcion](../src/views/businesses-app/module/subscription/store/businessSubscription.store.ts), [carrito compras](../src/views/businesses-app/module/purchases/store/purchaseCart.store.ts) y [consulta precios](../src/store/priceChecker.store.ts). No existe un unico directorio de stores para todo el proyecto; tambien hay stores dentro del modulo.

## Transporte y UI

[src/api/axios.config.ts](../src/api/axios.config.ts) gestiona credenciales BUSINESS, header CSRF, refresh compartido y reintento unico; coordina errores de suscripcion/limites y expiracion de sesion. [platformAuth.api.ts](../src/views/platform/module/auth/api/platformAuth.api.ts) tiene instancia/interceptores propios, Bearer y refresh PLATFORM. Los contratos exactos de autenticacion estan centralizados en contracts; no mezclar instancias por conveniencia.

[components/ui](../src/components/ui) contiene componentes UI existentes, basados en Base UI; componentes de negocio viven cerca del modulo y layouts compartidos en [components](../src/components). [hooks](../src/hooks) contiene utilidades como useForm; [index.css](../src/index.css) importa Tailwind y define tema. Convenciones de formularios, errores y accesibilidad: [coding-rules](coding-rules.md). Niveles de evidencia: [testing](testing.md).

## Orders Admin F4

[Modulo Orders](../src/views/businesses-app/module/orders/index.ts) monta listado, nuevo, detalle y edicion bajo `/admin/orders`. Hooks separan consultas, datos maestros existentes, formulario e informacion de disponibilidad; no agrega stores globales. El formulario conserva snapshots al editar, usa Decimal.js y mantiene clave de create mientras el payload no cambie. Detalle aplica useCan por accion y solo ofrece el siguiente estado permitido; COMPLETED y CANCELLED son de lectura. La API usa exclusivamente la instancia BUSINESS y endpoints Orders F3/F5; no modifica backend ni publica Orders. Evidencia y limites: [F4 validation](../../docs/f04-orders-admin-frontend-validation.md).

## F6 — Conversion de pedido a venta

Desde detalle READY, CTA solo con orders.convert y sales.create. [OrderConversionDialog](../src/views/businesses-app/module/orders/components/OrderConversionDialog.tsx) es un checkout reducido Base UI con resumen Order read-only; reutiliza useSaleCashSession, usePaymentMethods, SalePaymentsSection y getDeliveryUsersForSaleRequest. Hook local valida pagos/balance Decimal y serializa solo caja/pagos/metadata de entrega al endpoint F5; no manda importes/productos/destinatario del pedido. Sin store nuevo ni POS duplicado.

Key/fingerprint estables para retry incierto; cambios de caja/pagos/metadata invalidan el intento y mutex bloquea doble submit/cierre durante proceso. Error conserva formulario; 409 exige refrescar Order antes de reintentar y deja bloqueado si falla refresh. Exito/replay reemplaza Order con response y muestra linkedSale; sales.view habilita Ver venta. COMPLETED y Sale CANCELLED nunca ofrecen reconversion. El pequeno ajuste compartido de pagos agrega labels/errores asociados, limites y disabled sin reescribir Nueva Venta. Gate backend real 11/11, build/lint aplicable y comprobaciones aisladas: [F6 validation](../../docs/f06-order-to-sale-frontend-validation.md); QA navegador pendiente.

## F7 — Proveedor Delivery y anulacion

DeliveryProviderFields/helper compartido por Nueva Venta, checkout Orders y AssignDeliveryDialog: sin asignar/cadete propio/tercero, con validacion y campos externos. El builder limpia campos incompatibles al cambiar modo; externalCost no entra en totales/pagos. La conversion sigue enviando solo metadata, sin reenviar destinatario/importe historico del Order. DeliveryProviderSummary y timeline muestran proveedor/costo/referencia explicitamente, conservando estados del backend.

Sales detail/list usan saleCancellationReason para explicar bloqueos conocidos; datos agregados del listado no prueban estado de cada settlement y backend sigue siendo autoridad. Cancelacion mapea codigos nuevos y legacy a mensajes claros. La UI de devoluciones/reembolsos se incorpora posteriormente en F9; F7 no agrega maestro de proveedores, users ficticios, pagos externos o store nuevo. [Validacion F7](../../docs/f07-delivery-providers-cancellation-validation.md).


## F9 — Returns & Refunds en detalle de Sale

[SaleDetailsView](../src/views/businesses-app/module/sales/components/details/SaleDetailsView.tsx) consulta Returns solo con sale_returns.view y mantiene su carga/error independientes de Sale. [useSaleReturns](../src/views/businesses-app/module/sales/hooks/useSaleReturns.ts) descarta respuestas viejas, conserva datos durante refresh y recibe el Return confirmado para ocultar Anular inmediatamente. Permiso create + view, Sale COMPLETED y saldos habilitan CTA; OUT y pagos PENDING/COLLECTED/cobertura insuficiente bloquean. Sin sidebar/ruta independiente ni estados nuevos de Sale.

Componentes [returns](../src/views/businesses-app/module/sales/components/returns) separan summary, historial, detalle inmutable, items y allocations. Dialog Base UI con scroll interno/footer visible, labels y errores asociados. GET detalle consume tercer endpoint F8. Preview [helper Decimal](../src/views/businesses-app/module/sales/helpers/sale-return.helpers.ts) usa total historico de linea/residual final; sigue siendo estimacion, backend autoridad. Formulario usa useForm local, permite gratuitos/fee-only, restock por linea y allocations contra pagos originales; auto inicialmente y manual editable, nunca otro metodo/deposito.

[useRegisterSaleReturn](../src/views/businesses-app/module/sales/hooks/useRegisterSaleReturn.ts) reutiliza caja actual; solo envia idCashSession si hay allocation cash. UUID/fingerprint estable en retry incierto, invalidado por edicion de payload/caja relevante; mutex y disabled durante POST/refresh. Cierre tras error conserva draft/key hasta reabrir; success/replay limpia y refresca Returns/Sale sin alterar estados localmente. Error saldo/concurrencia exige refresh antes de reintentar, bloquea si falla. Mensajes inesperados genericos; no muestra SQL. Sin backend/DB/stores/dependencias nuevas. [Contrato F8](../../docs/contracts.md), [validacion F9](../../docs/f09-returns-refunds-frontend-validation.md).

## F10.2 — Precios mayoristas administrativos

Mi Empresa extiende BusinessProfileCard/UpdateBusinessModal/useBusinesses y Zod existentes: politica enabled/minimum atomica, false/null al deshabilitar, errores inline/draft conservado y business.update para editar. Formulario usa minimo como string validado antes de transformar a number/null. Customers agrega Badge de tier/fecha sin controles ni escrituras comerciales en CustomerFormModal.

[useSales](../src/views/businesses-app/module/sales/hooks/useSales.ts) recibe negocio y lista Customers de hooks existentes. Conserva borrador de carrito/porcentajes y deriva modo/precios con [helpers puros Decimal](../src/views/businesses-app/module/sales/helpers/wholesale-pricing.helpers.ts), sin efectos que sincronicen otro estado de precio. Politica, cliente, productos y cantidades determinan effectivePricingType; cart renderizado y payload salen de la misma derivacion. Redondeo monetario por linea half-up; totales/payload comparten calculo de descuento. Sin motor nuevo de promociones ni store global.

ProductEntrySection reemplaza selector libre por indicador/motivo/progreso. El picker puede mostrar mayorista para un minorista que califica, pero solo exige precio mayorista en cada producto si el Customer ya es WHOLESALE. Linea sin precio detiene promocion del minorista; cambio a cliente mayorista conserva lineas incompatibles y bloquea submit con aviso, sin fallback ni borrado. Campos monetary temporales cero de una linea incompatible no habilitan una venta: el bloqueo debe resolverse explicitamente. Deposito conserva confirmacion de vaciado existente; refresh de productos no cambia cantidades ni elimina lineas, y descarta respuestas viejas.

Submit envia RETAIL/WHOLESALE explicitamente; SALE solo queda como enum visual legacy del picker. Conserva pagos manuales y balance; pago unico implicito se adapta. Mutex cubre validacion de caja/envio; UUID/fingerprint conserva intento sin cambios en red/500/concurrencia. Error pricing refresca negocio/cliente/productos, anuncia cambios y exige nueva confirmacion; fallo de refresh bloquea. Exito mayorista refresca Customers para reconocer promocion en la siguiente venta. Backend sigue siendo autoridad.

SaleDetailsView muestra precio historico: Minorista/Mayorista/No registrado, sin inferir desde cliente actual. POS requiere lectura business.view existente (incluida inicialmente para SELLER); no se amplian permisos. Sin backend/SQL/Orders/Returns/VITRUNO ni SalePrintDocument. [Evidencias](../../docs/f10-2-wholesale-pricing-admin-frontend-validation.md).

## Convención temporal UTC (2026-12-06)

Instantes ISO con zona se presentan con helpers/businessDate y zona BUSINESS explícita; filtros YYYY-MM-DD son civiles y viajan sin conversión del navegador. datetime-local BUSINESS se convierte a ISO una vez; SaaS usa UTC explícito. [Contrato y validación](../../docs/utc-normalization-validation.md).

## F2 comercial provisional

Módulo [commercial](../src/views/businesses-app/module/commercial) provisional: Route/PermissionRoute → page/hook → Axios BUSINESS; CRUD F1 y preview por selección, sin POS nuevo. Formularios por apertura, estado local y cache acotado aislado por tenant/usuario/permisos, sin store persistente ni costos en tickets. Gate bloqueado limita alcance a borradores/UI; nuevas activaciones/publicaciones deshabilitadas. [Evidencia](../../docs/f2-commercial-pricing-frontend-validation.md).

## F2 — Cierre de integración comercial

Nueva Venta conserva useSales/contexto/pagos/entrega y agrega CommercialPOSPanel, useCommercialQuote y adaptadores de intención/demanda. Quote servidor es autoridad; CommercialAttempt congela body/key en memoria para retry sin recotizar y usePendingCommercialSale protege navegación/reset mientras se resuelve. No store ni dependencia nueva. Modo legacy/Orders sin cambio de endpoint. Detalle consulta metadata/costos separados con permisos y scope de sesión; agrupación verificada y fallback físicos compartidos por A4. Returns sigue por detalle físico y ticket backend sin agrupación nueva. Activación interna habilitada con confirmación y publicación nueva retenida hasta catálogo compatible. [Evidencia y decisiones](../../docs/f2-commercial-pricing-frontend-validation.md).

## F2.1 — UX comercial operativa

CommercialThumbnail/CommercialQuantity compartidos por selección administrativa y carrito, lecturas privadas batch acotadas sin costo no autorizado. CommercialBundleDialog monta selector paginado al abrir y devuelve foco; CommercialPOSPanel mantiene identidad/orden de intenciones con filas desktop/cards mobile. Resumen y CommercialSaleReview ofrecen revisión explícita y revalidación antes del cobro, sin aceptación por efecto ni motor nuevo. Flags enabled/published independientes con manage/confirmación, sin condicionamiento UI a F3. Recuperación por sales.view apunta a /admin/sales/history. [Evidencias y restricciones](../../docs/f2-commercial-pricing-frontend-validation.md).

## F2.2 — Nueva Venta unificada

`CreateSalePage -> useSales -> usePosCatalog / projectPos / useExplicitPosQuote -> commercial-sales.api` conserva React/hooks locales y Axios BUSINESS. Precarga privada por depósito y búsqueda paginada, ambas condiciones/ofertas listas, cache acotado y demanda física compartida. Decimal.js calcula instantáneamente; no hay selector de modalidad ni quote por edición. La validación final se compara con proyección/revisiones/stock, se revisan cambios y se congela CommercialAttempt para retry exacto. Foco/frontera/refresco actualizan contexto; invalidación incluye economía del cache y protege respuestas tardías. Global neto solo BASE/MANUAL y línea también sobre oferta; combos con cliente. Detalle/impresión usa subtotal de cabecera persistido para respetar redondeo legacy/v2. [Contrato y límites](../../server/docs/commercial-pricing.md#f22--pos-unificado-versionado) · [validación real](../../docs/f2-commercial-pricing-frontend-validation.md#f22--pos-unificado-y-qa-real-2026-12-06).

## UX comercial F2.3

usePosCatalog conserva hasta24 páginas de combos con clave depósito/búsqueda/página, TTL30s limitado por próxima frontera del servidor; deduplica inflight y descarta respuestas obsoletas. Refresco explícito/contexto invalida. Diálogo controlado permanece montado para cierre y foco Base UI, agrega/edita A/B sin cerrar y calcula residual físico compartido con sueltos/combos; mínimo2 caracteres con debounce300ms, sin HTTP de carrito.

useBundleComponents es independiente del selector de promociones: depósito antes de resultados, cache contextual de hasta200 opciones, rehidratación por ids, cancelación y separación costo/scope; selección y cantidades guardadas viven en borrador, no se eliminan al cambiar depósito. Stock desconocido/error no se presenta como0. Depósito no se agrega al payload de la definición. La UI consulta caja al cargar/refrescar o tras rechazo confirmado, sin GET nuevo antes de quote/commit. [Evidencia F2.3](../../docs/f2-3-commercial-performance-validation.md).

## Búsqueda y cobro F2.4

usePosCatalog separa entidades (hasta600), páginas producto (hasta24), precarga de contexto y escáner. Query normalizada/página vive dentro del scope sesión/negocio/permisos/depósito; TTL30s o frontera servidor. Modal filtra por texto actual inmediatamente y ordena barcode exacto primero; debounce280ms solo remoto, cancelación al escribir/cerrar y guardas de generación. Precarga propia no puede ser cancelada por búsqueda. Remoto sigue paginado si cobertura inicial no está demostrada; selección explícita persiste entre búsquedas/páginas. Contexto nuevo remonta el picker y revalida stock, incluidos ceros.

projectPos agrega físicos/asignación Decimal para directExpectation, allowlist espejo del servidor con pruebas de equivalencia. CommercialSaleReview acepta proyección local antes del primer POST v3; quote v2 conserva revisión excepcional/manual. Respuesta incierta conserva CommercialAttempt; no fallback ni nueva clave. Sin store/dependencia nueva ni rediseño general. [Contrato y evidencia](../../docs/f2-4-commercial-performance-validation.md).

## F2.5 — Descubrimiento bajo demanda y editor dual

usePosCatalog ya no precarga búsqueda vacía ni deduce complete: load mantiene combos y rehidratación de IDs, escáner separado. Modal solo busca/renderiza desde2caracteres normalizados, reutiliza página fresca o filtra caché parcial mientras consulta; paginación solo de consulta vigente con más de una página. Controles y footer shrink-0, resultados flex/min-h-0, layout compacto a altura≤400px y scroll exterior alternativo≤280px. No espera a combos para escribir.

referenceDeposit compartido prioriza guardado activo/default activo/único; efectos de datos tardíos no pisan elección manual. Nuevo modo mantiene strings vacíos como automático sin persistir la suma, y overrides explícitos hasta reset. CommercialDualFigures separa ambos tiers y ahorro condicional, ocultando costos por permiso. Proyección física local usa maestros del tier en CUSTOM_PRICES y expectedEconomy refleja campos nuevos sin referencia. [Evidencia F2.5](../../docs/f2-5-sales-dual-bundles-validation.md).
