# empower-scraper

Scraper de **solo lectura** del panel de cada asesor comercial en
`https://app.empowerlinkbpo.com/app`. Escribe en la tabla `asesores_comerciales`
de Supabase (proyecto ByP), que despues lee el panel `/aitrainer/empresas/`.

## Como entra

La app de EmpowerLink es un SPA sobre Supabase. El script usa **las mismas
credenciales publicas que descarga cualquier visitante** (estan a la vista en
`assets/js/supabase.js` de esa pagina), hace login normal con
`POST /auth/v1/token?grant_type=password` y llama unicamente RPCs de lectura.

No escribe nada en la base de EmpowerLink, no dispara alertas y no cambia
estados: es el mismo browse que hace una persona entrando al panel.

## Cuentas

Se lee el `.env` de la raiz. **Cada variable que termine en `_EMAIL` es una
cuenta, y el prefijo es el `asesor`** que queda guardado en la columna
`asesor` de la tabla:

```env
EMPOWER_PASS=...            # password comun a todas
frank_EMAIL=raul.betancourt@bypsolutionsbpo.com   # asesor = "frank"
carian_EMAIL=carian.silvera@bypsolutionsbpo.com   # asesor = "carian"
doris_EMAIL=doris@bypsolutionsbpo.com             # asesor = "doris"
```

Para agregar un asesor basta con agregar su variable `<nombre>_EMAIL`. No hay
que tocar el codigo.

## Que se descarga

| RPC | Para que | row_type |
| --- | --- | --- |
| `empresa_mis_datos` | nombre de la empresa | — |
| `empresa_resumen` | totales de la empresa | `resumen` |
| `empresa_mi_gente` | por asesor: aprobadas / rechazadas / en espera | `persona` |
| `empresa_horas_por_dia` | tendencia diaria (producidas / aprobadas) | `diario` |

Si una RPC responde 403/404 (la cuenta no tiene ese frente, por ejemplo una
cuenta `partner_admin` sin empresa) se avisa en el log y el scrape sigue con las
demas. Un login fallido no detiene el resto de las cuentas.

## Uso

```bash
npm run scrape:empower            # scrape real
npm run scrape:empower:dry        # no escribe en Supabase, solo muestra
node scripts/empowerlink/empower-scraper.mjs --asesor=frank
```

## Salida

- `scripts/empowerlink/scraper.log` — bitacora
- `scripts/empowerlink/last-run.json` — reporte de la ultima corrida

## Limitaciones (del lado de EmpowerLink, no del scraper)

- `empresa_resumen` y `empresa_mi_gente` solo devuelven **el mes en curso**:
  las "rechazadas" y "en espera del QC" de meses ya cerrados no se pueden
  recuperar. El scraper guarda un snapshot por dia, asi que en la medida en que
  se vaya corriendo se va formando el historico.
- `empresa_horas_por_dia` si trae todo el historico disponible, y esa es la
  base de las cifras por periodo del panel.
