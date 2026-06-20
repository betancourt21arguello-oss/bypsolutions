# 📋 INSTRUCCIONES: Sistema de Control de Horas ByP Solutions

## 📊 ANÁLISIS DEL SISTEMA ACTUAL

### Arquitectura Actual

```
Agente (track/index.html)
    ↓
    ├── Google Sheets "Datos" (via Apps Script)
    │   └── Headers: Timestamp | Fecha | Agente ID | Agente Nombre | Descripción | Bloques | Horas
    │
    ├── Supabase tabla "registros" (backup)
    │   └── Columnas: fecha, fecha_iso, agente_id, agente_nombre, descripcion, bloques, bloques_texto, horas, reporte
    │
    └── LocalStorage (backup local)
```

### Flujo Actual
1. **Agente registra horas** → Selecciona su nombre (desde Google Sheets "Agentes"), ingresa fecha, descripción, bloques de tiempo
2. **Sistema calcula horas** automáticamente
3. **Al enviar** → Se guarda en:
   - Google Sheets (tabla "Datos") - **fuente principal**
   - Supabase (tabla "registros") - **backup**
   - LocalStorage - **backup local**
4. **PDF se genera** desde datos de Supabase (historial del agente)

---

## 🎯 REQUERIMIENTOS NUEVOS

### Objetivo Principal
Una vez pagadas las horas a los empleados, esos registros deben:
- Moverse a estado "histórico/pagado"
- **No calcularse** en el PDF desde ese momento
- Seguir siendo visibles en reportes históricos

### Portales a Crear

#### 1. **Portal de Empleado** (Password Protected)
- Ver sus pagos pasados (histórico)
- Ver lo que aún se le debe (pendientes)
- Acceso con contraseña

#### 2. **Dashboard de Admin** (Password Protected)
- Seleccionar en bulk entradas para marcar como "pagado/histórico"
- Gestionar tarifas por hora de empleados
- Ver resumen de pagos

#### 3. **Portal de Cliente** (Password Protected)
- Basado en columna C "Campaña" del Google Sheets "Agentes"
- Mostrar datos que aún no se han pagado
- Calcular cuánto se le debe a cada agente (usando tarifas por hora)
- Diseño similar al screenshot (tema oscuro, navy/gold)

---

## 🗄️ PASO 1: CREAR TABLA DE TARIFAS EN SUPABASE

### Tabla: `tarifas_agentes`

```sql
-- Tabla para almacenar la tarifa por hora de cada agente
CREATE TABLE IF NOT EXISTS tarifas_agentes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  
  -- Relación con agente
  agente_id TEXT NOT NULL UNIQUE,
  agente_nombre TEXT NOT NULL,
  campana TEXT, -- Columna C del Google Sheets "Agentes"
  
  -- Tarifa
  tarifa_hora NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  moneda TEXT NOT NULL DEFAULT 'USD',
  
  -- Estado
  activo BOOLEAN DEFAULT true NOT NULL,
  
  -- Metadatos
  notas TEXT
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_tarifas_agente_id ON tarifas_agentes (agente_id);
CREATE INDEX IF NOT EXISTS idx_tarifas_campana ON tarifas_agentes (campana);
CREATE INDEX IF NOT EXISTS idx_tarifas_activo ON tarifas_agentes (activo);

-- Trigger para actualizar updated_at
CREATE OR REPLACE FUNCTION update_tarifas_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_tarifas_updated_at
  BEFORE UPDATE ON tarifas_agentes
  FOR EACH ROW
  EXECUTE FUNCTION update_tarifas_updated_at();

-- Datos iniciales de ejemplo (ajustar según tu Google Sheets "Agentes")
INSERT INTO tarifas_agentes (agente_id, agente_nombre, campana, tarifa_hora, activo) VALUES
  ('AGENTE_001', 'Juan Pérez', 'Campaña A', 15.00, true),
  ('AGENTE_002', 'María García', 'Campaña B', 18.00, true),
  ('AGENTE_003', 'Carlos López', 'Campaña A', 16.50, true)
ON CONFLICT (agente_id) DO NOTHING;
```

