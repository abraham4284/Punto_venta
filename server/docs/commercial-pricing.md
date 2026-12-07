# F1 — Contrato comercial para Cajora F2 y VITRUNO F3

Implementación backend en `dev` sobre 5930181. Sin cambios en client/ ni catalogo-web. [Evidencias y límites](../../docs/f1-commercial-pricing-backend-validation.md). F1 no habilita campañas operativas antes de desplegar/validar consumidores compatibles. Las definiciones nacen disabled/unpublished. No es autorización para ejecutar SQL ni desplegar.

## Rutas y permisos

Todas las rutas privadas heredan BUSINESS autenticado, cambio de contraseña completado, suscripción operativa, tenant `req.user.idBusiness` y actor `req.user.idUser`. Body/query no elige tenant ni actor. JSON estricto; errores de validación por campo. Respuesta `{status:true,data}` (CRUD agrega message). Listas SQL `{items,pagination:{page,limit,totalRecords,totalPages}}`, page >=1, limit 1..100/default20, search hasta150. IDs INT positivos.

| Rutas | Permiso |
| --- | --- |
| GET /api/bundles y /:id | bundles.view |
| POST /api/bundles, PUT /:id, DELETE /:id | bundles.manage |
| GET /api/product-promotions y /:id | product_promotions.view |
| POST /api/product-promotions, PUT /:id, DELETE /:id | product_promotions.manage |
| GET /api/bundles/:id/preview y /api/product-promotions/:id/preview | permiso view correspondiente + commercial.costs.view |
| POST /api/sales/commercial-quote y /api/sales/commercial | sales.create |
| GET /api/sales/:id/commercial-details | sales.view |
| GET /api/sales/:id/commercial-costs | sales.view + commercial.costs.view |

OWNER tiene acceso implícito; ADMIN recibe view/manage de definiciones. Costos: OWNER únicamente por defecto; otros usuarios requieren ALLOW explícito del permiso nuevo. SELLER conserva sales.create/view según grants existentes, sin acceso a costos ni gestión por defecto. No se resetean overrides personalizados en migración 010. No ejecutar seed completo en una DB existente.

PUT reemplaza la definición completa; activar/publicar/desactivar se realiza enviando el mismo contrato con enabled/published explícitos. DELETE archiva lógicamente (ambos false), no borra registros/snapshots; puede reactivarse por PUT validado. No PATCH parcial ni borrado histórico. List/get no exponen costos. Preview lleva query `idDeposit` y `pricingType=RETAIL|WHOLESALE` (default RETAIL). Una definición inválida conserva su identidad; preview/quote explica BASE_PRICE_MISSING / BUNDLE_COMPONENT_UNAVAILABLE, sin fabricar precio.

## Definiciones

Promoción individual, POST/PUT:

```json
{
  "idProduct": 101,
  "tier": "WHOLESALE",
  "mode": "FIXED_PRICE",
  "value": 13000,
  "enabled": false,
  "published": false,
  "startsAt": null,
  "endsAt": "2026-12-15T03:00:00Z",
  "showCountdown": true,
  "confirmBelowCost": false
}
```

RETAIL/WHOLESALE son reglas independientes: 17000/14000 maestros y oferta wholesale13000 dejan retail17000; descuento real 7,14%. PERCENTAGE acepta >0 y <100, dos decimales, redondeo HALF_UP a centavos. FIXED_PRICE positivo y estrictamente menor que maestro vigente del tier. Si base baja y deja de ser oferta válida, se omite automáticamente y preview informa motivo. No se reescriben maestros. Solapamiento habilitado de mismo negocio/producto/tier prohibido, incluidos extremos abiertos; intervalos adyacentes sí. Sin cron.

Fechas: ISO con zona obligatoria, normalizadas UTC a precisión DATETIME(0). Inicio inclusivo/fin exclusivo; null/null sin plazo, solo fin inmediato al habilitar, solo inicio sin vencimiento. 14/12 inclusive local termina 15/12 03:00Z. Countdown requiere fin; default false. Estado derivado DISABLED/SCHEDULED/ACTIVE/EXPIRED. published controla publicación web, enabled controla disponibilidad administrativa; un draft nunca se aplica. Preview devuelve oferta vigente y plannedOffer hipotética para evaluar borrador/programación sin activarlos, base/effective/savings, costo, grossProfit, marginPercentage y markupPercentage; costo cero → markup null. Advertencias BELOW_COST/ZERO_MARGIN/RETAIL_BELOW_WHOLESALE. Confirmación explícita si una definición queda bajo costo.

