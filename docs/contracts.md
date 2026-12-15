# Contratos entre componentes

Fuente principal de contratos transversales. Internos: [client](../client/docs/architecture.md) y [server](../server/docs/architecture.md). Preservar formatos del endpoint concreto; no existe un contrato global uniforme.

## HTTP y contextos

| Limite | Uso |
| --- | --- |
| `/api/*` | Operacion BUSINESS y rutas de sesion/contexto del negocio; los prefijos especializados se montan antes. |
| `/api/platform/*` | Administracion SaaS y sesion PLATFORM, separadas del negocio. |
| `/api/public/*` | GET de catalogo publico, sin autenticacion administrativa. |

La SPA usa `/admin/*`, `/platform/*` y home; esas rutas de navegador no son prefijos HTTP de API. `VITE_BACKEND_URL` define baseURL Axios en build; los requests del frontend agregan rutas relativas como `/customers` o `/platform/dashboard`. Verificar el valor configurado y no agregar/quitar `/api` por suposicion.

### Sesion y headers

- BUSINESS: cookies HttpOnly de backend; `requireAuth` acepta `access_token` de cookie, no Bearer para rutas de negocio. Axios envia credenciales, refresh por `/refresh`, inicializacion `/me`; login/register/refresh/logout se excluyen del reintento automatico de 401.
- PLATFORM: Axios propio usa `platform_access_token` de localStorage como `Authorization: Bearer ...`, con credenciales y refresh `/platform/auth/refresh`. Backend prioriza cookie `access_token` si existe y usa Bearer como alternativa en rutas platform; no intercambiar tokens BUSINESS/PLATFORM ni extrapolar almacenamiento BUSINESS a plataforma.
- `Content-Type: application/json` es habitual; respetar excepciones del endpoint (por ejemplo uploads). `Idempotency-Key` se usa en creacion Sales/Purchases/Orders; no es un requisito de todo POST.
- `X-CSRF-Protection: 1` acompana mutaciones BUSINESS desde Axios. El middleware actual verifica Origin permitido + header en POST/PUT/PATCH/DELETE no-platform cuando hay Origin; excluye platform y deja pasar sin Origin. Es un contrato actual, no un token CSRF por sesion. CORS permite Content-Type, Authorization, Idempotency-Key y X-CSRF-Protection con credenciales.

Evidencia: [requireAuth](../server/src/middlewares/requireAuth.ts), [CSRF](../server/src/middlewares/csrfProtection.middleware.ts), [app](../server/src/app.ts), [Axios BUSINESS](../client/src/api/axios.config.ts), [Axios PLATFORM](../client/src/views/platform/module/auth/api/platformAuth.api.ts).

## Datos y respuestas

JSON de dominio/API usa camelCase; DB rows pueden usar snake_case. Fechas viajan como strings serializadas, aunque interfaces existentes declaren Date. Documentos de cliente son strings y preservan ceros iniciales. Customers v2 no acepta/devuelve `name`; `fullName` es derivado, mientras Sales/Tickets conservan aliases `customerName`. Contrato especifico: [Customers v2](../server/src/db/CUSTOMERS_V2.md).

BUSINESS suele responder `{ status: true, message, data }`; platform usa `success` y varios middlewares tienen `status: "ERROR"`, `code` o `data`. `errors: [{ field, message }]` permite errores de campo donde se implementa. No sustituir envelopes ni asumir la misma forma en todos los errores.

### Listados

`page`/`limit` son comunes donde existe paginacion, no universales. [Sales service](../server/src/modules/businesses-app/sales/services/sales.service.ts) devuelve dentro de data `{ sales, pagination: { totalRecords, currentPage, totalPages, limit }, metrics }`; paginas empiezan en 1 y el totalPages minimo es 1. El procedimiento pagina en SQL y devuelve resumen para metricas.

[Catalog types](../server/src/modules/storefront-app/catalog/types/catalog.types.ts) define `{ items, pagination: { page, currentPage, limit, total, totalRecords, totalPages } }`. Customers GET devuelve lista completa del tenant, con search opcional y sin paginacion. Leer limites/defaults del endpoint antes de implementar un consumidor.

### Errores HTTP

| Codigo | Significado observado (segun endpoint) |
| --- | --- |
| 400 | Entrada invalida, Zod, documento Customer duplicado o regla de dominio. |
| 401 | Falta de autenticacion o token invalido/expirado; puede activar refresh del contexto. |
| 402 | Suscripcion sin acceso operativo (`SUBSCRIPTION_REQUIRED`); no tratar como sesion expirada. |
| 403 | Contexto/rol/permiso no autorizado o fallo CSRF. |
| 404 | Ruta/recurso no encontrado donde el controller lo mapea. |
| 409 | Conflicto de estado donde se implementa, por ejemplo caja cerrada en Sales. |

Tambien existen 413/429 por limites y 500 para fallos inesperados. No todos los controllers mapean iguales casos igual. Filosofia: mensajes seguros y errores de campo utiles, sin exponer SQL/secretos; mantener compatibilidad y revisar mapeo real del modulo.

## Calendario comercial de Ventas, Compras y Dashboard

`GET /api/sales` y `GET /api/purchases` conservan `startDate`/`endDate` como YYYY-MM-DD opcionales. Los extremos representan días comerciales argentinos. El inicio es inclusivo y el día final se incluye completo mediante un límite exclusivo al inicio del día siguiente. Fechas imposibles, formatos de instante y rangos invertidos devuelven 400. Omitir un extremo deja el intervalo abierto.

`GET /api/dashboard/metrics` mantiene su respuesta y `year` opcional. Hoy, mes actual y año por defecto se calculan en `America/Argentina/Tucuman`. Ventas y operaciones de hoy coinciden con el Historial del mismo día con `status=COMPLETED`. Compras usa ese mismo calendario. Los instantes JSON son ISO 8601 UTC (`Z`), leídos de DATETIME UTC con driver `Z`; se presentan en la zona comercial. Ejemplo: 04/12/2026 21:15 local → SQL `2026-12-05 00:15:00` → API `2026-12-05T00:15:00.000Z`. Número nuevo `VTA-20261204-XXXXXX`; históricos no se renumeran. Para día 05/12 los binds son `[2026-12-05 03:00:00, 2026-12-06 03:00:00)`. La API de alta no admite una fecha nueva controlada por cliente.

Orders y Caja usan el mismo calendario para filtros civiles. Caja conserva extremos de instante inclusivos mediante +1 ms al límite exclusivo; no confundir con un día civil. `scheduledAt` acepta ISO con zona o datetime-local legado BUSINESS, convertido una sola vez; UI envía ISO UTC y backend preserva ese instante. Horas locales inválidas, inexistentes o ambiguas se rechazan. Sesiones/expiraciones son duraciones UTC. SaaS/Platform conserva calendario UTC: períodos civiles no se desplazan a Tucumán; `paidAt` manual se etiqueta UTC. Sin configuración de zona por tenant ni cambios del catálogo-web externo.

Contrato UTC DEPLOYED / DB SYNCHRONIZED según operador el 2026-12-06; gate HTTP/MySQL/EXPLAIN, diagnóstico Express y contraste histórico independiente NO ACREDITADOS. [Validación UTC, firmas y bloqueos](utc-normalization-validation.md) · [Auditoría temporal](utc-temporal-audit.md).

## Etiquetas de precios de productos

`GET /api/products/price-labels` requiere sesión BUSINESS y `products.view`. El negocio proviene de la sesión. Acepta `search` opcional (hasta 150 caracteres, nombre/código/descripción), `idProductCategory` (entero positivo seguro), `isActive=true|false` y `ids` como CSV de 1 a 2.000 IDs positivos seguros, decimales sin ceros iniciales ni espacios. Los duplicados se deduplican y los filtros se intersectan con AND. Omitir `isActive` incluye activos e inactivos. Los campos desconocidos, el tenant enviado por query, IDs vacíos/malformados y paginación producen 400 con errores por campo.

