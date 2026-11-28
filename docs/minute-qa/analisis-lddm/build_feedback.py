#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera «Feedback de calidad para el agente · cuenta lddm.1000@gmail.com».
Versión corregida: incorpora la etiqueta real de la app («Cuestión crítica»).

Uso:  /tmp/venv/bin/python build_feedback.py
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
OUT = os.path.join(BASE, "FEEDBACK-AGENTE-lddm.1000-2026-11-28.pdf")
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
WHITE = colors.white

ETIQUETA = ("Grabación de pantalla/recarga, acciones repetidas, movimiento "
            "extremadamente lento/demora/inactivo, propósito poco claro, puesta "
            "en escena de una tarea, tarea no aplicable")

SES = json.load(open(MANIF))["sesiones"]
VET = dt.timezone(dt.timedelta(hours=-4))
def fh(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(VET)
def dur_txt(m):
    return "30:00 (tope)" if m >= 29.99 else "%d:%02d" % (int(m), round((m % 1) * 60))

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
        self.c.setTitle("Feedback de calidad · cuenta lddm.1000@gmail.com")
        self.c.setAuthor("Equipo de Calidad")
        self.p = 0

    def text(self, x, y, s, font="D", size=9.5, col=INK):
        self.c.setFont(font, size)
        self.c.setFillColor(col)
        self.c.drawString(x, y, s)
        return y

    def para(self, x, y, txt, font="D", size=9.4, col=INK, maxw=None, lead=13.2):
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

    def header(self, kicker, total=None):
        self.p += 1
        self.c.setFillColor(INK)
        self.c.rect(0, H - 13 * mm, W, 13 * mm, fill=1, stroke=0)
        self.c.setFillColor(LIME)
        self.c.rect(0, H - 13 * mm, 7 * mm, 13 * mm, fill=1, stroke=0)
        self.text(M, H - 8.6 * mm, kicker.upper(), "DB", 7.2, WHITE)
        self.c.circle(W - 20 * mm, H - 6.5 * mm, 1.5 * mm, fill=1, stroke=0)
        return H - 13 * mm

    def footer(self, note=""):
        self.rule(M, 13 * mm, W - 2 * M, LINE, 0.5)
        self.text(M, 9 * mm, note, "D", 6.6, SOFT)
        self.text(W - M - 16 * mm, 9 * mm, "%02d" % self.p, "DB", 8, GRAY)

    def end(self):
        self.c.showPage()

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

    def panel(self, x, y, w, path, label, bg, note=None, fg=WHITE):
        hb = 6.2 * mm
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - hb, w, hb, 1.5, fill=1, stroke=0)
        self.text(x + 3 * mm, y - 4.3 * mm, label, "DB", 7.0, fg)
        if note:
            self.text(x + w - 3 * mm - pdfmetrics.stringWidth(note, "D", 6.6),
                      y - 4.3 * mm, note, "D", 6.6, fg)
        self.img(path, x, y - hb - 1.4 * mm, w)
        h = w * 300.0 / 1200.0
        return y - hb - 1.4 * mm - h

    def box(self, x, y, w, h, bg, border=None):
        self.c.setFillColor(bg)
        if border:
            self.c.setStrokeColor(border); self.c.setLineWidth(0.8)
            self.c.roundRect(x, y - h, w, h, 3, fill=1, stroke=1)
        else:
            self.c.roundRect(x, y - h, w, h, 3, fill=1, stroke=0)

    def num(self, x, y, n, size=7, col=LIME, tcol=DARK, r=3.2 * mm):
        self.c.setFillColor(col)
        self.c.circle(x + r, y, r, fill=1, stroke=0)
        self.text(x + r - 1.1 * mm, y - 2.6, str(n), "DB", size, tcol)

# ================================================================= portada
d = Doc()
c = d.c
c.setFillColor(INK); c.rect(0, 0, W, H, fill=1, stroke=0)
c.setFillColor(LIME); c.rect(0, H - 44 * mm, W, 2.6 * mm, fill=1, stroke=0)

d.text(M, H - 27 * mm, "FEEDBACK DE CALIDAD  ·  VIDEO EGOCÉNTRICO  ·  USO DEL AGENTE", "DB", 7.4, LIME)
c.setFont("DB", 29); c.setFillColor(WHITE)
c.drawString(M, H - 48 * mm, "Por qué marcaron")
c.drawString(M, H - 62 * mm, "tus 24 videos")
c.setFont("D", 12.5); c.setFillColor(LIME)
c.drawString(M, H - 74 * mm, "Y cómo grabarlos para que no vuelva a pasar")

c.setFillColor(colors.HexColor("#232323"))
c.roundRect(M, H - 112 * mm, W - 2 * M, 27 * mm, 4, fill=1, stroke=0)
d.text(M + 8 * mm, H - 92 * mm, "PARA", "DB", 6.8, LIME)
d.text(M + 8 * mm, H - 100 * mm, "lddm.1000@gmail.com", "DB", 13.5, WHITE)
d.text(M + 8 * mm, H - 106 * mm, "Perle · Residential LATAM     ·     videos del 25 al 27 de noviembre de 2026",
       "D", 7.8, colors.HexColor("#B5B5B5"))

datos = [("24", "videos marcados", "de 24 subidos"),
         ("6", "frases en la etiqueta", "pero sólo se cumple una"),
         ("0", "aprobados después", "del 26 nov, 08:43")]
x = M
for n, t1, t2 in datos:
    d.text(x, H - 130 * mm, n, "DB", 25, LIME)
    d.text(x, H - 137 * mm, t1, "DB", 8.8, WHITE)
    d.text(x, H - 143 * mm, t2, "D", 7.2, colors.HexColor("#9C9C9C"))
    x += (W - 2 * M) / 3