### Tabla: `registros_historico` (para registros pagados)

```sql
-- Tabla para registros ya pagados (movidos desde "registros")
CREATE TABLE IF NOT EXISTS registros_historico (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  pagado_en TIMESTAMPTZ DEFAULT now() NOT NULL,
  
  -- Datos del registro original
  registro_id TEXT, -- ID o referencia del registro original
  fecha TEXT NOT NULL,
  fecha_iso TEXT NOT NULL,
  agente_id TEXT NOT NULL,
  agente_nombre TEXT NOT NULL,
  campana TEXT,
  descripcion TEXT NOT NULL,
  bloques JSONB DEFAULT '[]'::jsonb,
  bloques_texto TEXT,
  horas NUMERIC(10,2) NOT NULL,
  
  -- Datos de pago
  tarifa_aplicada NUMERIC(10,2) NOT NULL,
  monto_pagado NUMERIC(10,2) NOT NULL,
  moneda TEXT NOT NULL DEFAULT 'USD',
  
  -- Referencia de pago
  factura_numero TEXT,
  metodo_pago TEXT,
  notas_pago TEXT,
  
  -- Quién marcó como pagado
  marcado_por TEXT
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_historico_agente_id ON registros_historico (agente_id);
CREATE INDEX IF NOT EXISTS idx_historico_campana ON registros_historico (campana);
CREATE INDEX IF NOT EXISTS idx_historico_pagado_en ON registros_historico (pagado_en);
CREATE INDEX IF NOT EXISTS idx_historico_factura ON registros_historico (factura_numero);
```

### Modificar tabla: `registros` (agregar estado de pago)

```sql
-- Agregar columna para marcar si un registro está pagado
ALTER TABLE registros 
  ADD COLUMN IF NOT EXISTS pagado BOOLEAN DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS pagado_en TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS factura_numero TEXT,
  ADD COLUMN IF NOT EXISTS campana TEXT; -- Para filtrar por campaña del agente

-- Índice para filtrar registros pendientes vs pagados
CREATE INDEX IF NOT EXISTS idx_registros_pagado ON registros (pagado);
CREATE INDEX IF NOT EXISTS idx_registros_campana ON registros (campana);
```

### Row Level Security (RLS)

```sql
-- Habilitar RLS en las nuevas tablas
ALTER TABLE tarifas_agentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE registros_historico ENABLE ROW LEVEL SECURITY;

-- Políticas para tarifas_agentes
CREATE POLICY "Allow anonymous read tarifas"
  ON tarifas_agentes
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow authenticated full access tarifas"
  ON tarifas_agentes
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Políticas para registros_historico
CREATE POLICY "Allow authenticated read historico"
  ON registros_historico
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow authenticated insert historico"
  ON registros_historico
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Actualizar políticas de registros para permitir UPDATE (marcar como pagado)
CREATE POLICY "Allow authenticated update registros"
  ON registros
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);
```

---

## 🔄 PASO 2: LÓGICA DE MARCADO COMO PAGADO

### Flujo de Pago

```
Admin selecciona registros pendientes
    ↓
Marca como pagados (bulk action)
    ↓
┌─────────────────────────────────────┐
│ 1. Leer tarifa del agente           │
│ 2. Calcular monto = horas × tarifa  │
│ 3. Insertar en registros_historico  │
│ 4. Actualizar registros:            │
│    - pagado = true                  │
│    - pagado_en = now()              │
│    - factura_numero = "FAC-001"     │
│ 5. (Opcional) Eliminar de registros │
└─────────────────────────────────────┘
    ↓
PDF ya NO incluye estos registros (porque pagado = true)
```

### Criterio de Filtrado para PDF

En `track/index.html`, modificar la función `fetchAgentHistory` para excluir registros pagados:

```javascript
// Modificar la consulta a Supabase para excluir pagados
const res = await fetch(
  `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?agente_id=eq.${encodeURIComponent(agentId)}&pagado=eq.false&select=fecha,descripcion,bloques_texto,horas,created_at&order=created_at.desc&limit=60`,
  {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + SUPABASE_ANON_KEY
    }
  }
);
```