Combo POST/PUT:

```json
{
  "name": "Combo de ejemplo",
  "slug": "combo-de-ejemplo",
  "description": null,
  "imageUrl": null,
  "mode": "FIXED_PRICE",
  "fixedPrice": 49,
  "components": [{"idProduct":101,"quantity":2},{"idProduct":102,"quantity":1}],
  "enabled": false,
  "published": false,
  "startsAt": null,
  "endsAt": null,
  "showCountdown": false,
  "confirmBelowCost": false
}
```

1..30 componentes únicos, cantidades enteras 1..1000000, UNIT/STOCK y producto/categoría activos del mismo tenant; sin anidados. Slug `[a-z0-9]+(-[a-z0-9]+)*`, único por negocio; imagen HTTP(S) opcional con URL existente, sin nuevo pipeline. No se genera un producto ni fila de stock de combo. AUTO_RETAIL usa suma minorista maestra y conserva ese modo en venta WHOLESALE (warning si es peor). AUTO_WHOLESALE usa suma mayorista y exige WHOLESALE. FIXED_PRICE usa importe fijo accesible a RETAIL; no cambia por costos/bases ni recibe otra promo. AUTO requiere fixedPrice=null. WHOLESALE exige precios maestros wholesale válidos de todos los componentes incluso si fijo. Referencias de reparto: RETAIL para fijo/AUTO_RETAIL, WHOLESALE para AUTO_WHOLESALE.

Precio/costos/disponibilidad se calculan al consultar, no se congelan en la definición. Preview muestra suma retail/wholesale (null si falta base), efectivo, costo estimado de catálogo, ganancia/margen/recargo y capacidad del depósito elegido; bajo costo requiere consentimiento. No FIFO ni contabilidad neta. Maestro/categoría/deposito que dejan de ser aptos impiden vender/publicar, sin borrar definición.

## Quote y commit directo opt-in

Quote sin efectos, ejemplo:

```json
{
  "idDeposit": 3,
  "idCustomer": null,
  "pricingType": "RETAIL",
  "items": [
    {"kind":"BUNDLE","id":1,"quantity":2},
    {"kind":"PRODUCT","id":101,"quantity":1,"mode":"AUTO","discount":0}
  ],
  "deliveryFee": 0
}
```

El servidor devuelve `asOf` ISO UTC, `signature`, `canCommit`, `lines` físicas y commercialSnapshot (sin costo), `demand`, `availability`, `subtotal`, `discountTotal`, `total`, `warnings`. Máximo 100 intents y 100 líneas físicas expandidas. Cada PRODUCT admite AUTO (base/oferta vigente) o MANUAL + manualUnitPrice explícito; manual tiene prioridad y no se etiqueta promoción. BUNDLE solo AUTO, quantity entera, sin override ni descuento adicional. No se aceptan composición/costo/tenant/precio promocional enviados por cliente. Se valida unidad/cantidad y stock agregado; quote insuficiente devuelve canCommit=false/warning, sin reservar.

Para confirmar POST /api/sales/commercial, header Idempotency-Key UUID, repetir intención y agregar:

```json
{
  "idCashSession": 4,
  "expectedSignature": "<signature exacta recibida del quote>",
  "expectedTotal": 118,
  "acceptBelowCost": false,
  "payments": [{"idPaymentMethod":1,"amount":118,"status":"CONFIRMED"}],
  "delivery": null,
  "observation": null
}
```

Este segundo JSON es una extensión del primero, no un body completo independiente. La signature es referencia comparada contra resolución servidor, no token de autorización ni precio aceptado del cliente. Incluye identidad/regla/revisión/composición/precios/asignación/descuentos/envío y disponibilidad relevante; excluye reloj y costo dinámico. No vence por tiempo arbitrario: si cambia oferta, vence, definición o stock, 409 COMMERCIAL_REQUOTE_REQUIRED sin efectos. Cambiar solo costo no cambia precio: se captura costo actual y exige acceptBelowCost si corresponde. Reenviar tras perder respuesta devuelve venta original antes de leer precios/stock actualizados.

