# F2.5 — Selector, referencia y combos duales

Fecha: 2026-12-07. **READY FOR QA**. Base local verificada limpia dev/ea65f10551df63de1ba81065c4111acd97c5a73c. Git solo lectura, sin rama nueva, commit/push/deploy, client/text.txt ni catalogo-web modificado. Referencias QA aa145274… y master08b2436…/árbol común a2b57785… son auditoría aportada por operador, no consulta remota de Codex.

## Alcance cerrado

- Selector de productos flex/min-h-0 con scroll de resultados y controles/footer visibles; compactación≤400px y alternativa de scroll exterior≤280px. Sin rediseño general. Selección/cantidades, Enter/Escape, precio requerido y stock preservados.
- Eliminada preloadProducts y dependencia complete. load solo precarga combos y revalida IDs explícitos; escáner separado. Vacío/<2caracteres normalizados no descubre productos ni muestra filas/paginación. Búsqueda≥2 usa debounce280ms, página actual fresca o coincidencias de cache parcial mientras consulta, sin asumir cobertura completa. Cambio de texto reinicia página y aborta; paginación solo si respuesta vigente tiene más de una página. Modal vacío no espera combos.
- idReferenceDeposit administrativo nullable: guardado activo→default activo→único activo, si no elección explícita. Datos tardíos inicializan sin pisar elección manual. Inactivo/no accesible avisa y propone fallback; sin contexto accesible el formulario omite referencia para conservarla, no inventa stock. Update omitido conserva, null explícito limpia; backend valida tenant/actividad al establecer/cambiar y FK compuesta lo respalda.
- Referencia no reserva ni restringe depósito de venta/público. Solo cambiar referencia no aumenta revision económica ni contamina snapshots/signatures/expectedEconomy. Se conserva lock de negocio/definición y el comportamiento previo de actualizaciones; no se introduce optimistic locking nuevo.
- CUSTOM_PRICES mantiene null como automático dinámico del maestro del tier y override positivo como personalización. No congela bases al abrir/guardar ni aplica ofertas de componentes. Overrides omitidos en update dual existente conservan; null restablece. Modos anteriores y sus repartos intactos; nuevo reparto pondera maestros del tier cobrado, con centavos deterministas, costo físico/histórico y devoluciones existentes. Expectativa v3 incluye campos duales solo en modo nuevo; omite referencia y conserva formas/huellas v1/v2/legacy.
- UI/preview separan R/W: costo autorizado, base, efectivo, ahorro propio, ganancia/margen/markup; comparación comercial única entre efectivos. Falta de W/política deshabilitada no se salva con override. Inversión se rechaza al guardar; si aparece por maestros posteriores no altera override, no anuncia commercialSavings y avisa. Bajo costo de tiers elegibles exige confirmación, cero margen informativo. No costo en DTOs operativos/públicos.