d.rule(M, H - 152 * mm, W - 2 * M, colors.HexColor("#3B3B3B"), 0.7)
d.text(M, H - 161 * mm, "LA IDEA QUE HAY QUE ENTENDER", "DB", 7, LIME)
y = H - 172 * mm
for ln in wrap("No te marcaron por la imagen ni por la tarea elegida. Te marcaron porque la cuenta sube "
               "la misma tarea, en el mismo cuarto, varias veces al día, y en el video nunca se ve el "
               "trabajo terminado. El revisor lo resume con una etiqueta; la etiqueta trae seis "
               "descripciones y basta con que se cumpla una.", "D", 11.6, W - 2 * M - 4 * mm):
    d.text(M, y, ln, "D", 11.6, WHITE); y -= 16.4

c.setFillColor(colors.HexColor("#2B2B2B"))
c.roundRect(M, 24 * mm, W - 2 * M, 20 * mm, 3, fill=1, stroke=0)
d.text(M + 5 * mm, 38 * mm, "Preparado por", "D", 6.8, SOFT)
d.text(M + 5 * mm, 30.5 * mm, "Equipo de Calidad", "DB", 9, WHITE)
d.text(W / 2 + 4 * mm, 38 * mm, "Fecha", "D", 6.8, SOFT)
d.text(W / 2 + 4 * mm, 30.5 * mm, "28 de noviembre de 2026", "DB", 9, WHITE)
d.p = 1

# ================================================================= p2 lo que pasó
d.end()
y = d.header("Qué pasó")
y -= 11 * mm
y = d.text(M, y, "Lo que pasó, en dos minutos", "DB", 18, INK)
y -= 6 * mm
y = d.para(M, y, "Del 25 al 27 de noviembre subiste 24 videos. Los 24 quedaron marcados. No es un problema de "
                 "cámara, ni de luz, ni de resolución: es un problema de cómo se graba la tarea. Este documento "
                 "explica qué dijo el revisor, qué parte de esa queja es cierta y qué hay que cambiar para que "
                 "el próximo video se apruebe.", size=9.2, lead=12.8)
y -= 4 * mm

pasos = [
    ("Lo que dice la app", "Cuestión crítica",
     "En la revisión, cada video quedó con la etiqueta «Cuestión crítica» y el mismo texto de seis "
     "descripciones. Fue una persona, no la IA automática: la app dice «marcado durante la revisión».", RED, REDBG),
    ("Lo que sí es cierto", "Repetición y tarea sin final",
     "La cuenta graba la misma tarea varias veces al día, en el mismo cuarto, y el clip termina antes de "
     "que el trabajo esté hecho. Eso es exactamente lo que la etiqueta llama «acciones repetidas» y "
     "«puesta en escena de una tarea».", RED, REDBG),
    ("Lo que no es cierto", "Ni pantalla ni cámara lenta",
     "No hay grabación de pantalla, ni imagen oscura, ni movimiento detenido. Se midió: luz, nitidez y "
     "movimiento iguales o mejores que los 7 videos aprobados de la misma cuenta.", GREEN, GREENBG),
]
for kick, tit, txt, col, bg in pasos:
    hh = 25 * mm
    d.box(M, y, W - 2 * M, hh, bg)
    c.setFillColor(col); c.rect(M, y - hh, 2.2 * mm, hh, fill=1, stroke=0)
    d.text(M + 7 * mm, y - 6 * mm, kick.upper(), "DB", 6.4, col)
    d.text(M + 7 * mm, y - 12 * mm, tit, "DB", 10.6, INK)
    d.para(M + 7 * mm, y - 17.4 * mm, txt, size=8.2, col=colors.HexColor("#4A4A4A"),
           maxw=W - 2 * M - 14 * mm, lead=10.2)
    y -= hh + 3 * mm

y -= 1 * mm
y = d.text(M, y, "Las tres causas, en orden de peso", "DB", 10.4, INK)
y -= 5 * mm
causas = [
    ("1", "Repites la misma tarea varias veces el mismo día",
     "Plant Care 3 veces en una hora · Bathroom 4 veces el 26-nov · Setting the Table 4 veces en dos mañanas · Kitchen 3 veces en una tarde."),
    ("2", "El video termina antes de que la tarea esté hecha",
     "La mesa se limpia pero nunca se monta · la cama se manosea 19 minutos y no queda tendida · en Plant Care la planta ni aparece."),
    ("3", "30 minutos para un trabajo de 8",
     "6 de los 24 clips llegan al tope exacto de 30:00 · hay clips de 28 minutos para rociar unas plantas."),
]
for n, t, s in causas:
    d.num(M + 1.2 * mm, y - 1.6 * mm, n, 6.8)
    d.text(M + 10 * mm, y - 3 * mm, t, "DB", 8.8, INK)
    y = d.para(M + 10 * mm, y - 8.2 * mm, s, size=7.8, col=GRAY, maxw=W - 2 * M - 12 * mm, lead=9.8)
    y -= 4 * mm
d.safe(y); d.footer("Feedback de calidad · cuenta lddm.1000@gmail.com · 28 de noviembre de 2026")

# ================================================================= p3 la etiqueta
d.end()
y = d.header("La etiqueta, explicada")
y -= 11 * mm
y = d.text(M, y, "Ese texto no son seis motivos: es una sola etiqueta", "DB", 15, INK)
y -= 5.4 * mm
y = d.para(M, y, "Cuando el revisor termina de ver el video, elige una categoría. La app muestra entonces todas "
                 "las descripciones que caben dentro de esa categoría. No está diciendo que se cumplieron las seis: "
                 "está mostrando el menú completo de la que eligió.", size=9, lead=12.4)
y -= 4 * mm

# recreación del aviso
alt = 46 * mm
d.box(M, y, W - 2 * M, alt, colors.HexColor("#1B1B1B"))
c.setFillColor(colors.HexColor("#F5A623")); c.circle(M + 7 * mm, y - 8 * mm, 1.5 * mm, fill=1, stroke=0)
d.text(M + 11 * mm, y - 9.6 * mm, "MARCADO DURANTE LA REVISIÓN", "DB", 6.4, colors.HexColor("#F5A623"))
d.text(M + 7 * mm, y - 18 * mm, "Cuestión crítica", "DB", 13, WHITE)
yy = y - 25 * mm
for ln in wrap(ETIQUETA, "D", 8.4, W - 2 * M - 14 * mm):
    d.text(M + 7 * mm, yy, ln, "D", 8.4, colors.HexColor("#CFCFCF")); yy -= 4.2 * mm
