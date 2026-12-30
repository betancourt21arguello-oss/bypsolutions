# minute-account-create · referencia de la versión en vivo (v16)

Estado: pendiente de reconciliar con el repositorio (tarea aparte). No desplegado.

- La versión en vivo (v16) NO coincide con `supabase/functions/minute-account-create/index.ts` del repo.
- No fue posible exportar el código fuente completo: la API devuelve el paquete empaquetado (eszip) y la respuesta llega truncada. Por eso no hay copia legible en el repositorio.
- Diferencias observadas en el fragmento legible:
  - `MINUTE_API_BASE` con valor por defecto embebido en el código.
  - Fallback de código de registro por flujo con un valor fijo embebido (residential). Debe retirarse en la reconciliación y moverse a secretos.
  - Estructura de `resolveEnteredCode` distinta a la del repo.

Pasos para la reconciliación:
1. Exportar el fuente de v16 desde el panel de Supabase (Edge Functions → minute-account-create → código) y guardarlo como `supabase/functions/minute-account-create/index.v16-live.ts` (solo referencia).
2. Hacer diff contra el repo y decidir qué código es la fuente de verdad.
3. Retirar fallbacks fijos; los códigos viven en secretos (`MINUTE_REGISTER_CODES`) o en `minute-orgs` (servidor).
4. Añadir `camino` (compatible hacia atrás) y desplegar solo tras revisión.
