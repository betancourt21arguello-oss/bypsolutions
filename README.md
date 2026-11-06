# CRM Bypass Solutions

Proyecto principal que integra múltiples módulos y aplicaciones:

## Módulos Vite
- **apply**: Formularios de aplicación
- **crm**: Sistema CRM principal
- **crm-portal**: Portal CRM para clientes
- **entrena-la-ia-hoy**: Plataforma de entrenamiento IA
- **form**: Formularios personalizados
- **jobs**: Gestión de empleos
- **manual**: Manuales y documentación
- **podio**: Módulo Podio
- **portal-app**: Aplicación portal
- **recruitment-admin**: Administración de reclutamiento
- **track**: Seguimiento y analytics
- **bps-el-aicap-2608**: Módulo específico BPS-EL-AICAP-2608

## Módulos Next.js
- **aitrainer/vendedor**: Aplicación vendedor
- **aitrainer/reclutador**: Aplicación reclutador
- **aitrainer/gana-con-ia**: Plataforma de gestión de IA (¡NUEVO!)

## Instalación

```bash
npm install
```

## Desarrollo

```bash
npm run dev
```

## Construcción

Construir todos los módulos:

```bash
npm run build
```

Construir módulo específico:

```bash
# Para módulos Vite
npm run build:nombre-modulo

# Para módulos Next.js
npm run build:nombre-modulo
```

Ejemplos:
```bash
npm run build:vendedor
npm run build:gana-con-ia
```

## Previsualización

```bash
npm run preview
```

## Estructura del Proyecto

```
/
├── aitrainer/
│   ├── gana-con-ia/          # Plataforma de gestión de IA (Next.js)
│   ├── vendedor/             # Aplicación vendedor (Next.js)
│   └── reclutador/           # Aplicación reclutador (Next.js)
├── dist/                     # Salida de build
├── scripts/                  # Scripts personalizados
├── vite.*.config.ts          # Configuraciones de Vite
└── package.json              # Configuración principal
```

## Tecnologías

- **Frontend**: React 19.2.6, TypeScript 5.9.3
- **Estilos**: TailwindCSS 4.1.17
- **Backend**: Node.js, PostgreSQL (via Drizzle ORM)
- **Framework**: Vite para módulos principales, Next.js para módulos específicos
- **Base de datos**: PostgreSQL con Drizzle ORM

## Dependencias Clave

- React 19.2.6
- TypeScript 5.9.3
- TailwindCSS 4.1.17
- Drizzle ORM 0.45.2
- Next.js 16.2.6 (para módulos Next.js)

## Configuración de Entorno

Crear archivo `.env` en la raíz del proyecto con las variables necesarias:

```env
DATABASE_URL=postgresql://usuario:contraseña@localhost:5432/nombre_bd
NEXT_PUBLIC_API_URL=https://api.crmbyp.com
```

## Apply → EmpowerLink

La aplicación `aitrainer/apply` guarda la solicitud en Supabase y la deja en estado `pending`. Un workflow independiente procesa las solicitudes pendientes cada cinco minutos, crea la cuenta de EmpowerLink en modo residencial y marca `empowerlink_account_created_at` únicamente después de la confirmación del portal.

### Requisitos de despliegue

1. Aplicar `supabase/migrations/20240101000044_empowerlink_registration_queue.sql` en Supabase.
2. Configurar en GitHub Actions → Settings → Secrets and variables → Actions:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `EMPOWERLINK_DEFAULT_PASSWORD`
3. No agregar esas credenciales a `VITE_*`, al repositorio ni al navegador. La contraseña compartida solo existe como secreto del runner.
4. El flujo queda bloqueado hasta que EmpowerLink autorice expresamente la creación automatizada y se publique el texto de consentimiento correspondiente.
5. Verificar el worker manualmente desde GitHub Actions → **EmpowerLink account creation** → **Run workflow** antes de depender únicamente del horario.

El worker se detiene después de la pantalla de cuenta creada. El applicant realiza personalmente la activación de correo, capacitación, examen y firma.

### Sincronización con Google Sheets

`Code.gs` consulta únicamente filas con `empowerlink_account_created_at IS NOT NULL` y usa ese timestamp como watermark. Los registros pendientes, fallidos o en revisión nunca se envían a la hoja.

## Notas de Integración

El módulo **gana-con-ia** es un proyecto Next.js independiente integrado al proyecto principal.

### Requisitos previos

1. Node.js 20+
2. PostgreSQL
3. Dependencias instaladas:
   ```bash
   npm install
   cd aitrainer/gana-con-ia
   npm install
   ```

### Ejecución en desarrollo

```bash
# En una terminal
npm run dev

# En otra terminal
cd aitrainer/gana-con-ia
npm run dev
```

### Construcción para producción

```bash
npm run build
npm run build:gana-con-ia
```

### Despliegue

Todos los módulos se construyen en el directorio `dist/` con la siguiente estructura:

```
dist/
├── apply/
├── crm/
├── crm-portal/
├── entrena-la-ia-hoy/
├── form/
├── jobs/
├── manual/
├── podio/
├── portal-app/
├── track/
├── aitrainer/
│   ├── vendedor/
│   ├── reclutador/
│   └── gana-con-ia/
└── ...
```

## Mini programa "Guías de envío" (portal-app → Materiales)