d.text(M + 7 * mm, y - alt + 5 * mm, "Texto tal como lo muestra la app para esta categoría.", "D", 6.4, SOFT)
y -= alt + 8 * mm

y = d.text(M, y, "Qué significa cada frase, en palabras simples", "DB", 10.2, INK)
y -= 5 * mm
glos = [
    ("Grabación de pantalla / recarga", "Que el video sea la pantalla del teléfono o un video volcado de nuevo, en vez de la cámara grabando en vivo."),
    ("Acciones repetidas", "Que el clip repita el mismo gesto una y otra vez, sin avanzar, o que la cuenta repita la misma tarea en el mismo lugar."),
    ("Movimiento extremadamente lento / demora / inactivo", "Que el ritmo sea tan lento que parezca que no se está trabajando, o que haya ratos sin hacer nada."),
    ("Propósito poco claro", "Que al verlo no se entienda qué tarea es, porque el cuadro muestra otra cosa o nada concreto."),
    ("Puesta en escena de una tarea", "Que se actúe la tarea para la cámara en vez de hacerla de verdad, con principio y final."),
    ("Tarea no aplicable", "Que lo grabado no corresponda a ninguna tarea del catálogo, o que la tarea ya estuviera hecha y no hubiera nada que hacer."),
]
for t, s in glos:
    c.setStrokeColor(LIME); c.setLineWidth(2.2)
    c.line(M, y + 1.2 * mm, M, y - 3.8 * mm)
    d.text(M + 4 * mm, y, t, "DB", 8.2, INK)
    y = d.para(M + 4 * mm, y - 4.8 * mm, s, size=7.8, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=9.8)
    y -= 3.4 * mm
d.safe(y); d.footer("El texto de la etiqueta se transcribe del aviso de la app; la explicación de cada frase es nuestra.")

# ================================================================= p4 frase por frase
d.end()
y = d.header("Frase por frase")
y -= 11 * mm
y = d.text(M, y, "Cuál de las seis frases se cumple en tu caso", "DB", 14.5, INK)
y -= 5.4 * mm
y = d.para(M, y, "Se revisaron los archivos uno por uno. Estas son las seis frases de la etiqueta, contrastadas con "
                 "lo que hay dentro de los videos.", size=8.8, lead=12)
y -= 5 * mm

cx = [M + 2 * mm, M + 54 * mm, M + 74 * mm]
c.setFillColor(INK); c.rect(M, y - 6.4 * mm, W - 2 * M, 6.4 * mm, fill=1, stroke=0)
for a, hd in zip(cx, ["FRASE DE LA ETIQUETA", "¿SE CUMPLE?", "QUÉ DICEN LOS ARCHIVOS"]):
    d.text(a, y - 4.3 * mm, hd, "DB", 6.2, WHITE)
y -= 6.4 * mm
filas = [
    ("Grabación de pantalla / recarga", "NO", "Ningún cuadro es de pantalla. Son 24 videos de cámara, con su archivo original."),
    ("Acciones repetidas", "SÍ", "La misma tarea hasta 4 veces el mismo día, en el mismo cuarto. Y en Plant Care, 3 veces en una hora."),
    ("Movimiento lento / demora / inactivo", "EN PARTE", "No hay quietud (0,0 % de cuadros sin movimiento), pero 6 clips llegan al tope de 30:00 y varios duran 28 min para 5 de trabajo."),
    ("Propósito poco claro", "SÍ", "En Plant Care la planta no aparece en cuadro; en Setting the Table nunca se ve montar la mesa."),
    ("Puesta en escena de una tarea", "SÍ", "Se ve el gesto, no el trabajo terminado: la cama se manosea 19 min y no queda tendida; la mesa queda vacía."),
    ("Tarea no aplicable", "PROBABLE", "Se graba limpieza cuando la tarea es montar la mesa, y «baño limpio» en un baño que ya estaba limpio."),
]
for i, (f, v, e) in enumerate(filas):
    ln = wrap(e, "D", 7.4, W - M - cx[2] - 3 * mm)
    hh = max(9 * mm, 4.6 * mm + len(ln) * 3.5 * mm)
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F8F8F8")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    yy = y - 4.4 * mm
    for k, l2 in enumerate(wrap(f, "DB", 7.4, 48 * mm)):
        d.text(cx[0], yy - k * 3.4 * mm, l2, "DB", 7.4, INK)
    col = {"NO": GREEN, "SÍ": RED, "EN PARTE": colors.HexColor("#B07C1E"), "PROBABLE": colors.HexColor("#B07C1E")}[v]
    d.text(cx[1], yy, v, "DB", 7.4, col)
    for k, l2 in enumerate(ln):
        d.text(cx[2], yy - k * 3.5 * mm, l2, "D", 7.4, GRAY)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 6 * mm

d.box(M, y, W - 2 * M, 27 * mm, GREENBG)
d.text(M + 5 * mm, y - 6 * mm, "Lo importante", "DB", 8.6, GREEN)
d.para(M + 5 * mm, y - 11.6 * mm,
       "De las seis frases, una no se cumple y otra se cumple a medias. Las cuatro que quedan describen lo mismo: "
       "la cuenta repite la misma tarea y el video no muestra el trabajo terminado. Con corregir eso, la etiqueta "
       "deja de aplicar.", size=8.2, col=colors.HexColor("#3A4A22"), maxw=W - 2 * M - 10 * mm, lead=10.4)
y -= 33 * mm
d.safe(y)
y = d.text(M, y, "Y una advertencia sobre la etiqueta", "DB", 9.4, INK)
y -= 4.6 * mm
y = d.para(M, y, "«Cuestión crítica» es la categoría más grave del portal de revisión. No es lo mismo que «no sigues la "
                 "tarea»: apunta a que el video no parece trabajo real. Por eso no se corrige subiendo más videos de lo "
                 "mismo, sino cambiando la forma de grabar la próxima semana.", size=8.2, col=GRAY, lead=10.6)
