# ByP Solutions — Supabase Setup Guide

Este documento describe la estructura de base de datos necesaria en Supabase para que el formulario de candidatos (`form.html`) funcione correctamente, junto con las soluciones para almacenamiento de archivos y envío de correos electrónicos.

---

## 1. Tabla `candidates`

Esta es la tabla principal donde se almacenan los datos del formulario.

```sql
-- Habilitar UUID (si no está habilitado)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE candidates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Step 1: Profile
  full_name TEXT NOT NULL,
  role_type TEXT NOT NULL,
  category_id INTEGER NOT NULL,
  summary TEXT NOT NULL,

  -- Step 2: Contact & Availability
  whatsapp TEXT NOT NULL,
  email TEXT NOT NULL,
  availability JSONB DEFAULT '{}'::jsonb,

  -- Step 3: Skills & Tools
  job_type TEXT NOT NULL DEFAULT 'Full-Time',
  languages JSONB DEFAULT '[]'::jsonb,
  tools TEXT[] DEFAULT '{}',

  -- Step 4: Experience & Education
  experience JSONB DEFAULT '[]'::jsonb,
  education JSONB DEFAULT '[]'::jsonb,

  -- Step 5: Compensation & Media
  salary_expectation NUMERIC(5,2) NOT NULL DEFAULT 3.00,
  photo_url TEXT,
  portfolio_url TEXT,
  media_intro_url TEXT,
  media_type TEXT DEFAULT 'video',
  personality_type TEXT,

  -- Portal credentials (generated at submission)
  portal_username TEXT UNIQUE,
  portal_password TEXT,

  -- Files URLs (stored externally, see Section 2)
  cv_url TEXT,
  pc_specs_url TEXT,
  speed_test_url TEXT,
  primary_doc_url TEXT,

  -- Status
  status TEXT NOT NULL DEFAULT 'pending_review',

  -- Metadata
  lang TEXT DEFAULT 'en',
  source TEXT DEFAULT 'form'
);

-- Indexes for common queries
CREATE INDEX idx_candidates_status ON candidates(status);
CREATE INDEX idx_candidates_email ON candidates(email);
CREATE INDEX idx_candidates_created_at ON candidates(created_at DESC);
CREATE INDEX idx_candidates_portal_username ON candidates(portal_username);
```

### Columnas detalladas

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | UUID | Identificador único |
| `created_at` | TIMESTAMPTZ | Fecha de creación |
| `updated_at` | TIMESTAMPTZ | Última actualización |
| `full_name` | TEXT | Nombre completo |
| `role_type` | TEXT | Puesto deseado |
| `category_id` | INTEGER | Categoría (1-5) |
| `summary` | TEXT | Resumen profesional (mín 50 chars) |
| `whatsapp` | TEXT | WhatsApp completo (código + número) |
| `email` | TEXT | Correo electrónico |
| `availability` | JSONB | Matriz de disponibilidad |
| `job_type` | TEXT | `'Full-Time'` o `'Part-Time'` |
| `languages` | JSONB | Array de `{ language, proficiency }` |
| `tools` | TEXT[] | Array de herramientas seleccionadas |
| `experience` | JSONB | Array de `{ company, role, duration }` |
| `education` | JSONB | Array de `{ institution, degree, year }` |
| `salary_expectation` | NUMERIC(5,2) | Tarifa por hora (USD) |
| `photo_url` | TEXT | URL de foto de perfil |
| `portfolio_url` | TEXT | URL de portafolio |
| `media_intro_url` | TEXT | URL de video/audio intro |
| `media_type` | TEXT | `'video'` o `'audio'` |
| `personality_type` | TEXT | Tipo de personalidad (16Personalities) |
| `portal_username` | TEXT | Usuario del portal (único) |
| `portal_password` | TEXT | Contraseña del portal |
| `cv_url` | TEXT | URL del CV subido |
| `pc_specs_url` | TEXT | URL de screenshot de especificaciones |
| `speed_test_url` | TEXT | URL de screenshot de speed test |
| `primary_doc_url` | TEXT | URL del documento principal |
| `status` | TEXT | `'pending_review'` por defecto |
| `lang` | TEXT | Idioma del formulario (`en`/`es`) |
| `source` | TEXT | Origen (`'form'`) |

---

## 2. Almacenamiento de Archivos (Open Source)

**No se deben guardar archivos binarios en Supabase Storage.** En su lugar, se usa un servicio externo gratuito de terceros.