La respuesta es `{ status: true, message: "Productos para etiquetas obtenidos correctamente", data: { items, totalRecords } }`. Cada ítem contiene exclusivamente `idProduct, name, barcode, categoryName, imageUrl, priceSale, priceWholesale, isActive`. Barcode, imagen principal y mayorista admiten `null`. `imageUrl` procede de `products.image_url`; no se exponen imágenes secundarias ni datos privados. Se ordena por categoría, producto e ID. Entre 0 y 2.000 coincidencias devuelve la colección completa. Sobre el límite responde 422 con `code: "PRODUCT_PRICE_LABEL_EXPORT_LIMIT_EXCEEDED"` y `data: { maxRecords: 2000 }`. La consulta usa binds y lee como máximo 2.001 filas.

En Productos, imprimir seleccionados usa únicamente `ids`. Imprimir todos los filtrados usa búsqueda, categoría y estado, sin paginación. El documento conserva los precios recibidos al preparar, con marca textual del negocio y 10 etiquetas por hoja A4 (2 × 5, 95,5 × 54 mm), con foto principal opcional y preparación de imágenes antes de imprimir. [Validación](product-price-labels-validation.md).

## INV-CAT-P1 — Inventario administrativo

Listado y exportación requieren sesión BUSINESS y `stock.view`. Las opciones de categorías admiten `stock.view` o `stock.view_critical`. El negocio proviene de la sesión. `GET /api/stock/advanced-search` conserva `data: { stock, pagination }`, con `page` por defecto 1 y `limit` por defecto 15 (máximo 100).

Listado y `GET /api/stock/export-data` aceptan `search` (nombre o código), `idDeposit`, `quantity`, `minQuantity`, `maxQuantity`, `alertStatus` (`OK`, `LOW` o `ZERO`) y el nuevo `categoryIds`. Por ejemplo, `GET /api/stock/export-data?categoryIds=2,5,8&idDeposit=4&alertStatus=LOW`. `categoryIds` es un único valor CSV de 1 a 30 enteros positivos seguros de JavaScript, en decimal sin ceros iniciales, espacios ni repetidos. Omitirlo selecciona todas las categorías. Los IDs se combinan con OR y el resto de los filtros con AND. Una lista vacía o inválida, un parámetro desconocido o `page`/`limit` en exportación devuelve 400 con el envelope de validación vigente.

Exportación devuelve `{ status: true, message, data: { stock, totalRecords } }`. Hasta 2.000 coincidencias, `totalRecords` coincide con el largo de `stock` (incluido 0). Con más de 2.000 devuelve 422, `code: "STOCK_EXPORT_LIMIT_EXCEEDED"` y `data: { maxRecords: 2000 }`. Cada fila contiene `idStock`, `idProduct`, `productName`, `categoryName`, `barcode`, `imageUrl`, `unitType`, `isActive`, `idDeposit`, `depositName`, `quantity`, `stockMin` y `alertStatus`. `categoryName`, `barcode` e `imageUrl` admiten `null`. Los importes quedan en el DTO existente del listado.

Ambas rutas ordenan por nombre de producto, nombre de depósito e `idStock`. Devuelven una fila por existencia registrada, incluyendo cantidades cero y productos o depósitos inactivos si pasan los demás filtros. Omitir `idDeposit` incluye todos los depósitos del negocio con existencias registradas.

`GET /api/stock/category-options` acepta la query vacía y devuelve `{ status: true, message, data: [{ idProductCategory, name }] }`, incluidas categorías inactivas del negocio para filtrar existencias históricas. `SELLER` tiene `stock.view` en el seed y carece de `categories.view`. La ruta admite los permisos efectivos de Stock o Reposición sin conceder acceso al inventario completo; la matriz de permisos permanece intacta. [Validación INV-CAT-P1](inv-cat-p1-validation.md).

### Reposición 2.0

`GET /api/stock/report/critical` conserva sesión BUSINESS, `stock.view_critical` y envelope `{ status, message, data: CriticalStockReportResponse[] }`. Admite `search` (nombre/código, trim, máximo 160), `idDeposit`, `alertStatus` (`CRITICAL_ZERO`, `CRITICAL_LOW`, `CRITICAL_EQUAL`), `minQuantity`, `maxQuantity` y `categoryIds` con el mismo CSV estricto de 1..30 IDs de Stock. Rango no negativo e inclusivo; mínimo mayor a máximo o campos desconocidos generan 400. Omitir filtros conserva el reporte crítico completo sin paginación. Categorías se combinan con OR; restantes filtros con AND. Solo existencias de productos y depósitos activos, con cantidad menor o igual al mínimo; no crea filas para productos sin existencia registrada.

Cada fila conserva campos anteriores (incluido `imageUrl`) y agrega `idProductCategory: number | null`, `categoryName: string | null`. Joins y filtros se limitan al negocio autenticado. Una categoría ajena no habilita datos de otro negocio. `CRITICAL_ZERO` sigue teniendo precedencia sobre `CRITICAL_EQUAL` cuando ambos valores son cero.

El carrito de reposición es un borrador local sin API/tablas, independiente de filtros y selección temporal. Desde F2.7 persiste por negocio/usuario en localStorage v2, incluye costos/presupuesto y se vincula de forma reconciliable con PurchaseCart; la evidencia de [Reposición 2.0](restock-v2-validation.md) conserva el diseño v1 histórico. Deduplica por producto/depósito y no reemplaza snapshots editados al agregar resultados.

## T1 — Transferencia múltiple de stock

`POST /api/stock-movements/transfers` requiere contexto BUSINESS y el permiso `stock.transfer`. El body admite `idDepositFrom`, `idDepositTo`, `observation` opcional/nula de hasta 255 caracteres e `items` de 1 a 100 entradas `{ idProduct, quantity }`. Los IDs son enteros positivos, los depósitos son distintos y cada producto aparece una sola vez. La API rechaza campos adicionales en el body y cada ítem. El negocio y el actor provienen de la sesión.

La cantidad es un número positivo de hasta dos decimales. `UNIT` exige enteros. Producto y depósitos deben estar activos y pertenecer al negocio. El origen debe tener stock registrado y suficiente. Si falta la fila de destino, se crea dentro de la transferencia.

HTTP 200 devuelve el envelope BUSINESS `{ status: true, message, data }`. El campo `data` incluye `referenceId`, `idDepositFrom`, `idDepositTo`, `idUser`, `createdAt` (fecha del primer movimiento en formato ISO), `observation`, `items` ordenados por `idProduct` con `{ idProduct, productName, unitType, quantity }`, `totalQuantity` y `movementCount`. El total es la suma numérica de las cantidades, incluso si las unidades difieren. Cada producto genera dos movimientos y todo el lote comparte `reference_type = 'TRANSFER'` y `reference_id` igual al ID del primer `TRANSFER_OUT`.

HTTP 400 devuelve errores de validación o reglas de dominio. Autenticación y permisos conservan los estados 401/403 del middleware. Un deadlock o timeout de lock devuelve 409 con `STOCK_TRANSFER_CONCURRENT_CHANGE`. Un fallo inesperado devuelve 500 con mensaje seguro. La referencia agrupa movimientos. Repetir una solicitud confirmada ejecuta otra transferencia si hay saldo suficiente.

`POST /api/stock-movements/transfer` conserva su payload, la posibilidad de mover existencias de productos inactivos y la respuesta 200 con el listado reciente de movimientos. El procedure compartido permite crear la fila destino también en la operación individual. Ambos endpoints comparten el mapeo de errores.

## T2.2 — Consulta histórica de transferencias

`GET /api/stock-movements/transfers/:referenceId` requiere sesión BUSINESS y `stock.view_movements`. La consulta deriva el negocio de la sesión y recupera el grupo completo `TRANSFER` por referencia. La referencia del path debe ser un entero positivo seguro en JavaScript.

HTTP 200 devuelve `{ status: true, message, data }`. `data` incluye `referenceId`, `idDepositFrom`, `depositFromName`, `idDepositTo`, `depositToName`, `idUser`, `userName`, `createdAt` en ISO, `observation`, `movementCount` e `items: [{ idProduct, productName, unitType, quantity }]`. Cada ítem toma la cantidad del `TRANSFER_OUT` tras validar su par `TRANSFER_IN`. La fecha corresponde al primer movimiento de salida. El conteo refleja las filas encontradas.

Los IDs, cantidades, ruta, actor, fecha y observación se reconstruyen de los movimientos persistidos. Los nombres y la unidad se leen de las entidades actuales, aunque estén inactivas. El comprobante toma el nombre y logo actuales del negocio de la sesión. Un cambio posterior en estos datos de presentación se refleja al reimprimir.

