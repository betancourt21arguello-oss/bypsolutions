# Plan: Fix empty-state UX in `aitrainer/podio`

## Diagnóstico (confirmado en producción)
- El archivo `dist/aitrainer/podio/index.html` se sirve correctamente en `/aitrainer/podio/` (titulo coincide, script inline de 580 KB presente, `id="root"` existe).
- React monta: `rootInnerHTML = 1348` chars, header y footer renderizados.
- `hasErrorBanner = false`: no hay error de Supabase; el cliente se inicializa y la consulta a `equipo_empowerlink` retorna vacío sin excepción.
- `allSectionCount = 0`: todas las secciones principales (PodiumSpotlight, AgentProgressHero, HallOfFame, CellWar, ReferralMiniCards) están guardadas por `members.length > 0` o `activeAgent`, así que no renderizan nada cuando la tabla está vacía.
- Resultado percibido: página "carga vacía" (solo header + footer + blobs de fondo), sin errores en consola.

## Causa raíz
Falta un estado vacío explícito en `aitrainer/podio/src/App.tsx` para la combinación `!loading && !errorEnv && members.length === 0`.

## Cambios
1. **`aitrainer/podio/src/App.tsx`**
   - Insertar un bloque condicional `members.length === 0 && !loading && !errorEnv` dentro del contenedor `max-w-[560px]` (después del banner de error y antes del footer).
   - Renderizar un mensaje/ilustración consistente con el diseño actual (fondo `bg-white`, borde `border-blue-100`, texto centrado, icono de `users` de lucide-react o similar).
   - Mantener el footer al final.

## Validación
1. Rebuild: `npm run build:podio`.
2. Verificar que `dist/aitrainer/podio/index.html` contenga el texto del estado vacío.
3. Deploy y abrir `/aitrainer/podio/` para confirmar que se muestra el estado vacío en lugar de solo header/footer.
4. Opcional: confirmar que cuando `equipo_empowerlink` tenga datos, las secciones normales siguen renderizando.

## Fuera de alcance
- Poblar la tabla `equipo_empowerlink` en producción (es un tema de datos, no de código).
- Agregar botón de reintento (se puede añadir después, no bloquea el fix principal).
