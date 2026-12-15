# Validacion frontend

Comandos reales de [package.json](../package.json), desde `client`:

```sh
npm run build
npm run lint
```

Build ejecuta `tsc -b && vite build`; verifica tipado/compilacion/bundle, no operaciones API ni UX. Lint ejecuta `eslint .`; [eslint.config.js](../eslint.config.js) incluye TypeScript, React hooks y React Refresh. Si falla por deuda global ajena, informar el resultado y ejecutar lint acotado a archivos afectados (`npx eslint <rutas-reales-modificadas>`); no presentar el acotado como lint global aprobado.

## Evidencias distintas

| Nivel | Que demuestra |
| --- | --- |
| Build | Tipado y construccion del frontend. Warnings de bundle/imports deben reportarse si aparecen. |
| Lint | Reglas estaticas en el alcance ejecutado. |
| QA manual | Flujo visible, formularios, errores, carga/vacio, permisos, responsive y accesibilidad comprobados en navegador. Registrar escenarios y ambiente. |
| E2E | Flujo integrado automatizado solo si existe y se ejecuta; no inferirlo de build/QA manual. |

No hay scripts test/E2E en package.json ni suites test/spec encontradas bajo src en la inspeccion F0.1. Las 35 comprobaciones ad hoc informadas en F2 no constituyen una suite persistente ni una ejecucion actual.

Para cambios visuales, probar teclado/foco, labels, modales, tablas y navegacion con permisos relevantes. [PlatformLayout](../src/views/platform/components/layout/PlatformLayout.tsx) usa clases `lg` para alternar sidebar/menu movil y [AdminLayout](../src/components/layout/AdminLayout.tsx) usa `sm` en acciones; probar a ambos lados de esos cortes y en escritorio/movil. No hay una matriz de breakpoints QA propia formalizada; no inventar pixeles del producto.

Para Markdown basta comprobar enlaces, paths y diff segun AGENTS. No ejecutar build/lint por rutina documental. Registrar solo lo ejecutado en validation doc de fase; no afirmar QA API/navegador ni despliegue por inspeccion de codigo.


## F9 — Tests aislados persistentes

`npm run test:sale-returns` ejecuta [scripts/sale-returns.test.mjs](../scripts/sale-returns.test.mjs) con node:test y el compilador TypeScript ya instalado, sin framework/dependencia nuevos. Transpila helpers frontend en memoria, usa dependencias locales y no importa backend ni conecta a DB. Cubre preview/residual, precision UNIT/decimal, allocations mixed/cash, saldos/campos, gratuitos/envio, UUID/fingerprint y errores/refresh. No sustituye lifecycle DOM ni E2E. QA navegador F9 usa fixture aislado temporal y adaptador Axios en memoria, eliminado al terminar; ninguna operacion financiera/DB real. [Evidencias](../../docs/f09-returns-refunds-frontend-validation.md).

## F10.2 — Wholesale Pricing Admin Frontend

`npm run test:wholesale-pricing` usa [scripts/wholesale-pricing.test.mjs](../scripts/wholesale-pricing.test.mjs), node:test y TypeScript instalado. 71 tests persistentes de candidato/mode/minimo/lineas/Decimal, reprice/discount payload, historico/errores y schema de politica. Sin backend/DB/dependencias nuevas. Regresion ejecutada: `node --test scripts/wholesale-pricing.test.mjs scripts/sale-returns.test.mjs scripts/sale-print.test.mjs`, 141/141 aprobados. Build y ESLint acotado a las 15 fuentes afectadas aprobados; global no reejecutado, deuda anterior fuera de scope.

