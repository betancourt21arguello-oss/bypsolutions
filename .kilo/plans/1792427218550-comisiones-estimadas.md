# Plan: Sección "Comisiones estimadas" en portal-app Dashboard

## Contexto

El dashboard del supervisor (`portal-app`) ya se conecta a la misma instancia Supabase que usan `@aitrainer/podio` y `@aitrainer/empresas` (`gqairkxdsezjodrlvsue.supabase.co`).

**Fuentes de datos ya disponibles en portal-app:**

| Línea | Fuente existente en portal-app | RPC / tabla subyacente | Campo | Supervisor-filtered |
|-------|-------------------------------|------------------------|-------|---------------------|
| Residencial | `useEquipoEmpowerlink(user.id)` → `regularTeam` | `get_equipo(p_supervisor_id)` lee `equipo_empowerlink` | `horas_aprobadas` | Sí |
| Comercial | `useAsesoresComercialesAsignados(user.id)` → `asesoresAsignados` | `get_podio_comercios_asignados(p_supervisor_id)` lee `asesores_comerciales` | `total_horas` | Sí |

Ambos hooks ya existen en `src/App.tsx` y ya están consumidos por `DashboardSection`. `horas_aprobadas` y `total_horas` son valores mes-to-date (día 1 → hoy), por lo que cubren naturalmente "mes del 1 al 30" sin filtrado de fechas adicional.

## Decisiones de diseño

1. **Reutilizar hooks existentes** (`useEquipoEmpowerlink`, `useAsesoresComercialesAsignados`) en lugar de crear nuevas llamadas RPC. Leen las mismas tablas que `@aitrainer/podio` (`get_podio_equipo`) y `@aitrainer/empresas` (`asesores_comerciales`), ya filtradas por supervisor. Menor riesgo, no se agregan nuevas dependencias de RPC.

2. **Tarifas fijas:** Residencial $0.30/h, Comercial $0.70/h (por especificacion del usuario).

3. **Solo para role `supervisor`.** La sección se oculta para reclutadores.

4. **Mes actual (mes-to-date).** No se filtra por fechas: `horas_aprobadas`/`total_horas` ya son acumulados del mes en curso. Nota: si el mes tiene 31 días, se incluye hasta el día actual.

5. **Diseño minimalista y elegante:** tarjeta compacta "Comisiones estimadas" con dos filas (Residencial / Comercial), monto en grande, subtexto con horas × tarifa. Colores neutros (slate/amber), sin ruido visual.

## Cambios de código (src/App.tsx)

### 1. Nueva función auxiliar `useComisionesEstimadas`

Ubicación: dentro de `src/App.tsx` (misma fuente que `useEquipoEmpowerlink` / `useAsesoresComercialesAsignados`).

Entradas (ya disponibles en `DashboardSection`):
- `regularTeam: EquipoMember[]` (residencial)
- `asesoresAsignados: AsesorComercialAsignado[]` (comercial)

Lógica:
```ts
const totalHorasResidencial = regularTeam.reduce((sum, m) => sum + parseHoras(m.horas_aprobadas), 0)
const montoResidencial = totalHorasResidencial * 0.30

const totalHorasComercial = asesoresAsignados.reduce((sum, a) => sum + (Number(a.total_horas) || 0), 0)
const montoComercial = totalHorasComercial * 0.70
```

Salida: `{ montoResidencial, montoComercial, horasResidencial, horasComercial }`, con `0` cuando los datos aún cargan.

### 2. Integración en `DashboardSection`

- Llamar al nuevo hook al inicio de `DashboardSection`.
- Renderizar la sección solo cuando `role === 'supervisor'` (ya es el caso: `DashboardSection` solo se usa en la rama supervisor).

### 3. UI: tarjeta "Comisiones estimadas"

Ubicación en `DashboardSection`: justo debajo del `page-head` y antes/después del status banner (posición prominente, arriba de los KPIs).

Estructura HTML:
```
<div class="panel glass">               // o un contenedor ligero propio
  <div class="comisiones-head">
    <div class="comisiones-title">Comisiones estimadas</div>
    <div class="comisiones-sub">Mes en curso (1 al 30)</div>
  </div>
  <div class="comisiones-grid">
    <div class="comision-item">
      <div class="label">Residencial</div>
      <div class="monto">$X.XX</div>
      <div class="detalle">{horasResidencial.toFixed(2)} h × $0.30</div>
    </div>
    <div class="comision-item">
      <div class="label">Comercial</div>
      <div class="monto">$X.XX</div>
      <div class="detalle">{horasComercial.toFixed(2)} h × $0.70</div>
    </div>
  </div>
</div>
```

CSS (src/styles.css):
- `.comisiones-head`: flex, espacio entre título y subtítulo, texto pequeño.
- `.comisiones-grid`: grid de 2 columnas, gap, bordes suaves.
- `.comision-item`: padding, fondo surface, border radius, label en text-2, monto en text grande + bold, detalle en text-3 pequeño.
- Responsive: apilar en 1 columna en móvil.

### 4. Estados de carga y error

- Mientras cargan `regularTeam` / `asesoresAsignados`, mostrar montos como `$—` o esqueleto ligero.
- Si hay error, no romper: mostrar `$0.00` y no crash (patrón de degradación existente en el proyecto).

## Riesgos

1. `horas_aprobadas` de `get_equipo` puede no coincidir exactamente con `get_podio_equipo` si las RPCs difieren. Mitigación: ambos leen `equipo_empowerlink`; usar el dato ya disponible en `regularTeam`.
2. `total_horas` de `asesoresAsignados` puede incluir ajuste manual (minutos/60). Es el campo equivalente a `total_horas` de `@aitrainer/empresas`.
3. Si el mes tiene 31 días, "1 al 30" es aproximado; el dato es mes-to-date real.

## Validación

- `npm run build` pasa sin errores de TypeScript en los bloques nuevos.
- La sección solo aparece para `role === 'supervisor'`.
- Montos se calculan correctamente: `horas × tarifa`.
- No hay regressions en las KPIs existentes del dashboard.

## Abierto (pendiente de confirmación del usuario)

Ninguna. El plan es listo para implementar. Si el usuario prefiere llamar a `get_podio_equipo` directamente en lugar de reutilizar `useEquipoEmpowerlink`, se ajusta el hook sin cambiar la UI.