HTTP 400 indica referencia inválida. Los estados 401/403 corresponden a autenticación y permisos. Una referencia ausente, de otro negocio o de otro tipo devuelve el mismo 404, `Transferencia no encontrada`. Un grupo inconsistente o fallo inesperado devuelve 500, `No se pudo obtener la transferencia`.

El listado `GET /api/stock-movements` mantiene el filtro `TRANSFER` y acepta `search=123` o `search=%23123` para buscar una referencia exacta, además de la búsqueda existente por producto o usuario. La página conserva los movimientos individuales y la paginación del servidor.

## Publico frente a administracion

Catalogo: GET `/api/public/catalog`, `/categories`, `/products`, `/products/:slug` (los ultimos tres relativos a `/api/public/catalog`). El negocio se selecciona por `PUBLIC_CATALOG_BUSINESS_SLUG`. Listado y detalle exponen en `stockAvailable` la misma suma por producto de cantidades positivas en depósitos activos de ese negocio, incluidos los no predeterminados. Sin cantidades positivas elegibles, el valor es `0`. La respuesta pública expone el agregado sin desglose por depósito ni costos. Los consumidores publicos/VITRUNO no deben consumir endpoints administrativos.

Listado y detalle de productos agregan `unitType: ProductUnitType`, requerido y sin normalización: `UNIT | KG | GRAM | LITER | METER`. Proviene de products.unit_type; no altera precios, imágenes, stock ni saleMode. Permite al consumidor externo contar solo cantidades con `unitType === "UNIT"` al aplicar QUANTITY. No cambia los envelopes ni elimina campos públicos anteriores. Requiere rollout de la proyección SQL/backend nueva; [validación y estado](storefront-unit-type-validation.md). Adaptación de abraham4284/catalogo-web a wholesaleQualificationType, wholesaleMinimumQuantity y unitType pendiente fuera de este repo.

`availabilityStatus` devuelve `on_order` si el producto está marcado por pedido, `in_stock` si tiene stock positivo y `out_of_stock` en los demás casos. Con 2 unidades en el depósito predeterminado activo, 5 en otro activo y 10 en uno inactivo, `stockAvailable` es `7`. [Validación T3](storefront-global-stock-validation.md).

Catalog search: `GET /api/public/catalog/products` conserva `page`, `limit`, `search` y `categorySlug`, sin parámetros de búsqueda nuevos. La busqueda ahora incluye nombre/descripcion del producto y nombre/slug de su categoria. `search` y `categorySlug` se intersectan (AND). El SP ordena antes de LIMIT/OFFSET: producto exacto, categoria exacta, prefijo producto, prefijo categoria, substring producto, substring categoria, descripcion y slug categoria; desempata por nombre e ID. Sin search conserva orden alfabetico. SELECT y COUNT comparten filtros; DTO, aliases de paginacion y minimo totalPages=1 permanecen vigentes. Requiere aplicar el procedure actualizado por ambiente; [evidencia y gate pendiente](storefront-catalog-search-category-validation.md).

No hay Orders publicos. F5 implementa conversion administrativa a Sale, con frontend de conversion aun pendiente. WhatsApp/sin Orders automaticos es acuerdo de integracion externa: [ADR-007](decisions.md).

## Orders Core F3 — API administrativa implementada

Rutas relativas a `/api` con sesion BUSINESS, suscripcion operativa y permiso backend:

| Metodo/ruta | Permiso / comportamiento |
| --- | --- |
| POST `/orders` | orders.create; UUID `Idempotency-Key` obligatorio. 201 nuevo / 200 replay, `{ status: true, message, data: order, idempotentReplay }`. |
| GET `/orders` | orders.view; `{ orders, pagination, metrics }` dentro de data. |
| GET `/orders/products-by-deposit/:idDeposit` | orders.view; productos activos, incluso sin stock/stock cero y ON_ORDER. `{ items, pagination }` dentro de data. |
| GET `/orders/:id` | orders.view; header con items/snapshots. |
| PUT `/orders/:id` | orders.update; reemplazo completo solo en PENDING/CONFIRMED. |
| GET `/orders/:id/events` | orders.view; lista de eventos por ID ascendente. |
| PATCH `/orders/:id/status` | orders.change_status; body `{ status: "CONFIRMED" | "PREPARING" | "READY" }`, solo siguiente paso. |
| PATCH `/orders/:id/cancel` | orders.cancel; body `{ reason }`, trim 3..500, desde no terminales. |

Otros exitos usan `{ status: true, message, data }`. ID ajeno/inexistente se trata como no encontrado. COMPLETED no se asigna por status generico: solo por conversion F5; CANCELLED solo por cancel. Un cambio de estado invalido/no editable devuelve 409; entrada/referencia invalida 400, permiso/contexto 403, fallo inesperado 500 seguro. Los deadlocks/timeouts de lock devuelven 409 para reintento.

Extension de lectura F4.1: cada producto de `/orders/products-by-deposit/:idDeposit` incluye `imageUrl: string | null`; cada item de detalle incluye `productImageUrl: string | null`. Ambos derivan de `products.image_url` actual, con aislamiento por negocio. La imagen es enriquecimiento visual, no snapshot persistido: puede cambiar o desaparecer. Nombre/codigo/unidad/modo/precios del detalle siguen siendo historicos; un LEFT JOIN conserva la linea aun sin producto actual. No se aceptan campos de imagen en POST/PUT. Requiere actualizar los procedures de [orders.sql](../server/src/db/procedures/orders.sql); no cambia schema ni agrega migracion. Operador confirma aplicado y probado en local/test/produccion (sin verificacion productiva del agente): [F4.1](f04-1-orders-ui-polish-validation.md).

### Crear y reemplazar

```json
{
  "idCustomer": 3,
  "idDeposit": 2,
  "expectedPaymentMethodId": null,
  "fulfillmentType": "PICKUP",
  "deliveryFee": 0,
  "subtotal": 10,
  "discountTotal": 1,
  "total": 9,
  "items": [{ "idProduct": 5, "quantity": 2, "unitPrice": 5, "discount": 1, "total": 9 }]
}
```

Cliente/deposito obligatorios y activos del tenant; metodo esperado opcional/nullable y activo si se informa. Items 1..100, IDs distintos, productos activos del tenant. Precios/cantidades son numeros del presupuesto manual (precio puede ser cero); datos descriptivos/documentales y unidad/modo se toman de DB. No se acepta tenant, actor, estado ni snapshots en body. El contrato es estricto y rechaza campos desconocidos.

Cantidad positiva hasta 999999999 con maximo 2 decimales; UNIT exige entero segun producto DB. Importes no negativos, maximo 999999999999.99 y dos decimales. Bruto por linea = round half-up(cantidad * precio, 2); total linea = bruto - descuento. `subtotal` suma brutos, `discountTotal` suma descuentos de linea, `total = subtotal - discountTotal + deliveryFee`; validar todos con Decimal.js. No hay descuento global adicional.

DELIVERY requiere `delivery: { recipientName, recipientPhone, address, reference? }`: nombre 2..240, telefono texto 1..80, direccion 3..255, referencia hasta 500, tras trim. PICKUP rechaza delivery no-null y deliveryFee distinto de cero. `observation` opcional/nullable hasta 500. `deliveryFee` omitido usa 0. PUT completo limpia campos opcionales omitidos y refresca snapshots desde DB; no admite parches parciales. Delivery son datos del pedido, no una entidad sale_delivery ni asignacion de cadete.

Replay por negocio/clave devuelve el pedido existente actual sin duplicar details/eventos ni comparar hash del payload; se valida forma del body antes del replay. Un error de lectura posterior al commit no revierte la escritura: reintentar create con la misma clave.

### Consultas y permisos iniciales

Listado: `page` (1..1000000, default 1), `limit` (1..100, default 20), `search` (1..160 tras trim: numero/nombre snapshot), `status`, `idCustomer`, `idDeposit`, `fulfillmentType`, `dateFrom`/`dateTo` (YYYY-MM-DD inclusivos, sobre created_at del servidor DB). Paginacion SQL `{ totalRecords, currentPage, totalPages, limit }`; metrics del conjunto filtrado: total, totalAmount y conteo por cada estado. `totalAmount` incluye todos los estados filtrados, no representa facturacion. Productos por deposito admite page/limit/search, con stockQuantity informativo. No hay filtros arbitrarios por tenant.