Gate backend previo autorizado: 19/19 HTTP/DB local/test F10.1, sin cambios backend ni migraciones por el agente; evidencia separada de UI. QA frontend local en Chrome headless con paginas/componentes reales y adaptador Axios en memoria: 32/32 casos, desktop 1424 px, tablet 768 px y mobile 390x844. Capturas inspeccionadas; incluye promocion/refetch/compra baja siguiente, errores/refresh, carrito incompatible retenido, pagos manuales y permisos settings. Browser use y node_repl no pudieron inicializar assets; se uso Chrome headless con harness propio temporal y sin API/DB real. Chrome impone ventana minima 500 px: movil probado dentro de iframe real de 390 px. No es E2E frontend contra API real ni prueba de teclado/dispositivo fisico. Harness removido del repo y servidor detenido; artefactos locales conservados fuera del repo. [Evidencia](../../docs/f10-2-wholesale-pricing-admin-frontend-validation.md).

## F10.2.1 — Visibilidad minorista/mayorista

```sh
node --test scripts/wholesale-price-visibility.test.mjs scripts/wholesale-pricing.test.mjs
```

[scripts/wholesale-price-visibility.test.mjs](../scripts/wholesale-price-visibility.test.mjs) agrega 20 tests persistentes de render de los componentes reales: labels/importes, badge aplicado, mayorista ausente/invalido, bloqueo requerido, costo conservado y wrapper con scroll. Usa node:test, React SSR y TypeScript existentes; sin dependencias nuevas ni backend/DB. Para renderizar resultados del modal en SSR se inicializan exclusivamente sus dos estados de busqueda con el texto de fixture, porque SSR no ejecuta efectos. Esto no prueba debounce, eventos ni lifecycle. Suite conjunta: 91/91 aprobados, incluidos los 71 tests F10.2 de pricing/payload.

Build y ESLint de los dos componentes aprobados; lint global no ejecutado. QA adicional con componentes reales en Chrome headless y fixtures locales: 15/15 escenarios desktop/tablet/mobile 390x844, incluidos foco inicial, busqueda, bloqueo, precios y desplazamiento horizontal de tabla. Capturas inspeccionadas; sin API/DB real ni dispositivo fisico, no constituye E2E de la app. Harness temporal retirado y servidor detenido; [evidencia y limites](../../docs/f10-2-1-wholesale-price-visibility-validation.md).

## Convención temporal UTC (2026-12-06)

UTC: `node --test scripts/business-date.test.mjs`; matriz de proceso y QA navegador UTC/Tucumán/Tokyo con fixtures. Límites de API/DB/impresión y pruebas reales pendientes en [validación UTC](../../docs/utc-normalization-validation.md).

## F2 comercial provisional

`npm run test:commercial-pricing` agrega pruebas persistentes node:test con TypeScript/React SSR existentes y Axios stub, sin DB/red. Helpers de payload/dinero/fechas, permisos de costo, capacidad local y componentes reales de ventana/preview. QA browser solo con fixtures; no prueba F1 real. [Comandos/resultados/bloqueo](../../docs/f2-commercial-pricing-frontend-validation.md).

## F2 — Validación del cierre funcional

Suite comercial ampliada: 100 pruebas persistentes; todas las suites `scripts/*.test.mjs`: 515/515 PASS. Build/lint acotado aprobados; lint global conserva 8 errores/2 advertencias ajenos. QA Chrome con páginas reales y Axios simulado: 18 escenarios a 320/390/768/1366 px, incluyendo checkout/replay incierto, cotización tardía, pagos/envío, histórico/medio print, legacy F9, tenant y activación interna. Smoke HTTP/MySQL nuevo expresamente autorizado: 3/3 en DB test loopback, helpers client/aplicación real, preflight y cleanup cero residuos. No es navegador conectado a API ni certificación productiva. [Comandos, artefactos y límites](../../docs/f2-commercial-pricing-frontend-validation.md).

## F2.1 — UX comercial

112 pruebas comerciales y527 frontend aprobadas; se preservan las100 comerciales F2 y agregan12 de flags independientes/confirmación/read-only, miniatura, diferencias de quote y ruta/términos. Build/lint acotado PASS; lint global mantiene8 errores/2 avisos ajenos. QA navegador mock19 escenarios a320/390/768/1366, incluidos diálogos/foco, fotos fixture/fallback, revisión/recotización, replay incierto, publicación y recovery por permiso. Sin nueva DB/HTTP real ni repetición de gates; UI+API autenticada sigue pendiente para master. [Detalle y artefactos](../../docs/f2-commercial-pricing-frontend-validation.md).

