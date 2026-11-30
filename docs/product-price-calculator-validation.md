# Calculadora de precios por recargo y normalización decimal

Implementada el 2026-11-29 sobre `0066a73` en `dev`, checkout inicial limpio. Frontend solamente. Sin dependencia nueva, backend/SQL/DB, cambios de contrato HTTP ni despliegue. El prompt aporta una referencia master histórica; se trabajó sobre el checkout vigente sin cambiar de rama.

## Implementación

- [product-pricing.helper](../client/src/views/businesses-app/module/products/helpers/product-pricing.helper.ts) centraliza gramática, normalización, parseo Decimal, rango, formato canónico, recargo y conversión de precios al payload.
- [ProductPriceCalculator](../client/src/views/businesses-app/module/products/components/pricing/ProductPriceCalculator.tsx) es compartida por [ProductModalForm](../client/src/views/businesses-app/module/products/components/modal/ProductModalForm.tsx) (Nuevo/Editar) y [ProductPricesModal](../client/src/views/businesses-app/module/products/components/modal/ProductPricesModal.tsx) (Ajustar precios). Los recargos viven únicamente en estado local y se descartan al cerrar/cambiar producto; no se agregan a ProductFormValues, stores, storage, payloads ni DB.
- [products.validations](../client/src/views/businesses-app/module/products/validations/products.validations.ts) usa el helper para los tres precios. [ProductsPage](../client/src/views/businesses-app/module/products/page/ProductsPage.tsx) arma alta/actualización con los precios normalizados; ajuste rápido usa el mismo conversor. Se retiró Number(string) directo en esos precios, preservando campos no monetarios.
- ProductModalForm conserva el formulario y muestra errores cuando el callback falla, también si no trae errores por campo. Ajuste rápido mantiene sus valores ante validación fallida. La calculadora respeta el estado saving.

Reglas diferenciadas conservadas: costo/venta **mayores a cero** en alta/edición; costo/venta **mayores o iguales a cero** en ajuste rápido. Mayorista opcional y no negativo en ambos; vacío/espacios envía null, cero explícito envía 0.

## Decimal y representaciones

La fórmula es recargo sobre costo, sin confundirlo con margen sobre venta:

```text
precio = costo × (1 + recargo / 100)
```

Toda aritmética y redondeo de la calculadora usa Decimal.js con constructor local clonado de precisión 40, sin modificar la configuración global de otros módulos. Resultado redondeado a dos decimales con ROUND_HALF_UP. No hay cálculo monetario con operadores number/Math.round ni parseFloat.

| Costo | Recargo | Resultado canónico |
| --- | --- | --- |
| 10000 | 60 | 16000.00 |
| 10000 | 30 | 13000.00 |
| 126600,50 o 126600.50 | 30 | 164580.65 |
| 100,50 | 32,5 | 133.16 |
| 0.10 | 20 | 0.12 |
| 0.05 | 10 | 0.06 (HALF_UP) |
| 100 | 0 | 100.00 |

Precios y recargos aceptan dígitos y un separador decimal coma o punto, máximo dos decimales. Se recortan espacios exteriores. Se rechazan signos, exponentes, texto, NaN/Infinity, separadores múltiples o miles ambiguos, incluidos 1.000/1,000 y 126.600,50. Precios manuales de tres decimales se rechazan sin redondear; solo resultados calculados se redondean. Recargos válidos de 0 a 10000 inclusive.

Inputs text/inputMode decimal conservan strings mientras tienen foco. `100,`/`100.` se permiten como borrador; al blur siguen intactos y se consideran incompletos/ inválidos hasta terminar el decimal. Los valores válidos se normalizan al blur a punto/dos decimales. Ajuste rápido oculta el error live del campo enfocado y lo muestra al salir; alta/edición valida al submit. Labels, aria-invalid y descripciones de error se mantienen asociados.

Ejemplo de representaciones:

```text
Entrada: 126600,50
Normalizada: 126600.50
Decimal: construido directamente desde el string normalizado
Preview ARS: formatter existente formatCurrency (solo lectura)
Payload JSON: 126600.5
```

Rango monetario validado contra DECIMAL(18,2): hasta 9999999999999999.99. La conversión de persistencia a number se hace en el borde del request, después de validar Decimal. Además se comprueba el roundtrip decimal del número serializable: si un importe grande perdería precisión al enviarlo como JSON number, se devuelve error por campo y no se llama al API. El preview convierte a number solo para usar el formatter existente, nunca como fuente del cálculo o del payload.

## Aplicación y edición