d.safe(y); d.footer("El texto de la etiqueta no trae el motivo exacto: el revisor elige la categoría, no la frase.")

# ================================================================= p5 lo descartado
d.end()
y = d.header("Lo que descartamos con datos")
y -= 11 * mm
y = d.text(M, y, "No es la cámara, ni la luz, ni la resolución", "DB", 15, INK)
y -= 5.4 * mm
y = d.para(M, y, "Se midió cada clip segundo a segundo y se comparó con los 7 videos aprobados de la misma cuenta. "
                 "Si el problema fuera técnico, los marcados estarían peor. Están mejor o igual.", size=8.8, lead=12)
y -= 5 * mm

colx = [M + 2 * mm, M + 78 * mm, M + 92 * mm, M + 108 * mm, M + 124 * mm, M + 148 * mm]
c.setFillColor(INK); c.rect(M, y - 6.2 * mm, W - 2 * M, 6.2 * mm, fill=1, stroke=0)
for a, hd in zip(colx, ["CLIP", "DUR.", "LUZ", "OSCURO", "NITIDEZ", "ESTADO"]):
    d.text(a, y - 4.2 * mm, hd, "DB", 6.2, WHITE)
y -= 6.2 * mm
MET = [
    ("Aprobado · Plant Care 25-nov", "6,7", "126", "0,0", "1.456", "OK"),
    ("Marcado · Plant Care 27-nov", "4,5", "132", "0,0", "1.806", "OK"),
    ("Aprobado · Mesa 24-nov", "14,5", "108", "0,0", "661", "OK"),
    ("Marcado · Mesa 26-nov", "15,0", "105", "0,0", "405", "OK"),
    ("Aprobado · Sábanas 08:43", "3,6", "135", "0,0", "442", "OK"),
    ("Marcado · Sábanas 18:53", "19,0", "129", "0,0", "473", "OK"),
    ("Aprobado · Baño 22-nov", "24,0", "128", "0,0", "253", "OK"),
    ("Marcado · Baño 26-nov", "13,4", "117", "0,0", "229", "OK"),
    ("Aprobado · Folding 25-nov", "20,0", "123", "0,0", "676", "OK"),
    ("Marcado · Folding 27-nov", "20,0", "131", "0,0", "791", "OK"),
]
for i, (nm, du, lu, os_, ni, st) in enumerate(MET):
    hh = 6.4 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F8F8F8")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    ap = nm.startswith("Aprobado")
    d.text(colx[0], y - 4.3 * mm, nm, "DB" if ap else "D", 7.2, GREEN if ap else INK)
    for a, v in zip(colx[1:5], (du, lu, os_, ni)):
        d.text(a, y - 4.3 * mm, v, "D", 7.2, GRAY)
    d.text(colx[5], y - 4.3 * mm, st, "DB", 7.0, GREEN)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 6 * mm
y = d.text(M, y, "Luz = brillo medio (0 a 255). Oscuro = % de píxeles casi negros. Nitidez = detalle de la imagen (más alto, más nítido).",
           "D", 6.6, SOFT)
y -= 8 * mm

y = d.text(M, y, "Cuatro cosas que la etiqueta sugiere y que no ocurren", "DB", 10, INK)
y -= 5 * mm
no = [("Grabación de pantalla", "0 cuadros de pantalla en los 20 clips revisados."),
      ("Imagen oscura o tapada", "0,0 % de píxeles negros en los 14 clips. El más oscuro mide 96 sobre 255; el aprobado, 126."),
      ("Movimiento detenido", "0,0 % de cuadros sin movimiento. Los marcados tienen más movimiento que los aprobados."),
      ("Acciones repetidas cuadro a cuadro", "Los aprobados repiten 17–28 % de los cuadros; los marcados, 0–16 %.")]
for t, s in no:
    d.text(M + 1.5 * mm, y, "✕", "DB", 7.4, GREEN)
    d.text(M + 7 * mm, y, t, "DB", 8.2, INK)
    y = d.para(M + 7 * mm, y - 4.6 * mm, s, size=7.8, col=GRAY, maxw=W - 2 * M - 9 * mm, lead=9.8)
    y -= 3 * mm
d.safe(y); d.footer("Se descargaron y midieron 14 de los 24 clips: los otros 10 superan el límite de 100 MB por archivo.")

# ================================================================= p6 causa 1 repetición
d.end()
y = d.header("Causa 1 · acciones repetidas")
y -= 11 * mm
y = d.text(M, y, "El día en que se grabó de más", "DB", 16, INK)
y -= 5.4 * mm
y = d.para(M, y, "El 26 de noviembre subiste 12 videos en 11 horas: 234 minutos. Cinco tareas, casi todas repetidas. "
                 "El revisor no ve 12 tareas: ve la misma tarea cuatro veces.", size=8.8, lead=12)
y -= 5 * mm

# agenda del 26
from collections import Counter
dia26 = sorted([s for s in SES if fh(s["recorded_at"]).strftime("%d") == "26"],
               key=lambda z: fh(z["recorded_at"]))
CORT = {"Setting the Table and Serve food": "Mesa", "Bathroom Clean & Tidy": "Baño",
        "Kitchen Clean & Tidy": "Cocina", "Plant Care": "Plantas",
        "Changing Sheets & Making Beds": "Sábanas", "Folding & Hanging Laundry": "Ropa",
        "Hand Washing Clothes": "Lavar"}
y = d.text(M, y, "26 DE NOVIEMBRE · 12 SESIONES · 0 APROBADAS", "DB", 7, RED)
y -= 4.4 * mm
for s in dia26:
    t = fh(s["recorded_at"])
    tope = s["duration_min"] >= 29.99
    hh = 5.6 * mm
    c.setFillColor(colors.HexColor("#FBF3F0") if tope else colors.HexColor("#F8F8F8"))
    c.rect(M, y - hh, W - 2 * M, hh * 0.94, fill=1, stroke=0)
    d.text(M + 2 * mm, y - 3.9 * mm, t.strftime("%H:%M"), "DB", 7.2, INK)
    d.text(M + 18 * mm, y - 3.9 * mm, CORT[s["task"]], "D", 7.2, INK)
    d.text(M + 40 * mm, y - 3.9 * mm, dur_txt(s["duration_min"]), "D", 7.0, RED if tope else GRAY)
    y -= hh