Snapshots se exponen en `customerSnapshot` y campos de items; fechas serializadas. Eventos registran tipo, actor, estado previo/destino, motivo y fecha; no son un archivo completo de cada revision de items. OWNER usa shortcut existente; ADMIN recibe los cinco permisos, SELLER view/create/update y DELIVERY ninguno por defecto; overrides existentes pueden ajustar acceso. No se agregaron labels UI ni permisos administrativos de otros modulos.

Implementacion y limites de evidencia: [F3 validation](f03-orders-core-validation.md). Frontend Orders F4/F4.1 implementado; conversion backend F5 descrita debajo. Frontend de conversion F6 implementado; sin reservas ni integracion VITRUNO.

## F5 — Conversion administrativa Order -> Sale

POST `/orders/:id/convert-to-sale`: BUSINESS operativo, `orders.convert` **y** `sales.create`; UUID Idempotency-Key obligatorio. OWNER usa shortcut; ADMIN recibe convert; SELLER/DELIVERY no reciben ese grant inicial. Overrides efectivos siguen vigentes.

Body estricto: `{ idCashSession, payments, delivery? }`. Payments 1..5 con idPaymentMethod, amount positivo, status PENDING/CONFIRMED y reference/observation opcionales (limites Sales). Delivery admite metadata de proveedor documentada en F7, scheduledAt y observation; opcional/nullable. No permite tenant/actor/customer/deposit/items/montos/destinatario en body. Un PICKUP rechaza metadata delivery no-null.

Respuesta: `{ status: true, message, data: { order, sale }, idempotentReplay }`. 201 nueva; 200 replay. GET detalle Order agrega `linkedSale: { idSale, saleNumber, status: "COMPLETED" | "CANCELLED" } | null`. Sales agrega en sus respuestas `idOrder: number | null` y `deliveryFee: number`.

Solo READY inicia conversion. El pedido bloqueado provee cliente, deposito, items, cantidades, precios, descuentos y totales; expectedPaymentMethodId no crea pagos. Se preserva deliveryFee: total = subtotal - discountTotal + deliveryFee. Sales directo acepta deliveryFee opcional (default 0); no acepta idOrder desde HTTP. Incompatibilidades con Sales (precio cero, limites delivery, aritmetica, etc.) se rechazan sin ajustes. Observacion Order de mas de 255 unidades de texto del validador se conserva solo en Order, sin truncar.

Pagos suman Sale.total. PICKUP no permite PENDING; DELIVERY si. Caja del tenant, OPEN y registro activo; referencias activas del tenant validadas por Sales. Stock suficiente al convertir, incluso ON_ORDER. DELIVERY crea entrega con destinatario/telefono/direccion/referencia de Order y metadata complementaria del request. Venta, detalles, stock/movimientos, pagos/eventos, entrega/eventos y READY -> COMPLETED/evento se confirman en una transaccion.

El row lock de Order y UNIQUE sales(idBusiness,idOrder) aseguran un solo vinculo. COMPLETED con venta vinculada devuelve esa venta incluso cancelada y con otra key libre, sin repetir efectos ni comparar payload. Key perteneciente a POS/otro Order: 409 IDEMPOTENCY_KEY_CONFLICT (tambien en diferencias de mayusculas UUID). READY con venta o COMPLETED sin venta: 409 ORDER_SALE_INCONSISTENT. Estado distinto de READY para conversion nueva: 409 ORDER_NOT_READY. Stock/caja/deadlock: 409; validacion/referencias: 400; tenant ajeno/inexistente: 404; permisos/actor: 403; inesperados: 500 seguro. Cancelar Sale conserva Order COMPLETED y no habilita reconversion. Status generico sigue rechazando COMPLETED.

Operador confirma SQL F5 aplicado y el gate real F5 paso 11/11 al iniciar F6; no se verifico produccion. F6 implementado, sin reservas ni Orders publicos. Evidencia y limites: [F5 validation](f05-order-to-sale-backend-validation.md).

## F7 — Proveedor Delivery y anulacion segura

Creacion directa Sales, metadata de conversion Orders y PATCH /deliveries/:id/assign aceptan providerType null/INTERNAL/THIRD_PARTY. INTERNAL exige assignedToUserId (usuario DELIVERY activo del tenant); THIRD_PARTY exige externalProviderName (trim, 1..120), assignedToUserId null y admite externalReference (150), externalContactName (160), externalContactPhone (80), externalCost (no negativo, dos decimales, nullable). Sin asignar: providerType null, usuario y campos externos nulos. INTERNAL no admite campos externos. No hay tabla maestra ni usuario para proveedores externos.

Compatibilidad de request: providerType omitido + usuario implica INTERNAL; omitido sin usuario implica null. Nunca se infiere THIRD_PARTY; null explicito con usuario es invalido. Nuevos clientes envian providerType explicitamente. Campos anteriores de destinatario/direccion/programacion/observacion se mantienen. Order conversion solo agrega metadata de proveedor, no acepta editar destinatario, productos o totales de Order. Responses Delivery (incluida Sale.delivery) incluyen campos explicitos camelCase y costo nullable numerico.

Crear sin proveedor produce PENDING; INTERNAL/THIRD_PARTY producen ASSIGNED/assignedAt. Assign exige INTERNAL o THIRD_PARTY, solo PENDING/ASSIGNED, permite cruzar entre ambos tipos y registra metadata previa/nueva. Reschedule FAILED -> PENDING borra proveedor/datos externos actuales y conserva la asignacion anterior en eventos. State machine existente permanece; no iniciar sin proveedor. deliveries.assign conserva su permiso; tercero requiere deliveries.view_all y deliveries.update_status para operar, cadete propio conserva acceso row-level. Busqueda incluye nombre/referencia externa; no se agrega filtro nuevo.

externalCost es logistica informativa; no modifica sales.deliveryFee, Sale.total, pagos, caja o rendiciones. Tercero con PENDING + affects_cash no inicia reparto: THIRD_PARTY_PENDING_CASH_PAYMENT_NOT_ALLOWED. Tampoco se permite crear/cambiar a efectivo pendiente en tercero ya en camino/entregado. Pagos no-cash pendientes conservan comportamiento actual. No hay settlement externo; efectivo de tercero puede confirmarse por el negocio segun reglas de pagos vigentes, no cobrarse como un empleado externo ficticio.

Anulacion de Sale DELIVERY solo con entrega PENDING/ASSIGNED/FAILED y sin pagos COLLECTED/CONFIRMED ni pagos con idCashSettlement. Efectos reversibles existentes en la misma transaccion: Sale CANCELLED, PENDING pagos cancelados/eventos, entrega cancelada/evento, stock restaurado. No se reabre Order COMPLETED ni se habilita reconversion. POS sin Delivery conserva su politica de caja/anulacion previa, con proteccion adicional de pagos rendidos.

Errores de anulacion 409 con code y mensaje seguro: DELIVERY_IN_TRANSIT_CANNOT_BE_CANCELLED (en camino), DELIVERED_SALE_RETURN_REQUIRED (entregada), DELIVERY_SALE_REFUND_REQUIRED (cobrada/confirmada), SALE_PAYMENT_ALREADY_SETTLED (rendido), DELIVERY_CANNOT_BE_CANCELLED (otros estados no admitidos). Venta ajena/inexistente 404; fallos inesperados 500 seguro. Frontend explica bloqueos conocidos y mapea tambien codigos legacy, sin ofrecer reembolso ni restaurar stock de entregadas. Reglas nuevas de proveedor/asignacion usan errores de dominio 400 y autorizacion efectiva existente. [Validacion F7](f07-delivery-providers-cancellation-validation.md).


## F8 — Returns & Refunds Core (contrato para F9)

BUSINESS operativo autenticado. OWNER shortcut; ADMIN recibe sale_returns.view/create. SELLER/DELIVERY sin grants iniciales, overrides efectivos conservados. No reutiliza sales.cancel ni expone API publica.

| Endpoint | Permiso / respuesta |
| --- | --- |
| POST /sales/:idSale/returns | sale_returns.create; Idempotency-Key UUID obligatorio. 201 primera creacion, 200 replay. `{ status: true, message, data: { saleReturn, summary, idempotentReplay } }`. |
| GET /sales/:idSale/returns | sale_returns.view; `{ status: true, data: { returns, summary, returnableItems, refundablePayments, remainingDeliveryFeeRefund } }`. |
| GET /sale-returns/:idSaleReturn | sale_returns.view; `{ status: true, data: { saleReturn, summary } }`. Summary actual de la Sale, no snapshot al crear Return. |