El preview responde al costo y ambos recargos, pero no modifica los precios guardables. Solo **Aplicar precios**, type=button, copia venta/mayorista con dos decimales. Nunca cambia costo, stock, unidad ni modalidad, y no dispara HTTP. Enter dentro de un recargo no envía el formulario; Tab permite recorrer los controles.

Sin costo válido positivo o si falta/invalida algún recargo, Apply queda deshabilitado y no hay aplicación parcial. Los recargos vacíos no bloquean guardar precios manualmente. Después de aplicar se puede editar o borrar mayorista; cambiar costo/recargos solo actualiza preview, sin pisar lo editado. Un nuevo Apply es la única acción que vuelve a copiar ambas sugerencias.

No se modificaron importación masiva/Excel, etiquetas/PDF, Wholesale AMOUNT/QUANTITY, Customers, Sales ni código server. API sigue recibiendo priceCost/priceSale number y priceWholesale number/null, sin campos de recargo.

## Validaciones ejecutadas

- [Suite persistente](../client/scripts/product-pricing-calculator.test.mjs): `npm run test:product-pricing-calculator`, **57/57**. Incluye coma/punto, gramática inválida/miles, borradores, fórmulas, porcentaje decimal/cero, HALF_UP, rango, aislamiento de configuración Decimal, schemas, diferencia de cero entre formularios, mayorista vacío, payloads numéricos y error por pérdida de precisión. También verifica copy/controles del componente renderizado; interacciones comprobadas en navegador.
- `npm run build` desde client: aprobado. Permanecen warnings existentes de tamaño del bundle e imports dinámicos compartidos.
- `npm run lint`: **no aprobado por deuda ajena**, 8 errores y 2 advertencias en LiGeneral, badge, button, useForm, DepositModalForm y PaymentMethodModal. No se modificaron esos archivos.
- ESLint acotado a helper, calculadora, ambos modales, ProductsPage y products.validations: aprobado. No se presenta como lint global limpio.
- Navegador Chrome headless/Vite local: **ProductsPage real con Axios simulado**, sin API/DB reales. Alta con costo 126600,50 y recargos 60/30 produjo 202560.80/164580.65. Se editaron a 202500,50/164500,50 y se cambió recargo sin pisar la edición; POST envió números 126600.5/202500.5/164500.5, UNIT/stock y stock inicial 0 conservados, sin recargos.
- Edición reutilizó la misma calculadora, descartó porcentajes de la apertura previa, aplicó y guardó edición manual 199900,50 mediante PUT numérico. Ajuste rápido calculó sobre 100,50, permitió cambios manuales a 159,90/129,90 y cambio posterior de costo a 110,50 sin pisarlos; PATCH envió 110.5/159.9/129.9.
- En reapertura se verificaron porcentajes vacíos y guardado manual sin usarlos; borrar mayorista envió null. `100,` quedó intacto con foco y sin error agresivo; blur mostró error y bloqueó guardar, igual que tres decimales. Costo cero y un recargo faltante bloquearon Apply. Enter no generó escrituras y Tab movió foco entre recargos.
- Responsive: alta/edición a 320/375/768/1440 px; ajuste rápido a 320/768/1440 px. Scroll de modal y ausencia de overflow horizontal comprobados; capturas de mobile/desktop revisadas. Sin excepciones JavaScript. Las únicas escrituras observadas fueron los cuatro guardados explícitos, interceptados por el adapter de prueba.
- Artefactos locales: `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/product-pricing/` con capturas, qa.json y copia de fixture/script. Archivos temporales retirados del repo. Una repetición del script completó los códigos nativos de Backspace para verificar el campo vacío antes de guardar; no requirió cambios de producción.
- Rutas/enlaces documentales y `git diff --check`, `git status --short`, `git diff --stat`. Sin Git add/commit/push ni cambio de rama.

La prueba visual demuestra interacciones con datos en memoria, no persistencia real ni despliegue. No se ejecutaron comandos backend, baseline, migraciones ni MySQL. Resta smoke con API real y despliegue frontend a cargo del operador; no hay SQL que sincronizar por esta feature.

Commit sugerido (texto):

```text
feat(products): agregar calculadora precisa de precios por costo

- Calcular sugerencias minoristas/mayoristas con Decimal.js y recargo sobre costo.
- Aceptar coma o punto decimal en precios conservando el payload numérico.
- Reutilizar la calculadora en alta, edición y ajuste rápido con Apply explícito.
- Reorganizar ProductModalForm en secciones responsive con acciones sticky.
- Guiar el flujo costo → calculadora opcional → precios finales editables.
- Agregar pruebas persistentes y documentar QA y límites de validación.
```