y -= 5 * mm

d.box(M, y, W - 2 * M, 21 * mm, REDBG)
d.text(M + 5 * mm, y - 5.8 * mm, "Lo que ve el revisor", "DB", 8.4, RED)
d.para(M + 5 * mm, y - 11 * mm,
       "Baño a las 12:21, 12:54, 14:58 y 15:31. Cocina a las 15:55, 16:26 y 16:58. Plantas a las 17:36 y 17:59. "
       "Cuatro veces la misma tarea en tres horas y media, en el mismo baño.", size=8.2, col=RED,
       maxw=W - 2 * M - 10 * mm, lead=10.2)
y -= 27 * mm

y = d.text(M, y, "La regla que lo evita", "DB", 9.4, INK)
y -= 4.8 * mm
y = d.para(M, y, "Una tarea, una vez por día. Y si hay que repetirla porque la casa es grande, que sea en otro cuarto "
                 "y con otra tarea en medio. Nunca seguidas, nunca en la misma hora.", size=8.4, col=GRAY, lead=11)
y -= 4 * mm
y = d.text(M, y, "El 27 tampoco cambió: 10 sesiones, 204 minutos, 0 aprobadas.", "D", 8.2, GRAY)
d.safe(y); d.footer("Horas de Venezuela (UTC −4). Datos del manifiesto de la plataforma del 28 de noviembre.")

# ================================================================= p7 causa 2 sin final
d.end()
y = d.header("Causa 2 · el trabajo no aparece terminado")
y -= 11 * mm
y = d.text(M, y, "Se ve el gesto, no el trabajo hecho", "DB", 15.5, INK)
y -= 5.4 * mm
y = d.para(M, y, "Es la frase «puesta en escena de una tarea». En los 24 clips hay movimiento real, pero el "
                 "resultado de la tarea no llega a verse. Esto es lo que hay en cada una.", size=8.8, lead=12)
y -= 5 * mm

casos = [
    ("Setting the Table · 4 clips", "Se limpian sillas y se pasa un paño por la mesa. Nunca se monta: no hay platos, "
     "ni vasos, ni cubiertos, ni comida servida. El último cuadro muestra la mesa vacía."),
    ("Plant Care · 5 clips", "La planta se sale del cuadro. En el clip de 1:34 no aparece en ningún cuadro. "
     "En los de 28 minutos el cuadro es el piso y el regazo; la jardinera queda en el borde."),
    ("Changing Sheets · 4 clips", "19 y 20 minutos para una cama de 3 minutos y medio. La cama nunca se ve tendida "
     "y se entra y se sale de la habitación varias veces."),
    ("Bathroom · 4 clips", "Dos cortados exactos en 30:00, y uno de 3:36. Ninguno permite ver el baño terminado."),
    ("Folding · 2 clips", "Se doblan tres prendas sobre una tabla, con el resto amontonado en la cama. "
     "El estado final no aparece en cuadro."),
    ("Hand Washing · 2 clips", "30:00 y 29:20 sin cierre: no se ve la ropa lavada, tendida ni guardada."),
]
for t, s in casos:
    c.setStrokeColor(RED); c.setLineWidth(2.2)
    c.line(M, y + 1.2 * mm, M, y - 3.8 * mm)
    d.text(M + 4 * mm, y, t, "DB", 8.2, INK)
    y = d.para(M + 4 * mm, y - 4.8 * mm, s, size=7.9, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=9.9)
    y -= 3.6 * mm
y -= 2 * mm

d.safe(y)
y = d.text(M, y, "Prueba de que sí se puede: el mismo día, la misma cama", "DB", 9.6, INK)
y -= 4.6 * mm
y = d.para(M, y, "El 26 de noviembre, a las 08:43, subiste Changing Sheets y se aprobó: 3,6 minutos, cama entera en cuadro, "
                 "empieza sin tender y termina tendida. Diez horas después, a las 18:53, subiste lo mismo en el mismo cuarto "
                 "y se marcó: 19 minutos, cámara de pie, cama a medias.", size=8.3, col=GRAY, lead=10.8)
y -= 4 * mm
half = (W - 2 * M - 4 * mm) / 2
d.panel(M, y, half, os.path.join(FR, "cs_ok.jpg"), "APROBADO · 08:43 · 3,6 MIN", GREEN, "terminada")
d.panel(M + half + 4 * mm, y, half, os.path.join(FR, "cs_flag.jpg"), "MARCADO · 18:53 · 19,0 MIN", RED, "sin final")
y -= half * 300 / 1200 + 13 * mm
d.text(M, y, "No cambió la persona ni el cuarto: cambió que en el aprobado la tarea se ve terminar.", "D", 8, GREEN)
d.safe(y); d.footer("Cuadros en orden de tiempo, con marca de minuto y segundo.")

# ================================================================= p8 causa 3 duración
d.end()
y = d.header("Causa 3 · duración")
y -= 11 * mm
y = d.text(M, y, "Treinta minutos para un trabajo de ocho", "DB", 15, INK)
y -= 5.4 * mm
y = d.para(M, y, "La etiqueta dice «movimiento extremadamente lento/demora/inactivo». No hay quietud, pero sí hay "
                 "duración inflada: grabar más tiempo del que la tarea necesita para que el clip «pese» más.", size=8.8, lead=12)
y -= 5 * mm

