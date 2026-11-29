# Política mayorista configurable — validación

> El registro de implementación se conserva como evidencia histórica. Ver el estado operativo vigente en «Actualización operativa posterior — 2026-11-29», al final.

Fecha: 2026-11-29. Base inspeccionada: `dc35ba1`, rama `dev`, inicialmente sin cambios. La referencia QA del prompt histórico no reemplaza el checkout actual; no se cambió de rama. Implementación y validación sin DB; migración y gate real pendientes.

## Comportamiento

Cada negocio elige una sola condición inicial: AMOUNT o QUANTITY. Se conservan ambos mínimos al cambiar de modo o deshabilitar el switch, pero solo interviene el activo. No se agregan AND/OR ni reglas por producto/categoría.

- AMOUNT: candidato = suma Decimal de cada cantidad por precio mayorista vigente, redondeada por línea a dos decimales, antes de descuentos y sin envío. Igualar el mínimo califica.
- QUANTITY: candidato = suma Decimal de cantidades de productos cuyo `unit_type = UNIT`. Dos unidades A + una B suman tres; dos UNIT + un KG suman dos. No cuenta líneas ni mezcla unidades medidas. Cantidad configurable entera positiva, segura y limitada a 2147483647 por la columna INT firmada.
- Solo Customer RETAIL compara el candidato correspondiente con el mínimo activo. Si califica y la venta se registra WHOLESALE, se promueve dentro de la transacción de Sales.
- Customer WHOLESALE existente, creado o editado manualmente, compra desde una unidad sin repetir mínimo por importe/cantidad. Mantiene negocio habilitado/configuración válida, cliente activo del tenant, productos activos, precio mayorista válido, cantidades válidas y precio enviado coincidente con catálogo.
- `wholesale_since` solo se escribe al promover RETAIL. Customers no cambió funcionalmente: alta/manual asigna fecha en SQL, WHOLESALE → WHOLESALE la preserva, y retorno manual a RETAIL la limpia. No se recalculan ventas históricas ni precios.
- Configuración activa inválida o tipo desconocido falla cerrado con `WHOLESALE_DISABLED`. Mínimo no alcanzado conserva `WHOLESALE_MINIMUM_NOT_REACHED`, con mensaje genérico de condición inicial. No hay fallback entre políticas.

El caller de `applyWholesalePricing` conserva ownership de conexión/transacción. Cliente/productos siguen bloqueados con FOR UPDATE y negocio con LOCK IN SHARE MODE. Promoción antecede a detalles/pagos/delivery dentro de esa misma transacción; fallo posterior hace rollback. Replay de una venta confirmada sale antes de consultar política/promover y no reescribe fechas, incluso si la configuración cambió.

## Archivos y contratos

Backend Business: [tipos](../server/src/modules/businesses-app/businesses/types/business.types.ts), [validación](../server/src/modules/businesses-app/businesses/validations/business.validations.ts), [service](../server/src/modules/businesses-app/businesses/services/business.service.ts). Backend Sales: [helper](../server/src/modules/businesses-app/sales/helpers/wholesale-pricing.helper.ts), sin cambios al controller, contrato de creación, ownership ni procedures Sales/Customers.

`GET /api/businesses` y respuesta PATCH incorporan `wholesaleQualificationType: AMOUNT | QUANTITY` y `wholesaleMinimumQuantity: number | null`, manteniendo enabled/amount. PATCH conserva `business.update` y tenant autenticado. Cuando se usa algún campo nuevo se exige la política completa (cuatro campos); null limpia un mínimo inactivo. Los mínimos presentes deben ser válidos, aunque estén inactivos o el switch apagado. Enabled exige el mínimo del modo activo. Los patches de name/slug/logo/businessType sin política la preservan.

El par legacy `{ wholesaleEnabled, wholesaleMinimumAmount }` sigue aceptado: selecciona AMOUNT explícitamente y preserva la cantidad almacenada. No cambia de modo por inferir importes. Se distingue de un tipo desconocido, rechazado por Zod y por la evaluación de Sales.

Firma exacta de `sp_update_business`, en orden (diez binds):

```sql
sp_update_business(
  p_idBusiness INT,
  p_name VARCHAR(160), p_slug VARCHAR(180), p_logo_url VARCHAR(500),
  p_update_logo_url TINYINT, p_business_type VARCHAR(100),
  p_wholesale_enabled TINYINT, p_wholesale_minimum_amount DECIMAL(18,2),
  p_wholesale_qualification_type VARCHAR(20), p_wholesale_minimum_quantity INT
)
```

`p_wholesale_enabled IS NULL` conserva toda la política. Con enabled presente y tipo NULL se aplica el par legacy AMOUNT, sin borrar quantity. Frontend moderno envía tipo explícito, ambos mínimos y enabled.