[Contrato completo](contracts.md#f25--referencia-administrativa-y-precios-duales) · [Decisión ADR-019](decisions.md#adr-019--dual-por-tier-y-publicación-negociada-2026-12-07).

## SQL y autorización real

[011_bundle_dual_prices.sql](../server/src/db/manual/011_bundle_dual_prices.sql) preparada por agente, **aplicada por el operador** en127.0.0.1/punto_venta_integration_test según confirmación expresa posterior a recibir archivo. Autorización nueva F2.5: HTTP/MySQL/navegador exclusivamente en ese destino, NODE_ENV=test, preflight, fixtures UUID y limpieza acotada, sin DDL/reset/DB remota. Se reutilizó el launcher local con credenciales solo en memoria y destino forzado; .env/.env.test intactos.

011 añade3columnas nullable, índice/FK compuesta de referencia y checks de cuarto modo/overrides, sin backfill ni cambio de procedure. Preflight real verificó columnas y constraints nuevas además de controles existentes: MySQL8.0.33, UTC+00:00/driverZ, FK1, SQL/permisos instalados y plan activo. Cleanup verificó cero tenants/usuarios propios y FKs preservadas. No DDL/seeds/reset SQL por agente ni conexión remota. No se afirma aplicación local/dev/producción.

Schema002..005 y baseline generado actualizados; build/validate baseline PASS, SHA256 **6032e9a7554f7cbc8c4f4aaf2391cf95600f6792654e1d73e0c0a7148df13201**. Validación estática no equivale a instalación limpia ni MariaDB ejecutado. Migración usa patrón009 para DROP CHECK de MySQL/DROP CONSTRAINT de MariaDB; solo MySQL test fue validado.

Orden por DB pertinente: operador verifica destino/backup/010 → pausa escrituras de definiciones → aplica011 completo con DELIMITER → verifica objetos → backend compatible → frontend compatible → consumidor público actualizado que solicite contractVersion2. **No reimportar procedures ni ejecutar schema/baseline/install/seed completos en DB con datos.** No habilitar modos nuevos mientras queden instancias antiguas.

Rollback: drenar intentos v3 nuevos pendientes; retirar frontend nuevo y, si ya se adaptó, consumidor público2 antes de backend viejo. Mantener backend compatible o deshabilitar y convertir explícitamente cada CUSTOM_PRICES bajo decisión del operador antes de volver a versión que no lo entiende; deshabilitar solo no basta para CRUD/listado antiguos y FIXED_PRICE no preserva dualidad. Sin conversión automática ni borrar ventas, snapshots o columnas. [Detalle DB](database.md#f25--migración011-de-combos-duales-vigente).

## Resultados económicos y contrato público

Ejemplo probado HTTP/DB y unit/frontend:

| Concepto | Resultado |
| --- | --- |
| Base minorista / mayorista | $35.000 / $25.380 |
| R automático / W manual | $35.000 / $23.390 |
| Ahorro propio W | $1.990 /7,84% |
| Ventaja comercial R−W | $11.610 /33,17% |
| W maestro cambia a28.000 | Override23.390 conservado, ahorro propio4.610 |
| Restablecer W a null | Efectivo28.000 |
| Efectivos iguales/invertidos o W no elegible | Sin commercialSavings; inversión sobrevenida advierte |

Público legacy sin parámetro o contractVersion1 conserva **forma y enum de tres modos**; CUSTOM_PRICES se excluye en SQL antes de contar/paginar y su detalle devuelve404. Ningún combo legacy publicado cambia por desplegar esta extensión. Solo contractVersion2 devuelve cuarto modo/canonicalMode, contractVersion2 y commercialSavings. savings sigue siendo ahorro contra suma propia:1990, nunca11610. No se disfraza CUSTOM_PRICES como FIXED_PRICE.

[Lista JSON real](examples/f2-5-dual-public-list.json) · [Detalle JSON real](examples/f2-5-dual-public-detail.json), obtenidos del fixture de test publicado, antes de limpiar. Campos UTC/no-store/ventanas/stock global conservados; sin referencia/costos/ganancias en esos DTOs. Fixture estricta del productor anterior valida payload legacy con enum cerrado y claves exactas. **El repositorio/schema externo catalogo-web no se ejecutó ni se modificó**: no se afirma compatibilidad directa del cuarto modo; la negociación impide emitirlo a consumidores anteriores.

Traspaso al chat de catálogo: actualizar enum y parser/lista/detalle/carrito para contrato2 antes de agregar ?contractVersion=2 a ambas lecturas. Usar prices.wholesale solo cuando eligible y la política/cliente permitan esa condición; minorista sigue vigente. Mayorista principal, minorista secundario **sin tachar**, un único badge «Ahorrá 33%» (round HALF_UP de33,17) y/o «Ahorrás $11.610 comprando por mayor». Ese badge viene de commercialSavings, nunca de savings/7,84%. Null elimina anuncio, sin promoción temporal ni derecho automático a precio mayorista. Conservar asOf/nextPriceChangeAt, vigencias y no-store. No hay endpoint público de venta.

## Navegador y responsive

Reproducción **antes** del ajuste con fixture UI aislado (sin auth/DB):100resultados y paginación, Chrome headless/CDP. Botón con bottom629px para viewport600 y bottom552,19px para viewport CSS480 a zoom equivalente125%, fuera del área visible. No se atribuye ese fixture a datos comerciales reales.

| Viewport / escala | Botón bottom antes→después | Resultado después |
| --- | --- | --- |
| 1280×720 | 705,80→688px | Visible |
| 1366×768 | 736,52→736px | Visible |
| 1280×600 | 629→568px | Visible |
| Equivalente125% sobre1280×600 (CSS1024×480,DPR1,25) | 552,19→448px | Visible |
| 1920×1080 | 967,69→1048px | Visible |
| 900×350 | 469→326px | Visible |

Sin overflow horizontal en aserciones. Zoom se emula mediante viewport CSS/DPR, no atajo nativo de Chrome. Captura after-1280x600.png inspeccionada. No se repitió matriz visual de todas las fases ni impresión física.

Navegador **autenticado API/MySQL reales**, reutilizando runner existente y fixture152productos/2depósitos/combos:

- Cero GET de descubrimiento vacío al seleccionar depósito/abrir modal; vacío y1carácter no consultan ni paginan. Todas las llamadas de descubrimiento registradas llevan search≥2; IDs/combos/escáner legítimos se separan. Respuestas A→B retenidas, error503/retry, limpiar y caché contextual: PASS.
- Con2páginas, selección inicial se conserva, añade otro producto, navega a página2, hace scroll hasta final y pulsa Agregar con texto conservado en1280×600. Dos productos explícitos en carrito, sin altas implícitas. Enter/stock0 y cambio de depósito: PASS.
- Revisión/confirmación v3 normal:1POST,0quote/current previo; cambio de precio exige nueva revisión; respuesta perdida recupera mismo cuerpo/key sin duplicados. Búsqueda cacheada32,82ms, confirmación2074,50ms con2s HTTP simulados en una muestra: no p95/hosting. Sin HTTP por edición comercial.
- Administración espera respuesta de depósitos retenida1,8s: elige default activo al llegar. Selecciona componente, modo dual, R automático y W explícito; cambia manualmente a segundo depósito sin perder componente/override aunque stock sea0, guarda referencia, reabre y recupera selección y valores tras rehidratación de maestros. No activa campañas reales. Fallback de referencia inactiva/única/ambigua se cubre adicionalmente con helper probado; no se afirma captura interactiva de todos esos estados.

## Validaciones ejecutadas

| Check | Resultado y alcance |
| --- | --- |
| Frontend node --test scripts/*.test.mjs | PASS588/588, paridad de CUSTOM_PRICES añadida a ambos tiers/cantidades, null/reset/ahorros/referencia |
| Backend npx vitest run --config vitest.commercial.config.ts | PASS558/558 en20archivos, DB-free inspeccionado |
| Builds client/server | PASS; Vite conserva warnings de chunks/import dinámico anteriores |
| ESLint frontend archivos modificados/nuevos | PASS; lint global ajeno no repetido |
| Baseline build+validate | PASS estático; hash indicado arriba |
| Gate real vitest.commercial-integration.config.ts +browser | PASS39, SKIP1perfil histórico de rendimiento, total40;25,50s de runner |
| Gate focalizado posterior F2.5 | PASS2, SKIP38por filtro, incluye deriva posterior/inversión sin ahorro; sin navegador nuevo |
| Rutas/enlaces, git diff --check/status/stat | PASS al cierre; sin escritura Git |
| Producción/DB remota, catálogo externo real, p95 remoto, Safari/Firefox/impresión física | NOT RUN |

Gate incluye legado, promociones, caja/pagos, roles/costos/tenant, v1/v2/v3, stock compartido, costo histórico/retornos/anulación/replay. Nuevos casos prueban omisión/null de referencia, tenant/inactividad, revisión económica inalterada, omisión de overrides, ahorro público versionado, maestros cambiados/reset, inversión y bajo costo ambos tiers, venta v3 desde depósito distinto de referencia y replay sin doble venta. Los modos legacy siguen cubiertos por regresiones anteriores. No se repitió gate separado de Orders ni una suite productiva.

Reintentos previos del runner descubrieron aserciones que ignoraban selección acumulada, precio maestro cambiado por el smoke y respuestas aún cargando al reabrir; se corrigieron y el PASS final es el registrado. El EXPLAIN que extrae SQL del productor se adaptó al literal de visibilidad legacy; no era error SQL del endpoint.

Reproducción, desde server con credenciales test privadas en proceso y autorización vigente:

```powershell
$env:NODE_ENV='test'
$env:DB_HOST='127.0.0.1'
$env:DB_PORT='3306'
$env:DB_NAME='punto_venta_integration_test'
$env:FRONTEND_URL='http://127.0.0.1:4206'
$env:FRONTEND_URL_LOCAL='http://127.0.0.1:4206'
$env:F25_FOCUSED='true'
$env:F22_BROWSER_QA='true'
$env:F23_PROFILE='false'
$env:F22_QA_ROOT='<directorio absoluto privado>'
npx vitest run --config vitest.commercial-integration.config.ts
```

No usar conexión remota activa de .env. Requiere011 instalada **por operador**, permisos y plan; no la instala el runner. Artefactos fuera de Git en `C:/Users/Abrah/.codex/visualizations/2026/10/31/01a18f43-9087-77d1-84c1-f46376335b8d/f25-commercial/`: gate.log, dual-gate.log, browser-results.json, before/after-layout.json y PNG1280×600, client-tests.log y JSON públicos. Reportes sin cuerpos/keys/cookies ni clientes reales; solo fixtures. Procesos loopback del harness cerrados al finalizar.

F2.4 promoción documental cerrada según aceptación del propietario del brief F2.5: pequeñas3–5s, grandes5–10s o menos; no p95 certificado. Backlog de optimización y preview original Perfumería/Laly sin status/code específico se conservan sin reabrir fase cerrada. F3/campañas reales fuera de alcance. F2.5 lista para QA de operador; producción requiere011 y despliegue coordinado en cada ambiente, más consumidor2 cuando se desee publicar modo nuevo.