---

## 🔐 PASO 3: SISTEMA DE AUTENTICACIÓN

### Opción A: Supabase Auth (Recomendado)

**Ventajas:**
- Integración nativa con Supabase
- Manejo de sesiones
- Recuperación de contraseña
- Roles (admin, cliente, agente)

**Configuración:**

1. **En Supabase Dashboard → Authentication → Providers:**
   - Habilitar Email provider
   - Configurar Site URL: `https://tu-dominio.com`
   - Agregar Redirect URLs

2. **Crear tabla de usuarios/roles:**

```sql
CREATE TABLE IF NOT EXISTS user_roles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  email TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('admin', 'cliente', 'agente')),
  campana TEXT, -- Para clientes: qué campaña pueden ver
  agente_id TEXT, -- Para agentes: su ID
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own data"
  ON user_roles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Allow insert during signup"
  ON user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (true);
```

3. **Trigger para crear perfil automáticamente:**

```sql
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_roles (id, email, rol)
  VALUES (NEW.id, NEW.email, 'agente'); -- Rol por defecto
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();
```

### Opción B: Contraseña Simple (Más rápido, menos seguro)

Para prototipo rápido, usar contraseña hardcodeada o almacenada en Supabase:

```sql
CREATE TABLE IF NOT EXISTS portal_passwords (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  portal_type TEXT NOT NULL CHECK (portal_type IN ('empleado', 'admin', 'cliente')),
  password_hash TEXT NOT NULL,
  descripcion TEXT,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

**⚠️ Nota:** Esta opción es menos segura. Usar solo para prototipos.

---

## 📱 PASO 4: ESTRUCTURA DE PORTALES

### 4.1 Portal de Empleado (`portal-empleado.html`)

**Funcionalidades:**
- Login con email + contraseña
- Ver registros PENDIENTES (no pagados) → "Lo que se me debe"
- Ver registros PAGADOS (histórico) → "Mis pagos pasados"
- Ver resumen: total pendiente, total pagado

**Estructura de archivo:**
```
portal-empleado.html
├── Login screen
├── Dashboard (después de login)
│   ├── Tarjeta: Total Pendiente (horas × tarifa)
│   ├── Tarjeta: Total Pagado Histórico
│   ├── Tabla: Registros Pendientes
│   │   └── Columnas: Fecha | Descripción | Horas | Tarifa | Monto | Estado
│   └── Tabla: Historial de Pagos
│       └── Columnas: Fecha Pago | Factura | Monto | Notas
└── Logout button
```

**Consulta Supabase para datos del empleado:**
```javascript
// Registros pendientes
const { data: pendientes } = await supabase
  .from('registros')
  .select('*')
  .eq('agente_id', agenteId)
  .eq('pagado', false)
  .order('fecha_iso', { ascending: false });

// Registros pagados (histórico)
const { data: historico } = await supabase
  .from('registros_historico')
  .select('*')
  .eq('agente_id', agenteId)
  .order('pagado_en', { ascending: false });

// Tarifa del agente
const { data: tarifa } = await supabase
  .from('tarifas_agentes')
  .select('tarifa_hora, moneda')
  .eq('agente_id', agenteId)
  .single();
