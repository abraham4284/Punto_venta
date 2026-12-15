# F2.7 — Planificación de reposición y compras

Fecha: 2026-12-15 (Argentina). Base inicial limpia `dev/d230a5e`. Fase única A–E implementada en frontend. F2.6 POS desplegada según brief del operador; no se reabre ni se verifican ramas/hosting remotos. Sin cambios backend/API/SQL, migraciones, dependencias, DB real, compras reales, Git de escritura ni deploy.

## Resultado y archivos

- Reposición incorpora costo estimado editable, referencia/fecha, presupuesto obligatorio para emitir/transferir, total parcial/completo, subtotales y cantidades por unidad. Agregar resultados no reemplaza cantidades/costos existentes; revisión explícita permite usar costos del reporte visible. No se modifica maestro o stock al editar.
- Presupuesto con Decimal: <90% OK;90–100% advertencia;>100% exceso. Ejemplo600.000/1.000.000 informa400.000 de exceso. Cada acción que emite/transfiere y cada finalización exige un nuevo reconocimiento con importes actuales cuando hay exceso; no se memoriza aprobación ni se eleva automáticamente el presupuesto. Se puede editar sin presupuesto; total parcial no se presenta aprobado. Compra normal sin plan no exige presupuesto.
- PurchaseCartItem ahora incluye unitType por todos los productores reales: AddToPurchaseModal y mapeo masivo/Stock crítico. Store compartido, lateral y modal editan cantidad/costo/descuento fijo, sin quitar/reagregar. Identidad producto+depósito inmutable. Borradores inválidos se comparten, señalan error y bloquean payload/impresión; no se borra el descuento para hacer válida una reducción de costo/cantidad. Proveedor/global/observación compartidos y persistidos; cerrar modal conserva edición.
- Listas de reposición y compra utilizan el pipeline existente de snapshot/portal/prepareInventoryImages/window.print. Fotos activas por defecto; sin fotos no se crean imágenes ni se invoca su preparación. Timeout/cancel/fallback existentes. Snapshot inmutable: cerrar y generar nuevo para cambiar datos. A4 vertical, encabezados de tabla repetidos, filas sin cortes, total final, proveedor/observación/descuentos/presupuesto/aviso y no fiscal. No se modifica ningún comprobante histórico. “Guardar PDF” es la opción del diálogo del navegador.
- Transferencia local sin POST de todas las líneas válidas, una operación de store. Conserva plan y presupuesto. Repetir revisión ya aplicada no suma. Carrito con coincidencias o vínculo previo requiere reconciliación explícita, con cantidades finales y costo del plan/costo conservado. Diferente unidad se rechaza; distinto plan exige terminar/vaciar el carrito vinculado. No se alteran stock, caja o maestros.

Archivos principales: stores `stock/store/restockCart.store.ts` y `purchases/store/purchaseCart.store.ts`; helpers `purchase-math`, `scoped-draft`, `budget-approval` y `restock`; componentes `purchases/components/planning`, sheet/modal de compra, AddToPurchaseModal, RestockCartSheet/PrintDialog/PrintDocument; hook usePurchases; CreatePurchasePage, InfoStockCritical, mapeo de exportación y auth.store. Tests `purchase-planning.test.mjs` y fixture/expectativas justificadas en `restock.test.mjs`. No client/text.txt, Sales/POS, catálogo-web, permisos backend, pagos ni caja editados.

## Precisión y contrato económico

Inspección estática: API permite hasta100 detalles; unitPrice/discountAmount/subtotal tienen dos decimales; header bruto=round(sum(quantity×price)), descuento=sum(descuentos físicos), total=header bruto−descuento. Cada subtotal físico=round(quantity×price−descuento). SQL purchases.sql lee quantity con DECIMAL(18,2) y exige enteros UNIT. La UI anterior de reposición permitía3 decimales y AddToPurchase ofrecía step0.001: discrepancia real, corregida solo en frontend. Valores v1 de3 decimales se conservan como texto inválido para corrección explícita, nunca redondeados al migrar.

