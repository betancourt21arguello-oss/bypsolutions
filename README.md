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

## Comandos Útiles

- `npm run build:gana-con-ia` - Construye solo el módulo gana-con-ia
- `npm run build:vendedor` - Construye el módulo vendedor
- `npm run build:reclutador` - Construye el módulo reclutador
- `npm run lint` - Ejecuta linting en todos los módulos
- `npm run typecheck` - Verifica tipos en todos los módulos

## Soporte

Para soporte técnico, contactar al equipo de desarrollo en dev@crmbyp.com

## Licencia

MIT