### Solución recomendada: **Cloudinary** (gratuito)

Cloudinary ofrece 25 GB de almacenamiento y 25 GB de ancho de banda al mes en su plan gratuito. Soporta uploads desde el navegador sin backend.

#### Paso 1: Crear cuenta gratis

1. Ir a [https://cloudinary.com](https://cloudinary.com) y registrarse
2. Obtener las credenciales desde el Dashboard:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_UPLOAD_PRESET` (crear un unsigned upload preset)

#### Paso 2: Crear un Upload Preset

1. Settings → Upload → Upload Presets → `Add Upload Preset`
2. **Preset Name**: `byp_candidates`
3. **Signing Mode**: `Unsigned`
4. **Folder**: `candidates`
5. Cambiar opciones adicionales si es necesario
6. Guardar y anotar el nombre del preset

#### Paso 3: Agregar variables de entorno

Crear archivo `.env` en la raíz del proyecto:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key-de-supabase
VITE_CLOUDINARY_CLOUD_NAME=tu-cloud-name
VITE_CLOUDINARY_UPLOAD_PRESET=byp_candidates
```

Agregar al `_redirects` (si usas hosting estático como Netlify) para proteger las variables:

```
/*    /index.html   200
```

#### Alternativas Open Source / Gratuitas

| Servicio | Almacenamiento Gratuito | Límite de Subida |
|---|---|---|
| **Cloudinary** | 25 GB | 25 GB/mes ancho de banda |
| **Uploadthing** | 2 GB | 2,000 archivos |
| **imgBB** | 32 MB por imagen | Sin límite de imágenes |
| **MinIO** (self-hosted) | Ilimitado (tu servidor) | Requiere servidor propio |

**Recomendación:** Cloudinary por su generoso tier gratuito y soporte para uploads directos desde el navegador sin backend.

#### Implementación en el frontend

El formulario actualmente carga archivos en estado local (`FileMap`). Para subirlos a Cloudinary, se debe modificar el `submit` en `src/form/App.tsx` para:

1. Subir cada archivo a Cloudinary mediante una petición `POST` a `https://api.cloudinary.com/v1_1/{CLOUD_NAME}/auto/upload`
2. Obtener la URL segura (`secure_url`) de la respuesta
3. Guardar esa URL en la columna correspondiente de Supabase

Ejemplo de upload:

```typescript
async function uploadToCloudinary(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${import.meta.env.VITE_CLOUDINARY_CLOUD_NAME}/auto/upload`,
    { method: "POST", body: formData }
  );

  if (!res.ok) throw new Error("Upload failed");

  const data = await res.json();
  return data.secure_url;
}
```

---

## 3. Envío de Correos Electrónicos

Al enviar el formulario, se deben generar credenciales de portal y enviarlas por correo al candidato.

### Solución recomendada: **Resend** (gratuito — 100 emails/día)

Resend es un servicio moderno con una API simple y un generoso tier gratuito.

#### Paso 1: Crear cuenta en Resend

1. Ir a [https://resend.com](https://resend.com)
2. Registrarse y verificar el dominio (o usar el dominio `@resend.dev` para testing)
3. Obtener API Key desde el Dashboard

#### Paso 2: Configurar variables de entorno

```env
VITE_RESEND_API_KEY=re_tu-api-key-de-resend
VITE_FROM_EMAIL=noreply@bypsolutionsbpo.com
```

#### Paso 3: Modificar el submit para enviar correo

Actualmente el formulario usa `localStorage` para demo. Para producción, se debe:

**Opción A — Usar Supabase Edge Functions (recomendado):**

Crear una Edge Function que recibe los datos y envía el correo:

```typescript
// supabase/functions/send-credentials/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const FROM_EMAIL = Deno.env.get("FROM_EMAIL")!;