Decimal60/HALF_UP compartido para línea/header, distribución global por netos con restos mayores y empate de orden de línea. No se descuenta de líneas equivocadas ni se usa Math.max/aritmética flotante para dinero. Bruto se redondea una vez como API; suma de subtotales físicos puede diferir un centavo y la compra muestra ajuste de redondeo. Casos no representables con descuentos monetarios de2 decimales se bloquean, sin importe negativo. Plan estimado también redondea el bruto acumulado. Se conservan descuentos fijos y porcentaje global0..100.

Límites UI conservadores: cantidad positiva≤1.000.000, UNIT entera/otras≤2 decimales; ARS positivos≤9×10¹² (descuento admite0); línea y header≤9×10¹², máximo100 líneas de compra. No se amplían límites de DB ni se cambia contrato servidor. Número de productos y cantidades UNIT/KG/L se informan por separado.

## Persistencia, auth y pestañas

localStorage v2 por claves exactas `cajora-restock-v2:<business>:<user>` y `cajora-purchase-v2:<business>:<user>`. No lectura de costos antes de autenticar/autorizar. Acceso sigue permisos reales: stock.view_critical autoriza reporte/reposición con costos; purchases.create junto con una fuente privada de lectura de costos (products.view/stock.view/stock.view_critical/purchases.view) autoriza hidratar preparación de compra. No se hidratan costos si se revocan todas esas lecturas. OWNER conserva semántica existente. No se agrega commercial.costs.view al flujo de compras: es un permiso de otro subsistema.

Zod valida versión/scope/identidades únicas/unidad/números/campos/derivados. Restock v1 en sessionStorage migra solo para el mismo scope: conserva líneas/textos/snapshots, costo desconocido y presupuesto vacío; elimina v1 únicamente tras escritura exitosa. Corrupto/incompatible se conserva con aviso/bloqueo, no se pisa ni se convierte en catálogo vacío silenciosamente. Quota/storage deshabilitado deja memoria usable y aviso de recuperación no garantizada. No tokens/credenciales almacenados.

Se persiste el carrito de compra completo (junto con proveedor/descuento/observación, drafts y vínculo), decisión necesaria para recuperar/reconciliar sin sumar dos veces. Guardado/SAVING o UNCERTAIN se restaura como UNCERTAIN: ninguna petición automática. Clave UUID y payload inmutable se recuperan y solo se reintentan explícitamente. Validación confirmada4xx descarta intento; red/5xx/408/429/409 conserva. Web Locks serializa el inicio/envío entre pestañas compatibles; sin Web Locks no se envía el registro. Backend sigue siendo autoridad idempotente. Cambiar de sesión durante respuesta nunca limpia otro carrito.

Revisión persistida + comparación previa a escritura y evento storage bloquean una pestaña obsoleta. No se promete transacción distribuida de localStorage ni sincronización entre pestañas/equipos. Eliminación de claves desde otra pestaña borra memoria de planificación y exige revisar sesión. Logout explícito/revocación purgan exactamente el scope; cambio de usuario/negocio limpia memoria antes de hidratar el nuevo autorizado. El simple cierre del navegador conserva borrador. Datos locales no están cifrados y no son un historial de pedidos del servidor.

## Política de reconciliación y éxito

Vínculo: planId, revisión, líneas/contribución transferida, snapshots esperados y presupuesto. Revisión idéntica+carrito idéntico es no-op. Para cambios se presenta preview: de la cantidad actual se retira hasta la contribución anterior presente y se añade el nuevo plan. Restante manual/preexistente se conserva. Costos y descuentos existentes se conservan explícitamente y el preview muestra costo elegido en plan frente a costo que quedará en compra; para adoptar otro costo, editarlo en compra. No se infiere intención del operador ni se sobrescriben descuentos silenciosamente. La operación completa valida antes de mutar, incluidas unidades, límites y errores del carrito.

Vaciar compra desvincula sin borrar plan; se puede transferir nuevamente. Vaciar plan no borra compra independiente; otro plan no se mezcla a ciegas con un vínculo activo. Cerrar/cancelar modal no pierde plan. Error o resultado incierto no limpia carrito ni reposición.

