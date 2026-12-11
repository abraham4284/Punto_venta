# Contrato comercial — F1, Cajora F2/F2.2 y VITRUNO F3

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

**Contrato v1 (conservado):** descuento existente por línea permitido en BASE/MANUAL. PROMOTION/BUNDLE protegidos, sin acumulación automática; no existe descuento global nuevo. F2 debe distribuir cualquier descuento solo entre líneas normales y enviar esos discounts explícitos, nunca afectar protegidas ni restar discountTotal otra vez. Redondeo HALF_UP; sumas exactas con Decimal (core precisión60), importes hasta 9e12, dos decimales. Un carrito pesable cuya suma de líneas redondeadas no coincide con cabecera se rechaza con LINE_ROUNDING_CONFLICT en este contrato, sin reinterpretar legacy. Precio de combo no representable con unitarios positivos/centavos se rechaza en gestión/preview/quote y se marca inelegible en público, no se fuerza un cobro distinto. Cada cantidad se valida nuevamente al cotizar.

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

## F2.2 — POS unificado versionado

F2.2 extiende runtime backend/client sin SQL nuevo. La sección v1 anterior describe el contrato conservado; Nueva Venta envía `pricingVersion:2` y no requiere opt-in. F3/catalogo-web, publicación real, Orders y `/sales` permanecen separados.

### Entrada y economía v2

Quote/commit conservan rutas y `sales.create`. JSON estricto: `pricingVersion:2`, `idDeposit`, `idCustomer|null`, `pricingType`, `globalDiscountPercent` (0..100, hasta2 decimales), `deliveryFee`, `items` PRODUCT/BUNDLE con `quantity`, `mode`, `manualUnitPrice?`, `lineDiscountPercent`. El campo monetario `discount` pertenece a v1 y se rechaza en v2; no inferir versión por campos faltantes. BUNDLE entero/AUTO, sin override ni descuento. Cada par kind/id es único en v2 (la UI acumula su cantidad); v1 conserva su validación anterior. Máximo100 intents/físicos, cantidad hasta1e6, dinero hasta9e12.

El servidor expande demanda física una vez y resuelve RETAIL/WHOLESALE por política y cliente activos; AMOUNT usa maestros wholesale, QUANTITY solo unidades UNIT. Contempla el combo propuesto para primera compra calificadora. Commit exige el tier revalidado y conserva ascenso transaccional existente. Consumidor final recibe RETAIL/ofertas y no puede vender combos; `COMBO_CUSTOMER_REQUIRED` en quote y commit v1/v2 nuevos, después del replay confirmado y antes de efectos económicos. Preview administrativo no exige cliente.

Decimal.js clone precisión60/HALF_UP. Por producto: gross=round2(efectivo×cantidad); línea=round2(gross×porcentaje/100); global=round2((gross−línea)×global/100) únicamente BASE/MANUAL. Oferta aplica antes de línea; PROMOTION excluye global; BUNDLE excluye ambos. Ejemplos: 17000−1700−1530=13770; maestro10000/oferta9000/línea5%=8550; combo49×2+suelto20=118. Subtotal suma gross redondeado por físico, descuentos almacenados explícitos y total=subtotal−discountTotal+envío. `promotionSavings` es informativo; no se vuelve a restar. V2 usa validación interna Sales con suma por físico para pesables; dos físicos 0.03×0.50 quedan 0.02+0.02=0.04, confirmado en MySQL/procedure vigente sin DDL ni cambio de SQL. Detalle/A4 consume el subtotal almacenado en la cabecera para respetar ambos contratos y no recalcular históricos. V1/legacy conservan su fórmula de cabecera.

Respuesta v2 añade `pricingType`, `breakdown` por intención y `productLabels` sin costos. Breakdown permite contrastar precio, origen, ahorro promocional, descuento línea/global y neto sin que el browser replique el reparto F1. Físicos y snapshots siguen siendo la única persistencia económica. Fingerprint v2 incluye versión/porcentajes/contexto deliberado; v1 mantiene su shape y replay, sin reloj/firma dinámica. Bajo costo requiere aceptación; error confirmado permite nuevo intento revisado, resultado incierto mantiene cuerpo/UUID exactos sin cotizar de nuevo.

### Precarga privada y refresco