Descuento existente por línea permitido en BASE/MANUAL. PROMOTION/BUNDLE protegidos, sin acumulación automática; no existe descuento global nuevo. F2 debe distribuir cualquier descuento solo entre líneas normales y enviar esos discounts explícitos, nunca afectar protegidas ni restar discountTotal otra vez. Redondeo HALF_UP; sumas exactas con Decimal (core precisión60), importes hasta 9e12, dos decimales. Un carrito pesable cuya suma de líneas redondeadas no coincide con cabecera se rechaza con LINE_ROUNDING_CONFLICT en este contrato, sin reinterpretar legacy. Precio de combo no representable con unitarios positivos/centavos se rechaza en gestión/preview/quote y se marca inelegible en público, no se fuerza un cobro distinto. Cada cantidad se valida nuevamente al cotizar.

Reparto de combo: pesos cantidad física × maestro de referencia, piso en centavos + mayores restos; desempate idProduct ascendente. Por componente se dividen unidades en hasta dos precios centesimales positivos; sin descuento contable artificial. Misma suma neta exacta, grupos separados de sueltos aunque compartan idProduct. Ejemplo 49 con A×2 y B×1 (bases20/20): A16,33 + A16,34 + B16,33. Dos combos suman98; suelto20 →118. El grupo es metadata, nunca otro ingreso ni descuento de stock. Límite físico100 se comprueba antes de escribir.

WHOLESALE reutiliza las validaciones existentes: cliente obligatorio, negocio/política activos, cliente existente/manual no repite mínimo. AMOUNT = cantidades físicas × maestro wholesale previo a promos/manuales/descuentos/envío; QUANTITY = UNIT reales, sin duplicar agrupación. Dos combos de5 unidades cuentan10. Quote valida con locks sin promover cliente; ascenso solo dentro de la venta confirmada y se revierte con cualquier fallo.

## Idempotencia, locks e históricos

Claim único `(idBusiness,idempotency_key)` serializa carreras comerciales. Huella estable de intención normalizada (items ordenados por intención/grupos, manual, descuentos, contexto, pagos/delivery/importes esperados/consentimiento), sin expectedSignature/clock/costos actuales. El orden de intents forma parte de la intención para conservar grupos; F2 debe preservarlo al reintentar. Mismo request devuelve sale y snapshots originales aunque expire/cambie campaña, stock o medianoche; diferente intención con misma clave →409. No reutiliza venta legacy/Order; esos caminos rechazan clave de venta comercial. Legacy mantiene su semántica previa de replay por clave, sin inventarle fingerprint.

Orden: claim por clave; caja (commit), cliente y política BUSINESS; definiciones de combo/componentes por ID; productos/categorías por ID, promociones, depósito activo y stock por producto; checks mayoristas; Sales compartido (cabecera/detalles/pagos/delivery/snapshots). Admin serializa edición/solapamientos con lock estable business exclusivo antes de definición/producto; quote/commit mantiene compartido sobre business. Productos se bloquean antes de capturar precio/costo. Errores/deadlock/timeout revierten y devuelven conflicto reintentable; no afirmar que estos locks pasaron el motor hasta el gate real. Reutiliza createSaleWithinTransaction, sin commit interno. Un único now del servidor para resolución y fecha/número. Notificaciones poscommit por producto físico único, nunca por grupo; error de respuesta poscommit se recupera por clave.

sale_details mantiene economía física y recibe unit_cost_snapshot del catálogo bajo lock en TODA nueva alta (legacy/nueva/Order→Sale), no del cliente. Históricos existentes NULL = desconocido; no backfill. sale_commercial_lines congela origen/base/regla/vigencia/grupo/composición; JSON no se recalcula al leer. Importe efectivo/asignación está en cada detalle y costo histórico en su columna; costo de grupo se deriva de esas mismas filas, sin un segundo asiento económico. LEGACY no se reclasifica como manual por diferencia de precio. commercial-details expone metadata allowlist sin costo; commercial-costs agrega costo unitario/total bajo permiso. GET /sales/:id legado conserva sus líneas físicas y contratos; F2 combina ambos para agrupación visual.