```

### 4.2 Dashboard de Admin (`admin-dashboard.html`)

**Funcionalidades:**
- Login con credenciales de admin
- Ver TODOS los registros pendientes (todos los agentes)
- Selección múltiple (checkboxes) para marcar como pagados
- Formulario de pago:
  - Número de factura
  - Fecha de pago
  - Método de pago
  - Notas
- Gestión de tarifas:
  - CRUD de tarifas por agente
  - Asignar campaña a agentes
- Resumen:
  - Total a pagar (todos los pendientes)
  - Por campaña
  - Por agente

**Estructura:**
```
admin-dashboard.html
├── Login (admin)
├── Dashboard Admin
│   ├── Filtros: Por campaña | Por agente | Por fecha
│   ├── Resumen: Total Pendiente | Por Campaña | Por Agente
│   ├── Tabla: Registros Pendientes (con checkboxes)
│   │   └── [x] Seleccionar | Fecha | Agente | Campaña | Horas | Tarifa | Monto
│   ├── Botón: "Marcar Seleccionados como Pagados"
│   │   └── Modal: Factura # | Fecha | Método | Notas
│   ├── Gestión de Tarifas
│   │   ├── Tabla: Agente | Campaña | Tarifa/hora | Acciones
│   │   └── Formulario: Agregar/Editar tarifa
│   └── Logout
```

**Lógica de marcado bulk:**
```javascript
async function marcarComoPagados(registrosSeleccionados, datosPago) {
  const { data: tarifas } = await supabase
    .from('tarifas_agentes')
    .select('agente_id, tarifa_hora')
    .in('agente_id', registrosSeleccionados.map(r => r.agente_id));

  const tarifaMap = new Map(tarifas.map(t => [t.agente_id, t.tarifa_hora]));

  // 1. Insertar en histórico
  const historicoRecords = registrosSeleccionados.map(r => ({
    registro_id: r.id || r.fecha + r.agente_id, // Usar fecha+agente como ID si no hay UUID
    fecha: r.fecha,
    fecha_iso: r.fecha_iso,
    agente_id: r.agente_id,
    agente_nombre: r.agente_nombre,
    campana: r.campana,
    descripcion: r.descripcion,
    bloques: r.bloques,
    bloques_texto: r.bloques_texto,
    horas: r.horas,
    tarifa_aplicada: tarifaMap.get(r.agente_id) || 0,
    monto_pagado: r.horas * (tarifaMap.get(r.agente_id) || 0),
    factura_numero: datosPago.factura_numero,
    metodo_pago: datosPago.metodo_pago,
    notas_pago: datosPago.notas,
    marcado_por: 'admin' // o email del admin
  }));

  const { error: histError } = await supabase
    .from('registros_historico')
    .insert(historicoRecords);

  if (histError) throw histError;

  // 2. Marcar como pagados en registros
  const ids = registrosSeleccionados.map(r => r.id);
  const { error: updateError } = await supabase
    .from('registros')
    .update({
      pagado: true,
      pagado_en: new Date().toISOString(),
      factura_numero: datosPago.factura_numero
    })
    .in('id', ids);

  if (updateError) throw updateError;

  return { success: true, count: registrosSeleccionados.length };
}
```

### 4.3 Portal de Cliente (`portal-cliente.html`)

**Funcionalidades:**
- Login con credenciales de cliente
- Ver SOLO registros de su campaña (columna C de "Agentes")
- Ver registros PENDIENTES de pago (no pagados)
- Calcular cuánto se debe por agente
- Resumen por agente: horas × tarifa = monto

**Estructura:**
```
portal-cliente.html
├── Login (cliente)
│   └── Input: Campaña (o seleccionar de lista)
├── Dashboard Cliente
│   ├── Resumen: Total a Pagar (todos los pendientes de su campaña)
│   ├── Filtros: Por agente | Por fecha
│   ├── Tabla: Registros Pendientes
│   │   └── Columnas: Fecha | Agente | Descripción | Horas | Tarifa/hora | Monto
│   └── Resumen por Agente
│       └── Agente | Total Horas | Tarifa | Total a Pagar
└── Logout
```

**Consulta Supabase para portal cliente:**
```javascript
// Obtener campaña del cliente (desde tabla de usuarios o input)
const campanaCliente = 'Campaña A'; // Del login o sesión

// Registros pendientes de esa campaña
const { data: registros } = await supabase
  .from('registros')
  .select(`
    *,
    tarifas_agentes (tarifa_hora, moneda)
  `)
  .eq('campana', campanaCliente)
  .eq('pagado', false)
  .order('fecha_iso', { ascending: false });

