# Plan: Mejora de Copy Persuasivo — entrena-la-ia-hoy

## Objetivo
Aumentar la tasa de cualificación de postulantes reduciendo el desajuste de expectativas entre el anuncio y la landing, sin perder la transparencia operativa que ya existe.

## Diagnóstico actual
- El aviso de Facebook atrae tráfico con promise de "dinero fácil / ingreso extra".
- La landing revela un rol operativo estricto (data entry visual, headmount, 100h/mes, rechazo por calidad IA).
- Resultado: rebote alto, bajo fit-rate, presupuesto desperdiciado.
- El copy actual tiene buena estructura (negative admission, transparencia), pero le falta:
  1. Autoridad / respaldo corporativo visible.
  2. Un puente emocional más fuerte entre el esfuerzo y la recompensa.
  3. Cierre más persuasivo en el hero y CTA.

## Cambios planeados (por componente)

### 1. `index.html` — Meta tags
- `title`: enfatizar el rol operativo y la transparencia desde el primer impacto.
- `description`: alinear con la realidad del puesto para reducir expectativa errónea desde SEO/SERP.

### 2. `src/components/Hero.tsx`
- Headline: de "Gana entrenando Inteligencia Artificial" a algo que vincule esfuerzo → ingreso constante.
- Subhead: introducir el filtro de seriedad early (100h/mes, headmount, dispositivo compatible).
- CTA primario: acentuar "preselección técnica" (no "aplicar ahora" genérico).
- Añadir línea de autoridad/respaldo: mencionar alianza operativa con Empowerlink BPO.

### 3. `src/components/WhyWePay.tsx`
- Cierre anti-venta: mantener lógica, pero añadir dato concreto de escala (cantidad de clientes de IA o volumen de datos si está disponible, si no, omitir).
- Reforzar que no hay inversión, ni depósitos, ni cursos.

### 4. `src/components/Reality.tsx`
- Reencuadrar la "admisión perjudicial" como filtro de pertenencia a un equipo élite, no como obstáculo.
- Añadir beneficio concreto de pasar el filtro: pago puntual, supervisión técnica, comunidad de operadores.
- Cierre: invitar a la preselección como paso de selección, no como trámite.

### 5. `src/components/LeadForm.tsx`
- Título de sección: de "Completa tu solicitud — 60 segundos" a "Preselección técnica — 60 segundos".
- Micro-compromiso: reformular para que el rechazo de "ocasional" sea la excepción, no la norma.
- CTA final: de "Enviar solicitud y agendar entrevista" a "Enviar preselección".
- Texto post-envío: enfatizar que el contacto es por WhatsApp y mantener expectativa de seguimiento ágil.

### 6. `src/App.tsx`
- Ticker: mantener.
- Live count: mantener.
- Footer: añadir línea de alianza BPO si se confirma.

## Criterios de aceptación
1. El copy deja claro en los primeros 3 párrafos que es un rol operativo estricto, no dinero fácil.
2. Hay una mención visible de respaldo/autoridad (Empowerlink BPO) sin sobrecargar.
3. El CTA principal siempre apunta a la preselección técnica, no a una postulación genérica.
4. Los formularios y confirmaciones usan lenguaje de preselección, no de postulación informal.
5. El meta title y description reflejan la realidad del puesto.

## Riesgos / Consideraciones
- No cambiar la estructura visual ni los componentes nuevos (solo texto/copy).
- Mantener el tono transparente y técnico actual; no volver a lenguaje de "dinero fácil".
- La mención de Empowerlink BPO debe confirmarse como alianza operativa real antes de merge.
- El cambio de copy debe ser consistente entre landing y futuros creativos de Facebook.

## Orden de implementación sugerido
1. Meta tags (`index.html`)
2. Hero (`Hero.tsx`)
3. WhyWePay (`WhyWePay.tsx`)
4. Reality (`Reality.tsx`)
5. LeadForm (`LeadForm.tsx`)
6. Footer/App (`App.tsx`)

## Validación
- Revisar consistencia de tono y mensaje entre secciones.
- Validar que no queden frases que sugieran ingreso fácil o pasatiempo.
- Verificar que la mención de Empowerlink BPO sea exacta según acuerdo comercial.
