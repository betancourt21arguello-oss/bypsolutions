# 📋 Guía de Configuración — Dashboard de Actividades ByP

Esta guía explica paso a paso cómo configurar el sistema para que guarde registros correctamente en el Google Sheet.

---

## 📁 Archivos involucrados

| Archivo | Función |
|---------|---------|
| `track/index.html` | Formulario web que usan los agentes |
| `track/codigo.gs.js` | Código para Google Apps Script (backend) |
| `track/INSTRUCCIONES_CONFIGURACION.md` | Esta guía |

---

## 🔧 PASO 1: Crear el Google Apps Script

1. Abre el Google Sheet: https://docs.google.com/spreadsheets/d/1hJY9gQPYGihwvOr5V-pU56gP2TjTJTfU1DOb1EK1emI/edit

2. En el menú superior, ve a **Extensiones > Apps Script**

3. Se abrirá el editor de Apps Script. Borra todo el código que aparezca por defecto.

4. Abre el archivo `track/codigo.gs.js` y **copia TODO su contenido**.

5. Pégalo en el editor de Apps Script (en el archivo `Código.gs`).

6. Haz clic en el ícono de **Guardar** (💾) o presiona `Ctrl + S`.

---

## 🔧 PASO 2: Crear la hoja "Datos" (si no existe)

1. En el Google Sheet, asegúrate de tener una hoja llamada **Datos**.
   - Si no existe: haz clic en `+` abajo a la izquierda para agregar una nueva hoja.
   - Renómbrala como `Datos` (doble clic en el nombre de la pestaña).

2. En la primera fila de la hoja `Datos`, agrega estos encabezados (uno por celda):

| A | B | C | D | E | F | G |
|---|---|---|---|---|---|---|
| Timestamp | Fecha | Agente ID | Agente Nombre | Descripción | Bloques | Horas |

> **Importante:** Los encabezados deben estar exactamente en este orden. El script los crea automáticamente si la hoja está vacía, pero es mejor tenerlos listos.

---

## 🔧 PASO 3: Crear la hoja "Agentes"

1. Agrega otra hoja llamada **Agentes** (si no existe).

2. En la primera fila, agrega estos encabezados:

| A | B |
|---|---|
| Agente ID | Agente Nombre |

3. Agrega tus agentes debajo, por ejemplo:

| A | B |
|---|---|
| 001 | Juan Pérez |
| 002 | María López |
| 003 | Carlos García |

> **Importante:** La primera fila son los encabezados. El formulario los detecta automáticamente.

---

## 🔧 PASO 4: Desplegar como Web App

1. En el editor de Apps Script, haz clic en **Implementar > Nueva implementación**.

2. En la ventana que se abre:
   - **Tipo de implementación:** Selecciona **Aplicación web**
   - **Descripción:** Escribe algo como "ByP Dashboard v1"
   - **Ejecutar como:** Selecciona **Yo (tu correo)**
   - **Quién tiene acceso:** Selecciona **Cualquiera** ← ¡MUY IMPORTANTE!

3. Haz clic en **Implementar**.

4. Es posible que te pida autorización:
   - Haz clic en **Autorizar acceso**
   - Selecciona tu cuenta de Google
   - Si aparece "Google no ha verificado esta aplicación", haz clic en **Configuración avanzada > Ir a (nombre del proyecto) (no seguro)**
   - Luego haz clic en **Permitir**

5. Después de autorizar, se mostrará una **URL de la aplicación web**. Se verá algo así:

```
https://script.google.com/macros/s/AKfycbz.../exec
```

6. **Copia esa URL completa** (la que termina en `/exec`).

---

## ⚠️ PASO EXTREMADAMENTE IMPORTANTE: Re-desplegar después de cambios

**Si modificaste el código del Apps Script, DEBES crear una nueva implementación para que los cambios surtan efecto.**

Google Apps Script NO actualiza la URL automáticamente después de editar el código.