Body estricto POST: `{ reason, observation?, deliveryFeeRefund?: 0, items: [{ idSaleDetail, quantity, restock }], refunds: [{ idSalePayment, amount, reference?, observation? }], idCashSession? }`. Reason trim 3..500; observacion hasta 500; reference hasta 150. Items requeridos 0..100, IDs unicos, cantidad positiva hasta 999999999 y dos decimales (UNIT entero segun producto DB). Refunds requeridos 0..5, IDs unicos, importe positivo hasta 999999999999.99 con dos decimales. Envio no negativo con ese mismo limite/precision. Minimo una linea o envio positivo. `refunds: []` solo puede sumar una devolucion de importe cero (producto de valor cero), sin caja. IDs positivos safe integer. No acepta tenant, actor, producto, precio, importe de linea, deposito, payment method ni affectsCash del cliente.

Solo Sale COMPLETED, sin PENDING ni COLLECTED y total CONFIRMED cubriendo Sale.total; pagos CANCELLED no cuentan. OUT_FOR_DELIVERY bloquea. Lineas y pagos se verifican contra la misma Sale/tenant. Cantidad acumulada <= vendida; refund acumulado por pago <= amount; envio acumulado <= delivery_fee. Linea parcial = round half-up(subtotal neto original * cantidad / cantidad vendida, 2), limitada al saldo monetario; ultima cantidad usa saldo exacto. Suma de refunds debe ser exactamente merchandiseAmount + deliveryFeeRefund. Sin credito a favor ni cambio de metodo.

Cash segun metodo original referenciado: requiere idCashSession actual del negocio, OPEN y caja activa, actor activo/autorizado; crea EXPENSE SALE_REFUND dentro de la misma transaccion y registra IDs. Noncash: idCashSession debe omitirse/null, sin movimiento; reference/observation documentan el reembolso externo. No reescribe payment CONFIRMED, idCashSettlement ni settlements. restock true incrementa stock en Sale.idDeposit y audita SALE_RETURN con reference al Return; false no toca stock.

Full se determina por cantidades, no dinero: cancela Delivery PENDING/ASSIGNED/FAILED y crea evento con reason full sale return + idSaleReturn. Parcial conserva estado; DELIVERED conserva historia. Puede reembolsarse luego el saldo de envio, aun si la devolucion completa previa cancelo la entrega. Sale/Order siguen COMPLETED, sin escribir order_events; Sale.total y metricas gross previas no cambian. Sale con cualquier Return ya no se anula (409 SALE_WITH_RETURNS_CANNOT_BE_CANCELLED).

SaleReturn incluye idSaleReturn/idSale, returnNumber/saleNumber, reason/observation, merchandiseAmount/deliveryFeeRefund/totalRefund, createdBy `{idUser,name}`, createdAt, items `{idSaleReturnItem,idSaleDetail,idProduct,productName,barcode,quantity,refundAmount,restock}` y refunds `{idSaleRefund,idSalePayment,paymentMethodName,affectsCash,amount,idCashSession,cashMovement,reference,observation}`. cashMovement null o `{idCashMovement,movementType: EXPENSE,category: SALE_REFUND}`. Nombres/barcode/unidad provienen del producto/metodo vigente relacionado: sale_details no tiene snapshot descriptivo de producto; cantidades/precios/subtotal originales siempre de sale_details.

Summary: returnStatus NONE/PARTIAL/FULL por cantidades, refundStatus NONE/PARTIAL/FULL por dinero; returnedMerchandiseAmount, refundedDeliveryFee, refundedTotal, netSaleAmount = Sale.total - refundedTotal. returnableItems incluye producto `{idProduct,productName,barcode,unitType}`, soldQuantity/returnedQuantity/remainingQuantity/remainingRefundAmount. refundablePayments incluye idSalePayment, paymentMethod `{idPaymentMethod,name}`, amount/alreadyRefunded/remainingRefundable, affectsCash/status (saldo reembolsable cero si no CONFIRMED). Saldos de GET son informativos: POST vuelve a validar elegibilidad/limites bajo locks.

Idempotencia por negocio/UUID normalizado a minusculas; hash SHA-256 de Sale y body normalizado, arrays ordenados por IDs, opcionales null equivalentes. Misma clave/body devuelve mismo Return sin efectos; otra Sale/body con esa clave => 409 IDEMPOTENCY_KEY_CONFLICT. Se valida formato de request antes de replay. Respuesta/summary se leen despues del commit; un fallo de lectura no revierte y se recupera con la misma clave/body. Sin PUT/PATCH/DELETE/cancel Return.

Errores de dominio seguros: SALE_RETURN_SALE_NOT_FOUND 404 (tambien Return ajeno/inexistente), SALE_RETURN_ACTOR_INVALID 403; IDs/campos/formato, ITEM_NOT_FOUND/PAYMENT_NOT_FOUND, INVALID_UNIT_QUANTITY, REFUND_TOTAL_MISMATCH y CASH_SESSION_NOT_ALLOWED 400. Conflictos 409: SALE_RETURN_SALE_CANCELLED, DELIVERY_IN_TRANSIT, PENDING_PAYMENT_MUST_BE_RESOLVED, COLLECTED_PAYMENT_MUST_BE_SETTLED, PAYMENT_COVERAGE_REQUIRED, QUANTITY_EXCEEDED, DELIVERY_FEE_EXCEEDED, PAYMENT_NOT_CONFIRMED, PAYMENT_AMOUNT_EXCEEDED, CASH_SESSION_REQUIRED/CASH_SESSION_CLOSED (todos con prefijo SALE_RETURN_), IDEMPOTENCY_KEY_CONFLICT y SALE_RETURN_CONCURRENT_CHANGE (deadlock/timeout, reintentar). SQL inesperado: 500 generico, sin detalles SQL/stack. Validacion Zod conserva `errors: [{field,message}]`.

Implementacion sin frontend ni SQL ejecutado F8: [evidencias](f08-returns-refunds-core-validation.md).

## F10.1 — Wholesale Pricing Core

Extensiones aditivas, sin nuevos endpoints ni permisos. Fechas JSON son strings/null. [Evidencia y limites](f10-1-wholesale-pricing-core-validation.md).

| Contrato | Extension |
| --- | --- |
| GET `/api/businesses` y respuesta PATCH `/api/businesses/me` | `wholesaleEnabled`, `wholesaleQualificationType` (AMOUNT/QUANTITY), `wholesaleMinimumAmount` y `wholesaleMinimumQuantity` anulables. Defaults false/AMOUNT/null/null. |
| PATCH `/api/businesses/me` | Permiso business.update existente. Cambios modernos de política envían los cuatro campos juntos. AMOUNT habilitado exige importe positivo hasta 999999999999.99 y dos decimales; QUANTITY habilitado exige entero positivo hasta 2147483647 (INT). Valores inactivos positivos válidos o null. Patches ajenos a política la conservan. |
| Customers GET lista/detalle y respuestas create/update/status | `pricingTier` (`RETAIL` o `WHOLESALE`) y `wholesaleSince` (fecha ISO o `null`). |
| POST `/api/sales` | pricingType opcional RETAIL/WHOLESALE, default RETAIL. BUSINESS, sales.create y key UUID existentes. No admite el valor UI SALE. Tenant/actor vienen de la sesion. |
| Sales GET lista/detalle y respuestas create/cancel | pricingType RETAIL/WHOLESALE/null. Historia previa NULL, sin inferir desde precios ni tier actual. |
| GET `/api/public/catalog` | Dentro de data agrega `pricing: { wholesaleEnabled, wholesaleQualificationType, wholesaleMinimumAmount, wholesaleMinimumQuantity }` junto a nombre/slug/logo/tipo. Solo el tipo seleccionado determina el mínimo activo. |
| GET `/api/public/catalog/products` y `/api/public/catalog/products/:slug` | Producto agrega unitType canónico, priceSale y priceWholesale number/null. price permanece alias de priceSale. Listado en data.items; detalle en data. |