Éxito HTTP inequívoco/replay guarda marcador local con cantidades consumidas y vacía compra; luego consume solo claves del plan vinculado cuyo texto/costo no fueron cambiados después de transferir. Cantidades preexistentes tienen prioridad; se consume hasta contribución planificada realmente registrada. Recepción4/10 deja6; líneas retiradas/con cambios posteriores y líneas nuevas se conservan. Si todo se recibió, presupuesto se resetea. Marcador persiste para recuperar una interrupción entre éxito y limpieza; limpieza idempotente, compra exitosa no se restaura ni reenvía al recargar. No se pretende historial durable de pedidos backend.

## Validación ejecutada

- `node --test scripts/purchase-planning.test.mjs`:31 PASS (focal incluida en la suite, no sumar doble).
- `node --test scripts/*.test.mjs`:638 PASS,0 fallos/omitidas. Incluye regresiones de Stock, Excel, impresión/timeout/cancelación, compras-mapeos, auth/otros helpers y POS anteriores.
- `npm run build`:PASS (tsc-b + Vite). Warnings previos de chunks grandes/imports dinámicos inefectivos, sin nuevas dependencias.
- ESLint acotado a fuentes modificadas, nuevos helpers/componentes y ambas suites:PASS. No lint global ni gate backend irrelevante.
- Restock tests históricos adaptan fixture para autorización explícita/localStorage, campo unitType aditivo, nueva política de conservar almacenamiento corrupto y precisión2 comprobada en SQL. No se cambian resultados económicos históricos arbitrariamente ni se desactivan pruebas.
- Chrome real headless con stores/componentes/usePurchases/auth reales y adaptador Axios sintético:9 grupos aprobados: footer reposición responsive; transferencia/doble clic0POST; recarga persistida; edición sheet→modal; PDF compra con foto por defecto/descuento; modal responsive; PDF reposición sin fotos; red incierta→recarga→retry misma clave→recepción parcial; revocación/logout con purga acotada. Matrices1920/1366×768/1280×720/1024×576 equivalente125%/768/375/390. Sin overflow de documento, controles editables y footer accesible tras transiciones. Header/filas comparten ancho desplazable en compra; móvil apilado. Se inspeccionaron capturas y primera/última página de la lista.
- PDF de reposición42 líneas:4 páginas A4 (594,96×841,92pt), thead repetido, filas completas, footer con total8.275.005/presupuesto600.000/exceso7.675.005 y aviso; sin UI de fondo. Compra:PDF de1 página A4 separado e inspeccionado visualmente, foto embebida de fixture y descuento fijo, sin comprobante histórico. Poppler/pdfinfo/pdftoppm usados conforme a skill PDF; no paquetes instalados.

Artefactos completos (JSON de navegador, logs, capturas, PDF y fuente del harness) en la carpeta local `f27-planning` de visualizations de esta sesión. Harness temporal retirado del repo; no costos reales/secretos/artefactos temporales versionados. Casos de imágenes fallidas/timeout/cancelación están en suite existente (EventTarget simulado); QA PDF foto embebida y modo sin fotos. No certificación de CDN remoto, impresión física, Safari/Firefox, carreras multi-pestaña reales de carga masiva, DB/API autenticada, producción ni política fiscal. No autorización/gate MySQL nuevo F2.7 utilizado. Los POST del adaptador ocurren solo al confirmar/reintentar; edición, transferencia e impresión no llaman API de compra.

## Comprobación manual en QA sin registrar una compra real

Con usuario autorizado y datos ficticios, preparar dos productos/depositos desde distintas páginas, presupuesto600000. Editar costos/cantidades hasta539999,99/540000/600000/1000000: observar estados, total parcial cuando hay un input vacío y exceso400000. Imprimir/Guardar PDF exige presupuesto válido y confirma exceso con importes actuales. Desactivar fotos y comprobar documento compacto.

