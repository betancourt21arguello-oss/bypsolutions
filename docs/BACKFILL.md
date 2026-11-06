# Backfill de `daily_podio` desde la RPC de EmpowerLink

`scripts/_backfill_desde_rpc.mjs` rellena `daily_podio` con las horas reales
por día que expone la plataforma, y las marca como verificadas.

## Por qué hace falta

El scraper legacy (`D:\sincronizador\daily_podio.js`) leía el **tooltip del
sparkline del DOM**, que la app dibuja con **14 días fijos**
(`for (var i = 0; i < 14; i++)` en `epxRankSpark`). Por eso `daily_podio`
arrancaba el 13/09 (cuando se puso el scraper) y nunca iba a más de 14 días: el
1 al 12 de septiembre no existe en nuestra base, y en octubre pasaría igual.

La RPC `partner_ranking_de_mi_gente(p_desde, p_hasta)` sí cubre el rango
pedido. Por persona trae:

| Campo | Qué es |
|---|---|
| `horas` | Total **de todo** `p_desde..p_hasta` |
| `horas_aprobadas` | Total aprobado del rango |
| `serie_horas[14]` | Producción diaria, **los 14 días que terminan en `p_hasta`** |
| `serie_aprobadas[14]` | Aprobado diario, misma ventana |

Como la serie siempre son 14 días terminando en `p_hasta`, para cubrir un mes
completo se piden varios tramos y se cosen por fecha. El script avanza de 13 en
13 (así los tramos se solapan y no queda ningún día sin cubrir).

## Obtener el token

La RPC **exige sesión**: sin JWT responde 401. El token vive en el navegador
donde inicias sesión en EmpowerLink. En la consola de esa página:

```js
(async () => {
  const sb = supabase.createClient('https://hslkvkczkmewxzipyxdc.supabase.co','sb_publishable_fYyYqv0MJuUakZFOxhL6AA_mbg8wU64');
  const { data: s } = await sb.auth.getSession();
  console.log(s?.session?.access_token);
})()
```

Copiá el resultado en `.empower_token` (ya está en `.gitignore`) o exportá
`EMPOWER_TOKEN`. **Dura ~1 hora**: si da 401, repetí el paso.

## Uso

```powershell
# Ver qué cambiaría, sin escribir nada
node scripts\_backfill_desde_rpc.mjs --mes 2026-09 --simular

# Escribir (solo filas que no estén ya verificadas)
node scripts\_backfill_desde_rpc.mjs --mes 2026-09

# Reescribir también las ya verificadas
node scripts\_backfill_desde_rpc.mjs --mes 2026-09 --forzar
```

El script imprime el diff por día (antes → ahora) antes de escribir, y al
terminar corre `podio_recalcular` para las métricas del mes.

## Garantías

- **No pisa** filas que ya tienen `fuente_verif`, salvo que se pase `--forzar`.
- **Idempotente**: se puede volver a correr sin efectos Rare.
- Solo escribe dentro del mes pedido.
- Marca cada fila con `fuente_verif = now()` y guarda `horas_aprobadas_dia`,
  que es lo que permite derivar el QC (producción − aprobada) sin depender de
  `equipo_snapshot`.
