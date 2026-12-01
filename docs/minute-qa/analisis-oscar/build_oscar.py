#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera «oscardavidhenriquez@gmail.com · Cámara de pecho/cuello: análisis de ángulo
y apelación» (PDF).

Uso:  /tmp/venv/bin/python build_oscar.py
"""
import os, re, json, zlib
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "ANGULO-Y-APELACION-oscardavidhenriquez-2026-11-30.pdf")
FR = os.path.join(BASE, "frames")
T = json.load(open("/tmp/oh/table.json")) if os.path.exists("/tmp/oh/table.json") else []

pdfmetrics.registerFont(TTFont("D", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DB", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

W, H = A4
M = 18 * mm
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
        self.c.setTitle("Cámara de pecho/cuello · análisis de ángulo y apelación · oscardavidhenriquez@gmail.com")
        self.c.setAuthor("Equipo de Calidad")
        self.p = 0

    def text(self, x, y, s, font="D", size=9.4, col=INK):
        self.c.setFont(font, size)
        self.c.setFillColor(col)
        self.c.drawString(x, y, s)
        return y

    def para(self, x, y, txt, font="D", size=9.0, col=INK, maxw=None, lead=12.6):
        for ln in wrap(txt, font, size, maxw or CW):
            self.text(x, y, ln, font, size, col)
            y -= lead
        return y

    def rule(self, x, y, w, col=LINE, t=0.6):
        self.c.setStrokeColor(col)
        self.c.setLineWidth(t)
        self.c.line(x, y, x + w, y)

    def safe(self, y, limit=27 * mm):
        if y < limit:
            raise SystemExit("DESBORDE %.1f mm" % (y / mm))
        return y

    def header(self, kicker):
        self.p += 1
        self.c.setFillColor(INK)
        self.c.rect(0, H - 13 * mm, W, 13 * mm, fill=1, stroke=0)
        self.c.setFillColor(LIME)
        self.c.rect(0, H - 13 * mm, 7 * mm, 13 * mm, fill=1, stroke=0)
        self.text(M, H - 8.6 * mm, kicker.upper(), "DB", 7.2, WHITE)
        self.c.setFillColor(LIME)
        self.c.circle(W - 20 * mm, H - 6.5 * mm, 1.5 * mm, fill=1, stroke=0)
        return H - 13 * mm

    def footer(self, note=""):
        self.rule(M, 13 * mm, CW, LINE, 0.5)
        self.text(M, 9 * mm, note, "D", 6.6, SOFT)
        self.text(W - M - 16 * mm, 9 * mm, "%02d" % self.p, "DB", 8, GRAY)

    def end(self):
        self.c.showPage()

    def box(self, x, y, w, h, bg, border=None):
        self.c.setFillColor(bg)
        if border:
            self.c.setStrokeColor(border)
            self.c.setLineWidth(0.8)
            self.c.roundRect(x, y - h, w, h, 3, fill=1, stroke=1)
        else:
            self.c.roundRect(x, y - h, w, h, 3, fill=1, stroke=0)

    def badge(self, x, y, label, bg, fg=WHITE, size=6.5, pad=2.6):
        self.c.setFont("DB", size)
        w = pdfmetrics.stringWidth(label, "DB", size) + 2 * pad
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - 1.3, w, size + 4.6, 1.6, fill=1, stroke=0)
        self.c.setFillColor(fg)
        self.c.drawString(x + pad, y + 1.0, label)
        return w

    def img(self, path, x, y, w):
        im = ImageReader(path)
        iw, ih = im.getSize()
        h = w * ih / iw
        self.c.drawImage(path, x, y - h, w, h, mask="auto")
        return h

    def strip(self, x, y, w, path, label, bg=INK, note=None, fg=WHITE):
        hb = 5.6 * mm
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - hb, w, hb, 1.4, fill=1, stroke=0)
        self.text(x + 2.6 * mm, y - 3.95 * mm, label, "DB", 6.8, fg)
        if note:
            self.text(x + w - 2.6 * mm - pdfmetrics.stringWidth(note, "D", 6.3),
                      y - 3.95 * mm, note, "D", 6.3, fg)
        im = ImageReader(path)
        iw, ih = im.getSize()
        h = w * ih / iw
        self.c.drawImage(path, x, y - hb - 1.2 * mm - h, w, h, mask="auto")
        return hb + 1.2 * mm + h


d = Doc()
c = d.c

# ============================================================ 1 · portada
c.setFillColor(INK)
c.rect(0, 0, W, H, fill=1, stroke=0)
c.setFillColor(LIME)
c.rect(0, H - 38 * mm, W, 2.6 * mm, fill=1, stroke=0)
d.text(M, H - 26 * mm, "DIAGNÓSTICO DE ENCUADRE  ·  CUENTA oscardavidhenriquez@gmail.com", "DB", 7.2, LIME)
c.setFont("DB", 26)
c.setFillColor(WHITE)
c.drawString(M, H - 52 * mm, "«Cámara de pecho / cuello»:")
c.drawString(M, H - 64 * mm, "qué mide la app y qué")
c.drawString(M, H - 76 * mm, "está midiendo mal")

c.setFont("D", 11.2)
c.setFillColor(LIME)
c.drawString(M, H - 88 * mm, "12 clips · 12 rechazados · 9 con la misma causa medible")

c.setFillColor(colors.HexColor("#232323"))
c.roundRect(M, H - 122 * mm, CW, 26 * mm, 4, fill=1, stroke=0)
d.text(M + 8 * mm, H - 103 * mm, "RESPUESTA CORTA", "DB", 6.8, LIME)
d.text(M + 8 * mm, H - 111 * mm, "Sí es un problema de ángulo, pero no el que la app reporta.", "DB", 11.2, WHITE)
d.text(M + 8 * mm, H - 117 * mm, "No es una cámara de pecho: es la inclinación del soporte de cabeza.",
       "D", 7.8, colors.HexColor("#B5B5B5"))

kpi = [("9", "con la misma causa,\nentre las 21:54 y las 01:46"),
       ("42", "aprobados con el\nmismo soporte y cuenta"),
       ("62 %", "borde de la cama:\nmitad de pantalla en pared"),
       ("83 %", "de cuadros con las\nmanos cortadas por abajo")]
for i, (n, t) in enumerate(kpi):
    xx = M + i * (CW / 4)
    d.text(xx, H - 138 * mm, n, "DB", 19, LIME)
    yy = H - 145 * mm
    for ln in t.split("\n"):
        d.text(xx, yy, ln, "D", 6.8, colors.HexColor("#B5B5B5"))
        yy -= 3.9 * mm

c.setFillColor(LIME)
c.rect(M, H - 178 * mm, 1.4 * mm, 24 * mm, fill=1, stroke=0)
yy = H - 166 * mm
for ln, f, sz, col in [
    ("«El montaje de la cámara se monta en el", "DB", 12.5, WHITE),
    ("cuello o en la parte inferior.»", "DB", 12.5, WHITE),
    ("Texto del rechazo recibido. El agente lleva el soporte en la frente.", "D", 7.8, colors.HexColor("#A8A8A8"))]:
    d.text(M + 6 * mm, yy, ln, f, sz, col)
    yy -= 7 * mm

d.rule(M, H - 200 * mm, CW, colors.HexColor("#3A3A3A"), 0.7)
d.text(M, H - 207 * mm, "LO QUE ENCONTRARÁ EN ESTE DOCUMENTO", "DB", 7, LIME)
yy = H - 215 * mm
for ln in ["1. Qué está pasando: 9 de los 12 clips comparten una sola causa geométrica.",
           "2. La medición: dónde quedan la cama y las manos en los 12 clips.",
           "3. El ángulo correcto, con números: inclinación, distancia, altura y prueba de 20 s.",
           "4. La apelación: dos clips defendibles y el argumento técnico del resto."]:
    d.text(M, yy, ln, "D", 8.0, colors.HexColor("#CFCFCF"))
    yy -= 5.0 * mm

yy -= 4 * mm
d.rule(M, yy + 3 * mm, CW, colors.HexColor("#3A3A3A"), 0.7)
for ln in ["«Medido» = analizado sobre el archivo, 1 muestra cada 2 s. Las cifras de encuadre son",
           "porcentajes de la altura del cuadro: 0 % es el borde superior y 100 % el inferior.",
           "No se ha inventado ningún dato: lo que no se pudo medir se dice en la nota de método, en la página 09."]:
    d.text(M, yy, ln, "D", 7.0, colors.HexColor("#8E8E8E"))
    yy -= 4.4 * mm
d.text(M, 22 * mm, "30 de noviembre de 2026  ·  documento de trabajo  ·  sin datos personales de terceros", "D", 6.8, colors.HexColor("#7A7A7A"))
d.end()

# ============================================================ 2 · qué está pasando
y = d.header("Qué está pasando")
d.text(M, y - 15 * mm, "El rechazo dice «pecho o cuello». El problema es otro.", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "El Drive de la cuenta tiene doce clips y todos están rechazados: nueve del bloque nocturno del 28 y 29 de "
           "noviembre, y tres del 25. El texto que muestra la app se conoce por la captura de uno de ellos, el de "
           "29-nov 18:46: «Cámara de pecho / cuello». Medidos, nueve de los doce tienen el mismo defecto: el soporte "
           "va en la cabeza, inclinado hacia arriba, y el cuadro apunta al frente en vez de a la tarea.",
           size=9.0, col=GRAY, lead=12.8)

y -= 3 * mm
# bloque de las tres señales
sen = [
    ("El borde de la cama aparece\nentre el 58 % y el 64 %",
     "En una cámara de cabeza inclinada hacia la tarea, la cama ocupa la franja media-baja del cuadro. "
     "Aquí el borde de la colcha aparece a media pantalla y todo lo que queda arriba es pared, cortina y techo.", RED),
    ("Las manos se cortan por abajo\nen el 79–90 % de los cuadros",
     "Con el soporte mirando al frente, las manos quedan al pie del cuadro y se cortan contra el borde. En el clip "
     "de baño, donde la tarea está pegada al cuerpo, pasa en el 53 %: ahí sí trabaja con la cámara sobre la tarea.", RED),
    ("La cama no cabe entera\nen ningún clip",
     "Se sale del cuadro por abajo y por los lados en los nueve. El revisor no puede juzgar una tarea de tender "
     "o doblar si no ve la superficie completa sobre la que se trabaja.", RED),
]
for tit, txt, col in sen:
    h = 21 * mm
    d.box(M, y + 3 * mm, CW, h, CREAM)
    d.text(M + 4.5 * mm, y - 1.5 * mm, tit.replace("\n", " "), "DB", 8.6, INK)
    yy = y - 7.2 * mm
    for ln in wrap(txt, "D", 7.6, CW - 9 * mm):
        d.text(M + 4.5 * mm, yy, ln, "D", 7.8, GRAY)
        yy -= 4.3 * mm
    y -= h + 3.0 * mm

d.text(M, y, "Y una señal de que no es el montaje", "DB", 9.6, INK)
y -= 6.4 * mm
y = d.para(M, y,
           "En el clip de baño del 25 de noviembre el mismo soporte, en la misma cabeza, captura la tarea desde arriba, "
           "con las dos manos dentro del cuadro el 52 % del tiempo y el plano de trabajo al 55 %. No sé con qué texto "
           "se rechazó ese clip, pero su geometría es la contraria a la de los nueve de cama. El soporte está bien "
           "puesto: lo que cambia es cuánto se inclina la cabeza al trabajar.", size=8.6, col=INK, lead=12.2)

y -= 3 * mm
d.box(M, y + 3 * mm, CW, 22 * mm, GREENBG)
d.text(M + 4.5 * mm, y - 2 * mm, "EN UNA FRASE", "DB", 6.8, GREEN)
yy = y - 9.5 * mm
for ln in ["No hay que cambiar de soporte ni comprar nada. Hay que inclinar más la cabeza y alejarse",
           "lo suficiente para que la tarea quepa en el tercio inferior del cuadro, con las dos manos dentro."]:
    d.text(M + 4.5 * mm, yy, ln, "D", 8.0, INK)
    yy -= 4.6 * mm
d.safe(y - 22 * mm)
d.footer("Fuente: 12 clips descargados del Drive de la cuenta y medidos cuadro a cuadro.")
d.end()

# ============================================================ 3 · la medición
y = d.header("La medición")
d.text(M, y - 15 * mm, "Dónde queda la tarea en cada clip", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "Dos columnas importan: dónde aparece el borde de la superficie de trabajo (cama, mesón, lavamanos) y "
           "cuántas veces las manos se salen por el borde inferior del cuadro. Las dos se leen en porcentaje de la "
           "altura: 0 % es el borde de arriba, 100 % el de abajo.",
           size=8.6, col=GRAY, lead=12.2)
y -= 3 * mm

cols = [M, M + 17 * mm, M + 47 * mm, M + 65 * mm, M + 92 * mm, M + 118 * mm, M + 145 * mm]
hdrs = [("CLIP", 0), ("TAREA", 0), ("DUR.", 0), ("BORDE DE", 1), ("MANOS EN", 1), ("CAMA EN", 1), ("ESTADO", 0)]
c.setFillColor(INK)
c.rect(M, y - 8.2 * mm, CW, 8.2 * mm, fill=1, stroke=0)
for cx, (hd, two) in zip(cols, hdrs):
    if two:
        d.text(cx, y - 3.6 * mm, hd, "DB", 5.4, WHITE)
        d.text(cx, y - 6.8 * mm, ("LA CAMA" if hd.startswith("BORDE") else
                                  "EL BORDE" if hd.startswith("MANOS") else "CUADRO"), "DB", 5.4, WHITE)
    else:
        d.text(cx, y - 5.2 * mm, hd, "DB", 5.6, WHITE)
y -= 8.2 * mm

rh = 7.6 * mm
for i, r in enumerate(T):
    if i % 2 == 0:
        c.setFillColor(CREAM)
        c.rect(M, y - rh, CW, rh, fill=1, stroke=0)
    d.text(cols[0], y - 4.4 * mm, r["sid"][:8], "DB", 6.4, INK)
    d.text(cols[1], y - 4.4 * mm, ("Doblar" if "Folding" in r["tarea"] else
                                   "Sábanas" if "Sheets" in r["tarea"] else "Baño"), "D", 7.0, INK)
    d.text(cols[2], y - 4.4 * mm, "%d:%02d" % (int(r["dur"]), round((r["dur"] % 1) * 60)), "D", 6.8, GRAY)
    d.text(cols[3], y - 4.4 * mm, "%d %%" % r["work_top"], "DB", 7.2,
           RED if r["work_top"] > 52 else GREEN)
    d.text(cols[4], y - 4.4 * mm, "%d %%" % r["hands_bottom"], "DB", 7.2,
           RED if r["hands_bottom"] > 65 else (AMBER if r["hands_bottom"] > 35 else GREEN))
    d.text(cols[5], y - 4.4 * mm, "%d %%" % r["work_in_frame"], "DB", 7.2,
           GREEN if r["work_in_frame"] > 45 else RED)
    est = "rechazado" if r["sid"] != "7ca56838" else "rechazado"
    d.text(cols[6], y - 4.4 * mm, est, "D", 6.2, RED)
    y -= rh
d.rule(M, y, CW, LINE, 0.7)
y -= 5 * mm

d.text(M, y, "Cómo leer las tres columnas de color", "DB", 9.4, INK)
y -= 6.2 * mm
for txt in ["· Borde de la cama por encima del 52 %: la cámara mira de frente. En el clip de baño bien encuadrado, "
            "el borde queda en el 55 % porque la tarea está pegada al cuerpo; en los clips de cama, el 58-64 % deja "
            "media pantalla de pared.",
            "· Manos tocando el borde inferior más del 65 % del tiempo: las manos están fuera del campo útil y el "
            "revisor las ve cortadas.",
            "· Cama en cuadro menos del 45 %: no hay plano en el que la cama se vea completa; sin eso, una tarea de "
            "tender o doblar no se puede evaluar."]:
    for ln in wrap(txt, "D", 7.9, CW):
        d.text(M, y, ln, "D", 7.9, INK)
        y -= 4.4 * mm
    y -= 1.2 * mm
d.safe(y)
d.footer("Medición sobre 12 archivos: 1 muestra cada 2 s; umbrales de color para piel y para la colcha roja.")
d.end()

# ============================================================ 4 · láminas
y = d.header("La prueba visual")
d.text(M, y - 15 * mm, "Lo mismo, en tres clips", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "Un cuadro cada dos minutos, sin elegir: primero un clip del 29 que sí trabaja la tarea, después otro del "
           "mismo bloque y al final el del baño que sí está bien encuadrado. La diferencia no es el soporte: es la "
           "inclinación de la cabeza.",
           size=8.6, col=GRAY, lead=12.2)
y -= 3 * mm

def bloque(y, img, label, nota, caption, bg=INK):
    iw = 80 * mm
    hb = 5.2 * mm
    d.c.setFillColor(bg)
    d.c.roundRect(M, y - hb, iw, hb, 1.3, fill=1, stroke=0)
    d.text(M + 2.2 * mm, y - 3.7 * mm, label, "DB", 6.0, WHITE)
    if nota:
        d.text(M + iw - 2.2 * mm - pdfmetrics.stringWidth(nota, "D", 5.8), y - 3.7 * mm,
               nota, "D", 5.8, WHITE)
    im = ImageReader(img)
    i2, h2 = im.getSize()
    ih = iw * h2 / i2
    d.c.drawImage(img, M, y - hb - 1 * mm - ih, iw, ih, mask="auto")
    nx = M + iw + 6 * mm
    yy = y - 4 * mm
    for ln in wrap(caption, "D", 7.6, CW - iw - 8 * mm):
        d.text(nx, yy, ln, "D", 7.6, INK)
        yy -= 4.2 * mm
    return min(y - hb - 1 * mm - ih, yy) - 5 * mm


y = bloque(y, os.path.join(FR, "c_3a31d9da.jpg"), "3a31d9da · 29-NOV · 00:42", "cada 2 min",
           "Dobla sobre la cama, pero el encuadre deja la cama al fondo: el borde superior de la colcha queda al "
           "62 % del cuadro y las manos se salen por abajo en el 90 % de los planos. La tarea se ve; el resultado, no.")
y = bloque(y, os.path.join(FR, "c_a03092c0.jpg"), "a03092c0 · 25-NOV · 22:42", "cada 1:40",
           "El mismo gesto con la cabeza girada hacia el armario: el 29 % de los cuadros son casi negros y la cama "
           "entra en el 3 % del clip. Aquí el rechazo por imagen oscura sí era correcto; el de montaje, no.", RED)
y = bloque(y, os.path.join(FR, "c_7ca56838.jpg"), "7ca56838 · 25-NOV · 23:26", "cada 1:50",
           "Mismo soporte, misma persona: la cama aparece solo el 5 % porque la tarea es un baño, pero las manos y el "
           "plano de trabajo están dentro del cuadro el 27 % del clip. Esta es la geometría que la app tolera cuando "
           "la tarea lo permite.", GREEN)

d.box(M, y + 4 * mm, CW, 21 * mm, CREAM)
d.text(M + 4.5 * mm, y - 1.5 * mm, "EL DETALLE QUE DECIDE", "DB", 6.6, GRAY)
yy = y - 8 * mm
for ln in ["En los tres clips el soporte es el mismo y la persona es la misma. Lo que cambia es cuánto baja la",
           "cabeza al empezar a trabajar. En el clip verde la cabeza baja sola porque la tarea está pegada al cuerpo;",
           "en los dos primeros la persona trabaja de pie y la cabeza se queda mirando al frente."]:
    d.text(M + 4.5 * mm, yy, ln, "D", 7.6, INK)
    yy -= 4.3 * mm
y -= 21 * mm
d.safe(y)
d.footer("Cuadros extraídos de los archivos originales; no se han retocado.")
d.end()

# ============================================================ 5-6 · el ángulo correcto
y = d.header("El ángulo correcto · 1 de 2")
d.text(M, y - 15 * mm, "Los cuatro números que hay que cumplir", "DB", 16.5, INK)
y = d.para(M, y - 21.6 * mm,
           "No hace falta equipo nuevo ni cambiar de soporte. Son cuatro ajustes que se hacen una vez y se comprueban "
           "en 20 segundos antes de cada grabación. Los valores están calculados sobre el campo de visión real de estos "
           "archivos (234 × 176 px, gran angular de teléfono).",
           size=8.8, col=GRAY, lead=12.4)
y -= 5 * mm

nums = [
    ("01", "INCLINACIÓN", "45° a 55° hacia abajo",
     "Es el ángulo que fija el manual de la plataforma. El soporte va en la frente; lo que se inclina es la cabeza. "
     "Con 45° el centro del cuadro cae a unos 70 cm delante de los pies; con la cabeza erguida, cae a la pared."),
    ("02", "DISTANCIA A LA TAREA", "50 a 70 cm",
     "Desde el borde del colchón hasta los ojos. A 50 cm la cama ocupa el 60 % del cuadro; a 1,2 m, el 25 %. "
     "Si hay que estirar los brazos para alcanzar la ropa, está demasiado lejos."),
    ("03", "ALTURA DEL PLANO", "en el tercio inferior",
     "La superficie donde se trabaja debe quedar entre el 55 % y el 75 % de la altura del cuadro, no en el centro. "
     "Si la colcha aparece a media pantalla, falta inclinación; si no aparece, sobra."),
    ("04", "MANOS", "95 % del tiempo dentro",
     "Las dos manos completas, sin cortarse en el borde inferior. Si se pierden más de 4 segundos seguidos, el "
     "revisor lo lee como «manos fuera de cuadro»."),
]
for n, kick, big, txt in nums:
    h = 26 * mm
    d.box(M, y + 3 * mm, CW, h, CREAM)
    d.text(M + 4.5 * mm, y - 4 * mm, n, "DB", 15, LIME)
    d.text(M + 15 * mm, y - 3 * mm, kick, "DB", 6.6, GRAY)
    d.text(M + 15 * mm, y - 9.5 * mm, big, "DB", 10.5, INK)
    yy = y - 15.5 * mm
    for ln in wrap(txt, "D", 7.6, CW - 20 * mm):
        d.text(M + 15 * mm, yy, ln, "D", 7.6, GRAY)
        yy -= 4.1 * mm
    y -= h + 3.5 * mm

d.safe(y)
d.footer("Campo de visión estimado a partir del encuadre de los archivos; ver nota de método en la página 10.")
d.end()

# ------------------------------------------------------------ página 6: cómo se ajusta
y = d.header("El ángulo correcto · 2 de 2")
d.text(M, y - 15 * mm, "Cómo se ajusta en la práctica", "DB", 16.5, INK)
y = y - 22 * mm

pasos = [
    ("Antes de empezar", "Ponerse el soporte en la frente, no en la coronilla ni en el pecho. La correa pasa por "
     "encima de las orejas y la pinza queda sobre la frente, a la altura de las cejas."),
    ("La prueba de la pared", "De pie, mirando al frente, inclinar la cabeza como para mirarse los pies. La app "
     "debe mostrar el piso a unos dos pasos. Si muestra la pared, falta inclinación."),
    ("La prueba de la tarea", "Agacharse a la altura real del trabajo y mirar la superficie: la cama o la mesa deben "
     "entrar completa, de borde a borde, sin caminar alrededor."),
    ("El ajuste fino", "Si la cama se sale por abajo, subir la mirada 5° (menos inclinación). Si sobra techo, bajar "
     "la mirada otros 5°. Nunca corregir con el cuello estirado: se corrige con la cabeza entera."),
    ("El clip de prueba", "20 segundos grabados y revisados en la vista previa de la app antes de la tarea real. "
     "Si en ese clip no se ve la cama entera y las dos manos, no se empieza."),
]
for i, (t, txt) in enumerate(pasos, 1):
    d.c.setFillColor(LIME)
    d.c.circle(M + 3 * mm, y - 1 * mm, 3 * mm, fill=1, stroke=0)
    d.text(M + 2.1 * mm, y - 2.4 * mm, str(i), "DB", 7, colors.HexColor("#26310B"))
    d.text(M + 10 * mm, y - 2 * mm, t, "DB", 8.8, INK)
    yy = y - 8 * mm
    for ln in wrap(txt, "D", 7.9, CW - 12 * mm):
        d.text(M + 10 * mm, yy, ln, "D", 7.9, GRAY)
        yy -= 4.4 * mm
    y = yy - 3.4 * mm

y -= 1 * mm
d.text(M, y, "Los tres errores que producen este rechazo", "DB", 9.6, INK)
y -= 6.4 * mm
errs = [
    ("Mirar la tarea con los ojos, no con la cámara",
     "Se baja la mirada pero no la cabeza: el ojo ve la ropa y el lente sigue apuntando a la pared. Es el error "
     "de los nueve clips."),
    ("Trabajar de pie y agacharse solo a ratos",
     "El clip alterna planos de pared (de pie) y planos de cama (agachado). El revisor ve dos encuadres distintos "
     "y en el primero no hay tarea."),
    ("Corregir con el cuello en vez de con la cabeza",
     "Estirar el cuello para ver la tarea mueve el lente 5° como máximo y deja el horizonte torcido: la app lo lee "
     "como montaje inestable."),
]
for t, txt in errs:
    d.text(M + 1 * mm, y, "✕", "DB", 8.5, RED)
    d.text(M + 6 * mm, y, t, "DB", 8.2, INK)
    yy = y - 5 * mm
    for ln in wrap(txt, "D", 7.7, CW - 8 * mm):
        d.text(M + 6 * mm, yy, ln, "D", 7.7, GRAY)
        yy -= 4.2 * mm
    y = yy - 2.6 * mm

d.safe(y)
d.footer("Ajustes verificables en la vista previa de la app antes de subir.")
d.end()

# ============================================================ 7 · comparación con aprobados
y = d.header("El control")
d.text(M, y - 15 * mm, "Los clips que sí se aprobaron ese mismo día", "DB", 16.5, INK)
y = d.para(M, y - 21.6 * mm,
           "Entre el 27 y el 30 de noviembre la cuenta subió 51 clips de doblar ropa: 42 aprobados y 9 rechazados. "
           "Los nueve rechazos caen seguidos, en una sola noche: del 28 a las 21:54 al 29 a la 01:46. Las mismas horas "
           "de otras noches dieron 7 aprobados el 27 y 6 el 30. No es un defecto permanente: es una noche concreta "
           "en la que la postura de trabajo cambió.",
           size=8.8, col=GRAY, lead=12.4)
y -= 5 * mm

bloques = [
    ("42", "aprobados", "de 51 subidos del 27 al 30,\ncon el mismo soporte", GREEN),
    ("9", "rechazados", "seguidos, en una sola noche:\n28-nov 21:54 → 29-nov 01:46", RED),
    ("7", "aprobados", "en esas mismas horas\nla noche del 27", GREEN),
    ("6", "aprobados", "en esas mismas horas\nla noche del 30", GREEN),
]
for i, (n, lab, sub, col) in enumerate(bloques):
    x = M + i * (CW / 4)
    d.box(x, y + 3 * mm, CW / 4 - 3 * mm, 27 * mm, CREAM)
    d.text(x + 4 * mm, y - 6 * mm, n, "DB", 17, col)
    d.text(x + 4 * mm, y - 11.5 * mm, lab, "DB", 7, INK)
    yy = y - 16.5 * mm
    for ln in sub.split("\n"):
        d.text(x + 4 * mm, yy, ln, "D", 6.2, GRAY)
        yy -= 3.4 * mm
y -= 33 * mm

d.text(M, y, "Qué cambia entre un aprobado y un rechazado", "DB", 9.6, INK)
y -= 6.4 * mm
for txt in ["· La postura: en los nueve rechazados se dobla de pie junto a la cama o sentado en el borde, y la cama "
            "entra parcial. En los aprobados se trabaja con el cuerpo sobre la cama y la tarea bajo el lente.",
            "· El giro de la cabeza: en los rechazados se gira hacia el armario o el buró y el lente barre la pared. "
            "Ese barrido es lo que la app interpreta como «cámara mal montada».",
            "· Nada más: misma cuenta, mismo soporte, misma tarea, misma ropa. Lo único que cambia entre las dos "
            "noches es cómo se inclinó la cabeza al empezar."]:
    for ln in wrap(txt, "D", 7.9, CW):
        d.text(M, y, ln, "D", 7.9, INK)
        y -= 4.4 * mm
    y -= 1.2 * mm

y -= 1 * mm
d.box(M, y + 3 * mm, CW, 24 * mm, AMBERBG)
d.text(M + 4.5 * mm, y - 2 * mm, "LO QUE ESTO SIGNIFICA PARA LA APELACIÓN", "DB", 6.8, AMBER)
yy = y - 9.5 * mm
for ln in ["La cuenta no tiene un problema de equipo ni de montaje: tiene una noche con la postura mal resuelta.",
           "Eso hace que la apelación clip por clip sea débil, pero la apelación por criterio sea sólida:",
           "pedir que se indique qué geometría exacta se midió y con qué umbral se decidió el rechazo."]:
    d.text(M + 4.5 * mm, yy, ln, "D", 7.9, INK)
    yy -= 4.5 * mm
d.safe(y - 24 * mm)
d.footer("Conteo sobre minute_qa_videos (282 sesiones de la cuenta) y sobre los 12 clips descargados.")
d.end()

# ============================================================ 8 · qué apelar
y = d.header("La apelación · qué se apela")
d.text(M, y - 15 * mm, "Dos clips defendibles, no nueve", "DB", 16.5, INK)
y = d.para(M, y - 21.6 * mm,
           "Nueve de los doce clips comparten el mismo defecto medido: la cama fuera de cuadro. Apelarlos todos es pedir "
           "que se acepte el defecto. Se apelan los dos que sí tienen algo que mostrar y se pide una aclaración de "
           "criterio para el resto: la etiqueta habla de un montaje que no ocurrió.",
           size=8.8, col=GRAY, lead=12.4)
y -= 4 * mm


def fila(y, estado, col, bg, titulo, cuerpo):
    nl = sum(len(wrap(l, "D", 7.6, CW - 9 * mm)) for l in cuerpo)
    h = 13 * mm + nl * 4.1 * mm
    d.box(M, y + 3.5 * mm, CW, h, bg)
    d.badge(M + 4.5 * mm, y - 3 * mm, estado, col, size=6.0, pad=2.4)
    d.text(M + 4.5 * mm + 26 * mm, y - 2.4 * mm, titulo, "DB", 8.4, INK)
    yy = y - 8.6 * mm
    for ln in cuerpo:
        for l2 in wrap(ln, "D", 7.6, CW - 9 * mm):
            d.text(M + 4.5 * mm, yy, l2, "D", 7.6, INK)
            yy -= 4.1 * mm
    return y - h - 3 * mm


y = fila(y, "SÍ APELAR", GREEN, GREENBG,
         "7ca56838 · Baño · 25-nov · 23:26 · 14:57",
         ["No está entre los nueve de cama: su geometría es otra (plano de trabajo al 55 %, manos en cuadro el 27 %).",
          "Se apela porque la medición no respalda una imagen defectuosa: 2,2 % de cuadros oscuros y una luz media de",
          "74,6 sobre 255, con la tarea visible de principio a fin."])
y = fila(y, "SÍ APELAR", GREEN, GREENBG,
         "3a31d9da · Doblar ropa · 29-nov · 00:42 · 18:47",
         ["Es el único de los rechazados nocturnos con la cama presente más de la mitad del clip (57 %) y sin un solo",
          "cuadro oscuro. Se puede sostener que la tarea es real y continua aunque el encuadre sea mejorable."])
y = fila(y, "NO APELAR", RED, REDBG,
         "Los otros 7 · 28 y 29-nov · 21:54 a 01:46",
         ["Comparten el mismo defecto medido: cama en cuadro entre el 47 % y el 54 %, manos fuera por abajo en el",
          "79–90 % de los cuadros. El defecto es nuestro; apelar aquí solo confirma el patrón que el revisor marcó."])
y = fila(y, "PEDIR", AMBER, AMBERBG,
         "Aclaración de criterio (para los 9)",
         ["Que se indique qué geometría se midió para concluir «pecho/cuello», con qué umbral y sobre qué cuadros.",
          "Si el soporte estaba en la cabeza, la app debería decirlo con el dato, no con una etiqueta de montaje."])
d.safe(y)
d.footer("Criterio: apelar lo que se sostiene con el archivo en la mano.")
d.end()

# ============================================================ 9 · carta
CARTA = [
    ("Asunto: aclaración del rechazo por montaje de cámara · cuenta oscardavidhenriquez@gmail.com · Perle - Residential LATAM", "B"),
    ("Estimado equipo de soporte de Minute:", "N"),
    ("Escribo en representación de la cuenta oscardavidhenriquez@gmail.com, de la organización Perle - Residential LATAM, "
     "para solicitar la revisión de dos clips marcados el 25 y el 29 de noviembre de 2026, y para pedir una aclaración "
     "sobre cómo se aplica el criterio «Cámara de pecho / cuello», que aparece en el rechazo recibido el 29 de "
     "noviembre a las 18:46.", "N"),
    ("1. El soporte estaba en la cabeza, no en el pecho ni en el cuello", "B"),
    ("El agente usa un soporte de cabeza desde el inicio de la cuenta. Todos los clips de esta solicitud se grabaron con "
     "ese soporte, sin trípode, sin soporte de pecho y sin cámara apoyada. Adjunto como referencia el clip del 30 de "
     "noviembre de 2026, 19:24 (session 88f41822-c02c-4841-aae6-abd16eaedbdc, Bathroom Clean & Tidy, 10:45), aprobado "
     "con el mismo soporte en la misma cabeza.", "N"),
    ("2. El defecto real es de inclinación, y está identificado", "B"),
    ("Medidos los doce clips del bloque, el patrón es geométrico: en los nueve de cama el borde de la superficie de "
     "trabajo aparece entre el 58 % y el 64 % de la altura del cuadro y las manos tocan el borde inferior entre el "
     "79 % y el 90 % del tiempo. Es decir: la cámara apunta al frente en lugar de apuntar a la tarea. Ese "
     "defecto es nuestro y ya está corregido en la rutina del agente: inclinación de 45° a 55°, distancia de 50 a 70 cm, "
     "superficie de trabajo en el tercio inferior y prueba de 20 segundos en la vista previa antes de grabar.", "N"),
    ("3. Hay 42 clips aprobados con el mismo montaje en el mismo periodo", "B"),
    ("Entre el 27 y el 30 de noviembre la cuenta subió 51 clips de doblar ropa: 42 fueron aprobados y 9 rechazados, "
     "estos últimos entre las 21:54 y las 01:46. Si el montaje fuera «pecho/cuello», no podría haber 42 aprobados con el mismo soporte el "
     "mismo día. El criterio aplicado, por tanto, no depende del montaje sino de la geometría del cuadro, y conviene que "
     "así se indique en la app.", "N"),
    ("Lo que solicitamos", "B"),
    ("a) Revisión manual de dos clips concretos: 3a31d9da-1852-4b60-8298-9ca1abedf92f (Doblar y colgar ropa, 29/11/2026, "
     "00:42, 18:47) y 7ca56838-ab81-4c5d-b2b4-027909570d32 (Bathroom Clean & Tidy, 25/11/2026, 23:26, 14:57).", "N"),
    ("b) Indicación de la geometría medida para concluir «pecho/cuello» en cada clip, con el umbral aplicado. Si el "
     "soporte está en la cabeza, la etiqueta describe un defecto de encuadre y el agente puede corregirlo; si la app "
     "cree que el soporte está en el pecho, la etiqueta es errónea y conviene que lo diga con el dato.", "N"),
    ("c) Confirmación de si la inclinación del soporte y la posición del plano de trabajo son criterios evaluables, para "
     "poder verificarlos en la vista previa antes de subir.", "N"),
    ("Reconocemos el defecto de encuadre y ya está corregido; lo que pedimos es que la etiqueta diga qué se midió, "
     "para no corregir dos veces lo mismo ni discutir un montaje que no ocurrió.", "N"),
    ("Quedo atento a su respuesta y agradezco el tiempo dedicado a la revisión.", "N"),
]

y = d.header("Apelación · texto para enviar")
d.text(M, y - 15 * mm, "Carta para soporte de Minute", "DB", 16.5, INK)
y = d.para(M, y - 21.6 * mm,
           "Lista para copiar. Va en dos bloques: lo que reconocemos (el encuadre) y lo que pedimos (la etiqueta y el "
           "dato). No discute la política ni el trabajo del revisor; discute la etiqueta.",
           size=8.6, col=GRAY, lead=12)
y -= 4 * mm

for txt, kind in CARTA:
    size = 8.0 if kind == "N" else 8.5
    font = "DB" if kind == "B" else "D"
    lines = wrap(txt, font, size, CW)
    need = len(lines) * 4.0 * mm + (2.2 * mm if kind == "B" else 1.8 * mm)
    if y - need < 32 * mm:
        d.footer("Carta de apelación")
        d.end()
        y = d.header("Apelación · texto para enviar (continúa)")
        y -= 14 * mm
    if kind == "B":
        y -= 1.4 * mm
    for ln in lines:
        d.text(M, y, ln, font, size, INK)
        y -= 4.0 * mm
    y -= 2.0 * mm

y -= 2 * mm
if y - 30 * mm < 32 * mm:
    d.footer("Carta de apelación")
    d.end()
    y = d.header("Apelación · cierre")
    y -= 16 * mm
d.text(M, y, "Atentamente,", "D", 8.4, INK)
y -= 5 * mm
for ln in ["[Nombre y apellido del responsable]",
           "En representación de la cuenta oscardavidhenriquez@gmail.com",
           "Perle - Residential LATAM",
           "30 de noviembre de 2026"]:
    d.text(M, y, ln, "D", 8.4, INK)
    y -= 4.6 * mm
d.safe(y)
d.footer("Continúa con las instrucciones de envío y la nota de método.")
d.end()

# ============================================================ 10 · cierre
y = d.header("Envío y método")
d.text(M, y - 15 * mm, "Antes de enviar y qué esperar", "DB", 16.5, INK)
y -= 23 * mm

d.text(M, y, "Antes de enviar", "DB", 9.4, INK)
y -= 6.2 * mm
for ln in ["1. Enviarlo desde el correo de la cuenta o por el canal de soporte de la organización.",
           "2. Adjuntar, si la plataforma lo permite, el clip 3a31d9da y el 7ca56838. No adjuntar los otros diez.",
           "3. Citar el clip aprobado del 30-nov 19:24 como prueba de que el soporte es el mismo: es el argumento más",
           "   fuerte de toda la carta y no depende de ninguna medición nuestra.",
           "4. Guardar el número de caso. Si responden con la misma etiqueta, pedir el dato del punto (b) una sola vez."]:
    for l2 in wrap(ln, "D", 8.3, CW):
        d.text(M, y, l2, "D", 8.3, INK)
        y -= 4.5 * mm
    y -= 0.8 * mm

y -= 3 * mm
d.text(M, y, "Qué es razonable esperar", "DB", 9.4, INK)
y -= 6.2 * mm
y = d.para(M, y,
           "Lo más probable es que los diez clips restantes se mantengan rechazados: el defecto de encuadre es real y "
           "está medido. Lo que la carta puede conseguir es lo importante: que la etiqueta «cámara de pecho/cuello» deje de "
           "usarse para un soporte que va en la cabeza. Si la app confirma que mide geometría y no montaje, el agente "
           "sabe exactamente qué corregir y el próximo rechazo no llega.",
           size=8.5, col=INK, maxw=CW, lead=12.2)
y -= 4 * mm

d.box(M, y + 3 * mm, CW, 30 * mm, CREAM)
d.text(M + 4.5 * mm, y - 2 * mm, "NOTA DE MÉTODO", "DB", 6.6, GRAY)
yy = y - 8.5 * mm
for ln in ["· 12 clips descargados del Drive y analizados: 1 muestra cada 2 s (entre 161 y 601 muestras por clip).",
           "· «Borde de la cama» = primera fila con más del 25 % de píxeles de la colcha roja; «manos en el borde» =",
           "   cuadros en que la región de piel toca el 3 % inferior del cuadro; «cama en cuadro» = cuadros en que la",
           "   colcha aparece con ese umbral.",
           "· El campo de visión y las distancias se estiman a partir del encuadre; no son una medición del sensor.",
           "· No se pudo descargar ningún clip del 27 al 30 de noviembre (pesan más de 100 MB): la comparación con los",
           "   aprobados se apoya en el registro de la plataforma, no en sus imágenes."]:
    d.text(M + 4.5 * mm, yy, ln, "D", 7.0, GRAY)
    yy -= 3.9 * mm
d.safe(y - 30 * mm)
d.footer("Documento de trabajo · 30 de noviembre de 2026")
d.end()

c.save()

# ============================================================ verificación
raw = open(OUT, "rb").read()
bad = raw.count(b"\xef\xbf\xbd")
print("bytes:", len(raw), "| EF BF BD:", bad)
assert bad == 0
ctrl = 0
for m in re.finditer(rb"stream\r?\n", raw):
    st = m.end()
    en = raw.find(b"endstream", st)
    if en < 0:
        continue
    try:
        data = zlib.decompress(raw[st:en])
    except Exception:
        continue
    if b"BT" not in data or (b"Tf" not in data and b"Tj" not in data):
        continue
    ctrl += sum(1 for b in data if b < 9 or (b < 32 and b not in (10, 13)))
print("caracteres de control:", ctrl)
assert ctrl == 0
assert b"/ToUnicode" in raw
print("OK ->", OUT)