Devolver por idSaleDetail y cantidad permite componente individual; neto realmente pagado y cap original F8, sin reembolso por maestro ni precio total duplicado. Última cantidad consume resto legítimo, restock/caja/pagos y veto a anular tras devolución conservados. Anular revierte solo físicos y conserva snapshots. Ticket backend muestra físicos/importes correctos, agrupación visual queda para F2. Dashboard suma solo cabeceras, sin nueva métrica ni metadata comercial.

Orders queda legacy: creación/edición/precios pactados/conversión/replay conservados; conversión captura costo pero no revaloriza con ofertas nuevas. No acepta combos/promos con metadata ni genera reservas. Extender Orders comercial requiere fase explícita, no enviar este body a /orders.

## Público y F3 (solo preparación de contrato)

GET /api/public/catalog/products y /products/:slug mantiene maestros price/priceSale/priceWholesale, unitType, imágenes, search/relevancia/paginación. Agrega por producto `asOf`, `nextPriceChangeAt` y `promotions:{retail,wholesale}`; cada valor null u `{idPromotion,originalPrice,effectivePrice,discountPercentage,startsAt,endsAt,showCountdown}`. Sola consulta batch de promociones por página, sin N+1. nextPriceChangeAt incluye la próxima frontera publicada aunque la regla aún no empiece; nunca expone valor de futura oferta ni drafts. Consumidor debe respetar política wholesaleEnabled del catálogo, no inferir condición de un cliente anónimo.

GET /api/public/catalog/bundles y /bundles/:slug usa el negocio PUBLIC_CATALOG_BUSINESS_SLUG, nunca uno elegido en query. Misma paginación/search; solo enabled/published y vigencia actual, todos los componentes/categorías válidos. No publicado/futuro →404 en detalle; agotado permanece con stockAvailable=0/out_of_stock. DTO: identidad/nombre/slug/imagen/descripcion/mode, componentes id/slug/nombre/imagen/quantity, stockAvailable y prices.retail/wholesale `{eligible,effectivePrice,savings,reason,warnings?}` más vigencia/countdown. eligible indica aptitud estructural del tier/política, no autorización de un comprador; WHOLESALE lleva CUSTOMER_QUALIFICATION_REQUIRED y wholesaleIsEstimate=true. Sin costos/márgenes/depósitos/actor/claves privadas/otros tenants.

Capacidad por depósito activo completo = min floor(max(stock,0)/qty), faltante0. Público suma capacidades por depósito, nunca min de sumas globales. A solo en depósito1 y B solo en2 →0 combos. Compartir componentes entre combos/sueltos no garantiza disponibilidad conjunta. Query de stock es batch por componentes de página, no N+1. Lista/detalle de combos usa una transacción de lectura consistente REPEATABLE READ (solo esa transacción), preservando el orden de página y evitando mezclar definición publicada con componentes privados de una edición concurrente. Confirmación administrativa exige un depósito real y demanda conjunta bajo lock; no promete entrega dividida ni traslado.

Todas las rutas catalog responden Cache-Control:no-store: asOf/nextPriceChangeAt son informativos y no autorizan cache compartido obsoleto. El frontend/SSR/CDN externo debe respetarlo, purgar cualquier cache anterior y revalidar con servidor al retomar/antes de generar WhatsApp y al cruzar una frontera. Para combos nextPriceChangeAt refiere resultados de la página; no-store evita retener futuras publicaciones fuera de ella. Sin endpoint público de venta/Order/quote de carrito mixto en F1: F3 reconsulta listado/detalle para precios orientativos y comunica confirmación final de stock/cliente/depósito por operador. No garantía de stock conjunto global, ni PII, reservas o pedidos por clic.

## Errores y handoff

400 VALIDATION_ERROR (errors por campo), reglas comerciales/cantidades/precios no representables; 401/402/403 heredados de auth/suscripción/permisos; 404 NOT_FOUND/CATALOG_UNAVAILABLE; 409 PROMOTION_OVERLAP, COMMERCIAL_REQUOTE_REQUIRED, BELOW_COST_CONFIRMATION_REQUIRED, IDEMPOTENCY_KEY_CONFLICT, COMMERCIAL_RETRY_REQUIRED, COMMERCIAL_UNIQUE_CONFLICT; 500 INTERNAL_ERROR sin SQL/secretos. Requote exige nueva lectura/confirmación explícita, no cobrar otro precio automáticamente. Errores de unicidad no se convierten en replay genérico.