// Calcular totales por agente
const resumenPorAgente = registros.reduce((acc, r) => {
  const agente = r.agente_id;
  if (!acc[agente]) {
    acc[agente] = {
      nombre: r.agente_nombre,
      horas: 0,
      tarifa: r.tarifas_agentes?.tarifa_hora || 0,
      monto: 0
    };
  }
  acc[agente].horas += parseFloat(r.horas);
  acc[agente].monto = acc[agente].horas * acc[agente].tarifa;
  return acc;
}, {});
```

---

## 🎨 PASO 5: DISEÑO UI/UX (ESTILO SCREENSHOT)

### Paleta de Colores
```css
:root {
  --bg-primary: #0f172a;      /* Fondo principal (azul oscuro) */
  --bg-secondary: #1e293b;    /* Fondo de cards */
  --bg-tertiary: #334155;     /* Fondo de inputs */
  --text-primary: #f1f5f9;    /* Texto principal */
  --text-secondary: #94a3b8;  /* Texto secundario */
  --accent-gold: #fbbf24;     /* Dorado (botones, highlights) */
  --accent-blue: #3b82f6;     /* Azul (links, activos) */
  --accent-green: #10b981;    /* Verde (success) */
  --accent-red: #ef4444;      /* Rojo (peligro, eliminar) */
  --border: #334155;          /* Bordes */
}
```

### Componentes UI

#### Cards
```css
.card {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 24px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
}
```

#### Botones
```css
.btn-primary {
  background: linear-gradient(135deg, var(--accent-gold), #f59e0b);
  color: #0f172a;
  font-weight: 600;
  padding: 12px 24px;
  border-radius: 12px;
  border: none;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 15px -3px rgba(251, 191, 36, 0.3);
}

.btn-secondary {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border);
}
```

#### Tablas
```css
.table-dark {
  width: 100%;
  border-collapse: collapse;
}

.table-dark th {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 12px 16px;
  text-align: left;
  border-bottom: 1px solid var(--border);
}

.table-dark td {
  padding: 16px;
  border-bottom: 1px solid var(--border);
  color: var(--text-primary);
}

.table-dark tr:hover {
  background: rgba(59, 130, 246, 0.05);
}
```

#### KPIs
```css
.kpi-card {
  background: linear-gradient(135deg, var(--bg-secondary), var(--bg-tertiary));
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 20px;
  position: relative;
  overflow: hidden;
}

.kpi-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 4px;
  height: 100%;
  background: var(--accent-gold);
}

.kpi-value {
  font-size: 32px;
  font-weight: 800;
  color: var(--accent-gold);
  margin-top: 8px;
}

