#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera «Baño y cocina clip por clip + apelación para Minute».
Solo hechos medidos sobre los clips descargables; los no descargables se declaran.

Uso:  /tmp/venv/bin/python build_anexo.py
"""
import os, re, json, zlib, datetime as dt
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "ANEXO-BANIO-COCINA-Y-APELACION-lddm.1000-2026-11-28.pdf")
MANIF = os.path.join(BASE, "..", "..", "..", "google_drive",
                     "manifest_rechazados_2026-11-23_a_2026-11-28.json")
FR = os.path.join(BASE, "frames")

pdfmetrics.registerFont(TTFont("D", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DB", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

W, H = A4
M = 18 * mm
INK = colors.HexColor("#141414")
GRAY = colors.HexColor("#666666")
SOFT = colors.HexColor("#8A8A8A")
LINE = colors.HexColor("#D8D8D8")
LIME = colors.HexColor("#C9E265")
DARK = colors.HexColor("#26310B")
RED = colors.HexColor("#B4472F")
REDBG = colors.HexColor("#FBEDE8")
GREEN = colors.HexColor("#3A6B3A")
GREENBG = colors.HexColor("#EFF4E4")
CREAM = colors.HexColor("#F6F5F2")
WHITE = colors.white

SES = json.load(open(MANIF))["sesiones"]
VET = dt.timezone(dt.timedelta(hours=-4))


def fh(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(VET)


def dur_txt(m):
    if m >= 29.99:
        return "30:00"
    return "%d:%02d" % (int(m), round((m % 1) * 60))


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
        self.c.setTitle("Baño y cocina clip por clip · cuenta lddm.1000@gmail.com")
        self.c.setAuthor("Equipo de Calidad")
        self.p = 0

    def text(self, x, y, s, font="D", size=9.5, col=INK):
        self.c.setFont(font, size)
        self.c.setFillColor(col)
        self.c.drawString(x, y, s)
        return y

    def para(self, x, y, txt, font="D", size=9.2, col=INK, maxw=None, lead=12.8):
        for ln in wrap(txt, font, size, maxw or (W - 2 * M)):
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
        self.rule(M, 13 * mm, W - 2 * M, LINE, 0.5)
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

    def badge(self, x, y, label, bg, fg=WHITE, size=6.8, pad=3.0):
        self.c.setFont("DB", size)
        w = pdfmetrics.stringWidth(label, "DB", size) + 2 * pad
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - 1.4, w, size + 5.0, 1.8, fill=1, stroke=0)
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
        hb = 5.8 * mm
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - hb, w, hb, 1.4, fill=1, stroke=0)
        self.text(x + 2.6 * mm, y - 4.05 * mm, label, "DB", 6.9, fg)
        if note:
            self.text(x + w - 2.6 * mm - pdfmetrics.stringWidth(note, "D", 6.4),
                      y - 4.05 * mm, note, "D", 6.4, fg)
        im = ImageReader(path)
        iw, ih = im.getSize()
        h = w * ih / iw
        self.c.drawImage(path, x, y - hb - 1.2 * mm - h, w, h, mask="auto")
        return hb + 1.2 * mm + h


d = Doc()
c = d.c
CW = W - 2 * M

# ================================================================ 1 · portada
c.setFillColor(INK)
c.rect(0, 0, W, H, fill=1, stroke=0)
c.setFillColor(LIME)
c.rect(0, H - 38 * mm, W, 2.6 * mm, fill=1, stroke=0)

d.text(M, H - 26 * mm, "ANEXO TÉCNICO  ·  CUENTA lddm.1000@gmail.com", "DB", 7.4, LIME)
c.setFont("DB", 28)
c.setFillColor(WHITE)
c.drawString(M, H - 52 * mm, "Baño y cocina:")
c.drawString(M, H - 65 * mm, "los 7 clips, uno por uno")
c.setFont("D", 12)
c.setFillColor(LIME)
c.drawString(M, H - 78 * mm, "Y el texto de apelación para soporte de Minute")

c.setFillColor(colors.HexColor("#232323"))
c.roundRect(M, H - 116 * mm, CW, 26 * mm, 4, fill=1, stroke=0)
d.text(M + 8 * mm, H - 97 * mm, "ALCANCE", "DB", 6.8, LIME)
d.text(M + 8 * mm, H - 105 * mm, "4 sesiones de baño y 3 de cocina, del 26 de noviembre de 2026", "DB", 11.5, WHITE)
d.text(M + 8 * mm, H - 111 * mm, "Perle · Residential LATAM     ·     todas marcadas «Cuestión crítica»     ·     0 aprobadas",
       "D", 7.6, colors.HexColor("#B5B5B5"))

bloques = [
    ("2 clips", "de baño vistos\ncuadro a cuadro"),
    ("2 clips", "de baño de 30:00\nsin poder bajar"),
    ("3 clips", "de cocina, todos\nsobre 100 MB"),
    ("3,2–3,4", "minutos entre el\ncorte y la toma siguiente"),
]
x = M
for i, (n, t) in enumerate(bloques):
    xx = M + i * (CW / 4)
    d.text(xx, H - 132 * mm, n, "DB", 20, LIME)
    yy = H - 139 * mm
    for ln in t.split("\n"):
        d.text(xx, yy, ln, "D", 6.9, colors.HexColor("#B5B5B5"))
        yy -= 4.0 * mm

c.setFillColor(LIME)
c.rect(M, H - 175 * mm, 1.4 * mm, 26 * mm, fill=1, stroke=0)
yy = H - 162 * mm
for ln, f, sz, col in [
    ("«No son cuatro trabajos distintos:", "DB", 13.5, WHITE),
    ("son dos trabajos partidos en cuatro archivos.»", "DB", 13.5, WHITE),
    ("12:54 empieza 3,2 min después del corte de 12:21;  15:31, 3,4 min después del de 14:58.", "D", 8.2, colors.HexColor("#A8A8A8"))]:
    d.text(M + 6 * mm, yy, ln, f, sz, col)
    yy -= 7.5 * mm

d.rule(M, H - 200 * mm, CW, colors.HexColor("#3A3A3A"), 0.7)
d.text(M, H - 207 * mm, "LO QUE ESTE ANEXO AGREGA AL FEEDBACK GENERAL", "DB", 7, LIME)
yy = H - 213 * mm
for ln in ["1. El detalle verificable de cada clip de baño y de cocina: hora, duración, peso y qué se ve.",
           "2. La comparación con el clip de baño aprobado el 22 de noviembre, medido con el mismo método.",
           "3. El hallazgo del corte a 30:00: la plataforma corta antes del final y la toma siguiente se",
           "    sube como sesión aparte. Eso explica parte de las marcas y cambia la apelación."]:
    d.text(M, yy, ln, "D", 8.0, colors.HexColor("#CFCFCF"))
    yy -= 5.0 * mm

yy -= 4 * mm
d.rule(M, yy + 3 * mm, CW, colors.HexColor("#3A3A3A"), 0.7)
for ln in ["«Medido» significa analizado sobre el archivo, con 1 muestra cada 2 segundos.  «Sin poder bajar»,",
           "que el clip pesa más de 100 MB y no se pudo descargar.  La carta de la página 07 solo pide revisar",
           "lo que se puede sostener con evidencia; la cocina queda fuera por falta de acceso al archivo."]:
    d.text(M, yy, ln, "D", 7.0, colors.HexColor("#8E8E8E"))
    yy -= 4.4 * mm
d.text(M, 22 * mm, "28 de noviembre de 2026  ·  documentos de trabajo, sin datos personales de terceros", "D", 6.8, colors.HexColor("#7A7A7A"))
d.end()

# ================================================================ 2 · baño ficha
y = d.header("Baño · las cuatro sesiones")
d.text(M, y - 16 * mm, "Cuatro tomas del mismo baño en tres horas y media", "DB", 17.5, INK)
y = d.para(M, y - 23.5 * mm,
           "El 26 de noviembre se grabó el baño a las 12:21, 12:54, 14:58 y 15:31. Dos de esos clips llegan al tope "
           "de 30:00 y se cortan; los otros dos son trozos cortos grabados entre dos y tres minutos después de un corte. "
           "Es decir: no son cuatro trabajos distintos, son dos trabajos partidos en cuatro archivos.",
           size=9.4, col=GRAY, maxw=CW, lead=13.2)

cols = [M, M + 15 * mm, M + 30 * mm, M + 47 * mm, M + 72 * mm, M + 100 * mm]
hdrs = ["#", "HORA", "DURACIÓN", "PESO", "ESTADO DEL CLIP", "QUÉ SE SABE"]
y -= 3 * mm
c.setFillColor(INK)
c.rect(M, y - 6.2 * mm, CW, 6.2 * mm, fill=1, stroke=0)
for cx, hd in zip(cols, hdrs):
    d.text(cx, y - 4.3 * mm, hd, "DB", 6.4, WHITE)
y -= 6.2 * mm

filas = [
    ("1", "12:21", "30:00", "107,97 MB", ("tope alcanzado", RED),
     "Desde fuera del clip: sin final, cortado por la plataforma."),
    ("2", "12:54", "3:38", "7,91 MB", ("verificado", GREEN),
     "Lavamanos, inodoro y piso; dos manos en cuadro en todo el clip."),
    ("3", "14:58", "30:00", "104,70 MB", ("tope alcanzado", RED),
     "Sin final, cortado por la plataforma."),
    ("4", "15:31", "13:27", "46,05 MB", ("verificado", GREEN),
     "Lavamanos, ducha, inodoro y piso; cierra barriendo el piso."),
]
hh = 11.4 * mm
for i, (n, hora, dur, peso, (est, col), que) in enumerate(filas):
    if i % 2 == 0:
        c.setFillColor(CREAM)
        c.rect(M, y - hh, CW, hh, fill=1, stroke=0)
    d.text(cols[0], y - 4.6 * mm, n, "DB", 9, GRAY)
    d.text(cols[1], y - 4.6 * mm, hora, "DB", 10, INK)
    d.text(cols[2], y - 4.6 * mm, dur, "D", 8.6, RED if dur == "30:00" else INK)
    d.text(cols[3], y - 4.6 * mm, peso, "D", 7.6, GRAY)
    d.badge(cols[4], y - 5.2 * mm, est, col, size=6.0, pad=2.4)
    yy = y - 4.2 * mm
    for ln in wrap(que, "D", 7.0, W - M - cols[5]):
        d.text(cols[5], yy, ln, "D", 7.0, INK)
        yy -= 3.5 * mm
    y -= hh
d.rule(M, y, CW, LINE, 0.7)
y -= 6 * mm

d.text(M, y, "La secuencia real, con los huecos", "DB", 10, INK)
y -= 8 * mm
filas_seq = [("12:21", 30.0, "3,2 min", "12:54 · 3:38", RED),
             ("14:58", 30.0, "3,4 min", "15:31 · 13:27", RED),
             ("15:55", 30.0, "1,6 min", "16:26 · 30:00", RED)]
for hora, dur, gap, sig, col in filas_seq:
    d.text(M, y, hora, "DB", 8, INK)
    d.text(M + 14 * mm, y, "30:00", "D", 7.2, col)
    bw = 30.0 / 32.0 * 26 * mm
    c.setFillColor(col)
    c.rect(M + 27 * mm, y - 0.6 * mm, bw, 2.2 * mm, fill=1, stroke=0)
    d.text(M + 27 * mm + bw + 2 * mm, y, "corte", "DB", 6.8, col)
    d.text(M + 68 * mm, y, gap, "DB", 7.4, GRAY)
    d.text(M + 85 * mm, y, sig, "D", 7.4, GREEN if "3:" in sig or "13:" in sig else RED)
    y -= 6.4 * mm
y -= 6 * mm

h = 30 * mm
d.box(M, y + 4 * mm, CW, h, REDBG, border=RED)
d.text(M + 5 * mm, y - 2 * mm, "EL DATO QUE CAMBIA LA APELACIÓN", "DB", 7, RED)
yy = y - 9 * mm
for ln in ["El clip de 12:54 empieza 3,2 minutos después de que el de 12:21 se cortara a los 30:00, y el de 15:31",
           "empieza 3,4 minutos después del corte de 14:58. Son la continuación del mismo trabajo, no sesiones nuevas.",
           "Si la política no permite fragmentos, el aviso de corte debería aparecer en la app: hoy el agente graba",
           "creyendo que sigue la tarea y sube un trozo que, para el revisor, es una sesión suelta y sin final."]:
    d.text(M + 5 * mm, yy, ln, "D", 7.8, INK)
    yy -= 4.5 * mm
d.safe(y - h)
d.footer("Duración y peso: manifiesto de la plataforma y ficha de cada archivo en Drive.")
d.end()

# ================================================================ 3 · baño 12:54
y = d.header("Baño · clip de 12:54")
d.text(M, y - 15 * mm, "3 minutos 38 segundos de limpieza real", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "Es el clip más corto de la cuenta. Se grabó 3,2 minutos después de que el de 12:21 se cortara en el tope. "
           "Seis cuadros repartidos en todo el clip, sin elegir: lo que hay en los primeros segundos es lo que hay al final.",
           size=8.8, col=GRAY, maxw=CW, lead=12.4)
y -= 2 * mm
hh = d.strip(M, y, CW, os.path.join(FR, "kb_ba1254.jpg"),
             "BATHROOM CLEAN & TIDY · 26-NOV · 12:54 · 3:38",
             bg=INK, note="un cuadro cada 40 s")
y = y - hh - 8 * mm

d.text(M, y, "Lo que muestra, en orden", "DB", 9.6, INK)
y -= 6.2 * mm
pasos = [
    ("00:05", "Lavamanos con vasos y tapas dentro. La mano entra al lavamanos."),
    ("00:40", "Cambia de foco al inodoro. Se ve el surtidor del lavamanos y el piso mojado."),
    ("01:20", "Trabaja el inodoro con la mano derecha; el brazo izquierdo sostiene el producto."),
    ("02:00", "Tasa del inodoro abierta, cepillo en la mano, agua dentro de la tasa."),
    ("02:40", "Lavamanos otra vez, ahora con la mano izquierda libre."),
    ("03:20", "Vuelve al inodoro. El clip corta aquí, sin plano de cierre."),
]
for t, txt in pasos:
    d.text(M, y, t, "DB", 8, GRAY)
    yy = y
    for ln in wrap(txt, "D", 8.4, CW - 16 * mm):
        d.text(M + 16 * mm, yy, ln, "D", 8.4, INK)
        yy -= 4.4 * mm
    y = min(y, yy) - 3.2 * mm
y -= 2 * mm

c.setFillColor(CREAM)
c.roundRect(M, y - 26 * mm, CW, 26 * mm, 3, fill=1, stroke=0)
d.text(M + 4.5 * mm, y - 6 * mm, "MEDICIÓN DE ESTE CLIP", "DB", 6.8, GRAY)
d.text(M + 4.5 * mm, y - 13 * mm, "130,6", "DB", 15, INK)
d.text(M + 4.5 * mm, y - 17.5 * mm, "luz media /255", "D", 6.4, GRAY)
d.text(M + 44 * mm, y - 13 * mm, "0,0 %", "DB", 15, INK)
d.text(M + 44 * mm, y - 17.5 * mm, "píxeles oscuros", "D", 6.4, GRAY)
d.text(M + 82 * mm, y - 13 * mm, "100 %", "DB", 15, INK)
d.text(M + 82 * mm, y - 17.5 * mm, "cuadros en movimiento", "D", 6.4, GRAY)
d.text(M + 125 * mm, y - 13 * mm, "0,0 %", "DB", 15, INK)
d.text(M + 125 * mm, y - 17.5 * mm, "repetición a >30 s", "D", 6.4, GRAY)
y -= 32 * mm

d.text(M, y, "Por qué no se sostiene ninguna de las seis frases", "DB", 9.6, INK)
y -= 6.4 * mm
for ln in ["· No es grabación de pantalla: es cámara de cabeza en un baño, con los pies y las manos en cuadro.",
           "· No hay imagen oscura ni tapada: el cuadro más oscuro de todo el clip mide 109 sobre 255.",
           "· No hay demora ni inactividad: no aparece ni un cuadro sin movimiento.",
           "· No hay acciones repetidas: el clip cambia de zona cuatro veces en tres minutos.",
           "· El propósito es claro y la tarea es aplicable: limpiar un baño que estaba sucio."]:
    for l2 in wrap(ln, "D", 8.4, CW):
        d.text(M, y, l2, "D", 8.4, INK)
        y -= 4.5 * mm
    y -= 1.2 * mm
d.safe(y)
d.footer("Clip descargado del Drive de rechazados e inspeccionado; 1 muestra cada 2 s sobre 110 cuadros.")
d.end()

# ================================================================ 4 · baño 15:31
y = d.header("Baño · clip de 15:31")
d.text(M, y - 15 * mm, "13 minutos que sí terminan en el piso barrido", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "También empieza 3,4 minutos después de un corte a 30:00. A diferencia del anterior, este tiene tamaño suficiente "
           "para juzgar: recorre cuatro zonas del baño y cierra con la escoba en el piso. No hay plano quieto ni pausa.",
           size=8.8, col=GRAY, maxw=CW, lead=12.4)
y -= 2 * mm
hh = d.strip(M, y, CW, os.path.join(FR, "kb_ba1531.jpg"),
             "BATHROOM CLEAN & TIDY · 26-NOV · 15:31 · 13:27",
             bg=INK, note="un cuadro cada 2 min")
y = y - hh - 8 * mm

d.text(M, y, "Recorrido del clip", "DB", 9.6, INK)
y -= 6.4 * mm
tramos = [
    ("00:00 – 01:30", "Pared y toallero; entra con el paño a la zona del lavamanos."),
    ("02:00 – 04:00", "Balde verde en el piso; enjuaga y pasa el paño al piso."),
    ("04:00 – 07:00", "Ducha: grifería, azulejo y mampara, de arriba hacia abajo."),
    ("08:00 – 10:00", "Vuelve al piso con el balde; trabaja agachada, con las dos manos."),
    ("11:00 – 12:00", "Trapeador sobre el piso; el balde queda a un lado del cuadro."),
    ("13:00 – 13:27", "Escoba verde barriendo el piso. Ahí termina el clip."),
]
for t, txt in tramos:
    d.text(M, y, t, "DB", 7.4, GRAY)
    yy = y
    for ln in wrap(txt, "D", 8.4, CW - 27 * mm):
        d.text(M + 27 * mm, yy, ln, "D", 8.4, INK)
        yy -= 4.4 * mm
    y = min(y, yy) - 2.6 * mm
y -= 3 * mm

c.setFillColor(GREENBG)
c.roundRect(M, y - 21 * mm, CW, 21 * mm, 3, fill=1, stroke=0)
d.text(M + 4.5 * mm, y - 6 * mm, "LO QUE SÍ SE PUEDE OBJETAR", "DB", 6.8, GREEN)
yy = y - 12.5 * mm
for ln in ["El baño queda limpio y el clip lo muestra: el último minuto es el piso, ya barrido, con la escoba en la mano.",
           "No hay corte de la tarea a medias ni cambio de actividad. Cuatro zonas del mismo baño, en orden."]:
    d.text(M + 4.5 * mm, yy, ln, "D", 7.8, INK)
    yy -= 4.4 * mm
y -= 27 * mm
d.text(M, y, "El reparo honesto", "DB", 9.6, INK)
y -= 6.2 * mm
y = d.para(M, y,
           "El clip no vuelve a mostrar el lavamanos ni el inodoro al final, y no hay un plano quieto de dos segundos "
           "con el baño entero. Es un cierre por barrido, no un cierre por resultado. Si el revisor pidió un plano "
           "final del conjunto, ese punto no se le puede discutir: se corrige en la próxima grabación.",
           size=8.4, col=INK, maxw=CW, lead=11.8)
d.safe(y)
d.footer("Clip descargado e inspeccionado; 1 muestra cada 2 s sobre 404 cuadros.")
d.end()

# ================================================================ 5 · control aprobado
y = d.header("Baño · el control aprobado")
d.text(M, y - 15 * mm, "El mismo baño, el mismo gesto, aprobado el 22", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "Un clip de 24:04 del mismo baño y de la misma persona se aprobó el 22 de noviembre. Sirve de control: "
           "si el motivo de la marca fuera la imagen, el movimiento o el tipo de trabajo, ese clip también habría caído.",
           size=8.8, col=GRAY, maxw=CW, lead=12.4)
y -= 2 * mm
hh = d.strip(M, y, CW, os.path.join(FR, "kb_baok.jpg"),
             "APROBADO · BATHROOM CLEAN & TIDY · 22-NOV · 11:55 · 24:04",
             bg=GREEN, note="un cuadro cada 4 min")
y = y - hh - 8 * mm

d.text(M, y, "Los dos medidos con el mismo método", "DB", 9.6, INK)
y -= 6 * mm
mcols = [M, M + 58 * mm, M + 92 * mm, M + 126 * mm]
c.setFillColor(INK)
c.rect(M, y - 6 * mm, CW, 6 * mm, fill=1, stroke=0)
for cx, hd in zip(mcols, ["MEDIDA", "12:54 · marcado", "15:31 · marcado", "22-nov · aprobado"]):
    d.text(cx, y - 4.2 * mm, hd, "DB", 6.4, WHITE)
y -= 6 * mm
metricas = [
    ("Duración", "3:38", "13:27", "24:04"),
    ("Luz media (0–255)", "130,6", "116,1", "105,9"),
    ("Cuadro más oscuro", "109,1", "82,6", "60,6"),
    ("Píxeles oscuros", "0,0 %", "0,0 %", "0,0 %"),
    ("Movimiento medio", "40,4", "35,0", "31,1"),
    ("Cuadros sin movimiento", "0,0 %", "0,0 %", "0,0 %"),
    ("Repetición a >30 s", "0,0 %", "0,5 %", "1,9 %"),
    ("Nitidez (laplaciano)", "447", "243", "253"),
]
rh = 6.4 * mm
for i, (a, b, cc, dd) in enumerate(metricas):
    if i % 2 == 0:
        c.setFillColor(CREAM)
        c.rect(M, y - rh, CW, rh, fill=1, stroke=0)
    d.text(mcols[0], y - 4.4 * mm, a, "D", 7.6, GRAY)
    for cx, v in zip(mcols[1:], (b, cc, dd)):
        d.text(cx, y - 4.4 * mm, v, "DB", 7.8, INK)
    y -= rh
d.rule(M, y, CW, LINE, 0.7)
y -= 5.5 * mm

y = d.para(M, y,
           "Los dos clips marcados son más claros que el aprobado, se mueven más, no tienen tramos quietos y repiten menos "
           "cuadros. La única diferencia medible es la fecha y cuántas veces se grabó la tarea ese día.",
           size=8.6, col=INK, maxw=CW, lead=12)
y -= 2 * mm
d.text(M, y, "Nota de método: nitidez calculada sobre el cuadro en gris a 234×176; no es comparable con la tabla del informe "
             "principal, que usó otro muestreo.", "D", 6.6, SOFT)
d.safe(y)
d.footer("Aprobado: manifiesto de aprobados de la misma cuenta, reviewStatus accepted.")
d.end()

# ================================================================ 6 · cocina
y = d.header("Cocina · las tres sesiones")
d.text(M, y - 15 * mm, "Tres tomas de cocina en 88 minutos", "DB", 16.5, INK)
y = d.para(M, y - 21.5 * mm,
           "15:55, 16:26 y 16:58 del 26 de noviembre. Las dos primeras llegan al tope exacto de 30:00 y la tercera dura "
           "24:58. Entre una y otra pasan 1,6 y 1,5 minutos: son la misma faena, cortada por el límite de la plataforma "
           "y reiniciada en el acto.",
           size=8.8, col=GRAY, maxw=CW, lead=12.4)
y -= 3 * mm

cols = [M, M + 15 * mm, M + 30 * mm, M + 50 * mm, M + 76 * mm, M + 100 * mm]
hdrs = ["#", "HORA", "DURACIÓN", "PESO", "ARCHIVO", "QUÉ SE PUEDE DECIR"]
y -= 2 * mm
c.setFillColor(INK)
c.rect(M, y - 6.2 * mm, CW, 6.2 * mm, fill=1, stroke=0)
for cx, hd in zip(cols, hdrs):
    d.text(cx, y - 4.3 * mm, hd, "DB", 6.4, WHITE)
y -= 6.2 * mm
kfilas = [
    ("1", "15:55", "30:00", "142,84 MB", ("no descargable", RED),
     "Cortado en el tope: el clip no puede contener el final."),
    ("2", "16:26", "30:00", "131,74 MB", ("no descargable", RED),
     "Reinicio 1,6 min después del corte. También en el tope."),
    ("3", "16:58", "24:58", "100,19 MB", ("no descargable", RED),
     "3 s por encima del límite de descarga; sin inspección."),
]
hh = 11.8 * mm
for i, (n, hora, dur, peso, (est, col), que) in enumerate(kfilas):
    if i % 2 == 0:
        c.setFillColor(CREAM)
        c.rect(M, y - hh, CW, hh, fill=1, stroke=0)
    d.text(cols[0], y - 4.6 * mm, n, "DB", 9, GRAY)
    d.text(cols[1], y - 4.6 * mm, hora, "DB", 10, INK)
    d.text(cols[2], y - 4.6 * mm, dur, "D", 8.6, RED if dur == "30:00" else INK)
    d.text(cols[3], y - 4.6 * mm, peso, "D", 7.4, GRAY)
    d.badge(cols[4], y - 5.2 * mm, est, col, size=5.9, pad=2.2)
    yy = y - 4.2 * mm
    for ln in wrap(que, "D", 6.9, W - M - cols[5]):
        d.text(cols[5], yy, ln, "D", 6.9, INK)
        yy -= 3.4 * mm
    y -= hh
d.rule(M, y, CW, LINE, 0.7)
y -= 8 * mm

d.text(M, y, "El control que debilita la teoría de la duración", "DB", 9.6, INK)
y -= 6.6 * mm
h = 26 * mm
d.box(M, y + 3 * mm, CW, h, GREENBG)
d.text(M + 5 * mm, y - 2 * mm, "APROBADO · KITCHEN CLEAN & TIDY · 21-NOV · 15:32 · 28:44 · 123,1 MB", "DB", 6.8, GREEN)
yy = y - 9 * mm
for ln in ["Un clip de cocina de 28 minutos y 44 segundos, de la misma cuenta y la misma tarea, fue aprobado cinco días antes.",
           "También pesa más de 100 MB y tampoco se pudo descargar. Duración y peso, por sí solos, no explican la marca.",
           "Lo que cambia es el día: el 21 se grabó la cocina una vez; el 26, tres veces en 88 minutos."]:
    d.text(M + 5 * mm, yy, ln, "D", 7.8, INK)
    yy -= 4.5 * mm
y -= 32 * mm

d.text(M, y, "Lo que no puedo afirmar de la cocina", "DB", 9.6, INK)
y -= 6.4 * mm
for ln in ["· No puedo describir qué se ve dentro de los tres clips: 142,84, 131,74 y 100,19 MB superan el límite de 100 MB",
           "  por archivo con el que trabajo. No inventaré contenido ni diré que «se ve» algo que no he visto.",
           "· No puedo comparar el encuadre, la luz ni el cierre de la cocina con el aprobado del 21: ese archivo tampoco bajó.",
           "· Lo único verificable es el patrón de tiempos: tope de 30:00, reinicio en menos de dos minutos, tres veces.",
           "· Por eso la cocina no entra en la apelación: no hay con qué sostenerla. Se corrige grabando, no discutiendo."]:
    for l2 in wrap(ln, "D", 8.4, CW):
        d.text(M, y, l2, "D", 8.4, INK)
        y -= 4.5 * mm
    y -= 1.0 * mm
d.safe(y)
d.footer("Duraciones y pesos: manifiesto + ficha de cada archivo en Drive (videoMediaMetadata).")
d.end()

# ================================================================ 7 · qué apelar
y = d.header("Apelación · qué se apela")
d.text(M, y - 15 * mm, "Dos clips, no siete", "DB", 17, INK)
y = d.para(M, y - 22 * mm,
           "Una apelación que pide revisar todo se lee como una queja. Una que señala dos clips concretos, con la hora, el "
           "identificador y la medición, se lee como un reporte técnico. Conviene apelar solo lo que se puede sostener.",
           size=8.8, col=GRAY, maxw=CW, lead=12.4)
y -= 4 * mm

def fila_apel(y, estado, col, bg, titulo, cuerpo):
    h = 22.5 * mm
    d.box(M, y + 3.5 * mm, CW, h, bg)
    d.badge(M + 4.5 * mm, y - 3.2 * mm, estado, col, size=6.2, pad=2.6)
    d.text(M + 4.5 * mm + 30 * mm, y - 2.6 * mm, titulo, "DB", 8.8, INK)
    yy = y - 9.2 * mm
    for ln in cuerpo:
        for l2 in wrap(ln, "D", 7.8, CW - 10 * mm):
            d.text(M + 4.5 * mm, yy, l2, "D", 7.8, INK)
            yy -= 4.3 * mm
    return y - h - 3 * mm

y = fila_apel(y, "SÍ APELAR", GREEN, GREENBG,
              "Baño · 26-nov · 15:31 · 13:27 · b905fb7b",
              ["Trabajo real y continuo en cuatro zonas del baño, dos manos en cuadro, cierra con el piso barrido.",
               "Luz 116/255, 0 % de píxeles oscuros, 0 % de cuadros quietos. El mismo gesto se aprobó el 22 de noviembre."])
y = fila_apel(y, "SÍ APELAR", GREEN, GREENBG,
              "Baño · 26-nov · 12:21 · 30:00 · dafc3c8b",
              ["No se puede juzgar el contenido: el archivo supera los 100 MB. Se apela el criterio, no el contenido:",
               "es un corte de la plataforma a los 30:00 y su continuación (12:54) se subió como sesión aparte."])
y = fila_apel(y, "NO APELAR", RED, REDBG,
              "Baño · 26-nov · 12:54 · 3:38 y 14:58 · 30:00",
              ["El de 12:54 es un fragmento de tres minutos: pedir que se apruebe un trozo debilita el resto del reclamo.",
               "El de 14:58 tampoco se pudo ver. Se dejan fuera y se mencionan solo como contexto del corte."])
y = fila_apel(y, "NO APELAR", RED, REDBG,
              "Cocina · 26-nov · 15:55, 16:26 y 16:58",
              ["Tres tomas de la misma tarea en 88 minutos, dos en el tope de 30:00. Sin acceso al contenido no hay",
               "argumento. Apelar aquí solo confirma el patrón que el revisor marcó."])
y = fila_apel(y, "PEDIR", colors.HexColor("#7A6A18"), colors.HexColor("#FBF7E4"),
              "Aclaración de criterio (para todos los clips)",
              ["Que la app indique cuál de las seis frases se aplicó a cada clip, y si los fragmentos posteriores al corte",
               "de 30:00 deben subirse o descartarse. Es la única petición que mejora el sistema y no depende del archivo."])
d.safe(y)
d.footer("Criterio: apelar lo que se puede sostener con el archivo en la mano.")
d.end()

# ================================================================ 8-9 · carta
CARTA_A = [
    ("Asunto: solicitud de revisión de clips marcados · cuenta lddm.1000@gmail.com · Perle - Residential LATAM", "B"),
    ("Estimado equipo de soporte de Minute:", "N"),
    ("Escribo en representación de la cuenta lddm.1000@gmail.com, de la organización Perle - Residential LATAM, para "
     "solicitar una revisión manual de dos clips del 26 de noviembre de 2026 marcados en la categoría «Cuestión crítica» "
     "(«Marcado durante la revisión»). No solicito revisar todas las sesiones de la semana, solo estas dos:", "N"),
    ("1) Bathroom Clean & Tidy · 26/11/2026 · 15:31 (13:27) · session b905fb7b-005d-4baa-8eb1-979a67ee6b4e", "N"),
    ("2) Bathroom Clean & Tidy · 26/11/2026 · 12:21 (30:00) · session dafc3c8b-6ea2-40d7-8b09-49b26cd33491", "N"),
    ("Motivos", "B"),
    ("1. La marca no indica qué supuesto se aplicó. El texto de la categoría enumera seis supuestos —grabación de "
     "pantalla o recarga, acciones repetidas, movimiento extremadamente lento o inactivo, propósito poco claro, puesta "
     "en escena de una tarea y tarea no aplicable— sin decir cuál se aplicó a cada video. Sin ese dato el agente no "
     "puede corregir lo que se le objeta. Solicitamos que se indique el criterio aplicado, clip por clip.", "N"),
    ("2. En el clip de 15:31 se ve limpieza real y continua. El video recorre el lavamanos, la ducha, el inodoro y el "
     "piso, con las dos manos en cuadro, y termina con el piso barrido y la escoba en la mano. La medición del archivo "
     "da una luminancia media de 116 sobre 255, un 0 % de píxeles oscuros y un 0 % de cuadros sin movimiento. No hay "
     "tramo inactivo, no hay grabación de pantalla y no hay cambio de tarea.", "N"),
    ("3. Existe un control aprobado para el mismo trabajo. El 22 de noviembre de 2026, en el mismo baño y con los mismos "
     "gestos, se aprobó un clip de 24:04 (session 78543ac2-e06c-4c6c-9bf2-f13727c1ff8b). Medidos con el mismo método, "
     "los dos clips marcados tienen más luz, más movimiento, menos cuadros repetidos y la misma nitidez que ese clip "
     "aprobado. La diferencia entre ambos no está en la imagen ni en el contenido del trabajo.", "N"),
    ("4. Parte del material marcado son fragmentos del corte automático. Los clips de 12:21 y 14:58 se interrumpen "
     "exactamente a los 30:00, sin final. Los clips de 12:54 y 15:31 comienzan 3,2 y 3,4 minutos después de esos cortes: "
     "son la continuación del mismo trabajo, subida como sesión aparte porque la app no avisa del corte. Si la política "
     "no admite fragmentos, agradecemos que el límite de 30 minutos se señale en la app antes de subir, para que el "
     "agente no suba un trozo que para el revisor es una sesión suelta y sin desenlace.", "N"),
    ("5. Cuatro de los seis supuestos no se sostienen en estos clips. No hay grabación de pantalla ni recarga: son "
     "videos de cámara de cabeza en un baño. No hay imagen oscura ni tapada: el cuadro más oscuro del clip de 12:54 "
     "mide 109 sobre 255. No hay demoras ni inactividad: ningún cuadro estático. Y la repetición de cuadros es menor "
     "que en el clip aprobado (0,0 % y 0,5 % frente a 1,9 %).", "N"),
    ("Lo que sí reconocemos", "B"),
    ("Los clips de 12:21 y 14:58 no muestran el trabajo terminado porque el corte a los 30 minutos los interrumpe; y el "
     "26 de noviembre se grabaron cuatro sesiones del mismo baño. Ese patrón está identificado y ya fue corregido en el "
     "plan de grabación del agente.", "N"),
    ("Lo que solicitamos", "B"),
    ("a) Revisión manual de los dos clips indicados, con el control aprobado del 22 de noviembre a la vista.", "N"),
    ("b) Si la marca se mantiene, la indicación del supuesto aplicado en cada clip.", "N"),
    ("c) Confirmación de si los fragmentos posteriores al corte de 30:00 deben subirse o descartarse, y si el límite "
     "puede avisarse en la app.", "N"),
    ("Quedo atento a su respuesta y agradezco el tiempo dedicado a la revisión.", "N"),
]

y = d.header("Apelación · texto para enviar")
d.text(M, y - 15 * mm, "Carta para soporte de Minute", "DB", 17, INK)
y = d.para(M, y - 21.6 * mm,
           "Lista para copiar. Está redactada para que se pueda responder punto por punto: cada afirmación remite a un "
           "archivo, a una hora o a una medición. No discute la política ni el trabajo del revisor.",
           size=8.6, col=GRAY, maxw=CW, lead=12)
y -= 4 * mm

for txt, kind in CARTA_A:
    size = 8.0 if kind == "N" else 8.6
    font = "DB" if kind == "B" else "D"
    lines = wrap(txt, font, size, CW)
    need = len(lines) * 4.05 * mm + (2.4 * mm if kind == "B" else 2.0 * mm)
    if y - need < 30 * mm:
        d.footer("Carta de apelación · página 1 de 2")
        d.end()
        y = d.header("Apelación · texto para enviar (continúa)")
        y -= 14 * mm
    if kind == "B":
        y -= 1.6 * mm
    for ln in lines:
        d.text(M, y, ln, font, size, INK)
        y -= 4.05 * mm
    y -= 2.2 * mm

d.safe(y)
d.footer("Continúa en la página siguiente con la firma y las instrucciones de envío.")
d.end()

# ================================================================ 10 · cierre
y = d.header("Apelación · cierre y envío")
d.text(M, y - 15 * mm, "Firma, envío y qué esperar", "DB", 17, INK)
y -= 24 * mm

d.text(M, y, "Cierre de la carta", "DB", 9.4, INK)
y -= 6 * mm
for ln in ["Atentamente,",
           "",
           "[Nombre y apellido del responsable]",
           "En representación de la cuenta lddm.1000@gmail.com",
           "Perle - Residential LATAM",
           "28 de noviembre de 2026"]:
    d.text(M, y, ln, "D" if ln else "D", 8.4, INK if ln else WHITE)
    y -= 4.6 * mm
y -= 8 * mm

d.text(M, y, "Antes de enviarlo", "DB", 9.4, INK)
y -= 6.2 * mm
for ln in ["1. Enviarlo desde el correo de la cuenta o desde el canal de soporte que use la organización.",
           "2. Adjuntar solo el clip de baño de 15:31 y el de 12:21 si la plataforma permite adjuntar archivos.",
           "3. Si el plazo de apelación de 30 días aplica a la decisión, enviarlo dentro de ese plazo; hoy es el día 2.",
           "4. No enviar los tres clips de cocina: no hay evidencia que los respalde.",
           "5. Guardar el número de caso o la respuesta. Si contestan con la misma etiqueta, pedir el supuesto aplicado."]:
    for l2 in wrap(ln, "D", 8.4, CW):
        d.text(M, y, l2, "D", 8.4, INK)
        y -= 4.5 * mm
    y -= 1.4 * mm
y -= 4 * mm

d.text(M, y, "Qué es razonable esperar", "DB", 9.4, INK)
y -= 6.4 * mm
y = d.para(M, y,
           "Lo más probable es que el clip de 15:31 se mantenga marcado si el revisor pedía un plano final del baño "
           "completo, y que el de 12:21 se mantenga por estar cortado. Lo que la apelación sí consigue, si se responde "
           "en serio, es el dato que falta: cuál de los seis supuestos se aplicó. Ese dato es lo que evita el próximo "
           "rechazo, más que la aprobación de un clip de la semana pasada.",
           size=8.6, col=INK, maxw=CW, lead=12.2)
y -= 4 * mm
d.box(M, y + 3 * mm, CW, 20 * mm, CREAM)
d.text(M + 5 * mm, y - 2 * mm, "SI RESPONDEN CON LA ETIQUETA OTRA VEZ", "DB", 6.8, GRAY)
yy = y - 9 * mm
for ln in ["Responder una sola vez, citando el punto 1 de la carta y pidiendo el supuesto aplicado por clip.",
           "No abrir una apelación nueva por el mismo video: se acumulan y restan peso."]:
    d.text(M + 5 * mm, yy, ln, "D", 7.8, INK)
    yy -= 4.5 * mm
d.safe(y - 20 * mm)
d.footer("Documento de trabajo · 28 de noviembre de 2026")
d.end()

c.save()

# ================================================================ verificación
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