`GET /api/sales/pos/products` bajo `sales.create`; `GET /api/sales/pos/bundles` exige también `bundles.view`. OWNER conserva permiso implícito; SELLER sin grant puede leer productos y no combos, demostrado por HTTP real. Query estricta idDeposit/page/limit/search/ids, máximos100 registros/IDs y search150. DTO producto: ID/nombre/barcode/imagen/unidad/modalidad/actividad/depósito/stock, maestros y efectivos RETAIL/WHOLESALE, oferta/revisión/ventana/razón y reloj/frontera. DTO combo: definición habilitada/vigente, componentes con esos DTOs, precio/eligibilidad por tier, capacidad por depósito y hasActiveBundles global. No incluye costos ni márgenes. No usa catálogo público ni obliga a published=true.

Se filtra en SQL antes de COUNT/LIMIT; definiciones/componentes/productos/ofertas/stock se leen en batch, en REPEATABLE READ sin locks de escritura de quote. Commit conserva locks/revalidación/idempotencia Sales. La frontera global de combos detecta inicios futuros aunque no haya resultados vigentes. No-store y Server-Timing con duración/conteo de consultas de datos; no cuenta begin/commit, SET de sesión ni conexiones como lecturas de datos. No garantiza una latencia productiva por un resultado local.

Client conserva cache acotado por depósito (600 productos,150 definiciones), prioriza seleccionados y resultados recientes, usa componentes ya recibidos al agregar y rehidrata seleccionados en batch al refrescar. Búsqueda/paginación reales; barcode no cargado se consulta antes de agregar. Añadir, cantidad, override, descuento, quitar y vaciar no llaman quote/preview. Foco refresca política/clientes/catálogo en bloque; frontera y botón refrescan lecturas. No polling ni quote reactivo por edición. La proyección usa reloj servidor; el reloj del browser solo programa el siguiente refresco.

Al registrar se compara la proyección completa y se revisa cualquier cambio; el quote no reserva. Cache económico actualizado invalida quote/aceptación anterior. Vaciar o quitar última línea reinicia totales/porcentajes/drafts/consentimiento/importes de pago/envío, preservando contexto/catálogo. Intento incierto bloquea edición/navegación y solo permite retry exacto en la misma pestaña.

### Operación, evidencia y límites