Lista las 68 guías de la hoja `#de guias` con buscador, link de Zoom y marcado de recibido.
Escribe en la misma hoja que edita el equipo a mano, mediante un Apps Script propio.

**Ojo con el ID de la hoja:** `1ezbA9CHXicd8oBzYzsFjy8FV7slckxuv-tGvEa2Hux8`, con
j **minúscula** en `Fjy8`. En mayúscula (`FJy8`) Google responde **404**, que parece un
problema de permisos y hace perder horas.

### Por qué hace falta el Apps Script

- La columna F es un `HYPERLINK`. `gviz` y `export?format=csv` devuelven el **texto** de la
  celda (`Rastrear Envío` / `No encontrado en DB`), nunca el destino, así que sin
  `getRichTextValue()`/`getFormula()` el front no puede abrir el link de Zoom.
- Compartir la hoja como editor **no** habilita escritura desde el navegador: la API de
  Sheets es de servidor.

### Despliegue

1. Crear un proyecto de Apps Script **nuevo** (no reutilizar
   `scripts/google-apps-script/Code.gs`, que es de otro dominio: `syncRecruits`).
2. Pegar `scripts/guias-envio-apps-script/Code.gs`.
3. Abrir **⚙ Configuración del proyecto → Propiedades de secuencia de comandos** y crear
   `GUIAS_TOKEN` con un valor largo y aleatorio.
4. Guardar el proyecto, ejecutar `setTokenOnce()` **una sola vez** y después borrar o vaciar
   esa función: es el único momento en que el token queda en el historial.
5. **Implementar → Nueva implementación → Aplicación web**:
   - Ejecutar como: **Yo (la cuenta propietaria)**
   - Acceso: **Cualquiera**
6. Copiar la URL `/exec` a `VITE_GUIAS_GAS_URL` y el token a `VITE_GUIAS_GAS_TOKEN`
   (en `.env` local y en las variables del build de `portal-app`).

### Smoke test del despliegue

```bash
GAS_URL="https://script.google.com/macros/s/.../exec"
TOKEN="el-valor-de-GUIAS_TOKEN"

# Lectura con token válido
curl "$GAS_URL?action=filas&token=$TOKEN"

# Lectura con token inválido -> { ok:false, error:'token invalido' }
curl "$GAS_URL?action=filas&token=churro"

# Marcado: columna I = SI  (verificar en la hoja)
curl -X POST "$GAS_URL" --data-urlencode \
  "payload={\"token\":\"$TOKEN\",\"fila\":2,\"recibido\":\"SI\"}"

# Comentario: columna H
curl -X POST "$GAS_URL" --data-urlencode \
  "payload={\"token\":\"$TOKEN\",\"fila\":2,\"comentario\":\"entregado en persona\"}"

# Guardas: fila 1, fila 99999 y recibido arbitrario deben RECHAZARSE
curl -X POST "$GAS_URL" --data-urlencode "payload={\"token\":\"$TOKEN\",\"fila\":1,\"recibido\":\"SI\"}"
curl -X POST "$GAS_URL" --data-urlencode "payload={\"token\":\"$TOKEN\",\"fila\":99999,\"recibido\":\"SI\"}"
curl -X POST "$GAS_URL" --data-urlencode "payload={\"token\":\"$TOKEN\",\"fila\":2,\"recibido\":\"SI'; DROP\"}"
```

También conviene confirmar que la respuesta llega con `Access-Control-Allow-Origin: *`
(Apps Script lo manda en `ContentService`). Si no llegara, el fallback estándar es JSONP
envuelto en un callback (`?callback=`).

### Riesgos conocidos

- **El GAS queda como endpoint público**, mitigado por el token en las tres operaciones
  (lectura incluida). Para rotarlo: cambiar la Script Property y las dos variables de entorno.
- **El GAS escribe con la cuenta del dueño.** Si esa persona sale de la organización, el
  mini programa deja de poder escribir (seguirá leyendo).
- **La hoja la edita gente a mano.** H e I se escriben celda a celda por fila, nunca por
  rango, y el front aplica la fila que devuelve el GAS, no su propio estado local.

### Sin credenciales

`VITE_GUIAS_GAS_URL` o `VITE_GUIAS_GAS_TOKEN` vacíos: la lista **no** se renderiza y se
muestra una tarjeta con el enlace directo a la hoja. Es una degradación a propósito.

### PWA

Todo el código nuevo entra en el bundle de Vite (`assets/*.js`, hash en el nombre), que
`public/sw.js` ya sirve network-first. **No** hay que tocar `public/sw.js` ni
`vite.portal-app.config.ts`; solo subir `CACHE_NAME` si algún día se toca `public/`.

## Comandos Útiles

- `npm run build:gana-con-ia` - Construye solo el módulo gana-con-ia
- `npm run build:vendedor` - Construye el módulo vendedor
- `npm run build:reclutador` - Construye el módulo reclutador
- `npm run build:portal-app` - Construye el portal (config de producción)
- `npm run test:portal-app` - Pruebas de la lógica pura de login de hoy
- `npm run lint` - Ejecuta linting en todos los módulos
- `npm run typecheck` - Verifica tipos en todos los módulos

## Soporte

Para soporte técnico, contactar al equipo de desarrollo en dev@crmbyp.com

## Licencia

MIT