## Validación comercial F2.3

[Evidencia F2.3](../../docs/f2-3-commercial-performance-validation.md) distingue DB-free, gate HTTP/MySQL autenticado, navegador real y latencia simulada. Perfil opcional F23_PROFILE=true amplía el gate existente; F22_QA_ROOT y F23_PROFILE_LABEL definen salida. F22_BROWSER_QA=true mantiene el nombre del runner compartido, no significa evidencia histórica reutilizada. Ejecutar integración solo con autorización nueva y preflight loopback/test; nunca npm test backend por defecto. La evidencia incluye comparación comparable64 operaciones antes/después y8 adicionales solo después, más límites de muestra/hosting.

## Validación enfocada F2.4

[Evidencia F2.4](../../docs/f2-4-commercial-performance-validation.md): suite DB-free comercial, equivalencia cliente/servidor y gate existente extendido. F24_FOCUSED=true limita perfil a1/3líneas y usa rama de navegador F2.4, sin repetir todas las capturas/matriz histórica. F23_PROFILE/F23_PROFILE_LABEL y F22_BROWSER_QA/F22_QA_ROOT conservan nombres del harness compartido. Integración solo con autorización nueva, preflight loopback/test y fixtures UUID; no ejecutar contra conexión remota activa ni aplicar SQL. Comparativa distingue preparación del fixture de peticiones del cobro medido.

## Gate F2.5

[Evidencia F2.5](../../docs/f2-5-sales-dual-bundles-validation.md): F25_FOCUSED=true añade preflight011 antes de fixtures, casos duales/referencia/legacy público y rama de navegador bajo demanda. F22_BROWSER_QA/F22_QA_ROOT mantienen nombres compartidos. Esquema actualizado **por operador** y autorización nueva obligatorios. Perfil histórico se omite deliberadamente; no repetir matriz F2.3. Fixture selector=1 del entrypoint QA no autentica ni usa DB: solo comprueba layout con datos sintéticos, separado de navegador/API real.

## F2.6-B — Búsqueda explícita y scanner

`node --test scripts/pos-search-scanner.test.mjs` valida19 casos de transporte exacto/FIFO/límites/cancelación/frescura/residual con TypeScript/node:test existentes, sin DB/red. `node --test scripts/*.test.mjs`:607 PASS al cerrar Cajora B1–B3. Build y lint acotado a fuentes modificadas/test PASS; harness JSX excluido por config ESLint existente.

`scripts/f26b-pos-qa.html` es entrada aislada con adaptador Axios sintético: modo normal prueba hooks/componentes y checkout fixture; `?full=1` monta CreateSalePage real con maestros simulados. No importado por router/productivo, no API/DB real. Chrome/CDP verificó16+5 escenarios y matriz responsive; métricas separan retraso artificial/local de hosting. [Evidencia y límites](../../docs/f2-6b-pos-frontend-validation.md). catalogo-web/B4 requiere su propio workspace. La autorización de gate A no se transfiere a B; nuevo gate HTTP/MySQL B no ejecutado.

## F2.7 — Planificación y compra editable

`node --test scripts/purchase-planning.test.mjs`:31 casos DB-free de presupuestos/centavos/precisión, migración/autorización/storage/revisión, transferencia/reconciliación y cleanup parcial/replay. `node --test scripts/*.test.mjs`:638 PASS (incluye las31, no sumar doble). Restock.test.mjs actualiza fixtures de auth/storage y expectativas justificadas por contrato2 decimales y unitType aditivo, conservando regresiones.

Build y lint acotado aprobados. Harness temporal con stores/componentes/auth/usePurchases reales y Axios simulado:9 grupos Chrome, responsive yPDF de listas; sin API/DB ni compra real. Artefactos fuera del repo, harness retirado. [Informe, límites y verificación manual QA sin registrar](../../docs/f2-7-restock-purchase-planning-validation.md).
