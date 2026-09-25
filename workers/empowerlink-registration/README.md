# EmpowerLink registration worker

Este worker es independiente de `sincronizador/` y solo procesa filas `public.recruits` con `empowerlink_registration_status = 'pending'`.

## Variables requeridas

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `EMPOWERLINK_DEFAULT_PASSWORD`

Las variables se configuran como secretos del workflow. El worker no registra la contraseña, el correo completo ni otros datos personales en sus logs.

## Ejecución local

```powershell
$env:SUPABASE_URL = "https://PROJECT.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "SERVER_ONLY_KEY"
$env:EMPOWERLINK_DEFAULT_PASSWORD = "SECRET_VALUE"
npm ci
node index.mjs
```

La automatización requiere autorización explícita de EmpowerLink para crear cuentas. El proceso completa solamente la creación de la cuenta y no continúa a capacitación, examen o firma.