[Validación F2.2](../../docs/f2-commercial-pricing-frontend-validation.md#f22--pos-unificado-y-qa-real-2026-12-06). Backend/frontend deben promoverse juntos: frontend nuevo contra backend anterior no conoce v2/precarga. Mantener campañas web apagadas hasta consumidor F3 compatible. No SQL/migración a ejecutar por F2.2; no otorgar grants por esta fase. Rollback coordinado a frontend/backend anteriores conserva históricos v2 físicos/snapshots, sin borrarlos ni recalcularlos. La nueva prohibición anónima se pierde si se revierte el runtime backend: evaluar antes del rollback. No se hizo deploy ni Git de escritura.

El error específico reportado de Combo Perfumería / Laly no tiene status/code capturado ni autorización para inspeccionar esos datos operativos. WHOLESALE_REQUIRED era una hipótesis, no una causa demostrada. Se corrigió preview AUTO_WHOLESALE→WHOLESALE, tier de promoción y mensajes seguros; la reproducción equivalente aislada pasa. El caso original sigue pendiente de contraste operativo, sin afirmar diagnóstico de SQL/hosting.

## F2.3 — Menos viajes y contexto administrativo

Supersede únicamente detalles de ejecución anteriores: prepare reutiliza política/cliente ya validados en la misma transacción; la guarda mayorista final Sales permanece. Cada detalle sigue llamando al procedure y recoge su ID real. Snapshots se insertan parametrizados en lotes de hasta50 filas o64KiB JSON UTF-8 (una fila individual puede superar el umbral), en la misma transacción antes de pagos. Sin cambio de asignación Decimal, snapshot ni fingerprint.

Notificaciones comerciales reciben IDs físicos únicos una vez, después del commit y antes de responder. Transacción independiente bloquea productos ordenados, depósito compartido y stock actual ordenado, resuelve keys incompatibles en lote y consulta destinatarios una vez si requiere alertas. Usa sp_notifications_create existente secuencialmente, con metadata/dedupe vigentes; normal no consulta destinatarios. Un retry por deadlock/lock-timeout; resto de fallos se absorbe con log acotado. Replay no repite avisos. Sin outbox, una caída poscommit puede perder el aviso: no hay garantía de recuperación durable. Otros callers de un producto usan este mismo helper por unidad.

Respuesta Sale + metadata comercial usa una conexión poscommit secuencial; omite existencia redundante solo después de leer la Sale del tenant. Endpoint HTTP de detalles conserva su comprobación. OPEN_CASH_SESSION_REQUIRED conserva 409 específico; resto de rechazos/re-cotización sin cambio.

GET /api/bundles/component-products es lectura administrativa independiente de POS bajo bundles.view + products.view: depósito obligatorio, maestros y stock contextual, costo protegido, ids guardados con incompatibilidades visibles; no cambia definición global. [Contrato](../../docs/contracts.md#f23--lectura-administrativa-de-componentes-y-observabilidad) · [Mediciones y gate](../../docs/f2-3-commercial-performance-validation.md).

## F2.4 — Expectativa directa y lecturas POS

pricingVersion3 en commit reutiliza resolver económico v2/prepare/createSaleWithinTransaction y guarda mayorista final; quote sigue v1/v2. expectedEconomy version1 es allowlist canónica de breakdown, físicos/snapshots económicos sin costo ni reloj, reglas/revisiones/composición, disponibilidad, envío y totales. Se valida estrictamente y compara tras resolver una vez bajo locks, antes de toda escritura Sales. Rechazo rollback del claim; no se persisten snapshots del cliente. Huella nueva contiene expectativa y hash de intención v2 etiquetado con versión3, sin cambiar algoritmos viejos. Replay sigue primero. [Contrato y códigos](../../docs/contracts.md#f24--confirmación-directa-aditiva-y-búsqueda-pos).

Frontend actual replica exclusivamente proyección física/centavos con equivalencia probada para poder revisar localmente; esto supersede la descripción F2.2 que evitaba reparto en browser. No decide vigencias ni autoriza cobro. Cambios requieren revisión y puede usar quote v2 excepcional después de rechazo confirmado; cuerpos/keys inciertos permanecen exactos. Respuesta Sale histórica se relee como F2.3: se conserva para fiabilidad/replay, no se inventa DTO desde borrador.

POS lee barcode desde productos ya recuperados; no SELECT separado. Primer stock([],depósito) valida pertenencia/actividad; segundo stock(ids,false,true) omite únicamente esa comprobación dentro de la misma lectura consistente. Commit y demás callers conservan validación/locks por defecto. Sin SQL nuevo ni reducción de barrera UTC. [Validación enfocada F2.4](../../docs/f2-4-commercial-performance-validation.md).

## F2.5 — CUSTOM_PRICES y referencia administrativa

CRUD agrega referencia nullable tenant-safe y overrides por tier. Base por tier sin promociones, override|null automático; representación/costo/inversión validados en backend. Para CUSTOM_PRICES allocate pondera el tier efectivo y snapshot captura overrides; para modos previos misma forma y reparto. idReferenceDeposit se excluye siempre de snapshot; update solo de referencia no aumenta revision económica. Expectativa v3 incorpora campos duales únicamente en modo nuevo. Replays viejos preceden a resolución como antes.

Público mantiene legacy exacto sin cuarto modo ni campos nuevos; contractVersion2 incluye modo canónico y commercialSavings. No confiar en parser externo sin actualizarlo. Stock público permanece global por depósitos activos completos, referencia no lo restringe. Maestro cambiado no sobrescribe override; inversión sobrevenida advierte y no anuncia ahorro comercial. Referencia/overrides omitidos en update conservan; null explícito borra/restablece. [Contrato y ejemplos](../../docs/contracts.md#f25--referencia-administrativa-y-precios-duales) · [011/rollout](../../docs/database.md#f25--migración011-de-combos-duales-vigente) · [Gate](../../docs/f2-5-sales-dual-bundles-validation.md).

## F2.6-A — Lecturas de búsqueda

POS general conserva filtros/DTO/RR/UTC y100 registros: consulta página explícita con LEFT JOIN stock único por tenant/producto/depósito, COUNT sin multiplicación y promociones batch. No relectura products p.* ni stock aparte;4 queries de datos con resultados. Bundles y commit no cambian. `posProduct` es el único mapper de precios para ambas rutas.

GET /api/sales/pos/products/by-barcode requiere sales.create y query estricta depósito+barcode string≤100. Candidato indexado, comparación final case sensible con trim, LIMIT2 defensivo, sin COUNT/nombre/paginación.3 queries con producto,2 sin coincidencia; agotado se devuelve con stock0; errores de depósito/tenant no equivalen a found:false. [Contrato detallado](../../docs/contracts.md#f26-a--búsqueda-exacta-pos-y-búsqueda-pública).

Público tokeniza≤8 términos AND, conserva campos/DTO, ranking single-term y stock global; múltiples priorizan nombre, literalización de wildcards. Actualización mínima de procedure por operador, sin migración de schema. [Mediciones reales, pruebas y rollback](../../docs/f2-6a-search-backend-validation.md). Frontend/scanner actual se integrará en F2.6-B.