Ejemplo de configuración: `{ "wholesaleEnabled": true, "wholesaleQualificationType": "QUANTITY", "wholesaleMinimumAmount": 50000, "wholesaleMinimumQuantity": 3 }`. El par legacy `{ "wholesaleEnabled": true, "wholesaleMinimumAmount": 50000 }` conserva soporte y selecciona AMOUNT explícitamente, preservando la cantidad almacenada. No inferir la política activa por la presencia de un importe. No se aplica globalmente ni se hardcodea en dominio. Catalogo publica politica real del negocio ACTIVE seleccionado por PUBLIC_CATALOG_BUSINESS_SLUG; no acepta tenant arbitrario del visitante. Proyecciones y mappers propios publicos excluyen costos, margenes, proveedores y datos privados de Customers.

WHOLESALE exige negocio habilitado, Customer activo del mismo tenant y cada producto activo del tenant con price_wholesale positivo. Desde 2026-12-03, unitPrice admite el precio efectivo manual de esta venta, tanto en RETAIL como WHOLESALE, positivo/finito y con hasta dos decimales según validación HTTP. No se exige igualdad con el mayorista de catálogo ni se corrige el precio silenciosamente; producto sin mayorista válido continúa bloqueado, sin fallback minorista. Candidato = suma de round-half-up(cantidad * precio mayorista DB, 2), antes de descuentos y sin envio. Cantidad positiva con maximo dos decimales, UNIT entero. Customer RETAIL evalúa exclusivamente la política activa: AMOUNT compara ese importe candidato; QUANTITY suma cantidades de líneas UNIT (no número de líneas ni productos medidos), incluso entre productos distintos. Cliente WHOLESALE, incluido alta/promoción manual, no repite ningún mínimo inicial. Configuración inválida o tipo desconocido falla cerrado con WHOLESALE_DISABLED. Descuentos/pagos/totales conservan reglas Sales existentes.

RETAIL conserva precios explicitos/manuales del contrato previo y presupuestos convertidos desde Orders. El cliente previo a F10.2 calculaba precios con selector SALE/WHOLESALE sin enviar pricingType. F10.2 reemplaza ese selector por precio derivado de politica/Customer/carrito y envia RETAIL/WHOLESALE explicitamente; el enum SALE queda solo como compatibilidad interna de presentacion del picker, nunca HTTP. Para validacion/promocion nueva el consumidor debe enviar pricingType WHOLESALE. Precios manuales permanecen disponibles en RETAIL; WHOLESALE requiere precio de catalogo y conserva descuentos explicitos. No hay un motor nuevo de overrides.

Primera venta WHOLESALE valida promueve Customer en la misma transaccion; wholesaleSince se asigna una sola vez. Cancelacion/devolucion parcial o total no degrada ni reescribe esa fecha. Replay conserva politica Sales previa: devuelve venta existente sin hash de payload y sin recalcular politica/precios/promocion/fecha; forma del request validada antes de replay. Orders no recibe campos/endpoints ni reglas nuevas; su conversion mantiene RETAIL. No hay login publico Customers, checkout ni Orders publicos.

Errores nuevos HTTP 400 `{ status: false, code, message }`: WHOLESALE_DISABLED, WHOLESALE_CUSTOMER_REQUIRED, WHOLESALE_CUSTOMER_INVALID (cabecera rechaza referencia ajena/inactiva), WHOLESALE_CUSTOMER_NOT_FOUND, WHOLESALE_CUSTOMER_INACTIVE (revalidacion bajo lock), WHOLESALE_MINIMUM_NOT_REACHED, WHOLESALE_PRICE_MISSING (incluye producto ajeno/inactivo) y WHOLESALE_INVALID_QUANTITY. No se revela identidad de otro tenant. Deadlock/timeout create devuelve 409 SALE_CONCURRENT_CHANGE: reintentar misma key. SQL inesperado en create devuelve 500 generico sin SQL/stack; Zod conserva errores por campo y reglas previas de idempotencia.

## F10.2 — Consumo administrativo mayorista

Mi Empresa usa el PATCH existente con los cuatro campos de política; permite elegir una sola condición inicial. Conserva ambos mínimos al cambiar modo o deshabilitar, y valida valores presentes antes de HTTP. Sales muestra progreso por importe o unidades según el tipo; cliente ya mayorista compra desde una unidad sin aviso de mínimo inicial. [Validación de política configurable](wholesale-qualification-policy-validation.md).

`POST /api/customers` (`customers.create`) acepta `pricingTier` opcional. Por ejemplo, `{"firstName":"Juan","lastName":"Pérez","pricingTier":"WHOLESALE"}` crea un cliente mayorista. Omitir el campo crea `RETAIL`. `PUT /api/customers/:id` (`customers.update`) acepta `{"pricingTier":"RETAIL"}` como cambio único y preserva condición y fecha si se omite. Ambos toman el negocio de la sesión BUSINESS y rechazan con 400 un tier distinto de `RETAIL` o `WHOLESALE` y la fecha enviada por el cliente. Conservan `{ status, message, data }`. Un PUT fuera del negocio devuelve 404.

La base asigna la fecha al ingresar en `WHOLESALE`, la conserva al seguir en ese tier y la limpia al pasar a `RETAIL`. Si un mayorista legado carece de fecha, reenviar explícitamente `WHOLESALE` la completa. El formulario confirma el descenso a Minorista. Cambiar el tier tiene efecto en ventas futuras y es independiente del estado activo. [Validación](customer-manual-pricing-tier-validation.md).

POS usa RETAIL si negocio deshabilitado o sin cliente. Customer RETAIL con todas las lineas compatibles y candidato mayorista >= minimo usa WHOLESALE; Customer WHOLESALE habilitado no repite minimo. Candidato Decimal half-up por linea antes de descuentos/envio. Cambio de cliente/cantidad/productos/politica recalcula todo en el mismo render. Precio mayorista faltante impide promover al minorista; con cliente ya mayorista bloquea agregar ese producto, o conserva y explica una incompatibilidad preexistente al cambiar cliente. No elimina lineas silenciosamente.

Errores mayoristas exigen actualizar politica/cliente/productos antes de retry, con aviso explicito y sin reenvio automatico. Refresh fallido mantiene bloqueo. Pagos manuales no se redistribuyen; pago unico implicito sigue total. Request sin cambios conserva key ante red/500/SALE_CONCURRENT_CHANGE, payload cambiado inicia intento nuevo. Promocion confirmada refresca Customers; detalle usa pricingType historico, NULL = No registrado. Sin campos/rutas nuevas Orders ni cambios a SalePrintDocument. [Evidencia](f10-2-wholesale-pricing-admin-frontend-validation.md).

## F1 — Combos/promociones y precios comerciales opt-in

Contrato aditivo F1 desplegado y DB sincronizada según operador al 2026-12-06; gate real F1 21/21 aprobado en test local: [API/handoff F2/F3](../server/docs/commercial-pricing.md). CRUD privado /bundles y /product-promotions con permisos específicos; previews/costos bajo commercial.costs.view. POST /sales/commercial-quote y /sales/commercial con sales.create reutilizan Sales y autoridad servidor, sin cambiar POST /sales ni Orders. GET /sales/:id/commercial-details y /commercial-costs agregan metadata agrupada/costos protegidos; legado muestra físicos correctos.

Público conserva price/priceSale/priceWholesale y añade promotions.retail/wholesale independientes, asOf y nextPriceChangeAt. GET /public/catalog/bundles y /bundles/:slug solo publica definiciones activas/vigentes/publicadas con componentes aptos. Cache-Control:no-store; capacidad informativa por depósitos completos, condición wholesale estimada. Sin endpoint público de venta/pedido/reserva ni cambio en catálogo externo. Definitions default disabled/unpublished; no activar campañas antes de consumidores compatibles. [Validación F1 y estado operativo](f1-commercial-pricing-backend-validation.md).

## F2 comercial — Administración, POS e históricos

Client consume F1 sin API nueva: CRUD/PUT completo/archivo lógico y preview autorizado; `/admin/bundles` y `/admin/product-promotions` con view/manage. Desde F2.1, habilitación interna y publicación web editables independientemente en ambos sentidos con manage y confirmación explícita incluso en alta; defaults false. Publicar no habilita, y visibilidad efectiva depende de enabled, vigencia, elegibilidad y catálogo conectado compatible. La guarda UX anterior por F3 se retiró; se recomienda no publicar campañas reales hasta validar ese consumidor. No se cambian flags reales automáticamente ni precios maestros.