half = (W - 2 * M - 5 * mm) / 2
cards = [
    ("6 clips", "llegan al tope exacto de", "30:00", "Baño ×2 · Cocina ×2 · Lavar a mano ×1 · y uno de Sábanas del 27"),
    ("28 min", "para rociar", "unas plantas", "cuando el aprobado de la misma tarea se resuelve en 6,7 minutos"),
]
x = M
for big, mid, big2, sub in cards:
    c.setFillColor(colors.HexColor("#F6F6F6")); c.roundRect(x, y - 26 * mm, half, 26 * mm, 3, fill=1, stroke=0)
    d.text(x + 5 * mm, y - 7 * mm, mid.upper(), "DB", 6.2, SOFT)
    d.text(x + 5 * mm, y - 16 * mm, big + " " + big2, "DB", 15, RED)
    d.para(x + 5 * mm, y - 21 * mm, sub, size=7.4, col=GRAY, maxw=half - 10 * mm, lead=9.2)
    x += half + 5 * mm
y -= 31 * mm

y = d.text(M, y, "Comparación directa: la misma tarea, dos formas", "DB", 9.6, INK)
y -= 5 * mm
cmp = [("Plant Care", "6,7 min", "21:39 · 28:10 · 27:41 · 4:27", "el aprobado rocía en 6,7 min"),
       ("Bathroom", "24,1 min", "30:00 · 30:00 · 13:27 · 3:38", "el aprobado recorre el baño entero"),
       ("Kitchen", "28,7 min", "30:00 · 30:00 · 24:58", "dos cortados en el tope"),
       ("Setting the Table", "14,5 min", "15:00 · 13:25 · 15:00 · 15:00", "sin montar la mesa en ninguno")]
c.setFillColor(INK); c.rect(M, y - 6.2 * mm, W - 2 * M, 6.2 * mm, fill=1, stroke=0)
for a, hd in zip([M + 2 * mm, M + 46 * mm, M + 72 * mm, M + 130 * mm], ["TAREA", "APROBADO", "MARCADOS", "NOTA"]):
    d.text(a, y - 4.2 * mm, hd, "DB", 6.2, WHITE)
y -= 6.2 * mm
for i, (t, ok, bad, note) in enumerate(cmp):
    hh = 7.4 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F8F8F8")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.text(M + 2 * mm, y - 4.6 * mm, t, "DB", 7.2, INK)
    d.text(M + 46 * mm, y - 4.6 * mm, ok, "DB", 7.0, GREEN)
    d.text(M + 72 * mm, y - 4.6 * mm, bad, "D", 7.0, RED)
    for k, l2 in enumerate(wrap(note, "D", 6.6, W - M - (M + 130 * mm) - 2 * mm)):
        d.text(M + 130 * mm, y - 4.6 * mm - k * 3 * mm, l2, "D", 6.6, SOFT)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 7 * mm
y = d.text(M, y, "La regla práctica", "DB", 9.4, INK)
y -= 4.6 * mm
y = d.para(M, y, "Graba hasta terminar la tarea, no hasta llenar el tiempo. Un video de 6 a 12 minutos con la tarea "
                 "completa se aprueba; un video de 30 minutos sin final no. Si la tarea pide más de 20 minutos, "
                 "divídela en dos tareas distintas del catálogo, no en dos clips de la misma.", size=8.4, col=GRAY, lead=11)
d.safe(y); d.footer("Tope de la plataforma: 30 minutos por clip. Al llegar exacto, el clip se corta y queda sin cierre.")

# ================================================================= p9 reglas
d.end()
y = d.header("Las reglas")
y -= 11 * mm
y = d.text(M, y, "Las cinco reglas que evitan la marca", "DB", 16.5, INK)
y -= 5.4 * mm
y = d.para(M, y, "Si cumples estas cinco, la etiqueta «Cuestión crítica» deja de aplicar. No son consejos generales: "
                 "cada una responde a algo de tus 24 videos.", size=8.8, lead=12)
y -= 5 * mm
reglas = [
    ("Una tarea, una vez al día", "Nunca repitas la misma tarea en la misma franja. Si tienes que volver, que sea otro cuarto y con otra tarea en medio."),
    ("Termina la tarea dentro del video", "Los últimos 60 segundos, quieto, mostrando el resultado: la mesa montada, la cama tendida, el baño terminado."),
    ("Graba cerca: 40 a 60 cm de las manos", "Si la tarea se sale del cuadro, no existe para el revisor. Nada de grabar caminando por el pasillo."),
    ("Elige la tarea que estás haciendo", "Limpiar no es montar la mesa. Y si el baño ya está limpio, no hay tarea: elige otra cosa o espera a que esté sucio."),
    ("8 a 12 minutos, no 30", "Duración la que pida la tarea. Si llegas a 30:00 el clip se corta y se queda sin cierre."),
]
for i, (t, s) in enumerate(reglas):
    hh = 18 * mm
    c.setFillColor(colors.HexColor("#FAFAFA") if i % 2 == 0 else WHITE)
    c.roundRect(M, y - hh, W - 2 * M, hh - 1.4 * mm, 3, fill=1, stroke=0)
    c.setFillColor(INK); c.roundRect(M, y - hh, 8 * mm, hh - 1.4 * mm, 3, fill=1, stroke=0)
    d.text(M + 2.8 * mm, y - (hh - 1.4 * mm) / 2 - 3.4, str(i + 1), "DB", 12.5, LIME)
    d.text(M + 12 * mm, y - 5.6 * mm, t, "DB", 9.2, INK)
    d.para(M + 12 * mm, y - 10.6 * mm, s, size=7.9, col=GRAY, maxw=W - 2 * M - 16 * mm, lead=9.9)
    y -= hh + 1.6 * mm

y -= 2 * mm
d.box(M, y, W - 2 * M, 24 * mm, INK)
d.text(M + 6 * mm, y - 6 * mm, "QUÉ ESPERAR", "DB", 6.6, LIME)
d.para(M + 6 * mm, y - 12 * mm,
       "Con estas cinco reglas el clip vuelve al patrón de los 7 que sí se aprobaron: una tarea, completa, cerca, "
       "una sola vez. Si después de dos días grabando así la cuenta sigue marcada, ya no es contenido: "
       "hay que pedir revisión de cuenta, no de video.", size=8.3, col=WHITE, maxw=W - 2 * M - 12 * mm, lead=10.6)
d.safe(y - 26 * mm); d.footer("Documento formativo. No contiene sanciones: explica el criterio de la plataforma y cómo cumplirlo.")