### Cómo re-desplegar correctamente:

1. En el editor de Apps Script, haz clic en **Implementar > Nueva implementación**
   - **NO uses "Administrar implementaciones > Editar"** — eso a veces no funciona bien
   - Mejor crea una implementación completamente nueva

2. Configura:
   - **Tipo:** Aplicación web
   - **Descripción:** "ByP Dashboard v2" (o la versión que corresponda)
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquiera

3. Haz clic en **Implementar** y autoriza si es necesario.

4. **Copia la nueva URL** que termina en `/exec`

5. **Reemplaza la URL en `index.html`** (línea 292) con esta nueva URL.

6. **Recarga la página** del formulario (Ctrl + F5 para limpiar caché).

> **Sin este paso, el formulario seguirá llamando a la versión vieja del código que no tiene las correcciones.**

### ¿Cómo saber si está desplegado correctamente?

- Abre la URL del Apps Script en el navegador → debería mostrar `"ok":true` y `"sheetFound":true`
- Usa el botón **"🧪 Probar conexión con Google Sheet"** en el formulario
- Revisa la consola del navegador (F12) para ver los logs detallados

## 🔧 PASO 5: Configurar la URL en el HTML

1. Abre el archivo `track/index.html` en un editor de texto.

2. Busca la línea 292 (aproximadamente):

```javascript
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzSeKuM0uDTP-f2oVkZF_olcyyPpQ0zwM0VXT4YsrBfwpVTAguBQrMc9MFyAZLzqMho/exec';
```

3. **Reemplaza la URL** con la que copiaste en el Paso 4.

4. Guarda el archivo.

---

## 🔧 PASO 6: Verificar que funciona

### Prueba 1: Verificar que el Apps Script está online

Abre esta URL en tu navegador (reemplaza con tu URL real):

```
https://script.google.com/macros/s/TU_URL_AQUI/exec
```

Deberías ver una respuesta JSON como:

```json
{"ok":true,"message":"ByP Sheet writer online","sheet":"Datos","sheetFound":true,"lastRow":1}
```

- Si `sheetFound: true` → ✅ La conexión con el Sheet funciona.
- Si `sheetFound: false` → ❌ Revisa que la hoja se llame exactamente `Datos`.

### Prueba 2: Probar escritura desde el Apps Script

1. En el editor de Apps Script, busca la función `testWrite` (línea 56).

2. Haz clic en el botón **Ejecutar** (▶) junto a `testWrite`.

3. Ve a la pestaña **Registros** (📋) para ver el resultado.

4. Ve al Google Sheet → hoja `Datos` y verifica que se agregó una fila de prueba.

### Prueba 3: Probar desde el formulario web

1. Abre `track/index.html` en tu navegador (doble clic o arrastra al navegador).

2. Llena el formulario con datos de prueba:
   - Selecciona un agente
   - Elige una fecha
   - Escribe una descripción
   - Agrega un bloque de tiempo
   - Haz clic en **Registrar Actividad**

3. Verifica que aparezca el mensaje: `✓ Guardado en el Sheet`

4. Ve al Google Sheet → hoja `Datos` y confirma que la fila se agregó.

---

## ⚠️ Problemas comunes y soluciones

### ❌ "No se pudo conectar con el Sheet"

**Causa:** La URL del Apps Script no está configurada o es incorrecta.

**Solución:**
- Verifica que `APPS_SCRIPT_URL` en `index.html` tenga la URL correcta (termina en `/exec`, no `/dev`).
- Asegúrate de haber desplegado como **Aplicación web** (no como solo "Implementar").

---

### ❌ "Sheet no encontrado: Datos"

**Causa:** La hoja no se llama exactamente `Datos`.

**Solución:**
- Ve al Google Sheet.
- Haz doble clic en la pestaña de la hoja.
- Asegúrate de que se llame `Datos` (con mayúscula D, sin espacios extra).

---

### ❌ "unauthorized"