F2 consume CRUD/preview/quote/commit, estados, warnings y detalles agrupados. F3 solo tras backend + frontend administrativo validados; catálogo externo no se modificó. No campañas antes de ambos consumidores compatibles. F2 no tiene SQL adicional previsto, sujeto a nuevos requisitos; no se garantiza F3 sin validar sus consumidores/cache y checkout WhatsApp. Sin envíos bonificados, nueva métrica, stock reservado, cupones ni atribución.

## Actualización operativa F2 — 2026-12-06

El contexto aportado por el operador informa DEV `fa1e27e6fdf4788d54d6f70db861555b10a0163a`, QA `324c023833c2c3d87a4411977f25a4c868ada9ba`, MASTER `67ba5cd5d72263868d0ca7de5ca2fe3d87f9355a`, árbol común `72d86bb26960767d530769df3f33a555b0d11e00`, PR #200/#201 promovidos y Railway SUCCESS de Cajora API/frontend/API VITRUNO a las 21:23 UTC (18:23 Argentina). F1 **DEPLOYED / DB SYNCHRONIZED** Local/Test-QA/Producción con 010 + sales.sql según operador; no es verificación independiente de DB ni una consulta remota de Codex. Checkout inicial F2 limpio en dev/fa1e27e sí inspeccionado.

Gate real F1 resuelto y ejecutado el 2026-12-06: **21/21 PASS** en MySQL **8.0.33**, `127.0.0.1:3306`, `NODE_ENV=test`, DB exacta `punto_venta_integration_test`. El bloqueo inicial de configuración se resolvió con el perfil local existente, corroborado por el operador; credenciales solo en memoria, sin modificar .env ni crear .env.test. Preflight de la suite validó sesión UTC +00:00/driver Z, tablas, columna de costo, constraints/índices, cinco permisos, cuerpos/firmas Sales 14/9 y plan activo. Incluye HTTP autenticado, legacy, concurrencia/idempotencia, devoluciones/anulación y cinco EXPLAIN. Cleanup de fixtures UUID aprobado; postflight independiente: cero tenants/usuarios commercialtest y FK checks=1. Sin DDL/reset/migraciones, conexión remota ni datos productivos. Los gates históricos UTC y smokes externos no se certifican por este resultado.

F2 implementa el CRUD/UI independiente provisional solicitado por el operador. El gate F1 ya no bloquea: está aprobado. Nueva Venta comercial, agrupación histórica, costo histórico en detalle e impresión siguen pendientes de implementación; F2 completa todavía no está entregada ni lista para promoción. No activar campañas reales con consumidores incompletos. [Evidencias y alcance pendiente](../../docs/f2-commercial-pricing-frontend-validation.md).

## Handoff F2 — cierre funcional 2026-12-06

F2 frontend ya consume quote/commit opt-in dentro de Nueva Venta, metadata/costos históricos y agrupación A4. Administración permite enabled interno confirmado y retiene publicación nueva en web como guarda UX hasta F3; el backend conserva su contrato. Global comercial deshabilitado, descuentos solo BASE/MANUAL, replay en memoria de pestaña con body/key congelado; ticket backend permanece físico. Orders legacy y Returns por idSaleDetail conservados. Gate F1 previo21/21 no repetido. Smoke F2 autorizado HTTP/MySQL3/3 con cleanup cero residuos; QA UI con mocks separada. READY FOR QA frontend, sin promoción a master ni E2E navegador+API acreditado. [Evidencia F2](../../docs/f2-commercial-pricing-frontend-validation.md). F3 externo no implementado.

## Handoff F2.1 — disponibilidad UI independiente (2026-12-06)

La UI permite ambos sentidos de enabled/published con manage y confirmación puntual; defaults false e independientes. Se retiró la guarda UX previa por F3, sin alterar este contrato: exposición pública sigue requiriendo enabled+published, vigencia y elegibilidad. Publicación configurada no acredita render del catálogo conectado. Se recomienda mantener campañas reales apagadas hasta F3 compatible. Cajora conserva quote/commit, permisos, snapshots y replay; nuevo diálogo de revisión y miniaturas son presentación. Ningún gate/DB nuevo ejecutado: evidencias previas21/21 y3/3 se preservan. [Validación F2.1/gate UI+API pendiente](../../docs/f2-commercial-pricing-frontend-validation.md). F3 no implementado.