## Ajuste de layout responsive — 2026-11-29

Cambio visual integrado sobre la misma implementación: ProductModalForm usa `sm:max-w-3xl lg:max-w-5xl`, límite `max-h-[92vh]` y márgenes laterales de 16 px. El cuerpo tiene scroll interno independiente del footer `sticky bottom-0`, con borde, fondo y z-index; su área termina antes de las acciones y no queda tapada.

Secciones discretas: Datos del producto, Precios e Inventario y modalidad. Desde md, categoría/código y nombre/imagen comparten dos columnas; descripción, slug read-only atenuado y disponibilidad ocupan el ancho. Los tres precios y los tres campos unidad/modalidad/stock mínimo comparten fila; depósito/stock inicial conservan su condición exclusiva de alta y usan dos columnas. La calculadora existente sigue inmediatamente bajo los precios, con recargos/sugerencias en dos columnas. En mobile todo se apila sin duplicar componentes. Se corrigió la asociación label/control de categoría y depósito. Las acciones permanecen Cancelar y Guardar producto.

Validaciones de este ajuste:

- Comparación con la copia previa al ajuste: código anterior al render idéntico y 16 bindings de Input/Textarea/Select/calculadora preservados al excluir clases e IDs de layout. Sin cambios en Decimal.js, normalización, callbacks de aplicación, payloads ni reglas comerciales.
- `npm run build` de client: aprobado; mismos warnings de bundle/imports compartidos. ESLint de ProductModalForm: aprobado. El lint global previamente ejecutado conserva los 8 errores y 2 advertencias ajenos documentados arriba; no se volvió a ejecutar para este ajuste.
- Chrome headless con ProductsPage real y Axios simulado: flujo de alta, edición y ajuste rápido repetido y aprobado, incluidos cálculos, edición manual, reapertura, mayorista vacío y cuatro guardados explícitos interceptados. Sin excepciones JavaScript ni conexión API/DB real.
- Medición de edición a **390×844**, **768×1024**, **1366×768** y **1920×1080**: límite de alto 92%, márgenes, columnas responsive y ausencia de overflow horizontal verificados. En notebook/desktop el diálogo mide 1024 px. Footer visible y estable al recorrer el scroll, sin solapamiento con el contenido. Campos de alta/edición presentes según su condición. Tab desde disponibilidad recorre Cancelar y Guardar producto.
- Capturas revisadas: datos y precios en notebook, inventario en mobile. Artefactos, mediciones `layout.json`, resultado `qa.json` y fixture/script de reproducción en `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/product-pricing/layout-polish/`. Fixture temporal retirado del repo.

El cambio conserva los límites de la validación anterior: navegador con datos simulados, sin acreditar persistencia real, despliegue ni otros motores de navegador. Sin commit ni push.

## Jerarquía final de Precios — 2026-11-29

Ajuste visual posterior que reemplaza la fila previa de tres precios: costo primero, calculadora visible inmediatamente debajo y bloque **Precios finales** al final, con venta/mayorista en dos columnas desde md y apilados en mobile. Ayuda: “Podés modificar estos precios manualmente antes de guardar.” No se introdujo estado colapsable.

El componente compartido usa el título “Calcular precios desde el costo” y la descripción opcional solicitada; este copy también aparece en el ajuste rápido, sin modificar su comportamiento. La expectativa de texto de la prueba existente fue actualizada. Helper monetario, schemas, normalización, callbacks, payloads y aplicación explícita permanecen intactos.

Validación ejecutada sobre este estado final:

- Suite existente: **57/57** aprobadas. Build frontend aprobado, conservando warnings existentes de bundle/imports dinámicos. ESLint de ProductModalForm y ProductPriceCalculator aprobado. El límite del lint global continúa siendo el registrado previamente.
- Chrome headless/Vite, ProductsPage real con Axios simulado: flujo alta/edición/ajuste rápido aprobado, incluidas edición manual posterior a Apply, preview sin sobrescritura, normalización, cuatro guardados interceptados y navegación por teclado. Verificado el orden DOM costo → calculadora → título de precios finales → inputs y ambos textos nuevos.
- Responsive a 390×844, 768×1024, 1366×768 y 1920×1080: finales en una/dos columnas, sin overflow horizontal; footer estable, visible y sin tapar contenido. Captura notebook revisada visualmente.
- Artefactos/fixture/script fuera del repo en `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/product-pricing/price-flow/`. Un primer intento de navegador no pudo conectar a loopback por el sandbox; repetición autorizada completada correctamente.

Sin API/DB reales ni despliegue. Cambio integrado sobre los anteriores en dev; sin commit ni push.
