#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera el PDF «Disputas Minute · Oscar David Flores Henriquez» (resumen de
disputas preparadas + feedback forense con evidencia visual).

Uso:  /tmp/venv/bin/python build_disputas.py
"""
import os, json, re, zlib
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "DISPUTAS-Y-FEEDBACK-oscarfloreshenriquez-2026-12-28.pdf")
FR = os.path.join(BASE, "frames")
ROWS = json.load(open("/tmp/oh2/disputas.json"))

pdfmetrics.registerFont(TTFont("D", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DB", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("M", "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"))

W, H = A4
M = 16 * mm
CW = W - 2 * M
INK = colors.HexColor("#141414")
GRAY = colors.HexColor("#5F5F5F")
SOFT = colors.HexColor("#8A8A8A")
LINE = colors.HexColor("#D8D8D8")
LIME = colors.HexColor("#C9E265")
RED = colors.HexColor("#B4472F")
REDBG = colors.HexColor("#FBEDE8")
GREEN = colors.HexColor("#3A6B3A")
GREENBG = colors.HexColor("#EFF4E4")
AMBER = colors.HexColor("#8A6A12")
AMBERBG = colors.HexColor("#FBF6E2")
CREAM = colors.HexColor("#F6F5F2")
WHITE = colors.white


def wrap(txt, font, size, maxw):
    out, cur = [], ""
    for w in txt.split():
        t = (cur + " " + w).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                out.append(cur)
            cur = w
    if cur:
        out.append(cur)
    return out


class Doc:
    def __init__(self):
        self.c = canvas.Canvas(OUT, pagesize=A4)
        self.c.setTitle("Disputas Minute y feedback forense · Oscar David Flores Henriquez · 34 clips rechazados")
        self.c.setAuthor("Equipo de Calidad")
        self.p = 0

    def text(self, x, y, s, font="D", size=9.4, col=INK):
        self.c.setFont(font, size)
        self.c.setFillColor(col)
        self.c.drawString(x, y, s)
        return y

    def para(self, x, y, txt, font="D", size=9.0, col=INK, maxw=None, lead=12.4):
        for ln in wrap(txt, font, size, maxw or CW):
            self.text(x, y, ln, font, size, col)
            y -= lead
        return y

    def rule(self, x, y, w, col=LINE, t=0.6):
        self.c.setStrokeColor(col)
        self.c.setLineWidth(t)
        self.c.line(x, y, x + w, y)

    def header(self, kicker):
        self.p += 1
        self.c.setFillColor(INK)
        self.c.rect(0, H - 12 * mm, W, 12 * mm, fill=1, stroke=0)
        self.c.setFillColor(LIME)
        self.c.rect(0, H - 12 * mm, 6 * mm, 12 * mm, fill=1, stroke=0)
        self.text(M, H - 7.8 * mm, kicker.upper(), "DB", 7.0, WHITE)
        self.c.setFillColor(LIME)
        self.c.circle(W - 18 * mm, H - 6 * mm, 1.4 * mm, fill=1, stroke=0)
        return H - 12 * mm

    def footer(self, note=""):
        self.rule(M, 12 * mm, CW, LINE, 0.5)
        self.text(M, 8.2 * mm, note, "D", 6.4, SOFT)
        self.text(W - M - 14 * mm, 8.2 * mm, "%02d" % self.p, "DB", 8, GRAY)

    def end(self):
        self.c.showPage()

    def box(self, x, y, w, h, bg, border=None):
        self.c.setFillColor(bg)
        self.c.setLineWidth(0.8)
        if border:
            self.c.setStrokeColor(border)
            self.c.roundRect(x, y - h, w, h, 3, fill=1, stroke=1)
        else:
            self.c.roundRect(x, y - h, w, h, 3, fill=1, stroke=0)

    def badge(self, x, y, label, bg, fg=WHITE, size=6.3, pad=2.4):
        self.c.setFont("DB", size)
        w = pdfmetrics.stringWidth(label, "DB", size) + 2 * pad
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - 1.2, w, size + 4.4, 1.5, fill=1, stroke=0)
        self.c.setFillColor(fg)
        self.c.drawString(x + pad, y + 0.9, label)
        return w

    def img(self, path, x, y, w):
        im = ImageReader(path)
        iw, ih = im.getSize()
        h = w * ih / iw
        self.c.drawImage(path, x, y - h, w, h, mask="auto")
        return h

    def strip(self, x, y, w, path, label, bg=INK, note=None):
        hb = 5.4 * mm
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - hb, w, hb, 1.4, fill=1, stroke=0)
        self.text(x + 2.4 * mm, y - 3.8 * mm, label, "DB", 6.6, WHITE)
        if note:
            self.text(x + w - 2.4 * mm - pdfmetrics.stringWidth(note, "D", 6.1),
                      y - 3.8 * mm, note, "D", 6.1, WHITE)
        im = ImageReader(path)
        iw, ih = im.getSize()
        h = w * ih / iw
        self.c.drawImage(path, x, y - hb - 1.1 * mm - h, w, h, mask="auto")
        return hb + 1.1 * mm + h

    def h2(self, x, y, txt, size=12.5):
        self.text(x, y, txt, "DB", size, INK)
        return y - size - 2.2 * mm

    def bullets(self, x, y, items, size=9.0, lead=12.4, gap=1.6 * mm, maxw=None):
        for it in items:
            self.text(x, y, "•", "DB", size, RED)
            y = self.para(x + 4.5 * mm, y, it, size=size, maxw=(maxw or CW) - 4.5 * mm, lead=lead)
            y -= gap
        return y


d = Doc()
c = d.c

def T(x, y, s, f="D", z=9.2, col=INK):
    return d.text(x, y, s, f, z, col)

def P(y, txt, size=9.1, col=INK, lead=12.6, x=M, maxw=CW):
    return d.para(x, y, txt, size=size, col=col, maxw=maxw, lead=lead)

# ================================================================ 1 · PORTADA
c.setFillColor(INK)
c.rect(0, 0, W, H, fill=1, stroke=0)
c.setFillColor(LIME)
c.rect(0, H - 34 * mm, W, 2.4 * mm, fill=1, stroke=0)
T(M, H - 23 * mm, "MINUTE · PROYECTO PRETZEL  ·  REVISIÓN DE RECHAZOS", "DB", 7.2, LIME)
c.setFont("DB", 25)
c.setFillColor(WHITE)
c.drawString(M, H - 48 * mm, "34 vídeos rechazados:")
c.drawString(M, H - 59 * mm, "32 disputas defendibles,")
c.drawString(M, H - 70 * mm, "2 con defecto medible")
y = H - 80 * mm
y = P(y, "Oscar David Flores Henriquez · cuentas oscarfloreshenriquez9@gmail.com y "
         "oscarfloreshenriquez9+david@gmail.com · diciembre de 2026",
      size=10.5, col=colors.HexColor("#CFCFCF"), lead=14.5)
y -= 5 * mm
d.box(M, y, CW, 30 * mm, colors.HexColor("#222222"), LIME)
yy = y - 7 * mm
yy = d.para(M + 4 * mm, yy, "ESTADO DEL ENVÍO — LEER PRIMERO", font="DB", size=8.2, col=LIME, maxw=CW - 8 * mm, lead=11)
yy = P(yy, "Las 32 disputas están preparadas campo por campo (CSV en el repo y textos en la página 09). "
           "No se pudieron enviar desde este entorno: la salida a docs.google.com está bloqueada (TLS) "
           "y Gmail quedó desconectado. En la página 09 está el envío en un paso desde tu PC "
           "(script incluido) o el llenado manual con la tabla de la página 10. "
           "No se marcó nada como enviado sin confirmación.", size=8.8,
      col=colors.HexColor("#EDEDED"), lead=12.2, x=M + 4 * mm, maxw=CW - 8 * mm)
y -= 38 * mm
# KPIs
kpis = [("34", "rechazados analizados\n(23 + 11)"),
        ("32", "disputas preparadas\n(21 Folding + 11 Bathroom)"),
        ("0", "motivos en el sistema\nflag_reasons vacío en los 34"),
        ("112", "aprobados de control\nmisma cuenta y tarea")]
kw = (CW - 4.5 * mm) / 4
for i, (n, lab) in enumerate(kpis):
    x = M + i * (kw + 1.5 * mm)
    c.setFillColor(colors.HexColor("#222222"))
    c.roundRect(x, y - 24 * mm, kw, 24 * mm, 2.5, fill=1, stroke=0)
    T(x + 3 * mm, y - 9 * mm, n, "DB", 17, LIME)
    ly = y - 14 * mm
    for ln in lab.split("\n"):
        T(x + 3 * mm, ly, ln, "D", 6.9, colors.HexColor("#CFCFCF"))
        ly -= 3.4 * mm
y -= 33 * mm
y = P(y, "«No se ha inventado ningún dato. Lo que la API no dice se marca como desconocido; "
         "los motivos que se proponen son hipótesis etiquetadas, a la espera de que Minute "
         "confirme el motivo exacto de cada rechazo.»", size=9.3,
      col=colors.HexColor("#EDEDED"), lead=13, x=M, maxw=CW)
y -= 8 * mm
T(M, y, "Informe + CSV + script de envío en docs/minute-qa/analisis-oscarflores/disputas-2026-12-28/",
  "D", 7.4, colors.HexColor("#9A9A9A"))
d.p = 1
d.footer("Disputas Minute · Oscar David Flores Henriquez · 28-dic-2026 (fecha local de los clips: 07 a 27-dic)")
d.end()

# ================================================================ 2 · MÉTODO Y CONTROLES
y = d.header("Qué se revisó y contra qué se comparó")
y -= 9 * mm
y = d.h2(M, y, "El sistema no explica ningún rechazo: hay que medir el vídeo")
y = P(y, "Los 34 clips llegaron con el manifiesto de la carpeta de Drive "
         "(«videos rechazados», 34 vídeos + 34 hojas de contacto). En Supabase, los 34 coinciden "
         "uno a uno por upload_id con filas rechazadas de las dos cuentas. En las 34 filas, "
         "flag_title, flag_key, flag_reasons y quality_* están vacíos y rejection_reason dice "
         "solo «videos marcados: 1». Es decir: no existe motivo consultable. Todo lo que sigue "
         "sobre causas probables es hipótesis a partir del contenido medido, y cada disputa pide "
         "a Minute el motivo exacto.")
y -= 3 * mm
y = d.h2(M, y, "Controles aprobados (misma cuenta, misma tarea)", size=11.5)
ctrl = [
    "Cuenta oscarfloreshenriquez9@gmail.com: 115 sesiones en Supabase — 92 aprobadas y 23 rechazadas. En Folding & Hanging Laundry: 64 aprobados (6–22 dic) frente a 22 rechazados (7–10 dic, fecha local).",
    "Cuenta oscarfloreshenriquez9+david@gmail.com: 31 sesiones — 20 aprobadas y 11 rechazadas. En Bathroom Clean & Tidy: 11 aprobados (24–27 dic) frente a 11 rechazados, todos con fecha local 27-dic.",
    "Por día (hora local, ambas cuentas, tareas de este informe): 6-dic 8 aprobados · 7-dic 9 rechazados · 8-dic 6 aprobados · 9-dic 10 aprobados + 2 rechazados · 10-dic 12 rechazados · 24-dic 10/25-dic 5/26-dic 4 aprobados · 27-dic 1 aprobado + 11 rechazados. El rechazo llega por lotes de día, no repartido.",
    "Duración y tamaño no explican: en Folding hay aprobados desde 7,37 min (9-dic) y rechazados de 20 min; en Bathroom, aprobados y rechazados son todos de 30 min. Bitrate y tamaño se solapan entre aprobados y rechazados.",
]
y = d.bullets(M, y, ctrl, size=8.8, lead=11.8)
y -= 2 * mm
y = d.h2(M, y, "Fechas y duraciones que van al formulario", size=11.5)
y = P(y, "El formulario pide la fecha y la duración «tal como aparecen en la app». La fecha del "
         "manifiesto es UTC; la app trabaja en hora local (America/Caracas, UTC−4), que es la "
         "video_date de Supabase. Ejemplo: el clip 5d0ba80d tiene recorded_at 08-dic 01:18 UTC, "
         "pero en la app es el 07-dic a las 21:18. Por eso el CSV usa fecha local. Varios clips "
         "comparten fecha y duración exactas (once Bathroom de «30 min 0 s» el 27-dic; cinco "
         "Folding de «20 min 0 s» el 10-dic), así que cada texto de disputa incluye además el "
         "upload_id y la hora local para que el revisor localice la sesión sin ambigüedad.")
y -= 3 * mm
y = d.h2(M, y, "Cómo se midió cada clip", size=11.5)
y = P(y, "De cada hoja de contacto (rejilla 6×4, fotogramas cada ~75 s) se calculó: brillo medio "
         "(0–255), % de píxeles oscuros (<20), % quemado (>240) y un proxy de «manos en cuadro» "
         "(% de píxeles con color de piel por fotograma; un fotograma cuenta si supera el 2 %). "
         "El proxy subestima de noche — la piel oscura puede no detectarse — por lo que se "
         "contrastó con lectura visual directa de las hojas. Solo se revisaron a ojo, fotograma "
         "a fotograma, las hojas representativas de cada grupo (día, noche, 8 min, perro y baño); "
         "el resto se clasificó por métrica + patrón del grupo. Limitación en la página 10.")
d.footer("Método: manifiesto + Supabase (34/34) + medición sobre hojas de contacto (muestreo ~75 s)")
d.end()

# ================================================================ 3 · TABLA 34
y = d.header("Los 34 clips, medidos uno a uno")
y -= 9 * mm
y = d.h2(M, y, "Tabla forense por clip (fecha local) y decisión de disputa")
y -= 1 * mm
cols = [(0, "#"), (8 * mm, "Fecha"), (24 * mm, "Hora"), (35 * mm, "Tarea"), (57 * mm, "Duración"),
        (73 * mm, "Brillo"), (84 * mm, "% oscuro"), (97 * mm, "Manos*"), (110 * mm, "ID corto"),
        (128 * mm, "Decisión")]
rh = 4.55 * mm
c.setFillColor(INK)
c.roundRect(M, y - 5 * mm, CW, 5 * mm, 1.2, fill=1, stroke=0)
for cx, lab in cols:
    T(M + cx + 1.2 * mm, y - 3.5 * mm, lab, "DB", 6.4, WHITE)
y -= 5 * mm
for r in ROWS:
    y -= rh
    if r["n_global"] % 2 == 0:
        c.setFillColor(CREAM)
        c.rect(M, y, CW, rh, fill=1, stroke=0)
    tarea = "Bathroom" if r["task_name"].startswith("Bathroom") else ("Dog" if r["task_name"] == "Dog Walking" else "Folding")
    man = f"{r['tiles_con_manos_proxy']}/{r['tiles_reales']}" if r["tiles_reales"] != "" else "—"
    disp = r["estado"].startswith("PREPARADA")
    vals = [str(r["n_global"]), r["fecha_iso_local"][5:], r["hora_local"], tarea, r["duracion_app"],
            f"{r['brillo_medio']:.0f}", f"{r['pct_oscuro20']:.0f} %", man, r["upload_id_corto"],
            "DISPUTAR" if disp else "NO disputar"]
    for (cx, _), v in zip(cols, vals):
        col = RED if (v == "NO disputar") else (GREEN if v == "DISPUTAR" else INK)
        f = "DB" if v in ("DISPUTAR", "NO disputar") else "D"
        T(M + cx + 1.2 * mm, y + 1.35 * mm, v, f, 6.6, col)
y -= 3.5 * mm
y = P(y, "* Manos = fotogramas de la hoja de contacto con >2 % de píxeles de color de piel "
         "(proxy; de noche subestima: en 421c5c1e y 11558ac3 la lectura visual muestra manos en "
         "casi todos los fotogramas aunque el proxy marque 14/15 y 12/15). Brillo medio sobre "
         "0–255; % oscuro = píxeles <20. Criterio: se disputa cuando la tarea (manos sobre la "
         "ropa o limpiando) se distingue en la muestra; no se disputan los dos casos con defecto "
         "medible extremo (n.º 10 y n.º 22, página 06).", size=7.8, col=GRAY, lead=10.6)
d.footer("Tabla: 34/34 clips del manifiesto cruzados con Supabase y medidos sobre su hoja de contacto")
d.end()

# ================================================================ 4 · EVIDENCIA FOLDING
y = d.header("Evidencia visual · Folding & Hanging Laundry")
y -= 9 * mm
y = d.h2(M, y, "De día y de noche se ve la tarea; falla el encuadre entre prendas")
used = d.strip(M, y, CW, os.path.join(FR, "ev_folding_dia_620069d4.jpg"),
               "620069d4 · 07-dic 13:04 · 19 min 41 s (DIA)",
               note="hoja de contacto anotada")
y -= used + 4.5 * mm
y = P(y, "Verde (fila 1, col. 3): manos doblando sobre la cama, tarea inequívoca. Rojo (fila 3, "
         "col. 2): la cámara se gira hacia el escritorio y el monitor mientras lleva la siguiente "
         "prenda — en ese tramo no se ve la superficie de trabajo. En los seis diurnos, el proxy "
         "de manos marca 16/16 fotogramas en todos: la tarea domina; el defecto es puntual "
         "(giros y cortina quemada en la mitad superior), no continuo. Por eso se disputan "
         "pidiendo el motivo exacto, sin afirmar que el encuadre sea perfecto.", size=8.6, lead=11.6)
y -= 3 * mm
used = d.strip(M, y, CW, os.path.join(FR, "ev_folding_noche_11558ac3.jpg"),
               "11558ac3 · 10-dic 22:25 · 19 min 7 s (NOCHE, el más flojo del grupo)",
               note="hoja de contacto anotada")
y -= used + 4.5 * mm
y = P(y, "Verde (fila 2, col. 4): prenda sujetada con ambas manos, pegada a la cámara — tapa casi "
         "todo el cuadro. Rojo (fila 3, col. 2): barrido borroso hacia estantes y cortina sin "
         "manos visibles. Es el clip nocturno con peor métrica (brillo 56, 36,6 % oscuro) y aun "
         "así las manos doblando/cuelgando aparecen en la mayoría de fotogramas (lectura visual: "
         "12–14 de 15). Se disputa como los demás de noche: tarea visible, motivo desconocido, "
         "se pide revisión del vídeo completo. La corrección de fondo está en la página 07.", size=8.6, lead=11.6)
d.footer("Hojas de contacto = muestreo cada ~75 s; entre fotogramas el comportamiento puede variar")
d.end()

# ================================================================ 5 · EVIDENCIA BATHROOM
y = d.header("Evidencia visual · Bathroom Clean & Tidy")
y -= 9 * mm
y = d.h2(M, y, "Limpieza continua y bien iluminada en los 11 — y no son duplicados")
used = d.strip(M, y, CW, os.path.join(FR, "ev_bathroom_74f3598a.jpg"),
               "74f3598a · 27-dic 14:07 · 30 min 0 s (primero del lote)",
               note="hoja de contacto anotada")
y -= used + 4.5 * mm
y = P(y, "Verde (fila 4, col. 4): manos con paño limpiando el inodoro, vista cenital del soporte "
         "de cabeza. En las 24 muestras se ve la misma acción sobre azulejos, lavamanos, inodoro "
         "y ducha. Los 11 clips miden brillo 62–81, 8–14 % oscuro y 0/24 fotogramas oscuros; "
         "manos (proxy) en 20–24 de 24 fotogramas. Es el grupo más defendible de los 34.", size=8.6, lead=11.6)
y -= 3 * mm
used = d.strip(M, y, CW, os.path.join(FR, "ev_bathroom_6d314517.jpg"),
               "6d314517 · 27-dic 20:20 · 30 min 0 s", note="hoja de contacto anotada")
y -= used + 4.5 * mm
y = P(y, "Amarillo (fila 3, col. 3): fotograma de transición junto a la mampara de ducha, con "
         "desenfoque de movimiento y reflejo en el cristal. Son instantes, no el contenido: el "
         "resto de la hoja es limpieza con ambas manos. Sobre la sospecha de duplicado: las 11 "
         "sesiones son secuenciales y no se solapan (14:07 → 14:41 → 15:24 → 15:56 → 19:09 → "
         "19:45 → 20:20 → 20:54 → 21:35 → 22:08 → 22:42, cada una de 30 min), con upload_id y "
         "tamaño distintos (106,6–114,6 MB). La similitud media entre hojas de contacto es "
         "MAD 39–49 sobre 255 (un duplicado daría ≈0). Mismo baño y misma tarea, sesiones distintas.", size=8.6, lead=11.6)
d.footer("Bathroom: 11/11 con tarea visible en la muestra; sesiones secuenciales, no duplicadas")
d.end()

# ================================================================ 6 · NO DISPUTADAS
y = d.header("Lo que no se disputa (y por qué)")
y -= 9 * mm
y = d.h2(M, y, "Dos clips con defecto medible extremo: no disputar")
used = d.strip(M, y, CW, os.path.join(FR, "ev_dog_a2361d01.jpg"),
               "a2361d01 · Dog Walking · 09-dic 18:28 · 18 min 35 s",
               note="hoja de contacto anotada")
y -= used + 4.5 * mm
y = P(y, "Amarillo (fila 1, col. 1): el perro blanco se intuye abajo a la izquierda, diminuto. "
         "Rojo (fila 3, col. 3): negro casi total. Medido: brillo medio 5,3/255, 93,4 % de píxeles "
         "oscuros, 10 de 12 fotogramas oscuros y 0 fotogramas con manos/perro detectables. "
         "Afirmar que el paseo se ve sería falso. Si Oscar confirma que entre muestras el perro "
         "sí se ve, la página 09 trae el texto listo para añadirla como disputa 33 pidiendo "
         "revisión — pero tal como está el archivo, el defecto es real y se corrige grabando "
         "con luz (página 08).", size=8.6, lead=11.6)
y -= 3 * mm
used = d.strip(M, y, CW, os.path.join(FR, "ev_folding8_ccb9d6f7.jpg"),
               "ccb9d6f7 · Folding · 10-dic 22:47 · 8 min 12 s (el corto)",
               note="hoja de contacto anotada")
y -= used + 4.5 * mm
y = P(y, "Las manos cuelgan ropa en el armario (verde, fila 1 col. 4) pero el interior está a "
         "oscuras (rojo, fila 1 col. 3): brillo medio 27,3 frente a 56–82 en el resto de Folding; "
         "62,9 % de píxeles oscuros; solo 7 fotogramas de muestra. La duración por sí sola no lo "
         "condena — hay Folding aprobados de 7,37 min en esta cuenta — lo descalifica la luz. "
         "Texto opcional de revisión en la página 09; no va en el lote de 32.", size=8.6, lead=11.6)
d.footer("Decisión reversible: si el vídeo completo (no la muestra) contradice la hoja, se añade la disputa")
d.end()

# ================================================================ 7 · FEEDBACK FOLDING
y = d.header("Feedback para Oscar · Folding & Hanging Laundry")
y -= 9 * mm
y = d.h2(M, y, "Qué hizo mal en Folding (con la hoja en la mano) y cómo corregirlo")
items = [
    "Apuntó a la ventana de día: la cortina amarilla quema la mitad superior (hasta 4,3 % de píxeles >240 en 0b1da5e6) y deja la cama en la mitad inferior. Corrección: trabaja de espaldas a la ventana o con la ventana lateral; la superficie (cama/mesa) debe quedar en el tercio inferior del cuadro, no a medio cuadro.",
    "Giró la cabeza hacia el escritorio, los estantes y la cortina entre prenda y prenda (620069d4 fila 3; 11558ac3 fila 3). Esos barridos no muestran tarea y ocupan tramos enteros. Corrección: gira con todo el cuerpo, ya mirando la siguiente prenda o el armario; nunca «barras» la habitación buscando ropa con la cámara grabando.",
    "Pegó la prenda a la cámara al levantarla (11558ac3 fila 2: la camiseta tapa el cuadro; 421c5c1e tiene varios fotogramas así). Dice «estoy doblando» pero no se ve el doblado. Corrección: 50–70 cm entre el soporte de cabeza y la prenda; extiende la prenda sobre la superficie antes de doblar, no la sostengas frente al lente.",
    "De noche grabó con la luz del techo a su espalda y la habitación oscura (brillo 56–70 y hasta 48,5 % oscuro en 11558ac3). Corrección: luz frontal a la superficie de trabajo (lámpara frente a ti, nunca detrás ni solo del techo); si la hoja de contacto sale «verde oscura» en la vista previa, no grabes.",
    "Cabeza demasiado alta al doblar: en varias muestras las manos entran cortadas por el borde inferior. Corrección: inclina el soporte de cabeza 45°–55° hacia abajo (frente, no coronilla), barbilla al pecho al doblar; haz la prueba de 20 s en la vista previa antes de grabar: se deben ver la superficie completa y ambas manos sin recortes.",
]
y = d.bullets(M, y, items, size=8.9, lead=12.0)
y -= 2 * mm
y = d.h2(M, y, "Rutina corregida de Folding (30 segundos antes de grabar)", size=11.5)
items2 = [
    "1) Soporte de cabeza ajustado a la frente, correa por encima de las orejas, sin holgura.",
    "2) De pie frente a la cama: inclina la cabeza como si miraras tus pies a dos pasos. Si la vista previa muestra pared/cortina, falta inclinación.",
    "3) Agáchate a la altura de trabajo y mira la superficie: debe caber entera, borde a borde, en el tercio inferior. Manos libres dentro del cuadro en el 95 % del tiempo.",
    "4) Luz encendida de frente y ventana a un lado o detrás de ti. Prueba de 20 s grabando en la app: dobla una prenda real y revísala antes de empezar la sesión.",
    "5) Al acabar cada prenda: gira el cuerpo entero hacia la siguiente; prohibido barrer el cuarto con la cabeza.",
]
y = d.bullets(M, y, items2, size=8.9, lead=12.0)
d.footer("Folding: el defecto no es la tarea (visible), es ventana/barridos/prenda pegada/luz")
d.end()

# ================================================================ 8 · FEEDBACK BAÑO + PERRO
y = d.header("Feedback para Oscar · Bathroom, Dog Walking y el clip de 8 min")
y -= 9 * mm
y = d.h2(M, y, "Bathroom: tres ajustes para que no caiga en lote")
items = [
    "No pegues el lente al azulejo: en 6d314517 hay fotogramas a centímetros del cristal (fila 3, col. 3) con desenfoque y reflejo especular. Mantén 50–70 cm y cambia medio paso de lado cuando el azulejo brille: el reflejo de la luz puede parecer un rostro al revisor automático.",
    "Ordena la limpieza en bloques cortos por zona (lavamanos → inodoro → ducha) sin barridos largos entre zonas: reduce los fotogramas de transición borrosos y deja claro el progreso de la tarea en cualquier muestra.",
    "Repite la misma higiene que al aprobar el 24–26 dic (10 + 5 + 4 aprobados): el lote del 27 se ve igual de luminoso; si Minute aplicó un criterio nuevo ese día, estos ajustes y la petición de motivo exacto son la respuesta correcta, no grabar distinto por adivinar.",
]
y = d.bullets(M, y, items, size=8.9, lead=12.0)
y -= 2 * mm
y = d.h2(M, y, "Dog Walking: así no — el perro tiene que verse siempre", size=11.5)
items = [
    "El paseo de las 18:28 quedó sin luz utilizable (brillo 5,3; 93 % oscuro). Graba de día o en zona alumbrada; de noche, sin luz de calle suficiente, la sesión no es recuperable.",
    "Inclina el soporte 30°–40° hacia abajo delimitando al perro en el tercio inferior-centro, con la correa visible. En la muestra el perro es una mancha blanca diminuta en una esquina (a2361d01 fila 1).",
    "Si el perro se sale del cuadro más de unos segundos al oler el suelo, detente, reencuádralo y sigue: el revisor debe poder seguir al animal sin buscarlo.",
]
y = d.bullets(M, y, items, size=8.9, lead=12.0)
y -= 2 * mm
y = d.h2(M, y, "El Folding de 8 min 12 s: sesión interrumpida y a oscuras", size=11.5)
y = P(y, "ccb9d6f7 dura la mitad que sus vecinas y el armario está a oscuras. Dos reglas: (1) no "
         "entres al armario sin luz frontal — una linterna/lámpara baja dentro del armario vale más "
         "que subir el brillo después; (2) si la sesión se corta, no la subas como sesión completa "
         "sin revisar antes los 20 s de prueba: la duración aprobada mínima en la cuenta (7,37 min) "
         "llegó con tarea visible, esta llegó oscura. Con luz, este mismo contenido sería disput-able.")
d.footer("Bathroom se corrige con distancia y orden; Dog y 8-min se corrigen grabando con luz")
d.end()

# ================================================================ 9 · RESUMEN DISPUTAS + ENVÍO
y = d.header("Resumen de disputas preparadas y cómo enviarlas")
y -= 9 * mm
y = d.h2(M, y, "32 disputas listas; envío pendiente por bloqueo técnico")
y = P(y, "Desde este entorno no se pudo ejecutar el POST al formulario: `curl` a "
         "docs.google.com falla en el handshake TLS (SSL_ERROR_SYSCALL) porque la salida del "
         "sandbox solo permite github.com, npm y pypi; y el conector de Gmail devuelve "
         "auth_error («la conexión ya no es válida»). No se afirma ningún envío sin la "
         "confirmación «Your response has been recorded». Para enviar desde tu PC, en este "
         "orden:", size=8.8, lead=11.8)
y -= 2 * mm
steps = [
    "1) Ejecuta en tu PC:  python enviar_disputas.py --dry-run  (muestra los entry.* detectados y un ejemplo; no envía nada).",
    "2) Ejecuta:  python enviar_disputas.py --uno  → debe salir «confirmado=True». Si no confirma, para y avísanos con respuesta_error.html.",
    "3) Si confirma, ejecuta:  python enviar_disputas.py --si  → envía las 32 con pausa de 4 s y deja registro_envios.csv.",
    "Alternativa manual: abre el formulario y copia fila a fila desde disputas_oscarfloreshenriquez_2026-12-28.csv (columnas: email, Residential, nombre, email app, LATAM, tarea, fecha mm/dd/yyyy, duración, why_text, confirmación). La fecha del formulario es la FECHA LOCAL de la tabla siguiente, no la UTC del manifiesto.",
]
y = d.bullets(M, y, steps, size=8.8, lead=11.8)
y -= 2 * mm
# Tabla compacta 32: una linea por disputa, 2 bloques de 16
def mini_table(rows, y):
    c.setFillColor(INK)
    c.roundRect(M, y - 4.6 * mm, CW, 4.6 * mm, 1.1, fill=1, stroke=0)
    for cx, lab in [(0, "#"), (9 * mm, "ID"), (26 * mm, "Fecha local"), (52 * mm, "Hora"),
                    (66 * mm, "Duración"), (86 * mm, "Tarea"), (132 * mm, "Grupo")]:
        T(M + cx + 1.2 * mm, y - 3.3 * mm, lab, "DB", 6.3, WHITE)
    y -= 4.6 * mm
    for r in rows:
        y -= 4.3 * mm
        tarea = "Bathroom Clean & Tidy" if r["task_name"].startswith("Bathroom") else "Folding & Hanging Laundry"
        vals = [str(r["n_global"]), r["upload_id_corto"], r["fecha_iso_local"], r["hora_local"],
                r["duracion_app"], tarea, r["grupo"]]
        for (cx, _), v in zip([(0, ""), (9 * mm, ""), (26 * mm, ""), (52 * mm, ""), (66 * mm, ""), (86 * mm, ""), (132 * mm, "")], vals):
            T(M + cx + 1.2 * mm, y + 1.2 * mm, v, "D", 6.5, INK)
    return y

disp = [r for r in ROWS if r["estado"].startswith("PREPARADA")]
y = mini_table(disp[:16], y)
y -= 4 * mm
y = mini_table(disp[16:], y)
y -= 3 * mm
y = P(y, "Excluidas del lote: n.º 10 a2361d01 (Dog Walking, oscuro) y n.º 22 ccb9d6f7 (Folding "
         "8 min 12 s, a oscuras) — ver página 06. Textos opcionales para ambas en la página 10 "
         "por si, tras revisar el vídeo completo, se decide disputarlas pidiendo solo revisión.", size=8.4, col=GRAY, lead=11.4)
d.footer("CSV: disputas_oscarfloreshenriquez_2026-12-28.csv · Script: enviar_disputas.py (en esta carpeta)")
d.end()

# ================================================================ 10 · TEXTOS + MÉTODO
y = d.header("Textos de las disputas y limitaciones")
y -= 9 * mm
y = d.h2(M, y, "Texto común por grupo (personalizado por clip en el CSV)")
y = P(y, "BATHROOM: «Sesión upload_id … grabada el … a las … (hora local), duración 30 min 0 s. "
         "Grabé la limpieza real de un baño residencial con el soporte de cabeza: se ven las manos "
         "limpiando azulejos, lavamanos, inodoro y ducha con paño y producto de limpieza de forma "
         "continua. No aparece ninguna persona ajena ni contenido fuera de la tarea. Es una sesión "
         "distinta: se grabó en secuencia, sin solaparse con la anterior, con su propio upload_id. "
         "Si el rechazo se debió a los reflejos o a la similitud con otras sesiones del mismo baño, "
         "solicito la revisión del vídeo completo y el motivo exacto.»", size=8.5, lead=11.4)
y -= 2 * mm
y = P(y, "FOLDING (día y noche): «Sesión upload_id … grabada el … a las … (hora local), duración …. "
         "Grabación de doblado y colgado de ropa en una habitación residencial: se ven las manos "
         "doblando prendas y colgándolas en el armario. La cámara se desplaza solo para tomar la "
         "siguiente prenda, sin personas ajenas ni datos privados. Como el motivo no aparece "
         "detallado («videos marcados: 1»), solicito la revisión del vídeo completo y el motivo "
         "exacto.» (La versión nocturna añade que la luz es menor pero la tarea se distingue.)", size=8.5, lead=11.4)
y -= 2 * mm
y = P(y, "Opcionales (no incluidas en las 32): Dog — «Paseo grabado de noche; el perro se distingue "
         "solo en algunos momentos y gran parte del recorrido queda oscura. Se solicita revisión; "
         "si el rechazo fue por visibilidad, se acepta la corrección.» · 8 min — «Grabación corta "
         "y con luz baja de colgado de ropa en armario. Se solicita confirmar si duración y luz "
         "son el motivo.» Ambas piden revisión honesta, no afirman que el rechazo sea incorrecto.", size=8.5, lead=11.4)
y -= 3 * mm
y = d.h2(M, y, "Limitaciones — qué no se pudo medir", size=11.5)
lims = [
    "Motivo real: desconocido. flag_reasons/flag_title/flag_key son null en los 34 (Supabase) y la API solo devuelve «videos marcados: 1». Las causas propuestas (reflejos, similitud, barridos, luz) son hipótesis desde la muestra, no el motivo de Minute.",
    "Muestra, no vídeo completo: las hojas de contacto son ~1 fotograma cada 75 s (16 en 20 min, 24 en 30 min, 7 en 8 min). Entre muestras puede haber tramos peores o mejores no vistos; por eso cada disputa pide revisión del vídeo completo.",
    "Controles aprobados sin imagen: de los aprobados solo se consultaron conteos, fechas y duraciones en Supabase (no se descargaron sus vídeos). La comparación «aprobado/rechazado» es de metadatos; la comparación visual es solo entre rechazados.",
    "Proxy de manos imperfecta de noche (color de piel con luz cálida/baja): se usó como apoyo y se corrigió con lectura visual en los grupos representativos; en la tabla se marca como proxy.",
    "Fecha/duración del formulario: fecha local (UTC−4) derivada de recorded_at y validada contra video_date de Supabase (34/34); duración redondeada a segundos desde duration_minutes (p. ej. 19,68 min → «19 min 41 s»). Si la app truncara en vez de redondear, difiere en 1 s: por eso el upload_id va en el texto.",
]
y = d.bullets(M, y, lims, size=8.5, lead=11.4)
y -= 2 * mm
y = P(y, "Siguiente paso recomendado: enviar las 32 (página 09), esperar la respuesta de Minute "
         "(el formulario promete respuesta en ≤5 días hábiles) y, con el motivo exacto ya confirmado, "
         "ajustar la rutina de la página 07–08 solo en lo que el motivo señale.", size=8.8, lead=11.8)
d.footer("Sin datos inventados: todo número proviene del manifiesto, Supabase o de la medición de las hojas")
d.end()

c.save()

# ---- validación de acentos / caracteres de reemplazo
data = open(OUT, "rb").read()
print("bytes:", len(data), "| EF BF BD:", data.count(b"\xef\xbf\xbd"))
n_ctrl = 0
for m in re.finditer(rb"BT(.*?)ET", data, re.S):
    try:
        s = zlib.decompress(m.group(1))
    except Exception:
        continue
    n_ctrl += len(re.findall(rb"[\x00-\x08\x0b\x0c\x0e-\x1f]", s))
print("caracteres de control en streams de texto:", n_ctrl)
print("OK ->", OUT)