Frontend Business: [tipos](../client/src/views/businesses-app/module/businesses/types/index.ts), [schema](../client/src/views/businesses-app/module/businesses/validations/businesses.validations.ts), [UpdateBusinessModal](../client/src/views/businesses-app/module/businesses/components/modal/UpdateBusinessModal.tsx), [BusinessProfileCard](../client/src/views/businesses-app/module/businesses/components/card/BusinessProfileCard.tsx). Un radio group elige modo, muestra el mínimo activo y conserva el valor oculto. Se validan strings antes de HTTP, con errores visibles por campo. Perfil muestra condición y mínimo correspondiente.

Frontend Sales: [helper](../client/src/views/businesses-app/module/sales/helpers/wholesale-pricing.helpers.ts) centraliza candidato monetario, candidato UNIT, mínimo faltante, promoción y bloqueos; [ProductEntrySection](../client/src/views/businesses-app/module/sales/components/create/ProductEntrySection.tsx) muestra importe o unidades. `useSales` ya consume el helper y la respuesta Business completa; no duplica lógica. Se mantiene el campo `wholesaleCandidate` y se agregan `wholesaleCandidateAmount`, `wholesaleCandidateQuantity`, `quantityRemaining`; `amountRemaining` solo corresponde al modo AMOUNT para un cliente sujeto al mínimo.

Storefront: [tipos](../server/src/modules/storefront-app/catalog/types/catalog.types.ts), [mapper](../server/src/modules/storefront-app/catalog/helpers/catalog.mapper.ts) y [procedure](../server/src/db/procedures/storefront_catalog.sql). `GET /api/public/catalog` agrega `pricing.wholesaleQualificationType` y `pricing.wholesaleMinimumQuantity`, manteniendo los campos previos y selección del slug público configurado. No expone costos ni datos de clientes. **Consumidor VITRUNO externo pendiente:** debe usar el tipo para elegir importe/cantidad; este repo no incluye su implementación.

## SQL preparado y rollout

[manual/009_wholesale_qualification_policy.sql](../server/src/db/manual/009_wholesale_qualification_policy.sql) agrega:

```sql
wholesale_qualification_type ENUM('AMOUNT','QUANTITY') NOT NULL DEFAULT 'AMOUNT'
wholesale_minimum_quantity INT NULL
```

Negocios existentes conservan enabled/amount y heredan AMOUNT. Reemplaza el CHECK anterior, que exigía importe incluso para QUANTITY, por uno que valida el modo, valores presentes y el mínimo activo. Diferencia DROP CHECK MySQL / DROP CONSTRAINT MariaDB según versión. Retomable por existencia; no repara definiciones divergentes y DDL hace commit implícito. No altera Customers/Sales, precios ni datos históricos; tampoco crea tablas/índices/permisos.

[Schema 002](../server/src/db/schema/002_create_tables.sql), [CHECK canónico 005](../server/src/db/schema/005_add_constraints.sql), [businesses.sql](../server/src/db/procedures/businesses.sql) y baseline alineados. Manual 007 permanece histórico. El [ejemplo opcional por slug](../server/src/db/manual/configure_wholesale_business.example.sql) fue ajustado para seleccionar AMOUNT después de 009 y continúa con slug NULL/ROLLBACK por defecto. Se recomienda configurar desde UI.

Baseline SHA-256: `7e9f0fbdfbabb990fe364763e43c977548de9f5e8a35b44ddb37b04530678431`. Sin cambios al manifest/install porque no hay fuentes canónicas nuevas que registrar; la migración manual no forma parte del instalador limpio. Reposición conserva funcionalidad/SQL previos; solo se regenera naturalmente el baseline.

Estado de rollout actualizado al 2026-11-29 según confirmación del operador; columna de gate sin cambios:

| Ambiente | Migración 009 | Procedures | Gate real |
| --- | --- | --- | --- |
| Local | Aplicada/sincronizada según operador | Sincronizados según operador | No ejecutado |
| Test/QA | Aplicada/sincronizada según operador | Sincronizados según operador | Preparado, no ejecutado |
| Producción | Aplicada/sincronizada según operador | Sincronizados según operador | No ejecutado |

Sin conexión, SQL manual ni migración ejecutada en esta fase. La sincronización anterior informada por el operador no aplica automáticamente este cambio nuevo.

Orden: respaldar/verificar destino; aplicar 009; reimportar completos businesses.sql y storefront_catalog.sql; desplegar backend; desplegar frontend; elegir política/cantidad desde Mi Empresa; smoke autorizado. Coordinar ventana de despliegue: mezclar backend de ocho binds con procedure de diez falla. **No instalar baseline en DB existente.** Verificar ambos motores reales: la validación estática no ejecuta DDL ni asegura planes de consulta.

## Pruebas ejecutadas