Transferir, repetir y recargar: no se duplican unidades. Abrir compra lateral/finalización, editar cantidad/costo/descuento y comprobar que ambas vistas coinciden; costo insuficiente frente al descuento bloquea hasta corregirlo. Cambiar el plan y revisar preview antes de reconciliar. No pulsar Registrar compra contra una API real en esta comprobación; la recepción parcial/resultado incierto se validó solo en adaptador sintético. Cerrar navegador sin logout conserva; logout/revocación elimina scope y se informa en UI. Para pruebas con API real hace falta autorización y ambiente aislado adicionales.

## Rollback y cierre

READY FOR QA / implementación A–E completa; despliegue a cargo del operador. Antes de revertir frontend, exportar/copiar solo las dos claves del scope legítimo y, si aún existe, sessionStorage v1. No limpiar todo localStorage. Frontend anterior desconoce v2: no los migrará automáticamente a v1 ni recuperará un carrito de compra persistido. Para retomar en la versión nueva conservar copias con mismo usuario/negocio; para recrear en UI anterior usar cantidades/unidades que admita sin perder costos/presupuesto en una copia externa segura. Nunca restaurar un intento incierto como compra nueva: revisar historial y resolver/replay con misma clave/payload en la versión compatible. No SQL de rollback.

Sin commit/push/PR/merge/deploy. Git diff/check y rutas documentales se revisan al cierre. No evidencia de producción inferida.

## Inventario del diff

22 archivos existentes modificados y8 nuevos, todos frontend/tests/documentación. No server/ ni SQL.

- `client/docs/testing.md`
- `client/scripts/restock.test.mjs`
- `client/src/views/businesses-app/module/auth/store/auth.store.ts`
- `client/src/views/businesses-app/module/purchases/components/modal/AddToPurchaseModal.tsx`
- `client/src/views/businesses-app/module/purchases/components/modal/PurchaseCartModal.tsx`
- `client/src/views/businesses-app/module/purchases/components/sheet/PurchaseCartSheet.tsx`
- `client/src/views/businesses-app/module/purchases/hooks/usePurchases.ts`
- `client/src/views/businesses-app/module/purchases/page/CreatePurchasePage.tsx`
- `client/src/views/businesses-app/module/purchases/store/purchaseCart.store.ts`
- `client/src/views/businesses-app/module/purchases/types/index.ts`
- `client/src/views/businesses-app/module/stock/components/critical/RestockCartSheet.tsx`
- `client/src/views/businesses-app/module/stock/components/critical/RestockPrintDialog.tsx`
- `client/src/views/businesses-app/module/stock/components/critical/RestockPrintDocument.tsx`
- `client/src/views/businesses-app/module/stock/helpers/restock-excel.helper.ts`
- `client/src/views/businesses-app/module/stock/helpers/restock.helpers.ts`
- `client/src/views/businesses-app/module/stock/page/InfoStockCritical.tsx`
- `client/src/views/businesses-app/module/stock/store/restockCart.store.ts`
- `docs/contracts.md`
- `docs/decisions.md`
- `docs/project-state.md`
- `docs/restock-v2-validation.md`
- `docs/tasks.md`
- `client/scripts/purchase-planning.test.mjs`
- `docs/f2-7-restock-purchase-planning-validation.md`
- `client/src/views/businesses-app/module/purchases/components/planning/BudgetSummary.tsx`
- `client/src/views/businesses-app/module/purchases/components/planning/PurchaseLineEditor.tsx`
- `client/src/views/businesses-app/module/purchases/components/planning/PurchasePlanningSummary.tsx`
- `client/src/views/businesses-app/module/purchases/helpers/budget-approval.helper.ts`
- `client/src/views/businesses-app/module/purchases/helpers/purchase-math.helper.ts`
- `client/src/views/businesses-app/module/purchases/helpers/scoped-draft.helper.ts`

Cierre verificado: `git diff --check` PASS; rama dev y estado/diff revisados;227 enlaces locales Markdown comprobados sin faltantes y ADR-020 único. Diff tracked249 inserciones/940 eliminaciones más los8 archivos nuevos enumerados. Harness temporal ausente.
