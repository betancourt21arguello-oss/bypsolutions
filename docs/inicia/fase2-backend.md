# Inicia · Fase 2 — backend (borrador)

Estado: diseño y migraciones en borrador. Nada aplicado ni desplegado.

## Verificado en Supabase (solo lectura)
- `minute-orgs`: 3 filas con código no vacío.
  - TTAI → ttai-residential (VANGUARDIA)
  - Empowerlink → empowerlink (OVERCLOCK)
  - Datoric → fieldmotion-residential (STRIKER) — pendiente confirmar que es la org correcta para STRIKER.
- `formulario-aitrainer`: sin columna `camino`; política `quiz_aitrainer_insert_public` (INSERT anon+authenticated) activa.
- `inicia_bonus_tasks`: no existe.

## Orden de aplicación (cuando se apruebe)
1. `20261230170000_inicia_camino_bonus_tasks.sql` (aditiva, reversible).
2. Desplegar `inicia-lead` y `inicia-progress` en preview, probar.
3. `20261230170100_inicia_cerrar_insert_anon.sql` (cierra INSERT anon).
4. `minute-account-create`: aceptar `camino` opcional; sin `camino` = flujo legacy actual. Mapeo en servidor:
   vanguardia→ttai-residential, overclock→empowerlink, striker→fieldmotion-residential.

## Reglas
- Identificadores de proveedor solo en servidor (nunca en `rules.ts` ni en el bundle).
- Agentes activos quedan en `legacy` hasta asignación manual por supervisor/admin.
- No desplegar a producción sin revisión en preview y aprobación del usuario.

## Estado de despliegue (producción, proyecto gqairkxdsezjodrlvsue)
- Migración `inicia_camino_bonus_tasks` aplicada. Verificado: columna `camino`, tabla `inicia_bonus_tasks` con RLS activa.
- Secreto `INICIA_TOKEN_SECRET` creado (valor no registrado aquí).
- `inicia-lead` desplegada (v1, verify_jwt=false). Emite token HMAC-SHA256 de 30 días.
- `inicia-progress` desplegada (v1, verify_jwt=false). Solo `action=list`, requiere Bearer token. Sin escritura.
- `minute-account-create`: NO desplegada. El código en vivo (v16) no coincide con el archivo del repo; falta reconciliar antes de reemplazarla.
- `20261230170100_inicia_cerrar_insert_anon.sql`: NO aplicada. El formulario en vivo aún depende de la política anon.
- Sin prueba end-to-end: el sandbox no puede llamar a `*.supabase.co`.