serve(async (req) => {
  const { email, full_name, portal_username, portal_password } = await req.json();

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `ByP Solutions <${FROM_EMAIL}>`,
      to: email,
      subject: "Tus credenciales del portal de candidato — ByP Solutions",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #c084fc;">¡Bienvenido(a), ${full_name}!</h1>
          <p>Gracias por postularte a ByP Solutions. Hemos recibido tu solicitud correctamente.</p>
          <h2>Tus credenciales del portal</h2>
          <p style="background: #f5f5f5; padding: 16px; border-radius: 8px;">
            <strong>Usuario:</strong> ${portal_username}<br>
            <strong>Contraseña:</strong> ${portal_password}
          </p>
          <p>Accede a tu portal aquí: <a href="https://bypsolutionsbpo.com/portal.html">bypsolutionsbpo.com/portal</a></p>
          <p style="color: #666;">Guarda estas credenciales de forma segura.</p>
          <hr>
          <p style="color: #999; font-size: 12px;">© 2026 ByP Solutions</p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return new Response(err, { status: 500 });
  }

  return new Response("OK", { status: 200 });
});
```

Luego desde el frontend se llama a la Edge Function después de insertar en Supabase.

**Opción B — Usar EmailJS desde el frontend:**

[EmailJS](https://www.emailjs.com/) permite enviar emails directamente desde el frontend (plan gratuito: 200 emails/mes).

```env
VITE_EMAILJS_SERVICE_ID=tu-service-id
VITE_EMAILJS_TEMPLATE_ID=tu-template-id
VITE_EMAILJS_PUBLIC_KEY=tu-public-key
```

```typescript
import emailjs from "@emailjs/browser";

await emailjs.send(
  import.meta.env.VITE_EMAILJS_SERVICE_ID,
  import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
  {
    to_email: form.email,
    to_name: form.full_name,
    portal_username: creds.username,
    portal_password: creds.password,
  },
  import.meta.env.VITE_EMAILJS_PUBLIC_KEY
);
```

### Alternativas

| Servicio | Plan Gratuito | API |
|---|---|---|
| **Resend** | 100 emails/día | REST API, Edge Functions |
| **EmailJS** | 200 emails/mes | SDK cliente (frontend) |
| **SendGrid** | 100 emails/día | REST API + SDK |
| **Nodemailer** | Ilimitado (tu SMTP) | Requiere servidor backend |

---

## 4. Row-Level Security (RLS) en Supabase

Para que el formulario pueda insertar datos de forma anónima, se debe configurar RLS adecuadamente.

```sql
-- Habilitar RLS en la tabla
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;

-- Política para INSERT anónimo
CREATE POLICY "Anyone can insert candidates"
  ON candidates
  FOR INSERT
  WITH CHECK (true);

-- Política para SELECT (solo el candidato puede ver su propio registro)
CREATE POLICY "Candidates can view own record"
  ON candidates
  FOR SELECT
  USING (
    auth.jwt() IS NULL
    OR
    auth.jwt() ->> 'email' = email
    OR
    portal_username = current_setting('app.portal_username', true)
  );

-- Política para UPDATE (staff puede actualizar)
CREATE POLICY "Staff can update candidates"
  ON candidates
  FOR UPDATE
  USING (
    auth.role() = 'authenticated'
  );
```

---

## 5. Creación de la tabla en Supabase (resumen)

### Opción 1: SQL Editor (recomendado)

1. Ir a tu proyecto Supabase → **SQL Editor**
2. Pegar toda la SQL del **Paso 1** y ejecutar
3. Ir a **Authentication** → **Settings** y copiar la `anon key` y `URL`
4. Ir a **SQL Editor** y ejecutar las políticas RLS del **Paso 4**

### Opción 2: Table Editor manual

1. Ir a **Table Editor** → `Create a new table`
2. Nombre: `candidates`
3. Agregar cada columna según la tabla del **Paso 1**
4. Habilitar RLS desde la interfaz

---

## 6. Variables de entorno requeridas

Crear archivo `.env` en la raíz del proyecto:

```env
# Supabase
VITE_SUPABASE_URL=https://pvnenwnfrjhvydnvdlaq.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Cloudinary (para archivos)
VITE_CLOUDINARY_CLOUD_NAME=tu-cloud-name
VITE_CLOUDINARY_UPLOAD_PRESET=byp_candidates

# Email (Resend o EmailJS)
VITE_RESEND_API_KEY=re_...
VITE_FROM_EMAIL=noreply@bypsolutionsbpo.com

# O EmailJS
VITE_EMAILJS_SERVICE_ID=service_...
VITE_EMAILJS_TEMPLATE_ID=template_...
VITE_EMAILJS_PUBLIC_KEY=...
```

---

## 7. Resumen del flujo completo

```
Usuario llena formulario
        │
        ▼
Subir archivos a Cloudinary → Obtener URLs
        │
        ▼
Insertar datos + URLs en Supabase (tabla candidates)
        │
        ▼
Generar credenciales (username + password)
        │
        ├── Guardar en Supabase (portal_username, portal_password)
        │
        └── Enviar email al candidato con credenciales
                │
                ▼
        Mostrar modal de éxito en el formulario