Desde F2.2, Nueva Venta utiliza un único flujo comercial `pricingVersion: 2`; no ofrece selector habitual/comercial. Precarga privada y cálculo local con Decimal.js; quote definitivo al registrar y comparación de precios, tier, orígenes, revisiones/composición, descuentos, demanda y disponibilidad. Si cambian, revisión explícita antes del commit. UUID/body congelados para recuperación incierta; sin fallback a `/sales`, renovación automática de clave ni reserva paralela. `/sales`, Orders pactados, quote/commit v1 y sus fingerprints históricos conservan sus contratos, salvo la prohibición explícita de **nuevos** combos sin cliente (el replay confirmado se resuelve antes).

F2.2 permite descuento porcentual explícito de línea incluso sobre PROMOTION. Global solo BASE/MANUAL, sobre neto después de línea; excluye PROMOTION/BUNDLE. Subtotal suma efectivos redondeados por físico; ahorro promocional informativo, sin restarlo dos veces. Consumidor final usa RETAIL/productos/ofertas; combos exigen cliente activo. El servidor resuelve tier por demanda física, incluyendo el combo propuesto y maestros wholesale; no confía en el tier elegido por UI. Contrato y límites detallados en [handoff comercial F2.2](../server/docs/commercial-pricing.md#f22--pos-unificado-versionado).


Detalle combina físicos con `/sales/:id/commercial-details` por idSaleDetail; agrupación visual verificada sin duplicar ingreso. `/commercial-costs` solo con permiso efectivo; NULL desconocido y ganancia original sin envío. Impresión A4 agrupa, ticket backend conserva físicos; nunca costo en comprobante. Devoluciones conservan idSaleDetail/neto/cap. SELLER sin bundles.view puede vender producto comercial pero no listar combos. [Validación y límites F2](f2-commercial-pricing-frontend-validation.md).

### Lectura privada POS F2.2

`GET /api/sales/pos/products` requiere `sales.create`; `/api/sales/pos/bundles` agrega `bundles.view`. Query estricta `idDeposit`, `page`, `limit` (1..100), `search` (hasta150), `ids` (hasta100 INT separados por coma). Filtro tenant/activo/vigente en SQL antes de paginar, sin barrido de administración. Products entrega allowlist sin costos, ambos maestros/efectivos/oferta/revisión/ventana, stock por depósito y asOf/frontera. Bundles entrega definición, componentes con DTO producto, precios/razones por tier, capacidad y existencia global de combos vigentes. `published=false` sigue siendo utilizable internamente. `Cache-Control:no-store`; Server-Timing agrega duración/conteo de lecturas, sin credenciales ni costos. Sin cambios en API pública F3.

## F2.3 — Lectura administrativa de componentes y observabilidad

`GET /api/bundles/component-products`: contexto BUSINESS autenticado, requiere **bundles.view AND products.view**, no sales.create. Query validada compartida con POS: idDeposit obligatorio propio/activo, search, page/limit e ids (máximo100). Devuelve `{items,pagination}`: cada opción incluye idProduct, name, slug, barcode, imageUrl, retail, wholesale, cost, unitType, saleMode, isActive, depositId y stock. Maestros retail/wholesale, no precios resueltos POS. Cost solo OWNER o permiso efectivo commercial.costs.view; null para los demás, sin seleccionar la columna de costo. Descubrimiento UNIT/STOCK activo con stock>0; consulta por ids permite componentes guardados incompatibles/stock0. Ausencia/error de lectura es desconocido, no cero. Tenant/depósito ajeno se rechaza. No-store. No cambia payload de definición ni permisos por defecto.

Rutas comerciales privadas instrumentadas agregan Server-Timing y X-Operation-Id opaco; counters en desc y tiempos en ms. CORS expone esos headers únicamente bajo su allowlist existente; Timing-Allow-Origin replica el origen permitido, nunca amplía acceso. COMMERCIAL_TIMING_LOGS=true habilita logs de rutas fijas/tiempos/contadores sin body, SQL, keys ni clientes. No contrato económico nuevo.

Commit preserva 409 OPEN_CASH_SESSION_REQUIRED para caja ausente/cerrada, permitiendo refrescar current tras rechazo confirmado. No preflight current nuevo en cada cobro; validación/lock backend intactos. Ante respuesta incierta conserva mismo body/key y no re-cotiza. pricingVersion2 y v1/legacy/Orders no cambian. [Evidencia F2.3](f2-3-commercial-performance-validation.md).

## F2.4 — Confirmación directa aditiva y búsqueda POS

POST /api/sales/commercial conserva sales.create y la guarda bundles.view para intenciones BUNDLE. Admite nuevo **pricingVersion:3**, con economía de porcentajes v2: mismos contexto/intenciones/pagos/entrega/expectedTotal/acceptBelowCost; reemplaza expectedSignature por **expectedEconomy** obligatorio. Quote sigue admitiendo únicamente v1/v2, sin alterar contratos ni fingerprints antiguos. Respuesta exitosa Sale/commercial/idempotentReplay sin cambio.

expectedEconomy tiene version1, pricingType, breakdown ordenado por intención, lines físicas ordenadas como el resolver, availability ordenada por idProduct, subtotal, discountTotal, deliveryFee, total y canCommit. Breakdown incluye identidad PRODUCT/BUNDLE, cantidades, base/efectivo/origen, ahorro de oferta y descuentos explícitos. Cada físico incluye producto/cantidad/unitario/descuento/neto/origen/base, regla promocional {idPromotion,revision,tier,mode,value}|null y grupo {idBundle,revision,mode,fixedPrice,groupKey,quantity,unitPrice,total,components ordenados}|null. No nombres, reloj, costos ni firma fingida. Schema estricto: máximo100 intenciones/físicos/stock,30componentes por grupo, límites monetarios y cantidades; JSON_BODY_LIMIT configurable (1mb por defecto). Comparación de campos canónicos, no solo total. Es expectativa, nunca fuente de autoridad ni de snapshots.

Servidor reclama idempotencia, valida/resuelve una vez en la transacción de escritura y compara contra datos actuales. Cambio de precio/regla/revisión/composición/tier/stock o total/canCommit incompatible →409 COMMERCIAL_EXPECTATION_CHANGED sin efectos; inválidos al resolver conservan409 COMMERCIAL_REQUOTE_REQUIRED; bajo costo no consentido409 BELOW_COST_CONFIRMATION_REQUIRED; caja ausente/cerrada409 OPEN_CASH_SESSION_REQUIRED. UI puede solicitar quote v2 después de rechazo confirmado para revisión excepcional y nueva aceptación. No mantiene locks durante decisión ni acepta importes nuevos por efecto. Nuevas huellas v3 incluyen expectativa normalizada y datos de cobro; replay precede a revalidación, misma clave/cuerpo para resultado incierto. Distinta expectativa/intención con misma clave da conflicto. V1/v2 no incluyen expectativas nuevas ni cambian semántica.

Lectura POS recupera barcode con producto y prioriza exacto en páginas de búsqueda; filtro/tenant/paginación/DTO económico/no-store conservados. Cliente separa cache de entidades/resultados, aislados por usuario/negocio/permisos/depósito, búsqueda normalizada/página y refresco. Cobertura completa solo si página inicial fresca contiene todos los registros contados; de otro modo busca remoto≥2caracteres aunque haya coincidencias locales. Escáner exacto remoto es independiente. [Evidencia y límites](f2-4-commercial-performance-validation.md).

## F2.5 — Referencia administrativa y precios duales

CRUD privado de bundles agrega idReferenceDeposit nullable, retailPriceOverride y wholesalePriceOverride nullable, y modo CUSTOM_PRICES; los tres modos previos no cambian. Al crear, omisiones se guardan null. En update, idReferenceDeposit omitido conserva la referencia, null explícito borra; establecer/cambiar un ID exige tenant y depósito activo bajo lock. Referencia sin cambio puede conservarse aunque ahora inactiva y no implica disponibilidad. En CUSTOM_PRICES existente, omitir overrides conserva; null restablece automático. Cambiar de modo elimina overrides incompatibles; no se mezclan con fixedPrice. Control económico de revision aumenta ante cambios comerciales; referencia sola actualiza actor/fecha sin incrementar revisión ni contaminar snapshots/expectativa.

Base R/W suma maestros del mismo tier×cantidades, sin promociones individuales. Efectivo=override o base; Decimal60/HALF_UP. Wholesale exige política habilitada y maestros válidos de todos los componentes, incluso con override. Reparto CUSTOM usa ponderación del tier cobrado; legacy mantiene ponderación original. Configuración invertida se rechaza DUAL_PRICES_INVERTED; se valida representación y bajo costo de tiers elegibles con confirmBelowCost; ZERO_MARGIN sigue informativo. Cambios posteriores de maestros no alteran overrides: suprimen commercialSavings inválido y avisan RETAIL_BELOW_WHOLESALE. POS, retorno, snapshots y replay guardan únicamente economía servidor; expectedEconomy v3 añade overrides solo para CUSTOM_PRICES, sin alterar forma/huellas previas. Referencia nunca es depósito de venta obligatorio.

component-products conserva permisos bundles.view AND products.view/costo condicionado; agrega wholesaleEnabled en metadata para estimación administrativa. Preview protegido agrega prices.retail/wholesale con suma original, efectivo, ahorro del mismo tier, finanzas/avisos y commercialSavings; costos siguen solo bajo commercial.costs.view. DTOs operativos/públicos no agregan costos.

**Público negociado:** GET /api/public/catalog/bundles[/:slug]?contractVersion=2. Sin parámetro o con1 conserva forma y enum de tres modos, excluyendo CUSTOM_PRICES antes de COUNT/LIMIT; detalle de modo nuevo en legacy devuelve404. Otros combos publicados no se ocultan ni cambian precios. V2 admite CUSTOM_PRICES, contractVersion2/canonicalMode y commercialSavings {amount,percentage}|null en cada item. savings mantiene ahorro contra suma del mismo tier; commercialSavings compara efectivos R−W, solo ambos elegibles, W habilitado y W<R. Es ventaja mayorista condicional, no promoción universal ni histórico. Sin negociación se omiten todos esos campos nuevos. no-store/asOf/nextPriceChangeAt/vigencias/stock global/envelope preservados. Consumidor legacy externo no fue ejecutado: fixture estricta del productor anterior+negociación evita depender de claves desconocidas ignoradas.

[JSON real de lista](examples/f2-5-dual-public-list.json) · [JSON real de detalle](examples/f2-5-dual-public-detail.json) · [Gate y traspaso de catálogo](f2-5-sales-dual-bundles-validation.md).


## F2.6-A — Búsqueda exacta POS y búsqueda pública

GET `/api/sales/pos/products/by-barcode?idDeposit=1&barcode=000AB-01` requiere BUSINESS y `sales.create`; tenant desde sesión. Query estricta: solo idDeposit entero positivo≤2147483647 y barcode string trim1..100; conserva ceros/alfanuméricos. Case sensible tras preselección indexada con collation DB. No admite search/page/limit/ids/idBusiness. Misma lectura consistente UTC, DTO PosProduct, promociones internas R/W y no-store que POS general.

Éxito200: `{status:true,data:{found:true,product:PosProduct,asOf:"...Z",nextPriceChangeAt:null}}`. Ausencia200: `{status:true,data:{found:false,product:null,asOf:"...Z",nextPriceChangeAt:null}}`. Producto agotado devuelve found:true y stockQuantity:0, nunca se confunde con ausencia. `product` contiene exactamente los campos de `items[]` del POS general, sin costos. Validación400 (Zod/formato comercial existente); depósito ajeno/inactivo400 `DEPOSIT_UNAVAILABLE`; ambigüedad409 `BARCODE_AMBIGUOUS`; auth401/permisos403; error inesperado500 con tratamiento existente sin SQL expuesto. No confundir errores de transporte con found:false. LIMIT2 defensivo, UNIQUE tenant/barcode verificado; no elección arbitraria. Desde F2.6-B, escáner Cajora consume la ruta exacta, sin fallback genérico; requiere backend A compatible antes de servir ese frontend.

GET `/api/sales/pos/products` conserva search/ids/page/limit≤100, nombre parcial/frase literal del contrato previo y código exacto prioritario; no adopta tokens públicos. Stock contextual del depósito, categoría/producto activos STOCK y DTO/relojes iguales, sin nuevo cache.

GET `/api/public/catalog/products`: misma firma HTTP y procedure de cinco parámetros; search≤150 caracteres con espacios normalizados y≤8 tokens, exceso400 sin truncamiento. Todos los tokens deben coincidir en nombre/descripcion/categoría/slug de categoría; cada uno puede coincidir en campo distinto. `%`, `_`, `!` literales. categorySlug AND search, sin inferencia de categorías ni fuzzy. Stratech y Extratech no son equivalentes. Un término mantiene ranking legado; múltiples: nombre exacto, prefijo/frase en nombre, todos los tokens en nombre, categoría exacta, resto; ties nombre/ID. Orden previo a LIMIT, COUNT mismo universo. DTO/no-store/promociones batch/stock global de depósitos activos preservados. [SQL/gate/métricas y despliegue](f2-6a-search-backend-validation.md).

## F2.6-B — Consumo POS Cajora

No agrega endpoints ni payloads económicos. Modal envía idDeposit/search/page/limit30 solo por submit, IDs guardados conservan100. Usa orden/página del servidor sin refiltro más restrictivo; cache contextual≤30s y próxima frontera con reloj monotónico. Borrador distinto de término enviado; editar oculta/cancela anteriores, no pierde selección.

Scanner usa PosBarcodeResult discriminado de A con solo idDeposit/barcode string, case/ceros conservados y sin fallback genérico. FIFO32 incluyendo activa, cada lectura es una unidad, dedupe solo de lookup. Entidades frescas activas STOCK del mismo depósito pueden resolver localmente; no confiar en products sin frescura. Reset, contexto, caja, commit y desmontaje invalidan intenciones; se anuncian descartes y no se confirma con cola pendiente. No hay POST quote por agregado/cantidad; la validación económica final v3 sigue en servidor.

B4 de catálogo queda fuera de este checkout; su contrato público A no cambió. [Evidencia y límites](f2-6b-pos-frontend-validation.md) · [Traspaso VITRUNO](f2-6b-vitruno-handoff.md).

## F2.7 — Planificación local de reposición y compra

No cambia API/SQL. PurchaseCartItem incluye unitType desde todos los productores. Cantidades UNIT enteras y otras hasta2 decimales según DECIMAL(18,2) del procedure; borradores v1 de3 decimales se conservan como texto para corrección explícita. Máximo100 detalles. Precio/descuento/subtotal monetarios2 decimales; header bruto=round(sum(q×c)), descuento=sum(descuentos distribuidos), total=bruto−descuento; cada físico redondea su neto. Helper Decimal común para store/hook/modal/impresión y presupuesto; global sobre netos de descuentos fijos con restos en centavos determinísticos. Se muestran ajustes de redondeo cuando corresponden.

Preparar/editar/imprimir/transferir no emite POST de compra. Presupuesto positivo obligatorio solo para reposición y reconocimiento actualizado de exceso antes de emitir/transferir/finalizar con vínculo; es control local, no autorización financiera del servidor. No exige presupuesto para compras normales.

Storage versionado por business/user, validado e hidratado tras autenticación/permisos existentes (stock.view_critical y purchases.create respectivamente). Cierre de navegador conserva; logout/revocación elimina scope. V1 sessionStorage migra conservando cantidades/snapshots, costo desconocido y presupuesto sin definir. Carrito de compra completo y metadata compartida persisten para recuperar el vínculo, no como historial backend ni sincronización entre equipos.

Transferencia atómica local por planId/revisión/contribuciones, repetición no suma; coincidencias y cambios manuales requieren preview/decisión. Tras éxito/replay se consume únicamente parte vinculada realmente recibida y sin modificaciones posteriores del plan. Registro incierto conserva UUID/payload inmutable; recarga no reenvía y UI bloquea edición hasta retry explícito de ese intento. Marcador de éxito permite repetir limpieza local sin restaurar una compra ya registrada. Revisión de storage/eventos y Web Locks reducen riesgo entre pestañas, sin garantía transaccional de localStorage. Backend mantiene autoridad de tenant, compras e idempotencia. [Pruebas, política y rollback](f2-7-restock-purchase-planning-validation.md).