# ================================================================= p10 guion
d.end()
y = d.header("Cómo grabar la próxima vez")
y -= 11 * mm
y = d.text(M, y, "Un video que se aprueba, paso a paso", "DB", 15.5, INK)
y -= 5.4 * mm
y = d.para(M, y, "Este es el guion de una grabación de ejemplo: baño limpio y ordenado, 11 minutos. Sirve para cualquier "
                 "tarea del catálogo.", size=8.8, lead=12)
y -= 5 * mm

guion = [
    ("00:00", "Antes de grabar", "Mira el baño y confirma que hay trabajo por hacer. Si ya está limpio, no grabes: elige otra tarea o espera.", LIME, DARK),
    ("00:10", "Cámara y encuadre", "Soporte de cabeza bien puesto. Comprueba en la vista previa que se ve el lavamanos y tus dos manos.", LIME, DARK),
    ("00:20", "Empieza por el desorden", "Recoge toallas y objetos del piso. Este es el «antes»: el revisor tiene que ver que había algo que hacer.", LIME, DARK),
    ("01:00", "Trabaja por zonas", "Lavamanos, luego ducha, luego inodoro, luego piso. Una zona a la vez, sin volver a la anterior.", LIME, DARK),
    ("06:00", "Acércate al detalle", "Al limpiar grifería y bordes, baja la mirada al punto exacto: 40 a 60 cm de las manos.", LIME, DARK),
    ("09:00", "El cierre", "Deja de limpiar y muestra el baño terminado: un barrido lento del lavamanos y del piso, sin hablar.", colors.HexColor("#1F4D1F"), WHITE),
    ("10:30", "Últimos segundos", "Quédate quieto dos segundos con el baño limpio en cuadro. Ahí termina el video. No lo alargues.", GREEN, WHITE),
]
for t, tit, txt, bg, fg in guion:
    hh = 17 * mm
    c.setFillColor(bg); c.roundRect(M, y - hh, 21 * mm, hh - 1.2 * mm, 2, fill=1, stroke=0)
    d.text(M + 3 * mm, y - 7 * mm, t, "DB", 9.4, fg)
    yy = d.text(M + 25 * mm, y - 5.4 * mm, tit, "DB", 8.8, INK)
    d.para(M + 25 * mm, y - 10.4 * mm, txt, size=7.9, col=GRAY, maxw=W - 2 * M - 27 * mm, lead=9.8)
    y -= hh + 1.4 * mm

y -= 2 * mm
d.safe(y)
y = d.text(M, y, "Dos videos así valen más que doce como los del 26", "DB", 9.2, INK)
y -= 4.6 * mm
d.para(M, y, "El 26 de noviembre subiste 234 minutos y no se aprobó ninguno. Con este guion, 22 minutos en dos tareas "
             "distintas tienen muchas más probabilidades de aprobarse.", size=8.2, col=GRAY, maxw=W - 2 * M, lead=10.6)
d.safe(y); d.footer("Guion de ejemplo sobre una tarea del catálogo. Ajusta los tiempos a la tarea que grabes.")

# ================================================================= p11 checklist
d.end()
y = d.header("Antes de subir")
y -= 11 * mm
y = d.text(M, y, "Lista de control: 10 puntos", "DB", 16.5, INK)
y -= 5.4 * mm
y = d.para(M, y, "Pasa esta lista antes de dar a subir. Si algo falla, vuelve a grabar: un video marcado cuesta más que "
                 "un minuto de comprobación.", size=8.8, lead=12)
y -= 6 * mm

check = [
    ("La tarea estaba realmente pendiente", "El baño estaba sucio, la cama estaba sin tender, la mesa estaba sin montar."),
    ("Es la tarea que voy a declarar en la app", "No estoy limpiando con la tarea «montar la mesa»."),
    ("No he grabado esta misma tarea hoy", "Ni en el mismo cuarto ni en la misma franja horaria."),
    ("La tarea entera cabe en el video", "Empieza cuando no estaba hecha y termina cuando está hecha."),
    ("Los últimos 60 segundos muestran el resultado", "Quieto, con la tarea terminada en cuadro."),
    ("Se ven mis dos manos trabajando", "Sin brazos cruzados, sin mover cosas sin tocarlas."),
    ("La cámara está cerca de la acción", "A 40–60 cm. Si me alejo, la tarea se pierde."),
    ("No hay ratos caminando o sin hacer nada", "Ni pasillos, ni esperas, ni idas y venidas a otra habitación."),
    ("Dura entre 8 y 12 minutos, no 30", "Y si la tarea es corta, 5 minutos están bien."),
    ("No sale nada íntimo ni otras personas", "Sólo mis manos y la tarea. Camiseta puesta."),
]
for i, (t, s) in enumerate(check):
    hh = 14.6 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#FAFAFA")); c.rect(M, y - hh, W - 2 * M, hh * 0.95, fill=1, stroke=0)
    c.setStrokeColor(INK); c.setLineWidth(1.1)
    c.rect(M + 2 * mm, y - 6.6 * mm, 4.4 * mm, 4.4 * mm, fill=0, stroke=1)
    d.text(M + 10 * mm, y - 5 * mm, t, "DB", 8.6, INK)
    d.text(M + 10 * mm, y - 9.8 * mm, s, "D", 7.6, GRAY)
    y -= hh
d.safe(y)
y -= 2 * mm
d.box(M, y, W - 2 * M, 15 * mm, GREENBG)
d.text(M + 5 * mm, y - 6 * mm, "Regla de oro", "DB", 8.2, GREEN)
d.text(M + 5 * mm, y - 11 * mm, "Si dudas de un punto, no subas el video. Grábalo otra vez.", "D", 8.2, colors.HexColor("#3A4A22"))
y -= 20 * mm
d.safe(y)
d.text(M, y, "En la página siguiente están los seis errores de la semana, con su corrección al lado.", "D", 8, GRAY)
d.safe(y - 17 * mm); d.footer("Diez comprobaciones de 10 segundos cada una: menos tiempo que volver a grabar un clip marcado.")