.kpi-label {
  font-size: 12px;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
```

---

## 📋 PASO 6: PLAN DE IMPLEMENTACIÓN

### Fase 1: Base de Datos (Semana 1)
- [ ] Crear tablas en Supabase (`tarifas_agentes`, `registros_historico`)
- [ ] Modificar tabla `registros` (agregar columnas `pagado`, `campana`)
- [ ] Configurar RLS policies
- [ ] Poblar tabla de tarifas con datos iniciales desde Google Sheets "Agentes"

### Fase 2: Autenticación (Semana 1-2)
- [ ] Configurar Supabase Auth
- [ ] Crear tabla `user_roles`
- [ ] Implementar login/logout en portales
- [ ] Crear script para migrar agentes de Google Sheets a Supabase Auth

### Fase 3: Portal de Admin (Semana 2-3)
- [ ] Crear `admin-dashboard.html`
- [ ] Implementar lista de registros pendientes con checkboxes
- [ ] Implementar marcado bulk como pagado
- [ ] Implementar CRUD de tarifas
- [ ] Conectar con Google Sheets "Agentes" para obtener columna C "Campaña"

### Fase 4: Portal de Cliente (Semana 3-4)
- [ ] Crear `portal-cliente.html`
- [ ] Implementar login por campaña
- [ ] Mostrar registros pendientes de su campaña
- [ ] Calcular totales por agente (horas × tarifa)
- [ ] Aplicar diseño oscuro (navy/gold)

### Fase 5: Portal de Empleado (Semana 4)
- [ ] Crear `portal-empleado.html`
- [ ] Implementar login por agente_id
- [ ] Mostrar pendientes vs histórico
- [ ] Mostrar resumen de pagos

### Fase 6: Modificaciones a track/index.html (Semana 4-5)
- [ ] Modificar `fetchAgentHistory` para excluir registros pagados
- [ ] Agregar columna `campana` al guardar registros
- [ ] Actualizar lógica de PDF

### Fase 7: Testing y Deployment (Semana 5-6)
- [ ] Testing de flujo completo
- [ ] Migrar datos existentes (marcar algunos como pagados para pruebas)
- [ ] Deployment en Netlify/Vercel
- [ ] Documentación de usuario

---

## 🔧 PASO 7: SCRIPTS ÚTILES

### Script para migrar agentes de Google Sheets a Supabase

```javascript
// migrate-agents.js (ejecutar en consola del navegador o Node.js)
const SPREADSHEET_ID = '1hJY9gQPYGihwvOr5V-pU56gP2TjTJTfU1DOb1EK1emI';
const SUPABASE_URL = 'https://gqairkxdsezjodrlvsue.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';

async function migrateAgents() {
  // 1. Obtener agentes de Google Sheets
  const gvizUrl = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=Agentes`;
  const res = await fetch(gvizUrl);
  const text = await res.text();
  const json = JSON.parse(text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1));
  
  const agents = json.table.rows
    .map(r => ({
      id: (r.c[0]?.v ?? '').toString().trim(),
      nombre: (r.c[1]?.v ?? '').toString().trim(),
      campana: (r.c[2]?.v ?? '').toString().trim() // Columna C
    }))
    .filter(a => a.id && a.id.toLowerCase() !== 'agente id');

  // 2. Insertar en Supabase
  const { createClient } = require('@supabase/supabase-js');
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  for (const agent of agents) {
    const { error } = await supabase
      .from('tarifas_agentes')
      .upsert({
        agente_id: agent.id,
        agente_nombre: agent.nombre,
        campana: agent.campana,
        tarifa_hora: 0, // Actualizar manualmente después
        activo: true
      }, {
        onConflict: 'agente_id'
      });

    if (error) {
      console.error(`Error con ${agent.nombre}:`, error);
    } else {
      console.log(`✓ ${agent.nombre} (${agent.campana})`);
    }
  }

  console.log('Migración completada');
}

migrateAgents();
```

### Script para marcar registros como pagados (desde Admin)

```javascript
// mark-as-paid.js
async function marcarRegistrosPagados(registroIds, facturaNumero, metodoPago) {
  const SUPABASE_URL = 'https://gqairkxdsezjodrlvsue.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
  
  const { createClient } = require('@supabase/supabase-js');
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // 1. Obtener registros
  const { data: registros, error: fetchError } = await supabase
    .from('registros')
    .select('*')
    .in('id', registroIds)
    .eq('pagado', false);

  if (fetchError) throw fetchError;

  // 2. Obtener tarifas
  const agenteIds = [...new Set(registros.map(r => r.agente_id))];
  const { data: tarifas } = await supabase
    .from('tarifas_agentes')
    .select('agente_id, tarifa_hora')
    .in('agente_id', agenteIds);

  const tarifaMap = new Map(tarifas.map(t => [t.agente_id, t.tarifa_hora]));

  // 3. Insertar en histórico
  const historicoRecords = registros.map(r => ({
    registro_id: r.id,
    fecha: r.fecha,
    fecha_iso: r.fecha_iso,
    agente_id: r.agente_id,
    agente_nombre: r.agente_nombre,
    campana: r.campana,
    descripcion: r.descripcion,
    bloques: r.bloques,
    bloques_texto: r.bloques_texto,
    horas: r.horas,
    tarifa_aplicada: tarifaMap.get(r.agente_id) || 0,
    monto_pagado: r.horas * (tarifaMap.get(r.agente_id) || 0),
    factura_numero: facturaNumero,
    metodo_pago: metodoPago,
    marcado_por: 'admin'
  }));

  const { error: histError } = await supabase
    .from('registros_historico')
    .insert(historicoRecords);

  if (histError) throw histError;

  // 4. Marcar como pagados
  const { error: updateError } = await supabase
    .from('registros')
    .update({
      pagado: true,
      pagado_en: new Date().toISOString(),
      factura_numero: facturaNumero
    })
    .in('id', registroIds);

  if (updateError) throw updateError;

  console.log(`✓ ${registros.length} registros marcados como pagados`);
  console.log(`  Factura: ${facturaNumero}`);
  console.log(`  Total: $${historicoRecords.reduce((sum, r) => sum + r.monto_pagado, 0).toFixed(2)}`);
}

// Uso:
// marcarRegistrosPagados(['id1', 'id2', 'id3'], 'FAC-2026-001', 'Transferencia');
```

---

## 📊 PASO 8: ACTUALIZAR GOOGLE SHEETS

### Agregar columnas a "Datos"

En Google Sheets, agregar estas columnas a la tabla "Datos":
```
A: Timestamp
B: Fecha
C: Agente ID
D: Agente Nombre
E: Descripción
F: Bloques
G: Horas
H: Campana (NUEVO)
I: Pagado (NUEVO) - TRUE/FALSE
J: Factura Numero (NUEVO)
K: Pagado En (NUEVO) - Timestamp
```

### Actualizar Apps Script

Modificar `track/codigo.gs.js` para incluir las nuevas columnas:

```javascript
var HEADERS = ['Timestamp', 'Fecha', 'Agente ID', 'Agente Nombre', 'Descripción', 'Bloques', 'Horas', 'Campana', 'Pagado', 'Factura Numero', 'Pagado En'];

function doPost(e) {
  // ... código existente ...
  
  var campana = obtenerCampanaAgente_(r.agenteId); // Nueva función
  
  sheet.appendRow([
    r.timestamp || new Date().toISOString(),
    r.fecha || '',
    String(r.agenteId || ''),
    r.agenteNombre || '',
    r.descripcion || '',
    r.bloquesTexto || '',
    parseFloat(r.horas) || 0,
    campana || '', // NUEVO
    false, // NUEVO: Pagado
    '', // NUEVO: Factura
    '' // NUEVO: Pagado En
  ]);
}

function obtenerCampanaAgente_(agenteId) {
  // Leer de la hoja "Agentes" columna C
  try {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var agentesSheet = ss.getSheetByName('Agentes');
    var data = agentesSheet.getDataRange().getValues();
    
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === String(agenteId).trim()) {
        return String(data[i][2] || '').trim(); // Columna C (índice 2)
      }
    }
  } catch (e) {
    console.error('Error obteniendo campaña:', e);
  }
  return '';
}
```

---

## 🚀 PASO 9: DEPLOYMENT

### 1. Deploy de Portales en Netlify/Vercel

**Estructura de archivos:**
```
public/
├── portal-empleado.html
├── portal-cliente.html
├── admin-dashboard.html
├── login.html (compartido)
└── css/
    └── portal-styles.css (estilos compartidos)
```

**Configuración Netlify:**
```toml
# netlify.toml
[build]
  publish = "public"
  command = "echo 'Static site'"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

### 2. Variables de Entorno

Crear archivo `.env` (no commitear):
```env
VITE_SUPABASE_URL=https://gqairkxdsezjodrlvsue.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
VITE_SPREADSHEET_ID=1hJY9gQPYGihwvOr5V-pU56gP2TjTJTfU1DOb1EK1emI
```

### 3. Dominios

- **track.bypsolutions.com** → `track/index.html` (agentes)
- **portal.bypsolutions.com** → Portales (admin, cliente, empleado)
- **admin.bypsolutions.com** → Dashboard admin

---

## 📝 PASO 10: CHECKLIST DE IMPLEMENTACIÓN

### Antes de Empezar
- [ ] Backup de Google Sheets "Datos"
- [ ] Backup de Supabase (exportar tabla `registros`)
- [ ] Documentar tarifas actuales por agente

### Base de Datos
- [ ] Crear tabla `tarifas_agentes`
- [ ] Crear tabla `registros_historico`
- [ ] Modificar tabla `registros` (agregar columnas)
- [ ] Configurar RLS
- [ ] Poblar tarifas iniciales

### Autenticación
- [ ] Habilitar Email provider en Supabase
- [ ] Crear tabla `user_roles`
- [ ] Crear trigger `handle_new_user`
- [ ] Crear usuarios admin iniciales

### Portales
- [ ] Portal Empleado (login, ver pendientes, ver histórico)
- [ ] Dashboard Admin (login, bulk marcar pagado, CRUD tarifas)
- [ ] Portal Cliente (login por campaña, ver pendientes, calcular totales)

### Modificaciones Existentes
- [ ] Actualizar `track/index.html` (excluir pagados del PDF)
- [ ] Actualizar `track/codigo.gs.js` (agregar columna Campana)
- [ ] Actualizar Google Sheets "Datos" (agregar columnas)

### Testing
- [ ] Probar flujo completo: registrar horas → ver en portal → marcar como pagado → verificar que no aparece en PDF
- [ ] Probar autenticación (login/logout)
- [ ] Probar bulk actions en admin
- [ ] Probar cálculo de tarifas en portal cliente

### Deployment
- [ ] Deploy portales en Netlify/Vercel
- [ ] Configurar dominios
- [ ] Configurar SSL
- [ ] Probar en producción

---

## 🎯 RESUMEN EJECUTIVO

### Problema Actual
- No hay forma de marcar horas como "pagadas"
- El PDF incluye TODOS los registros históricos
- No hay forma de ver "qué se debe" vs "qué ya se pagó"

### Solución Propuesta
1. **Agregar estado de pago** a registros (`pagado: true/false`)
2. **Crear tabla de histórico** para registros pagados
3. **Crear tabla de tarifas** para calcular montos
4. **3 portales password-protected:**
   - Empleado: ver sus pagos
   - Admin: gestionar pagos y tarifas
   - Cliente: ver lo que debe por campaña
5. **Modificar PDF** para excluir registros pagados

### Beneficios
- ✅ Control claro de qué se ha pagado y qué no
- ✅ Portal cliente autoservicio (transparencia)
- ✅ Portal empleado (ver historial de pagos)
- ✅ Admin puede marcar pagos en bulk (eficiencia)
- ✅ Cálculo automático de montos (tarifas × horas)
- ✅ Reportes por campaña (para clientes)

---

## 📞 SIGUIENTOS PASOS INMEDIATOS

1. **Revisar este documento** y confirmar que entendiste la arquitectura
2. **Crear las tablas en Supabase** (ejecutar SQL de Paso 1)
3. **Poblar tabla de tarifas** con datos de tu Google Sheets "Agentes"
4. **Comenzar con Portal Admin** (es el más crítico para el flujo de pago)
5. **Probar flujo completo** antes de construir los otros portales

---

## ❓ PREGUNTAS FRECUENTES

**P: ¿Qué pasa con los registros ya existentes?**
R: Se marcan como `pagado: false` por defecto. Puedes marcarlos manualmente desde el admin dashboard.

**P: ¿Puedo eliminar registros de la tabla `registros` después de pagarlos?**
R: Sí, pero se recomienda mantenerlos y solo marcar `pagado: true` para auditoría.

**P: ¿Cómo se sincroniza la columna "Campaña" desde Google Sheets?**
R: El Apps Script puede leer la columna C de "Agentes" y agregarla al guardar el registro. También se puede sincronizar periódicamente.

**P: ¿Qué pasa si un agente cambia de campaña?**
R: Actualizar la tabla `tarifas_agentes` con la nueva campaña. Los registros históricos mantienen la campaña original.

**P: ¿Puedo generar facturas desde el sistema?**
R: No en esta versión, pero se puede integrar con una API de facturación (ej. Facturama, Facturación Electrónica).

---

**Documento creado:** 20 de Junio, 2026  
**Versión:** 1.0  
**Autor:** ByP Solutions  
**Estado:** Pendiente de implementación