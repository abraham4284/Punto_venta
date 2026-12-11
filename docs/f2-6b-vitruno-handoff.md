# F2.6-B — Traspaso pendiente a catalogo-web

B4 no implementado en este workspace. Solo está el checkout Cajora, raíz App_MaxiKiosco; no se supone que existe acceso a abraham4284/catalogo-web. Abrir ese repositorio en su propio workspace y aplicar el documento original `Cajora_VITRUNO_F2_6B_Frontend.md`, revisando AGENTS y documentación locales. Verificar dev/HEAD/estado antes de editar; no cambiar rama ni descartar cambios. SHA DEV34c3333804ba435b9948f6f8229bbb9c0069d343 y master08643bb551dd661f961f4daf23af754f82a93ea7 son referencias del brief, no verificación actual.

## Contrato disponible

GET /api/public/catalog/products conserva DTO,24 por página, search≤150 caracteres y≤8 tokens AND con whitespace normalizado; exceso400 sin truncar. categorySlug cruza AND explícito. Servidor decide ranking/orden y COUNT previo a LIMIT. No ranking/filtro de coincidencias en JS, no fuzzy ni equivalencia Stratech/Extratech. Promociones/asOf/fronteras/stock global/combos v2 intactos. Backend A requiere despliegue compatible; DB sincronizadas según operador, sin reinstalar SQL. [Contrato canónico Cajora](contracts.md#f26-a--búsqueda-exacta-pos-y-búsqueda-pública).

## Implementación a realizar allí

1. Inspeccionar buscadores reales; rutas sugeridas por brief (confirmar existencia): CatalogSearch, QuickCatalogSearch, CatalogQuickActions, CatalogPage, catalog-url, useCatalogListing, catalog.schemas y catalog.api.
2. Búsqueda textual nueva global por defecto. Con categoría activa, elección visible/accesible Todas las categorías / Buscar en [categoría]. Solo combinar categoría deliberadamente; no inferirla del texto. Misma regla principal/flotante y otros buscadores globales reales.
3. Elegir categoría conserva búsqueda enviada y page1. URL/history/back/forward/paginación reflejan el estado verdadero. Limpiar texto conserva categoría explícita; limpiar categoría conserva texto. Vacío en categoría ofrece Buscar en todas sin GET automático. Search disponible en vacío/error.
4. Submit explícito,0GET al escribir, normalización alineada, validar150/8 antes de pedir. URL manual inválida, SSR y history sin bucles ni sustituir silenciosamente por todo catálogo. Query key completa y cancelación/dedupe existentes.
5. Preservar animación/foco/reduced motion/skeleton/diseño, promociones/precios, stock, carrito/checkout/mayorista, SEO/canonical/Pixel. No endpoints, dependencias o SQL nuevos.
6. Tests y navegador de scope global desde otra categoría vs explícito, URL/limpieza/paginación, errores/retry,8/9 tokens, marca/modelo/acentos/orden inverso y grafías distintas con fixtures identificadas. Confirmar contrato combos v2 y revalidación de carrito. Medir llamadas/latencia con entorno/muestra explícitos; sin p95 inventado.
7. Actualizar tasks/project-state/informe local de ese repo, entregar commit en texto y límites. No declarar F2.6-B global completada hasta cerrar B4 y validar allí. Cualquier gate real requiere autorización específica B; la autorización de A no se transfiere.

## Cajora terminado aquí

B1 modal explícito30/cache/teclado; B2 ruta exacta+FIFO32+estado actual/fronteras y cancelación; B3 scroll compartido con móvil apilado.607 tests frontend, build/lint acotado y navegador simulado aprobados. [Evidencias y límites](f2-6b-pos-frontend-validation.md). No commit/push/deploy ni DB real en B.