# ================================================================= p12 no hagas / haz
d.end()
y = d.header("Lo que hacías y lo que hay que hacer")
y -= 11 * mm
y = d.text(M, y, "Los seis errores, con su corrección", "DB", 15, INK)
y -= 5.4 * mm
y = d.para(M, y, "Cada fila es algo que aparece en tus videos del 25 al 27 de noviembre, y cómo se hace bien.", size=8.8, lead=12)
y -= 5 * mm

pares = [
    ("Grabar el baño 4 veces en la misma tarde", "Una vez por día. Si hace falta más, otro baño u otra tarea."),
    ("Grabar 28 minutos de plantas", "6 a 8 minutos: rociar, limpiar hojas y mostrar el resultado."),
    ("Grabar de pie, con la cama a lo lejos", "Acercarse a la cama: la sábana y las manos en cuadro."),
    ("Limpiar sillas con la tarea «poner la mesa»", "Elegir «limpieza» o montar la mesa de verdad."),
    ("Terminar el clip con la mesa vacía", "Cerrar con la mesa montada y servida."),
    ("Llegar a 30:00 y que se corte", "Cerrar antes: 8 a 12 minutos con el final incluido."),
]
c.setFillColor(INK); c.rect(M, y - 6.4 * mm, W - 2 * M, 6.4 * mm, fill=1, stroke=0)
d.text(M + 2 * mm, y - 4.3 * mm, "LO QUE APARECE EN TUS VIDEOS", "DB", 6.2, colors.HexColor("#E7A79A"))
d.text(M + 96 * mm, y - 4.3 * mm, "CÓMO SE HACE", "DB", 6.2, colors.HexColor("#CFE79A"))
y -= 6.4 * mm
for i, (mal, bien) in enumerate(pares):
    hh = 17 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#FBF8F7")); c.rect(M, y - hh, W - 2 * M, hh * 0.94, fill=1, stroke=0)
    d.text(M + 2 * mm, y - 5 * mm, "✕", "DB", 8, RED)
    d.para(M + 7 * mm, y - 5 * mm, mal, size=7.8, col=colors.HexColor("#7A3627"),
           maxw=84 * mm, lead=9.4)
    d.text(M + 96 * mm, y - 5 * mm, "✓", "DB", 8, GREEN)
    d.para(M + 101 * mm, y - 5 * mm, bien, size=7.8, col=colors.HexColor("#33501F"),
           maxw=W - M - (M + 101 * mm) - 2 * mm, lead=9.4)
    y -= hh
d.safe(y)
y -= 2 * mm
y = d.text(M, y, "Y lo que sí hacías bien", "DB", 9.4, GREEN)
y -= 4.6 * mm
y = d.para(M, y, "La cámara nunca se cayó, la imagen nunca salió oscura y el encuadre siempre mostró tus manos. Eso no hay que "
                 "cambiarlo: sólo hay que grabar menos veces, más cerca y hasta terminar.", size=8.3, col=GRAY, lead=10.8)
d.safe(y); d.footer("Cada corrección se apoya en un cuadro de tus propios videos o en un video aprobado de la misma cuenta.")

# ================================================================= p13 anexo
d.end()
y = d.header("Anexo")
y -= 11 * mm
y = d.text(M, y, "Las 24 sesiones marcadas", "DB", 14, INK)
y -= 4.6 * mm
y = d.para(M, y, "Del 23 al 30 de noviembre. Todas con la misma etiqueta y sin excepción.", size=8, col=GRAY, lead=10.4)
y -= 4 * mm
colx = [M + 1.5 * mm, M + 22 * mm, M + 34 * mm, M + 108 * mm, M + 132 * mm]
c.setFillColor(INK); c.rect(M, y - 6 * mm, W - 2 * M, 6 * mm, fill=1, stroke=0)
for a, hd in zip(colx, ["FECHA", "HORA", "TAREA", "DURACIÓN", ""]):
    d.text(a, y - 4 * mm, hd, "DB", 6.0, WHITE)
y -= 6 * mm
for i, s in enumerate(sorted(SES, key=lambda z: fh(z["recorded_at"]))):
    hh = 5.5 * mm
    t = fh(s["recorded_at"])
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F8F8F8")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.text(colx[0], y - 3.9 * mm, t.strftime("%d %b"), "D", 6.8, SOFT)
    d.text(colx[1], y - 3.9 * mm, t.strftime("%H:%M"), "DB", 6.8, INK)
    d.text(colx[2], y - 3.9 * mm, s["task"], "D", 6.8, INK)
    d.text(colx[3], y - 3.9 * mm, dur_txt(s["duration_min"]), "D", 6.8,
           RED if s["duration_min"] >= 29.99 else GRAY)
    if s["duration_min"] < 2:
        d.text(colx[4], y - 3.9 * mm, "muy corto", "DB", 6.2, RED)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 4.6 * mm
d.text(M, y, "24 sesiones · 467 minutos · 0 aprobadas", "DB", 8, INK)
y -= 6 * mm
d.para(M, y, "Los 7 videos aprobados de la misma cuenta y las mismas tareas se usaron como control: "
             "Hand Washing (20-nov, 4,7 min), Kitchen (21-nov, 28,7), Bathroom (22-nov, 24,1), Mesa (24-nov, 14,5), "
             "Plant Care (25-nov, 6,7), Folding (25-nov, 20,0) y Sábanas (26-nov, 3,6).",
       size=7.6, col=GRAY, maxw=W - 2 * M, lead=9.8)
d.safe(y); d.footer("Fuente: manifiesto de la plataforma, 28 de noviembre de 2026, 10:40 (UTC −4).")

d.end()
c.save()

# ================================================================= verificación
raw = open(OUT, "rb").read()
bad = raw.count(b"\xef\xbf\xbd")
print("bytes:", len(raw), "| EF BF BD:", bad)
assert bad == 0, "El PDF contiene caracteres de reemplazo"
ctrl = 0
for m in re.finditer(rb"stream\r?\n", raw):
    st = m.end(); en = raw.find(b"endstream", st)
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