- Backend: `npm run typecheck`, `npm run build` aprobados.
- SQL de archivos: `npm run db:build-baseline`, `npm run db:validate-baseline` aprobados; no acceden a DB.
- Backend DB-free: `node node_modules/vitest/vitest.mjs run --config vitest.business-time.config.ts --reporter=dot`: **381/381**, incluyendo **34 casos nuevos** de política. Previamente pasó el subconjunto wholesale de 321 casos antes de los dos últimos tests. Config sin setup de integración, pools/config de catálogo simulados; HTTP de las suites usa loopback autorizado. Incluye regresiones de Sales, Customers, Returns, Orders/Delivery, catálogo y fechas.
- Frontend: `node scripts/wholesale-pricing.test.mjs`: **97/97**; `node scripts/wholesale-price-visibility.test.mjs`: **20/20**. Cubre importe bajo/igual/superior, cantidades 1/2/3/4, varios productos, KG excluido, clientes existentes/manuales, switch, configuración/cantidades inválidas, precio faltante y formulario. Prueba de **48 combinaciones** ejecuta el helper backend real con conexión simulada y compara su aceptación/rechazo con el cálculo frontend para ambos modos, ambos tiers, seis cantidades y UNIT/KG.
- Frontend: `npm run build` y ESLint acotado a los seis archivos TS/TSX modificados aprobados. Permanecen warnings preexistentes de bundle/imports dinámicos compartidos; no equivalen a lint global.
- Chrome headless/Vite con componentes reales y guardado de configuración simulado: carga AMOUNT 50000; cambia a QUANTITY; rechaza 0 y 1.5 sin guardar; guarda/reabre 3; exactamente un radio seleccionado; cambia a AMOUNT conservando 50000; rechaza importe 0; apagar/encender conserva ambos valores. Sales muestra dos unidades pendientes, calificación al llegar a tres y cliente WHOLESALE con una unidad sin mínimo. En QUANTITY el aviso de progreso no muestra importe.
- Capturas en 320/375/768/1440 px; sin overflow horizontal del documento y formulario usable. Revisión visual de modal en mobile/desktop y perfil/aviso Sales. Sin excepciones JS. No es un E2E contra API/DB reales.
- Evidencias locales: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/wholesale-policy/` con capturas, qa.json y copia de fixture/script. Temporales retirados del repo.
- Cierre documental: enlaces/rutas y `git diff --check`, `git status --short`, `git diff --stat`. Sin commit/push ni cambios de rama.

## Gate preparado y límites

[Integración mayorista](../server/src/tests/integration/wholesale-pricing/wholesale-pricing.integration.test.ts) mantiene escenarios AMOUNT y agrega preflight de ambas columnas más casos QUANTITY: dos unidades rechazadas, tres promueven, siguiente unidad conserva fecha, replay tras cambiar política, alta/promoción manual y rollback por stock insuficiente. **Actualizada y tipada, no ejecutada:** requiere autorización explícita y DB test verificada con 009/procedures instalados. Los unit tests prueban invocación de rollback y estructura SQL; solo el gate real demuestra rollback de filas/fecha y concurrencia en MySQL.

La referencia a bases sincronizadas del documento adjunto es contexto operativo previo; el checkout real estaba en `dev`, no en la referencia QA. No se sobreescribió Reposición ni se recalcularon históricos. Quedan pendientes instalación por ambiente, integración real, smoke autenticado de Mi Empresa/Sales y adaptación del consumidor público externo.

Commit sugerido, solo texto:

```text
feat(wholesale): permitir calificación inicial por importe o cantidad

- Agregar política AMOUNT/QUANTITY y migración compatible para negocios existentes.
- Calificar por cantidades UNIT preservando clientes mayoristas y promoción transaccional.
- Actualizar Mi Empresa, progreso de Ventas y contrato público del catálogo.
- Incorporar pruebas de paridad, gate preparado, baseline y documentación de rollout.
```

## Actualización operativa posterior — 2026-11-29

El operador confirma que la migración 009 y los procedures compatibles de businesses.sql y storefront_catalog.sql fueron aplicados/sincronizados en **Local**, **Test/QA** y **Producción**. La versión compatible de backend/frontend fue promovida en dev/qa/master y desplegada en producción según el operador. Estado: **DEPLOYED / DB SYNCHRONIZED**.

Esta actualización reemplaza los pendientes de instalación/rollout registrados al implementar y actualiza la tabla anterior; conserva las pruebas y límites históricos. No implica conexión directa de Codex a esas DB ni ejecución del gate HTTP/MySQL ampliado, smoke autenticado o prueba productiva. Esas validaciones siguen pendientes.

La semántica se mantiene: AMOUNT o QUANTITY, una sola condición activa; QUANTITY suma cantidades UNIT entre productos. WHOLESALE existente/manual no repite mínimo, sin reescribir wholesale_since. Pendiente externo: adaptar abraham4284/catalogo-web para interpretar QUANTITY; no se modificó ni se afirma una falla observada en ese consumidor. Referencias Git aportadas y límites de verificación local: [estado vigente](project-state.md).
