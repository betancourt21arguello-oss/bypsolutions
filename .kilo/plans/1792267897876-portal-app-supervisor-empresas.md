# Plan: Supervisor tracking de empresas/personas en @portal-app/

**Ruta del plan:** `.kilo/plans/1792267897876-portal-app-supervisor-empresas.md`
**Objetivo:** Que un supervisor (rol `supervisor` en `recruiters`) inicie sesión en `https://bypsolutionsbpo.com/portal-app/` y vea, en una sección nueva, las personas de sus empresas/comercios asignadas con sus horas del podio (`podio_comercios`), sin depender de que la columna `empresa` ya esté poblada por el scraper.

---

## Contexto actual

- Tabla `public.podio_comercios` ya tiene columna `empresa text null` (migración 0058) pero **está NULL en todas las filas existentes**: el scraper (`unified_scraper.js`, `procesarComercios`) concatena la empresa al final de `nombre` (p. ej. `Jesus Rodriguez Rodriguez...+58Cars`) y no rellena `empresa`.
- Tabla `public.recruiters`: `id uuid PK references auth.users`, `full_name`, `email`, `role` (`supervisor`|`reclutador`), `alias`, `Sup_URL`. Ejemplo supervisor: `fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5` = Carian Carolina Silvera Reyes.
- Tabla `public.equipo_empowerlink` + RPC `get_equipo(p_supervisor_id text)` (SECURITY DEFINER) ya da el equipo de un supervisor vía `suppervisot_id`. Ese flujo es para reclutados (`recruits`), no para comercios/podio.
- Portal-app (`portal-app/`) ya autentica con Supabase, distingue `role === 'supervisor'`, y tiene secciones `dashboard/pool/leaderboard/global/materials/informediario`. `global` es supervisor-only.
- RPC `get_podio_comercios` (SECURITY DEFINER) ya existe en `gqairkxdsezjodrlvsue` y lee `podio_comercios` vista `empresa`; se usa en `aitrainer/podio/empresas` (ya desplegado y funcionando).
- Tabla `public.empowerlink_calidad` ya existe (migración 0013) y el scraper ya tiene `extraerCalidad()` / `procesarCalidad()` que la llena desde la pestaña "Cómo va su gente" de EmpowerLink. Ya creé RPC `get_empowerlink_calidad` (migración 0062) para leerla desde el frontend.

---

## Decisiones de diseño

1. **Modelo de asignación supervisor → empresa:** tabla nueva `public.supervisor_empresa_asignaciones(supervisor_id uuid NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE, empresa text NOT NULL, created_at timestamptz DEFAULT now(), PRIMARY KEY(supervisor_id, empresa))`. No se toca `podio_comercios` (es propiedad del scraper); la asignación se gestiona aparte.
2. **Backfill de `podio_comercios.empresa`:** como está NULL, se rellena parseando el sufijo de empresa conocido de `nombre` (lista de empresas conocida: `+58Cars`, `Barberia`, `Doris`, `ByP Solutions BPO`, `Inversiones Telotengo CA`, `alejandro barber`, `Adhara carmona`, `VGnails Las uñas de vicky`). El match se hace por sufijo (`nombre ILIKE '%' || empresa`), ordenado por longitud descendente, solo donde `empresa IS NULL`. Riesgo: empresas nuevas no listadas quedan sin `empresa` hasta que se añadan a la lista. Se acepta para MVP.
3. **RPCs SECURITY DEFINER** (saltean RLS, ejecutables por `anon`/`authenticated`):
   - `get_empresas_asignadas(p_supervisor_id text)` → `empresa[]` distintas asignadas a ese supervisor.
   - `get_podio_comercios_por_supervisor(p_supervisor_id text, p_medida text, p_dias int)` → filas de `podio_comercios` (vista `empresa`) JOIN `supervisor_empresa_asignaciones` ON `empresa`, filtrado por supervisor, medida y últimos N días. Devuelve `fecha, nombre, empresa, medida, horas_del_dia, horas_por_dia, frente_al_resto, clasificacion, created_at`.
4. **Portal-app:** nueva sección `empresas` (supervisor-only, al lado de `global`). Componente `MisEmpresasSection` que:
   - Llama `get_empresas_asignadas(user.id)` → lista de empresas del supervisor.
   - Llama `get_podio_comercios_por_supervisor(user.id, medida, 14)` → filas.
   - Agrupa por empresa y muestra, por empresa: total personas, total horas, total a pagar ($3/h fijo).
   - Tabla de personas: `# | Persona | Horas | Pagar ($3/h) | Prom./día` (sin stats grandes de "Empresas/Total a pagar" en el header, tal como pidió).
   - Pequeño podio Top 3 por horas.
   - Filtro de medida Producidas/Aprobadas (reutiliza la lógica ya probada en `aitrainer/podio-empresas`).
   - Enlace por persona al detalle en `https://bypsolutionsbpo.com/aitrainer/podio/empresas/?empresa=X`.