**Causa:** El token no coincide entre el HTML y el Apps Script.

**Solución:**
- Verifica que `APPS_SCRIPT_TOKEN` en `index.html` sea igual a `SECRET_TOKEN` en `codigo.gs.js`.
- Ambos deben ser: `betancourt-y-paez_token_2026`

---

### ❌ Error de CORS / "Failed to fetch"

**Causa:** El navegador bloquea la petición por políticas de seguridad.

**Solución:**
- Asegúrate de que en el despliegue del Apps Script, **"Quién tiene acceso"** esté en **Cualquiera**.
- El archivo `codigo.gs.js` ya incluye la función `doOptions` y headers CORS. Si el problema persiste, vuelve a desplegar (Nueva implementación > Usar configuración existente).

---

### ❌ "Permission denied" o "This app isn't verified"

**Causa:** No se completó la autorización de Google.

**Solución:**
- Ve al editor de Apps Script.
- Ejecuta cualquier función (por ejemplo `testWrite`).
- Completa el flujo de autorización como se describe en el Paso 4.

---

### ❌ La hoja "Agentes" está vacía o no carga

**Causa:** No hay agentes cargados o los encabezados son incorrectos.

**Solución:**
- Asegúrate de que la hoja `Agentes` tenga:
  - Fila 1: `Agente ID` | `Agente Nombre`
  - Filas siguientes: los datos de cada agente
- No dejes filas vacías entre los encabezados y los datos.

---

## 🔄 Cómo actualizar el código

Si necesitas modificar el Apps Script en el futuro:

1. Edita `track/codigo.gs.js` en tu computadora.
2. En el editor de Apps Script, reemplaza el código.
3. Guarda (`Ctrl + S`).
4. Ve a **Implementar > Administrar implementaciones**.
5. Selecciona tu implementación y haz clic en **Editar** (✏️).
6. Cambia la **Versión** a **Nueva versión**.
7. Haz clic en **Implementar**.

> **Nota:** No necesitas cambiar la URL en `index.html` a menos que crees una nueva implementación desde cero.

---

## 📊 Estructura del Google Sheet

### Hoja: `Datos`

| Columna | Campo | Descripción |
|---------|-------|-------------|
| A | Timestamp | Fecha y hora automática del registro |
| B | Fecha | Fecha de la actividad (formato DD/MM/AAAA) |
| C | Agente ID | ID del agente (ej: 001) |
| D | Agente Nombre | Nombre completo del agente |
| E | Descripción | Descripción de la actividad realizada |
| F | Bloques | Bloques de tiempo (ej: "Bloque 1: 9:00 AM - 5:00 PM") |
| G | Horas | Total de horas trabajadas (número decimal) |

### Hoja: `Agentes`

| Columna | Campo | Descripción |
|---------|-------|-------------|
| A | Agente ID | Identificador único del agente |
| B | Agente Nombre | Nombre completo del agente |

---

## 🆘 Contacto de soporte

Si después de seguir todos los pasos aún hay problemas:

1. Verifica la consola del navegador (F12 > pestaña "Consola") para ver errores específicos.
2. Revisa los registros del Apps Script (pestaña "Registros" en el editor).
3. Asegúrate de que el Google Sheet sea accesible para la cuenta que ejecuta el Apps Script.

---

## ✅ Checklist de verificación rápida

- [ ] Hoja `Datos` existe con encabezados correctos
- [ ] Hoja `Agentes` existe con encabezados y datos de agentes
- [ ] Apps Script creado con el código de `codigo.gs.js`
- [ ] Apps Script desplegado como **Aplicación web**
- [ ] Acceso configurado como **Cualquiera**
- [ ] URL `/exec` copiada en `APPS_SCRIPT_URL` de `index.html`
- [ ] Token coincide entre ambos archivos
- [ ] Prueba de `testWrite` exitosa en Apps Script
- [ ] Prueba de formulario web exitosa