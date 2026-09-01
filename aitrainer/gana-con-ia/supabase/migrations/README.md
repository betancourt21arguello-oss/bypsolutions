# Migraciones de Supabase - Gana con IA

Este directorio contiene las migraciones SQL para la base de datos del proyecto **Gana con IA**.

## Estructura

```
supabase/
└── migrations/
    ├── 20260901000000_add_business_fields_to_leads.sql
    └── 20260901000000_add_business_fields_to_leads_rollback.sql
```

## Migración: 20260901000000_add_business_fields_to_leads.sql

### Descripción

Añade los campos necesarios para el formulario completo de postulación:
- `business_name`: Nombre comercial del negocio
- `rif`: RIF comercial
- `business_address`: Dirección del negocio
- `motivation`: Motivación del propietario
- `updated_at`: Fecha de última actualización (con trigger automático)

### Cambios aplicados

1. **Columnas añadidas**:
   - `business_name TEXT`
   - `rif TEXT`
   - `business_address TEXT`
   - `motivation TEXT`
   - `updated_at TIMESTAMP WITH TIME ZONE`

2. **Índices creados**:
   - `idx_leads_rif`
   - `idx_leads_business_name`
   - `idx_leads_email` (si no existe)
   - `idx_leads_created_at`

3. **Trigger**:
   - `update_leads_updated_at`: Actualiza automáticamente `updated_at` en cada UPDATE

4. **Función**:
   - `update_updated_at_column()`: Función reutilizable para el trigger

5. **Vista**:
   - `v_qualified_leads`: Resumen de leads calificados ordenados por puntaje

6. **Comentarios**: Documentación de todas las columnas de la tabla `leads`

## Cómo aplicar la migración

### Opción 1: Supabase Dashboard (Recomendado)

1. Ve a tu proyecto en [https://app.supabase.com](https://app.supabase.com)
2. Navega a **SQL Editor** en el menú lateral
3. Crea una nueva consulta
4. Copia y pega el contenido del archivo `20260901000000_add_business_fields_to_leads.sql`
5. Haz clic en **Run** para ejecutar la migración

### Opción 2: Supabase CLI

```bash
# Instalar Supabase CLI (si no lo tienes)
npm install -g supabase

# Vincular tu proyecto local con Supabase
supabase link --project-ref <tu-project-ref>

# Aplicar la migración
supabase db push

# O aplicar una migración específica
psql "postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres" \
  -f supabase/migrations/20260901000000_add_business_fields_to_leads.sql
```

### Opción 3: psql directo

```bash
psql "postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres" \
  -f supabase/migrations/20260901000000_add_business_fields_to_leads.sql
```

## Cómo revertir la migración

Si necesitas deshacer los cambios, ejecuta el archivo de rollback:

```bash
psql "postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres" \
  -f supabase/migrations/20260901000000_add_business_fields_to_leads_rollback.sql
```

## Estructura de la tabla `leads` después de la migración

| Columna | Tipo | Nullable | Descripción |
|---------|------|----------|-------------|
| `id` | SERIAL | NO | Primary key |
| `owner_name` | TEXT | NO | Nombre completo del propietario |
| `email` | TEXT | NO | Correo electrónico |
| `business_name` | TEXT | YES | Nombre comercial del negocio |
| `rif` | TEXT | YES | RIF comercial |
| `business_address` | TEXT | YES | Dirección del negocio |
| `motivation` | TEXT | YES | Motivación del propietario |
| `situation` | TEXT | NO | Situación: idle, saturated, unsure |
| `sector` | TEXT | NO | ID del sector |
| `activities` | TEXT[] | NO | Array de IDs de actividades |
| `workers` | INTEGER | NO | Número de trabajadores |
| `hours_per_worker` | INTEGER | NO | Horas mensuales por trabajador |
| `total_hours` | INTEGER | NO | Total de horas mensuales |
| `estimated_monthly_usd` | INTEGER | NO | Estimación de ingresos USD |
| `has_volume` | BOOLEAN | NO | Cumple volumen mínimo |
| `voluntary_commitment` | BOOLEAN | NO | Compromiso voluntario |
| `guarantees_authenticity` | BOOLEAN | NO | Garantía de autenticidad |
| `fit_score` | INTEGER | NO | Puntaje de compatibilidad |
| `qualified` | BOOLEAN | NO | Empresa calificada |
| `status` | TEXT | NO | Estado del lead |
| `fail_reason` | TEXT | YES | Razón de no calificación |
| `call_day` | TEXT | YES | Día preferido para llamada |
| `call_window` | TEXT | YES | Horario preferido |
| `phone` | TEXT | YES | WhatsApp |
| `created_at` | TIMESTAMPTZ | NO | Fecha de creación |
| `updated_at` | TIMESTAMPTZ | NO | Fecha de actualización |

## Notas importantes

- **Producción**: Antes de aplicar en producción, asegúrate de hacer un backup de la base de datos.
- **Datos existentes**: Si la tabla `leads` ya tiene datos, considera los comentarios SQL en el archivo de migración para hacer las columnas NOT NULL de forma segura.
- **Variables de entorno**: Asegúrate de que `DATABASE_URL` apunte a tu instancia de Supabase:

```env
DATABASE_URL=postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres
```

## Soporte

Para problemas con la migración, contacta al equipo de desarrollo en dev@crmbyp.com