5. **Alertas de calidad:** la sección existente `CalidadAlertas` del podio-empresas ya lee `empowerlink_calidad` vía `get_empowerlink_calidad`. En portal-app se reutiliza el mismo patrón si se quiere; por MVP del portal-app se prioriza el listado de personas del podio. (Nota: el scraper ya escribe calidad; solo verificar que `procesarCalidad` se llame en el flujo principal — ver punto de validación.)
6. **Seed de ejemplo:** migración inserta (idempotente, `ON CONFLICT DO NOTHING`) la asignación `fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5 → '+58Cars'` para que Carian vea a `Jesus Rodriguez Rodriguez...+58Cars` inmediatamente. Las siguientes asignaciones las añade el admin vía SQL o una UI futura (fuera de este MVP).

---

## Tareas (orden de ejecución)

### A. Supabase (migraciones + aplicarlas remoto)

T1. Migración SQL: crear `supervisor_empresa_asignaciones`, RLS (SELECT para `authenticated` usando `auth.uid() = supervisor_id`), RPC `get_empresas_asignadas` y RPC `get_podio_comercios_por_supervisor` (ambas SECURITY DEFINER, `statement_timeout = '60s'`, GRANT EXECUTE a `anon, authenticated`).
T2. Migración SQL: backfill `podio_comercios.empresa` desde `nombre` (CASE por sufijos conocidos, `WHERE empresa IS NULL`), ordenado por longitud descendente.
T3. Migración SQL: `INSERT ... ON CONFLICT DO NOTHING` seed `fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5 → '+58Cars'`.
T4. Aplicar migraciones remoto con `aplicar_migraciones.js` (SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF=gqairkxdsezjodrlvsue).
T5. Verificación directa: llamar `get_empresas_asignadas('fac442dc-...')` y `get_podio_comercios_por_supervisor('fac442dc-...','prod',14)` vía `curl`/node-fetch con la anon key; confirmar que devuelve filas incluidas `Jesus Rodriguez Rodriguez...+58Cars`.

### B. Portal-app (código)

T6. Añadir `empresas` a `NAV_ITEMS` en `src/App.tsx` (etiqueta "Mis empresas", icono `Store` o `Building2`), visible solo cuando `role === 'supervisor'` (como `global`).
T7. Crear `src/lib/podioComercios.ts` con funciones wrapper: `fetchEmpresasAsignadas(supervisorId)`, `fetchPodioComerciosPorSupervisor(supervisorId, medida, dias)` usando `supabase.rpc(...)`.
T8. Crear componente `src/components/MisEmpresasSection.tsx`: header simple (sin stats grandes), filtro medida, Top 3 podio, tabla de personas `# | Persona | Horas | Pagar ($3/h) | Prom./día`, agrupado por empresa, enlace a podio detalle.
T9. Integrar `MisEmpresasSection` en el `switch` de secciones de `App.tsx` para `section === 'empresas' && role === 'supervisor'`.
T10. Añadir `empresas` al bottom-nav móvil (`lg:hidden`) igual que las demás.

### C. Build, deploy y validación

T11. `npm run build` en `portal-app/` (typecheck implícito vía Vite; si hay `tsc`, correrlo).
T12. Desplegar `dist/` a Cloudflare Pages (proyecto `byp-solutions`, wrangler).
T13. Verificar en vivo: `https://bypsolutionsbpo.com/portal-app/` → login como Carian (`carian.silvera@gmail.com`) → sección "Mis empresas" muestra la lista de personas de +58Cars con horas/pagar, 0 errores de consola.
T14. Verificar que las otras URLs del portal sigan funcionando (`/portal-app/`, login, pool, leaderboard, informe diario).

---

## Riesgos y notas

- **Backfill frágil:** si el scraper empieza a rellenar `empresa` correctamente en el futuro, el backfill solo afecta filas NULL (no sobrescribe). Si aparece una empresa nueva no en la lista conocida, su `empresa` quedará NULL y no se asignará. Mitigación: documentar la lista y ampliarla; o cambiar el join a `nombre ILIKE '%' || empresa` si se demuestra necesario.
- **RLS:** las RPCs son SECURITY DEFINER, por eso funcionan con la anon key del frontend. Confirmar que no hay RLS bloqueando `recruiters` para `auth.uid()` en la lectura del propio perfil (ya funciona hoy en `DashboardSection`).
- **Nombre concatentado:** `nombre` contiene "PersonaEmpresa" pegado; la tabla muestra el nombre completo tal cual viene (ya es lo que muestra el podio-empresas actual).

---

## Criterios de aceptación (definición de terminado)

- [ ] Migraciones aplicadas remoto sin errores.
- [ ] `get_empresas_asignadas('fac442dc-...')` devuelve `['+58Cars']` (y las que se añadan).
- [ ] `get_podio_comercios_por_supervisor('fac442dc-...','prod',14)` devuelve filas con `empresa='+58Cars'` incluyendo a `Jesus Rodriguez Rodriguez...+58Cars`.
- [ ] Portal-app desplegado; login de Carian muestra sección "Mis empresas" con tabla de personas (`# | Persona | Horas | Pagar ($3/h) | Prom./día`) y Top 3.
- [ ] 0 errores de consola en la sección.
- [ ] Las demás URLs del portal siguen funcionando.
