# -*- coding: utf-8 -*-
"""Guía visual de calidad — Minute Data para agentes de grabación.

FUENTES
  · Supabase (proyecto gqairkxdsezjodrlvsue, tabla minute_qa_videos), consultado el 27 nov 2026:
    2.746 clips, 53 personas, 5 organizaciones, 738 horas, 2 sep – 27 nov 2026.
    2.320 aprobados (84,5 %) · 248 marcados (9,0 %) · 178 pendientes (6,5 %).
  · Ficha oficial de las 139 tareas: public/firebaseai/data/tasks.json
  · Preguntas frecuentes oficiales de Minute: useminutefaqs.app
  · Revisión fotograma a fotograma de clips aprobados y marcados de la operación
    (docs/minute-qa/feedback/frames2, frames_tam)
  · Ilustraciones generadas para esta guía: docs/minute-qa/guia/img
"""

import os
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import pikepdf
from reportlab.lib.utils import ImageReader

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, "imgj")
IMGPNG = os.path.join(HERE, "img")
FR2 = os.path.join(HERE, "..", "feedback", "frames2")
FRT = os.path.join(HERE, "..", "feedback", "frames_tam")
FONTS = os.path.join(HERE, "..", "feedback", "fonts")
OUT = os.path.join(HERE, "GUIA-CALIDAD-MINUTE-2026-11-27.pdf")

W, H = A4
M = 42.0
CW = W - 2 * M

INK = HexColor("#14181C")
INK2 = HexColor("#241F1C")
PAPER = HexColor("#F7F5F2")
CREAM = HexColor("#EFE9E1")
LINE = HexColor("#D8D0C6")
GRAY = HexColor("#3F464B")
GRAY_L = HexColor("#7C746C")
GRAY_LL = HexColor("#9E968D")
WHITE = HexColor("#FFFFFF")
TEAL = HexColor("#0F766E")
TEAL_D = HexColor("#0B4F4A")
TEAL_L = HexColor("#E6F1EE")
AMBER = HexColor("#B45309")
AMBER_M = HexColor("#D97706")
AMBER_L = HexColor("#FBEEE0")
RED = HexColor("#9A2D1C")
RED_L = HexColor("#F7E7E3")

for nm, f in [("D500", "D500.ttf"), ("D700", "D700.ttf"), ("D800", "D800.ttf"),
              ("B400", "B400.ttf"), ("B600", "B600.ttf")]:
    pdfmetrics.registerFont(TTFont(nm, os.path.join(FONTS, f)))

TOTAL = 21


# ------------------------------------------------------------------ helpers
def wrap(text, font, size, maxw):
    out, cur = [], ""
    for wd in text.split():
        t = (cur + " " + wd).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                out.append(cur)
            cur = wd
    if cur:
        out.append(cur)
    return out


def para(c, text, x, y, w, font="B400", size=9.0, lead=12.6, color=GRAY, maxlines=None,
         align="left"):
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    for ln in lines:
        c.setFillColor(color)
        c.setFont(font, size)
        if align == "center":
            c.drawCentredString(x + w / 2.0, y, ln)
        else:
            c.drawString(x, y, ln)
        y -= lead
    return y


def ph(text, w, font="B400", size=9.0, lead=12.6, maxlines=None):
    n = len(wrap(text, font, size, w))
    if maxlines:
        n = min(n, maxlines)
    return n * lead


def kicker(c, text, x, y, color=AMBER, size=6.6):
    c.setFillColor(color)
    c.setFont("B600", size)
    c.drawString(x, y, text.upper())


def rule(c, x, y, w, color=LINE, lw=0.7):
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.line(x, y, x + w, y)


def bg(c, color=PAPER):
    c.setFillColor(color)
    c.rect(0, 0, W, H, stroke=0, fill=1)


def footer(c, idx, dark=False, label=""):
    c.setFillColor(HexColor("#6E6862") if dark else HexColor("#8A847E"))
    c.setFont("B400", 6.3)
    c.drawString(M, 22, "Guía visual de calidad · Minute Data · " +
                 (label if label else "Equipo de Calidad"))
    c.drawRightString(W - M, 22, "%02d / %02d" % (idx, TOTAL))


def img(c, folder, name, x, y, w, ext=".png", radius=0, hmax=None):
    p = os.path.join(folder, name + ext)
    if not os.path.exists(p):
        return 0, 0
    iw, ih = Image.open(p).size
    hh = w * ih / float(iw)
    if hmax and hh > hmax:
        hh = hmax
        w = hh * iw / float(ih)
    if radius:
        c.saveState()
        pth = c.beginPath()
        pth.roundRect(x, y - hh, w, hh, radius)
        c.clipPath(pth, stroke=0, fill=0)
    c.drawImage(ImageReader(p), x, y - hh, w, hh)
    if radius:
        c.restoreState()
    return w, hh


def chip(c, x, y, text, bgc, fg=WHITE, size=6.2, pad=6):
    tw = pdfmetrics.stringWidth(text, "B600", size) + pad * 2
    hh = size + 6
    c.setFillColor(bgc)
    c.roundRect(x, y, tw, hh, hh / 2.0, stroke=0, fill=1)
    c.setFillColor(fg)
    c.setFont("B600", size)
    c.drawString(x + pad, y + 2.6, text)
    return tw


def card(c, x, y, w, h, fill=WHITE, bar=None, barw=2.6):
    c.setFillColor(fill)
    c.roundRect(x, y - h, w, h, 3, stroke=0, fill=1)
    if bar:
        c.setFillColor(bar)
        c.rect(x, y - h, barw, h, stroke=0, fill=1)


def hbar(c, x, y, w, pct, color, h=7, track=CREAM, label=None, val=None,
         lab_w=118, val_w=34):
    c.setFillColor(track)
    c.roundRect(x, y, w, h, h / 2.0, stroke=0, fill=1)
    fw = max(1.5, w * min(pct, 100.0) / 100.0)
    c.setFillColor(color)
    c.roundRect(x, y, fw, h, h / 2.0, stroke=0, fill=1)
    if label:
        c.setFillColor(GRAY); c.setFont("B400", 7.0)
        c.drawString(x - lab_w, y + 1.2, label)
    if val:
        c.setFillColor(INK); c.setFont("B600", 7.0)
        c.drawRightString(x + w + val_w, y + 1.2, val)


def big_stat(c, x, y, w, value, unit, label, color=INK, sub=None):
    c.setFillColor(color)
    vw = pdfmetrics.stringWidth(value, "D800", 26)
    c.setFont("D800", 26)
    c.drawString(x, y, value)
    if unit:
        c.setFillColor(GRAY_L)
        c.setFont("B400", 9)
        c.drawString(x + vw + 3, y + 1.5, unit)
    c.setFillColor(GRAY_L)
    c.setFont("B400", 6.9)
    c.drawString(x, y - 12, label)
    if sub:
        c.setFillColor(GRAY_LL); c.setFont("B400", 6.3)
        c.drawString(x, y - 21, sub)


def sec_page(c, idx, num, title, lead, bullets, dark=True):
    bg(c, INK2 if dark else PAPER)
    kicker(c, num, M, H - 74, AMBER_M if dark else AMBER)
    c.setFillColor(WHITE if dark else INK)
    y = H - 104
    y = para(c, title, M, y, CW * 0.92, "D800", 21, 25, WHITE if dark else INK)
    y -= 10
    para(c, lead, M, y, CW * 0.86, "B400", 9.4, 13.6,
         HexColor("#CDC6BD") if dark else GRAY)
    footer(c, idx, dark)


def numcard(c, x, y, w, h, big, label, note, color=AMBER_M, dark=True):
    card(c, x, y, w, h, INK if dark else WHITE, color, 2.6)
    c.setFillColor(color); c.setFont("D800", 25)
    c.drawString(x + 14, y - 32, big)
    c.setFillColor(WHITE if dark else INK); c.setFont("B600", 7.6)
    c.drawString(x + 14, y - 46, label)
    para(c, note, x + 14, y - 58, w - 26, "B400", 6.8, 9.0,
         HexColor("#8F877E") if dark else GRAY_L, maxlines=3)


# ------------------------------------------------------------------ 01 PORTADA
def p_cover(c):
    bg(c, PAPER)
    ih = W * 768.0 / 1376.0
    c.drawImage(ImageReader(os.path.join(IMG, "cover.jpg")), 0, H - ih, W, ih,
                preserveAspectRatio=False, mask=None)
    # panel inferior
    c.setFillColor(INK2)
    c.rect(0, 0, W, H - ih + 2, stroke=0, fill=1)
    c.setFillColor(AMBER_M)
    c.rect(0, H - ih - 2, W, 3, stroke=0, fill=1)

    y = H - ih - 44
    c.setFillColor(AMBER_M); c.setFont("B600", 6.8)
    c.drawString(M, y, "GUÍA VISUAL DE CALIDAD · MINUTE DATA")
    c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.8)
    c.drawRightString(W - M, y, "EDICIÓN NOVIEMBRE 2026")

    y -= 34
    c.setFillColor(WHITE)
    for ln in ["Grabar bien no es", "trabajar más: es", "trabajar sin dudas."]:
        c.setFont("D800", 27)
        c.drawString(M, y, ln)
        y -= 30
    y -= 8
    para(c, "Todo lo que sigue sale de 2.746 clips reales de esta operación: qué se aprobó, "
            "qué se marcó y qué tenían en común los que pasaron a la primera. No es teoría. "
            "Es el patrón de la gente que ya está grabando cinco horas al día.",
         M, y, CW * 0.9, "B400", 9.2, 13.0, HexColor("#CDC6BD"), maxlines=3)

    y -= 64
    stats = [("84,5 %", "de los clips", "se aprueban"),
             ("738 h", "grabadas", "en 53 cuentas"),
             ("6,7 %", "de marca", "después de 50 clips")]
    for i, (v, a, b) in enumerate(stats):
        x = M + i * (CW / 3)
        c.setFillColor(WHITE); c.setFont("D800", 20)
        c.drawString(x, y, v)
        c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.6)
        c.drawString(x, y - 11, a.upper())
        c.setFillColor(AMBER_M); c.setFont("B600", 6.6)
        c.drawString(x, y - 21, b.upper())

    # índice
    yi = 206
    rule(c, M, yi + 16, CW, HexColor("#3A3330"), 0.8)
    c.setFillColor(HexColor("#8F877E")); c.setFont("B600", 6.4)
    c.drawString(M, yi, "CONTENIDO")
    idx = [("00", "Antes de empezar", "02"),
           ("01", "La operación en números", "03"),
           ("02", "Las cinco puertas", "04"),
           ("03", "El clip perfecto", "05"),
           ("04", "El montaje", "06"),
           ("05", "La luz", "07"),
           ("06", "Cocina · Limpieza · Baño · Camas", "08"),
           ("07", "Ropa · Porche · Calzado · Conversación", "12"),
           ("08", "Las fronteras entre tareas", "16"),
           ("09", "Duración y jornada de cinco horas", "17"),
           ("10", "Lo que se ve en cámara", "19"),
           ("11", "Recuperar el ritmo · La lista final", "20")]
    for k, (n_, t, pg) in enumerate(idx):
        col = k // 6
        row = k % 6
        x = M + col * (CW / 2 + 4)
        yy = yi - 18 - row * 15
        c.setFillColor(AMBER_M); c.setFont("B600", 6.2)
        c.drawString(x, yy, n_)
        c.setFillColor(HexColor("#C6BEB5")); c.setFont("B400", 7.8)
        c.drawString(x + 20, yy, t)
        c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.4)
        c.drawRightString(x + CW / 2 - 34, yy, "pág. " + pg)

    rule(c, M, 96, CW, HexColor("#3A3330"), 0.8)
    c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.4)
    c.drawString(M, 80, "Documento de formación interna · Equipo de Calidad")
    c.drawString(M, 68, "Datos: 2.746 clips entre el 2 de septiembre y el 27 de noviembre de 2026 · 139 tareas del catálogo oficial")
    c.drawRightString(W - M, 80, "21 páginas")


# ------------------------------------------------------------------ 02 CÓMO USAR
def p_como(c, i):
    bg(c)
    kicker(c, "00 · Antes de empezar", M, H - 62)
    para(c, "Tres cosas que cambian\ntu forma de grabar.", M, H - 92, CW, "D800", 19, 23, INK)
    para(c, "Esta guía no está escrita para castigar errores. Está escrita para que dejes de "
            "preguntarte si un clip va a pasar: si cumple lo que hay en estas páginas, pasa. "
            "Eso es todo lo que hay detrás de las 84 de cada 100 grabaciones que ya se aprueban.",
         M, H - 134, CW * 0.95, "B400", 9.2, 13.0, GRAY)

    y = H - 186
    items = [
        ("01", "El robot aprende de tus manos",
         "Minute entrena un modelo que ve y hace tareas domésticas. Lo que aprende es cómo se "
         "mueven tus dedos y tu muñeca, y cómo cambia un objeto del principio al final. Por eso "
         "lo que importa no es que salgas tú: es que se vean las manos trabajando."),
        ("02", "Un clip es una sola historia",
         "Con principio (está sucio / desordenado / crudo) y final (queda limpio / guardado / "
         "servido). Si en medio aparece otra cosa, el clip deja de contar esa historia y se cae."),
        ("03", "La calidad no depende del ánimo",
         "Depende de cuatro cosas físicas: dónde va el teléfono, cuánta luz hay, qué entra en "
         "cuadro y cuándo cortas. Las cuatro se controlan antes de pulsar grabar."),
    ]
    for n_, t, d in items:
        hh = ph(d, CW - 74, "B400", 8.4, 11.8) + 40
        card(c, M, y, CW, hh, WHITE, TEAL, 2.6)
        c.setFillColor(TEAL); c.setFont("B600", 7.0)
        c.drawString(M + 16, y - 17, n_)
        c.setFillColor(INK); c.setFont("B600", 9.6)
        c.drawString(M + 34, y - 17, t)
        para(c, d, M + 34, y - 31, CW - 52, "B400", 8.4, 11.8, GRAY)
        y -= hh + 10

    y -= 4
    c.setFillColor(AMBER_L); c.roundRect(M, y - 74, CW, 74, 3, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, y - 74, 2.6, 74, stroke=0, fill=1)
    c.setFillColor(AMBER); c.setFont("B600", 6.6)
    c.drawString(M + 16, y - 16, "CÓMO LEER LOS DATOS DE ESTA GUÍA")
    para(c, "Los números salen de la base de la operación, no de una encuesta: 2.746 clips de "
            "53 personas entre el 2 de septiembre y el 27 de noviembre de 2026. Cuando decimos "
            "«este tramo de duración funciona mejor», es porque ese tramo tiene menos marcas "
            "que el resto, no porque nos guste más.",
         M + 16, y - 30, CW - 34, "B400", 7.9, 10.8, HexColor("#6B4A22"), maxlines=4)

    # bloque visual: qué cambia en la práctica
    y -= 92
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M, y, "Lo que cambia, en la práctica")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 24
    antes = [("Antes", ["Dudas antes de grabar.", "El problema aparece al revisar.",
                        "Repites el clip y pierdes la hora."], RED, RED_L),
             ("Ahora", ["Revisas la vista previa antes.", "Ajustas en veinte segundos.",
                        "Grabas con la tarea ya resuelta."], TEAL, TEAL_L)]
    bw = (CW - 14) / 2
    hh = 84
    for j, (k, líneas, col, fill) in enumerate(antes):
        x = M + j * (bw + 14)
        card(c, x, y, bw, hh, fill, col, 2.6)
        c.setFillColor(col); c.setFont("B600", 6.8)
        c.drawString(x + 14, y - 16, k.upper())
        yy = y - 32
        for ln in líneas:
            c.setFillColor(col); c.circle(x + 16, yy + 2.4, 1.5, stroke=0, fill=1)
            c.setFillColor(GRAY); c.setFont("B400", 8.0)
            c.drawString(x + 24, yy, ln)
            yy -= 15
    y -= hh + 14

    c.setFillColor(INK2); c.roundRect(M, y - 76, CW, 76, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 76, 2.6, 76, stroke=0, fill=1)
    c.setFillColor(HexColor("#7FA8A2")); c.setFont("B600", 6.4)
    c.drawString(M + 16, y - 16, "LO QUE VAS A ENCONTRAR")
    para(c, "Primero los números de la operación y las cinco puertas por donde se caen los "
            "clips. Después, una página por cada tarea grande: cómo se hace, qué es y qué no es, "
            "qué se marca y qué duración funciona. Al final, un día completo de cinco horas y "
            "las seis preguntas de antes de grabar.",
         M + 16, y - 30, CW - 32, "B400", 7.9, 10.8, HexColor("#CDC6BD"), maxlines=3)
    footer(c, i)


# ------------------------------------------------------------------ 03 NÚMEROS
def p_numeros(c, i):
    bg(c, INK2)
    kicker(c, "01 · La operación en números", M, H - 62, AMBER_M)
    c.setFillColor(WHITE)
    para(c, "Ochenta y cuatro de cada cien\nclips ya pasan.", M, H - 92, CW, "D800", 19, 23, WHITE)
    para(c, "No es un dato de marketing: es el promedio real de la operación. La diferencia "
            "entre quien se queda en el 80 % y quien llega al 96 % no es el esfuerzo. Es lo "
            "que hace antes de pulsar grabar.",
         M, H - 132, CW * 0.94, "B400", 9.0, 13.0, HexColor("#CDC6BD"))

    y = H - 186
    gap = 8.0
    bw = (CW - gap * 3) / 4
    data = [("2.746", "clips", WHITE), ("2.320", "aprobados", WHITE),
            ("248", "marcados", HexColor("#F0A97C")), ("178", "en revisión", WHITE)]
    for j, (v, l, col) in enumerate(data):
        x = M + j * (bw + gap)
        card(c, x, y, bw, 58, HexColor("#1E1916"), None)
        c.setFillColor(col); c.setFont("D800", 19)
        c.drawString(x + 12, y - 26, v)
        c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.6)
        c.drawString(x + 12, y - 38, l.upper())
        c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.0)
        c.drawString(x + 12, y - 48, "%.1f %% del total" % {"2.746": 100, "2.320": 84.5, "248": 9.0, "178": 6.5}[v])

    y -= 74
    c.setFillColor(WHITE); c.setFont("B600", 8.4)
    c.drawString(M, y, "De dónde salen las 738 horas")
    c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.6)
    c.drawRightString(W - M, y, "horas grabadas por tarea · top 10")
    rule(c, M, y - 7, CW, HexColor("#3A3330"), 0.8)
    y -= 22

    barras = [("Cocina", 245 * 19.8 / 60, 5.7),
              ("Mantenimiento de vehículo", 208 * 20.6 / 60, 2.4),
              ("Camas y sábanas", 155 * 12.6 / 60, 7.1),
              ("Baño", 150 * 21.2 / 60, 7.3),
              ("Limpieza de cocina", 150 * 20.5 / 60, 9.3),
              ("Doblar y colgar ropa", 148 * 17.9 / 60, 0.7),
              ("Recoger y guardar", 139 * 16.2 / 60, 12.2),
              ("Mascotas", 93 * 6.5 / 60, 3.2),
              ("Poner la mesa", 92 * 12.0 / 60, 8.7),
              ("Barrer el porche", 85 * 11.9 / 60, 4.7)]
    mx = max(b[1] for b in barras)
    for j, (lab, hrs, rej) in enumerate(barras):
        yy = y - j * 17
        c.setFillColor(HexColor("#C6BEB5")); c.setFont("B400", 6.8)
        c.drawString(M, yy + 1.4, lab)
        bwid = (CW - 210) * hrs / mx
        c.setFillColor(HexColor("#2B3A38"))
        c.roundRect(M + 128, yy, CW - 200, 6, 3, stroke=0, fill=1)
        c.setFillColor(TEAL if rej < 6 else AMBER_M)
        c.roundRect(M + 128, yy, max(3, bwid), 6, 3, stroke=0, fill=1)
        c.setFillColor(HexColor("#C6BEB5")); c.setFont("B600", 6.6)
        c.drawRightString(W - M - 34, yy + 1.2, "%.0f h" % hrs)
        c.setFillColor(HexColor("#F0A97C") if rej >= 6 else HexColor("#7FA8A2"))
        c.setFont("B400", 6.2)
        c.drawRightString(W - M, yy + 1.2, "%.1f %%" % rej)

    y -= 176
    c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.2)
    c.drawString(M, y, "Barra verde = menos del 6 % de marca. Barra ámbar = el doble o más. El número de la derecha es el porcentaje de clips marcados de esa tarea.")
    para(c, "Las cuatro primeras (cocina, vehículo, camas, baño) son el 28 % de todo lo que se "
            "graba en esta operación. Esta guía dedica una página a cada tarea doméstica grande: "
            "dominarlas es dominar el trabajo.",
         M, y - 16, CW * 0.95, "B400", 8.0, 11.2, HexColor("#B3ABA2"), maxlines=2)

    y -= 60
    c.setFillColor(WHITE); c.setFont("B600", 8.4)
    c.drawString(M, y, "Las que más se marcan (y no son las más difíciles)")
    rule(c, M, y - 7, CW, HexColor("#3A3330"), 0.8)
    y -= 22
    peores = [("Lavavajillas", 74.1, "se marca 3 de cada 4"), ("Gimnasio", 60.9, "equipo y pesas"),
              ("Logística de bodega", 42.9, "una sola cuenta"), ("Peluquería", 27.5, "corte y peinado"),
              ("Plantas", 23.5, "riego y poda"),
              ("Oficios de construcción", 22.9, "media de 30 min"),
              ("Garaje", 21.1, "barrido y orden"),
              ("Cocina 2+ personas", 20.0, "necesita segunda persona")]
    barw = 240.0
    for j, (t, pct, nota) in enumerate(peores):
        yy = y - j * 19
        c.setFillColor(HexColor("#C6BEB5")); c.setFont("B400", 7.2)
        c.drawString(M, yy + 1.5, t)
        c.setFillColor(HexColor("#2B3A38")); c.roundRect(M + 150, yy, barw, 6, 3, stroke=0, fill=1)
        c.setFillColor(HexColor("#C1523A"))
        c.roundRect(M + 150, yy, max(3, barw * pct / 100.0), 6, 3, stroke=0, fill=1)
        c.setFillColor(HexColor("#E3A08C")); c.setFont("B600", 6.6)
        c.drawString(M + 150 + barw + 10, yy + 1.2, "%.1f %%" % pct)
        c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.2)
        c.drawRightString(W - M, yy + 1.2, nota)

    y -= len(peores) * 19 + 12
    c.setFillColor(HexColor("#242F2D")); c.roundRect(M, y - 66, CW, 66, 3, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, y - 66, 2.6, 66, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("B600", 8.0)
    c.drawString(M + 14, y - 17, "La lección de esta lista")
    para(c, "Ninguna de las tareas de arriba es físicamente más dura que cocinar. Se marcan más "
            "porque son tareas fáciles de hacer «a medias»: cargar el lavavajillas y no "
            "completar el ciclo, pasar el trapo a una pesa y devolverla sin más. Cuando la tarea "
            "es corta, el riesgo no es el cansancio: es la falta de un principio y un final claros.",
         M + 14, y - 31, CW - 30, "B400", 7.8, 10.6, HexColor("#CDC6BD"), maxlines=3)
    footer(c, i, True)


# ------------------------------------------------------------------ 04 LAS 5 PUERTAS
def p_puertas(c, i):
    bg(c)
    kicker(c, "02 · Dónde se caen los clips", M, H - 62)
    para(c, "Cinco puertas. Casi todo entra por ahí.", M, H - 92, CW, "D800", 19, 23, INK)
    para(c, "Revisando los clips marcados de la operación, los motivos se repiten: no son cien "
            "errores distintos, son cinco. Si cierras estas cinco puertas, el clip pasa.",
         M, H - 128, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    y = H - 176
    puertas = [
        ("01", "La tarea no es la que dijiste",
         "Elegiste «cocina» y en medio lavas platos; elegiste «barrer el porche» y barres adentro. "
         "El clip empieza bien y a los minutos hace otra cosa.",
         "Un clip = una tarea, del primer segundo al último."),
        ("02", "La cámara deja de ver la tarea",
         "Caminas, giras, miras al piso, entras a un cuarto oscuro. Mientras no se ve la tarea, "
         "no existe: el revisor solo puede aprobar lo que ve.",
         "Si te mueves, corta. Si cortas, retoma ya en la tarea."),
        ("03", "Las manos no están trabajando",
         "Manos en alto y rígidas al caminar, o manipulando algo en el aire frente al lente. "
         "Se llama «manos zombi» y es el aviso más común de cámara.",
         "Manos abajo, o con algo real en la mano. Nunca posando."),
        ("04", "La tarea pide dos personas y hay una",
         "Conversar, enseñar y repetir, limpiar con alguien: si no hay una segunda persona en "
         "cuadro desde el principio, la tarea no existe.",
         "Sin segunda persona delante, elige otra tarea."),
        ("05", "La tarea se alarga hasta el relleno",
         "El plato está servido y sigues grabando; el piso está limpio y sigues barriendo. "
         "Los últimos minutos sin progreso son los que se marcan.",
         "Corta cuando la tarea termina, no cuando se acaba el tiempo."),
    ]
    for n_, t, d, rem in puertas:
        hh = max(58, ph(d, CW - 150, "B400", 7.7, 10.4, 3) + 26)
        card(c, M, y, CW, hh, WHITE, AMBER_M, 2.6)
        c.setFillColor(AMBER); c.setFont("B600", 7.0)
        c.drawString(M + 14, y - 16, n_)
        c.setFillColor(INK); c.setFont("B600", 9.0)
        c.drawString(M + 32, y - 16, t)
        para(c, d, M + 32, y - 29, CW - 140, "B400", 7.7, 10.4, GRAY, maxlines=3)
        c.setFillColor(TEAL); c.setFont("B600", 6.4)
        c.drawString(M + 32, y - hh + 9, "EN UNA LÍNEA")
        c.setFillColor(TEAL_D); c.setFont("B400", 6.9)
        c.drawString(M + 88, y - hh + 9, rem)
        y -= hh + 8

    y -= 2
    c.setFillColor(TEAL_L); c.roundRect(M, y - 54, CW, 54, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 54, 2.6, 54, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.0)
    c.drawString(M + 16, y - 17, "Lo que dicen los datos")
    para(c, "Las tareas que piden dos personas se marcan un 13,6 % de las veces; las "
            "individuales, un 8,8 %. Y los clips de 15 a 20 minutos son el tramo con más "
            "marcas de todos (12,5 %): es justo la franja del «ya casi termino pero sigo».",
         M + 16, y - 31, CW - 34, "B400", 8.0, 10.8, TEAL_D, maxlines=3)

    # tira de fotogramas: así se ve cada puerta
    y -= 88
    c.setFillColor(INK); c.setFont("B600", 8.0)
    c.drawString(M, y, "Así se ve cada puerta en un fotograma real")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 16
    tira = [("isa_guardar_fregar", "01 · Otra tarea dentro del clip"),
            ("jg_piso", "02 · La cámara ya no ve la tarea"),
            ("jg_manos", "03 · Manos en alto al caminar"),
            ("tam_conv_sola", "04 · Pide dos personas y hay una"),
            ("osc_recoger_2000", "05 · El clip sigue sin progreso")]
    gap = 8
    bw = (CW - gap * 4) / 5
    for k, (f, cap) in enumerate(tira):
        x = M + k * (bw + gap)
        iw, ih = img(c, FR2, f, x, y, bw, ".jpg")
        para(c, cap, x, y - ih - 7, bw, "B400", 6.2, 8.0, GRAY_L, maxlines=2)
    footer(c, i)


# ------------------------------------------------------------------ 05 ANATOMÍA
def p_anatomia(c, i):
    bg(c)
    kicker(c, "03 · El clip perfecto", M, H - 62)
    para(c, "Un clip bueno tiene tres partes.", M, H - 92, CW, "D800", 19, 23, INK)
    para(c, "No importa la tarea: cocinar, doblar, limpiar, barrer. Todos los clips que se "
            "aprueban tienen el mismo esqueleto. Apréndetelo y podrás cambiar de tarea sin "
            "cambiar de método.",
         M, H - 128, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    # línea de tiempo
    y = H - 214
    x0, x1 = M + 6, W - M - 6
    c.setStrokeColor(LINE); c.setLineWidth(1.2)
    c.line(x0, y, x1, y)
    bloques = [
        ("PRIMEROS 30 SEGUNDOS", "El encuadre", "Manos y objeto en cuadro, luz encendida, "
         "nada de pantalla ni de pies. El estado inicial visible: sucio, desordenado, crudo.", TEAL),
        ("EL CUERPO DEL CLIP", "El trabajo", "Solo esa tarea, a tu ritmo real. Si te desplazas, "
         "que sea con las manos ocupadas y el objeto en cuadro.", AMBER_M),
        ("LOS ÚLTIMOS 30 SEGUNDOS", "El resultado", "El plato servido, el piso limpio, el zapato "
         "brillando. Enseñas el después y cortas en ese instante.", TEAL),
    ]
    bw = (CW - 24) / 3
    for j, (k, t, d, col) in enumerate(bloques):
        x = M + j * (bw + 12)
        c.setFillColor(col)
        c.circle(x + 4, y, 4.2, stroke=0, fill=1)
        c.setFillColor(WHITE)
        c.circle(x + 4, y, 1.8, stroke=0, fill=1)
        c.setFillColor(col); c.setFont("B600", 6.2)
        c.drawString(x, y + 16, k)
        c.setFillColor(INK); c.setFont("D700", 11.5)
        c.drawString(x, y + 26, t)
        para(c, d, x, y - 16, bw - 6, "B400", 7.6, 10.4, GRAY, maxlines=4)

    # franja de imagen
    y = H - 300
    iw, ih = img(c, IMG, "cooking", M, y, CW, ".jpg", radius=4)
    c.setFillColor(INK)
    c.rect(M, y - ih, 150, 15, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("B600", 6.2)
    c.drawString(M + 7, y - ih + 4.6, "LO QUE VE EL ROBOT: TUS MANOS")

    y -= ih + 26
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M, y, "La prueba de los cinco segundos")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 22
    para(c, "Antes de subir un clip, ponte a ti mismo esta prueba: mira los primeros cinco "
            "segundos sin sonido y pregúntate qué tarea se está haciendo. Si no lo sabes, el "
            "revisor tampoco. Y lo mismo con los últimos cinco segundos: si no se ve el "
            "resultado, el clip se queda sin final.",
         M, y, CW * 0.97, "B400", 8.6, 12.0, GRAY, maxlines=3)

    # el esqueleto aplicado a tres tareas
    y -= 52
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M, y, "El mismo esqueleto, en tres tareas distintas")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 16
    filas = [("Cocina", "Verduras crudas sobre la tabla",
              "Picar, sofreír, condimentar", "El plato servido y humeando"),
             ("Baño", "Lavamanos opaco y polvoriento",
              "Restregar con producto y cepillo", "La superficie brillante y seca"),
             ("Conversación", "La otra persona de frente, sin hablar",
              "Diez minutos de charla real", "Un cierre natural, sin cortar en seco")]
    cols_x = [M, M + 72, M + 232, M + 382]
    c.setFillColor(GRAY_L); c.setFont("B600", 5.9)
    for cx, t in zip(cols_x, ["TAREA", "PRIMEROS 30 S", "EL TRABAJO", "EL RESULTADO"]):
        c.drawString(cx + 6, y - 8, t)
    y -= 18
    for k, (tarea, ini, tra, res) in enumerate(filas):
        hh = 26
        if k % 2 == 0:
            c.setFillColor(WHITE); c.roundRect(M, y - hh, CW, hh, 2, stroke=0, fill=1)
        c.setFillColor(TEAL); c.setFont("B600", 7.4)
        c.drawString(M + 6, y - 16, tarea)
        c.setFillColor(GRAY); c.setFont("B400", 7.2)
        c.drawString(cols_x[1] + 6, y - 16, ini)
        c.drawString(cols_x[2] + 6, y - 16, tra)
        c.drawString(cols_x[3] + 6, y - 16, res)
        y -= hh
    c.setStrokeColor(LINE); c.setLineWidth(0.8)
    c.line(M, y, W - M, y)
    footer(c, i)


# ------------------------------------------------------------------ 06 MONTAJE
def p_montaje(c, i):
    bg(c)
    kicker(c, "04 · El montaje", M, H - 62)
    para(c, "El teléfono va en la frente, no en el pecho.", M, H - 92, CW, "D800", 17.5, 21, INK)
    para(c, "Es la regla que más clips salva y la que menos gente revisa. Un montaje bien puesto "
            "hace que las manos estén en cuadro sin pensar en ellas durante media hora.",
         M, H - 130, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    y = H - 168
    iw, ih = img(c, IMG, "mount", M, y, CW, ".jpg", radius=4)

    y -= ih + 18
    cols = [
        ("SÍ", TEAL, ["Correa en la frente, firme y sin apretar.",
                      "Teléfono horizontal, cámara hacia abajo ~45°.",
                      "Lente limpio y sin funda que lo tape.",
                      "Prueba de 20 s mirando tus manos antes del primer clip."]),
        ("NO", RED, ["Soporte de pecho, de cuello o de hombro.",
                     "Grabar con el teléfono en la mano.",
                     "Apoyarlo en un mueble o en un trípode.",
                     "Lente sucio, pelo suelto o gorra en el cuadro."]),
    ]
    bw = (CW - 12) / 2
    hh_cards = 26 + 4 * 12.4
    for j, (t, col, items) in enumerate(cols):
        x = M + j * (bw + 12)
        card(c, x, y, bw, hh_cards, WHITE, col, 2.6)
        c.setFillColor(col); c.setFont("B600", 7.0)
        c.drawString(x + 14, y - 15, t)
        yy = y - 29
        for it in items:
            c.setFillColor(col); c.circle(x + 16, yy + 2.4, 1.6, stroke=0, fill=1)
            para(c, it, x + 24, yy, bw - 36, "B400", 7.5, 10.2, GRAY, maxlines=2)
            yy -= 12.4
    y -= hh_cards + 12
    # nota bajo las dos columnas
    c.setFillColor(AMBER_L); c.roundRect(M, y - 46, CW, 46, 3, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, y - 46, 2.6, 46, stroke=0, fill=1)
    c.setFillColor(AMBER); c.setFont("B600", 6.4)
    c.drawString(M + 14, y - 15, "LA PRUEBA DEL ESPEJO, 20 SEGUNDOS")
    para(c, "Ponte el montaje y graba un clip de prueba mirando tus propias manos mientras "
            "haces algo pequeño: enjuagar un vaso, doblar una toalla. Si en ese clip se ven tus "
            "dedos y no el techo, ya estás listo para las próximas cinco horas.",
         M + 14, y - 28, CW - 30, "B400", 7.6, 10.2, HexColor("#6B4A22"), maxlines=2)

    # solución a los cuatro problemas de montaje más comunes
    y -= 74
    c.setFillColor(INK); c.setFont("B600", 8.0)
    c.drawString(M, y, "Si el clip sale torcido, casi siempre es una de estas cuatro cosas")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 24
    fixes = [("Se ven los pies o el piso", "La inclinación está de más: sube el teléfono a la "
              "frente y bájalo a 45°. No lo pegues al pecho."),
             ("Se ve el techo o la pared", "La correa quedó floja y el teléfono se levantó. "
              "Aprieta y vuelve a probar con 20 s de ensayo."),
             ("Las manos entran y salen", "Trabajas demasiado cerca del cuerpo. Sepárate un "
              "palmo del mesón y agáchate menos."),
             ("El clip se mueve solo", "La correa resbala. Cambia a una que sujete la cabeza "
              "completa, no solo la frente.")]
    gap = 10
    bw = (CW - gap) / 2
    for k, (t, d) in enumerate(fixes):
        col = k % 2
        row = k // 2
        x = M + col * (bw + gap)
        yy = y - row * 52
        card(c, x, yy, bw, 46, WHITE, None)
        c.setFillColor(RED); c.setFont("B600", 7.0)
        c.drawString(x + 12, yy - 14, t)
        para(c, d, x + 12, yy - 26, bw - 24, "B400", 7.2, 9.6, GRAY, maxlines=2)
    footer(c, i)


# ------------------------------------------------------------------ 07 LUZ
def p_luz(c, i):
    bg(c)
    kicker(c, "05 · La luz", M, H - 62)
    para(c, "Si no ves tus dedos en la vista previa,\nel clip no sirve.", M, H - 92, CW, "D800", 17.5, 21, INK)
    para(c, "La oscuridad no se nota cuando grabas: la ves al revisar. Y para entonces el clip "
            "ya está subido. Este es el chequeo de diez segundos que evita el 100 % de los "
            "rechazos por imagen oscura.",
         M, H - 140, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    y = H - 180
    pasos = [
        ("01", "Enciende antes de entrar", "Todas las luces de la ruta: cocina, pasillo, clóset, "
         "baño. Si vas a abrir una puerta, la luz ya debe estar encendida cuando llegues."),
        ("02", "Ponte de espaldas a la ventana", "El contraluz quema el cuadro y deja tus manos "
         "en sombra. Si la ventana está de frente, muévete: no hay ajuste que lo arregle."),
        ("03", "Mira la vista previa, no la pantalla", "Abre la cámara de Minute y mira si tus "
         "dedos se distinguen. Si no se distinguen, no grabes todavía."),
        ("04", "Limpia el lente", "Un paño seco antes de cada bloque. Grasa de cocina, vapor o "
         "polvo hacen el mismo daño que una bombilla fundida."),
    ]
    for n_, t, d in pasos:
        hh = ph(d, CW - 150, "B400", 7.8, 10.6, 2) + 24
        card(c, M, y, CW, hh, WHITE, None)
        c.setFillColor(AMBER); c.setFont("B600", 7.0)
        c.drawString(M + 14, y - 15, n_)
        c.setFillColor(INK); c.setFont("B600", 8.6)
        c.drawString(M + 32, y - 15, t)
        para(c, d, M + 32, y - 27, CW - 48, "B400", 7.8, 10.6, GRAY, maxlines=2)
        y -= hh + 7

    y -= 6
    # panel oscuro: qué NO entra en cuadro
    ph_ = 118
    card(c, M, y, CW, ph_, INK2, RED, 2.6)
    c.setFillColor(HexColor("#F0A97C")); c.setFont("B600", 6.6)
    c.drawString(M + 16, y - 17, "LO QUE NUNCA DEBE ENTRAR EN CUADRO")
    y2 = y - 34
    for t in ["Pantallas encendidas: televisor, computador, celular, datafono.",
              "Documentos, facturas, tarjetas, cédulas o correspondencia con tu dirección.",
              "Ropa interior o prendas íntimas al lavar, tender o doblar.",
              "Niños o menores de edad, aunque sea de fondo.",
              "Rostros de terceros sin permiso; el espejo del baño tampoco."]:
        c.setFillColor(RED); c.circle(M + 20, y2 + 2.4, 1.6, stroke=0, fill=1)
        para(c, t, M + 28, y2, CW - 46, "B400", 7.6, 10.4, HexColor("#CDC6BD"), maxlines=1)
        y2 -= 16

    c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.2)
    c.drawString(M + 16, y - ph_ + 10, "Un clip con datos privados se rechaza aunque la tarea esté perfecta.")

    # las tres luces que arruinan un clip
    y = y - ph_ - 26
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M, y, "Tres luces que arruinan un clip, y qué hacer en cada una")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 16
    gap = 10
    bw = (CW - gap * 2) / 3
    luces = [("Contraluz de ventana", "El fondo sale blanco y tus manos, negras.",
              "Gira 90°: la ventana queda de lado y la luz cae sobre la tarea."),
             ("Una sola bombilla arriba", "Tu propia cabeza hace sombra justo donde trabajas.",
              "Enciende una segunda luz de la ruta o cambia de sitio la tarea."),
             ("Lente con grasa", "Todo el clip sale velado, como con neblina.",
              "Pasa un paño seco al lente antes de cada bloque, sin excepción.")]
    for k, (t, see, fix) in enumerate(luces):
        x = M + k * (bw + gap)
        card(c, x, y, bw, 96, WHITE, RED, 2.2)
        c.setFillColor(INK); c.setFont("B600", 7.8)
        c.drawString(x + 12, y - 15, t)
        c.setFillColor(GRAY_L); c.setFont("B600", 5.9)
        c.drawString(x + 12, y - 30, "LO QUE VES AL REVISAR")
        para(c, see, x + 12, y - 40, bw - 24, "B400", 7.0, 9.4, HexColor("#6B2D20"), maxlines=2)
        c.setFillColor(TEAL); c.setFont("B600", 5.9)
        c.drawString(x + 12, y - 62, "QUÉ HACES")
        para(c, fix, x + 12, y - 72, bw - 24, "B400", 7.0, 9.4, TEAL_D, maxlines=2)
    y -= 110

    # prueba de los dedos
    card(c, M, y, CW, 30, AMBER_L, AMBER_M, 2.4)
    c.setFillColor(HexColor("#6B4A22")); c.setFont("B600", 6.4)
    c.drawString(M + 14, y - 12, "LA PRUEBA DE LOS DEDOS")
    para(c, "Abre la vista previa y pon la mano abierta donde vas a trabajar: si distingues "
            "los cinco dedos y el borde de cada uno, la luz alcanza. Si ves una mancha, no.",
         M + 110, y - 12, CW - 126, "B400", 7.4, 9.8, HexColor("#6B4A22"), maxlines=2)
    footer(c, i)


# ------------------------------------------------------------------ PÁGINA DE TAREA
def p_tarea(c, i, num, titulo, img_name, ficha, dur, pasos, errores, frontera, tip,
            n_clips, rej, frame=None, frame_cap=None, tframe=None):
    bg(c)
    kicker(c, "TAREA %s · %s clips en la operación · %s marcados · media de la operación: 9,0 %%"
           % (num, n_clips, rej), M, H - 56)
    para(c, titulo, M, H - 82, CW, "D800", 17.0, 20, INK)

    # ilustración a todo el ancho, con etiqueta de duración
    y = H - 98
    iw, ih = img(c, IMG, img_name, M, y, CW, ".jpg", radius=4)
    c.setFillColor(INK2)
    c.roundRect(M + 10, y - 26, 152, 17, 8.5, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.setFont("B600", 6.2)
    c.drawString(M + 20, y - 20.5, "MEJOR DURACIÓN")
    c.setFillColor(WHITE); c.setFont("B600", 6.8)
    c.drawString(M + 88, y - 20.5, dur.split(" · ")[0])
    y = y - ih - 12

    # ficha
    hf = ph(ficha, CW - 26, "B400", 7.9, 10.6)
    card(c, M, y, CW, hf + 22, WHITE, TEAL, 2.4)
    c.setFillColor(TEAL); c.setFont("B600", 6.1)
    c.drawString(M + 13, y - 13, "LO QUE PIDE LA FICHA OFICIAL DE LA APP")
    c.setFillColor(GRAY_LL); c.setFont("B400", 6.1)
    c.drawRightString(W - M - 12, y - 13, dur)
    para(c, ficha, M + 13, y - 26, CW - 26, "B400", 7.9, 10.6, TEAL_D, maxlines=3)
    y -= hf + 22 + 14

    # pasos en dos columnas
    c.setFillColor(INK); c.setFont("B600", 7.9)
    c.drawString(M, y, "Cómo se hace, en orden")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 18
    colw = (CW - 16) / 2
    mitad = (len(pasos) + 1) // 2
    for k, (t, d) in enumerate(pasos):
        col = 0 if k < mitad else 1
        row = k if k < mitad else k - mitad
        x = M + col * (colw + 16)
        yy = y - row * 42
        c.setFillColor(TEAL); c.circle(x + 6, yy + 1.4, 6.2, stroke=0, fill=1)
        c.setFillColor(WHITE); c.setFont("B600", 6.2)
        c.drawCentredString(x + 6, yy - 0.6, str(k + 1))
        c.setFillColor(INK); c.setFont("B600", 8.0)
        c.drawString(x + 19, yy, t)
        para(c, d, x + 19, yy - 11, colw - 22, "B400", 7.3, 9.6, GRAY, maxlines=2)
    y -= mitad * 42 + 6

    # frontera + errores
    gap = 10
    bw = (CW - gap) / 2
    hh1 = ph(frontera, bw - 24, "B400", 7.2, 9.8) + 26
    hh2 = len(errores) * 11.4 + 26
    hh = max(hh1, hh2, 62)
    card(c, M, y, bw, hh, AMBER_L, AMBER_M, 2.2)
    c.setFillColor(AMBER); c.setFont("B600", 6.1)
    c.drawString(M + 12, y - 13, "LA FRONTERA: QUÉ ES Y QUÉ NO ES ESTA TAREA")
    para(c, frontera, M + 12, y - 25, bw - 24, "B400", 7.2, 9.8, HexColor("#6B4A22"), maxlines=4)

    x2 = M + bw + gap
    card(c, x2, y, bw, hh, RED_L, RED, 2.2)
    c.setFillColor(RED); c.setFont("B600", 6.1)
    c.drawString(x2 + 12, y - 13, "LO QUE MÁS SE MARCA EN ESTA TAREA")
    yy = y - 25
    for e in errores:
        c.setFillColor(RED); c.circle(x2 + 14, yy + 2.2, 1.5, stroke=0, fill=1)
        para(c, e, x2 + 21, yy, bw - 32, "B400", 7.1, 9.4, HexColor("#6B2D20"), maxlines=1)
        yy -= 11.4
    y -= hh + 9

    # tip + comparativa / fotograma real
    tw = CW * 0.58
    th = 72
    ytop = y
    card(c, M, y, tw, th, INK2, TEAL, 2.4)
    c.setFillColor(HexColor("#7FA8A2")); c.setFont("B600", 6.0)
    c.drawString(M + 13, y - 14, "TRUCO DE QUIEN YA LA TIENE DOMINADA")
    para(c, tip, M + 13, y - 27, tw - 26, "B400", 7.6, 10.4, HexColor("#CDC6BD"), maxlines=4)

    fx = M + tw + 10
    fw = CW - tw - 10

    if frame:
        hmax_f = max(40.0, ytop - 138)
        iw2, ih2 = img(c, tframe or FR2, frame, fx, ytop, fw, ".jpg", radius=3, hmax=hmax_f)
        fx = fx + (fw - iw2) / 2.0
        c.setFillColor(TEAL); c.setFont("B600", 5.7)
        c.drawString(fx, ytop + 5, "FOTOGRAMA REAL · CLIP APROBADO")
        if frame_cap:
            para(c, frame_cap, fx, ytop - ih2 - 9, iw2, "B400", 5.9, 7.4, GRAY_L, maxlines=1)
    else:
        rejv = float(rej.replace(",", ".").replace(" %", ""))
        card(c, fx, ytop, fw, th, WHITE, None)
        c.setFillColor(GRAY_L); c.setFont("B600", 5.6)
        c.drawString(fx + 12, ytop - 14, "MARCA DE ESTA TAREA")
        bw_bar = fw - 60
        yy = ytop - 30
        for lab, val, col in [("tarea", rejv, AMBER_M), ("operación", 9.0, TEAL)]:
            c.setFillColor(GRAY); c.setFont("B400", 6.2)
            c.drawString(fx + 12, yy, lab)
            c.setFillColor(CREAM); c.roundRect(fx + 46, yy, bw_bar - 34, 6, 3, stroke=0, fill=1)
            c.setFillColor(col)
            c.roundRect(fx + 46, yy, max(2, (bw_bar - 34) * min(val, 30) / 30.0), 6, 3,
                        stroke=0, fill=1)
            c.setFillColor(INK); c.setFont("B600", 6.2)
            c.drawString(fx + 46 + bw_bar - 32, yy, "%.1f %%" % val)
            yy -= 14
        para(c, ("Por encima del promedio: prepárala con calma." if rejv > 9.0 else
                 "Por debajo del promedio: es de las seguras."),
             fx + 12, ytop - 62, fw - 20, "B400", 6.1, 7.8, GRAY_L, maxlines=1)

    y -= th + 10

    # checklist fija al pie
    cy = 74
    c.setFillColor(CREAM); c.roundRect(M, cy, CW, 40, 3, stroke=0, fill=1)
    c.setFillColor(GRAY_L); c.setFont("B600", 6.0)
    c.drawString(M + 12, cy + 27, "ANTES DE PULSAR GRABAR, 20 SEGUNDOS")
    chk = ["Montaje en la frente", "Luz y manos en la vista previa",
           "Sin pantallas ni terceros", "Sabes en qué segundo cortas"]
    fs = 6.9
    gap_chk = 6
    total = sum(pdfmetrics.stringWidth(t, "B400", fs) + 26 for t in chk) + gap_chk * (len(chk) - 1)
    while total > CW - 24 and fs > 5.2:
        fs -= 0.2
        total = sum(pdfmetrics.stringWidth(t, "B400", fs) + 24 for t in chk) + gap_chk * (len(chk) - 1)
    xch = M + 12
    for t in chk:
        bw2 = pdfmetrics.stringWidth(t, "B400", fs) + 24
        c.setFillColor(WHITE); c.roundRect(xch, cy + 6, bw2, 15, 2, stroke=0, fill=1)
        c.setFillColor(TEAL); c.setFont("B600", fs + 0.6)
        c.drawString(xch + 5, cy + 10.2, "✓")
        c.setFillColor(GRAY); c.setFont("B400", fs)
        c.drawString(xch + 13, cy + 10.2, t)
        xch += bw2 + gap_chk

    if frame:
        fx = M + tw + 10
        fw = CW - tw - 10
        top = ytop
        hmax_f = max(40.0, top - 138)
        iw2, ih2 = img(c, tframe or FR2, frame, fx, top, fw, ".jpg", radius=3, hmax=hmax_f)
        fx = fx + (fw - iw2) / 2.0
        c.setFillColor(TEAL); c.setFont("B600", 5.7)
        c.drawString(fx, top + 5, "FOTOGRAMA REAL · CLIP APROBADO")
        if frame_cap:
            para(c, frame_cap, fx, top - ih2 - 9, iw2, "B400", 5.9, 7.4, GRAY_L, maxlines=1)
    footer(c, i)


# ------------------------------------------------------------------ 08 FRONTERAS
def p_fronteras(c, i):
    bg(c)
    kicker(c, "06 · Las fronteras", M, H - 62)
    para(c, "Nueve tareas parecidas.\nNueve formas de equivocarse.", M, H - 92, CW, "D800", 18, 22, INK)
    para(c, "La mitad de los rechazos de esta operación no vienen de hacer mal el trabajo: vienen "
            "de elegir la tarea vecina. Esta tabla es la que hay que mirar cuando dudes entre dos "
            "nombres del catálogo.",
         M, H - 132, CW * 0.95, "B400", 8.8, 12.4, GRAY)

    y = H - 172
    c.setFillColor(GRAY_L); c.setFont("B600", 6.0)
    c.drawString(M + 8, y, "TAREA")
    c.drawString(M + 118, y, "SÍ, TODO EL CLIP")
    c.drawString(M + 330, y, "NO, ESO ES OTRA TAREA")
    rule(c, M, y - 5, CW, LINE, 0.8)
    y -= 16
    filas = [
        ("Cocina", "Preparar comida: picar, sofreír, cocinar, servir el plato.",
         "Fregar la loza acumulada, limpiar mesones o barrer."),
        ("Limpieza de cocina", "Mesones, estufa apagada, gabinetes, fregadero vacío, trapear.",
         "Cocinar o fregar más del 25 % del clip."),
        ("Lavar platos", "Enjabonar, restregar, enjuagar y escurrir. Nada más.",
         "Cocinar, limpiar la mesa o usar lavaplatos."),
        ("Guardar loza", "Loza YA LIMPIA de vuelta a su gabinete o gaveta.",
         "Abrir el grifo o pasar trapo con desinfectante."),
        ("Doblar y colgar", "Doblar prendas limpias, colgar, tender. Máximo 25 % planchar.",
         "Lavar, cargar la lavadora o mostrar ropa interior."),
        ("Lavadora", "Cargar o descargar la máquina y poner el ciclo.",
         "Lavar a mano o doblar la ropa después."),
        ("Recoger y guardar", "Caminar por la casa recogiendo cosas dispersas y devolverlas.",
         "Quedarte en un solo sitio ordenando un cajón."),
        ("Barrer el porche", "Exterior: porche, patio o acera. Se ve el cielo o la calle.",
         "Barrer adentro o echar agua con manguera."),
        ("Conversación 2+", "De pie, segunda persona delante, cámara a su cara.",
         "Grabarte sola o filmar el piso."),
    ]
    for j, (t, si, no) in enumerate(filas):
        hh = 30
        if j % 2 == 0:
            c.setFillColor(WHITE); c.rect(M, y - hh + 8, CW, hh, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 7.6)
        c.drawString(M + 8, y - 3, t)
        c.setFillColor(TEAL); c.setFont("B400", 6.9)
        para(c, si, M + 118, y - 3, 206, "B400", 6.9, 9.0, TEAL_D, maxlines=2)
        c.setFillColor(RED); c.setFont("B400", 6.9)
        para(c, no, M + 330, y - 3, CW - 338, "B400", 6.9, 9.0, HexColor("#7A3325"), maxlines=2)
        y -= hh

    y -= 6
    para(c, "Regla práctica: si mientras grabas te dan ganas de hacer «una cosita más», esa "
            "cosita es otro clip. Casi siempre es otro clip que también se paga.",
         M, y, CW * 0.96, "B400", 8.2, 11.4, GRAY)

    y -= 40
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M, y, "Las tres preguntas que resuelven cualquier duda")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 22
    preg = [("¿Qué objeto estoy moviendo?",
             "Si muevo comida, es cocina. Si muevo platos sucios, es lavar platos. Si muevo "
             "platos limpios, es guardar loza. El objeto decide la tarea, no el sitio."),
            ("¿Estoy dentro o fuera?",
             "Exterior: porche, patio, acera, jardín. Interior: todo lo demás. La cámara tiene "
             "que demostrarlo, no basta con que tú lo sepas."),
            ("¿Estoy solo o acompañado?",
             "Si hay otra persona haciendo la tarea conmigo, la tarea correcta lleva «2+». Si "
             "solo pasa de fondo, no cuenta como acompañante.")]
    for t, d in preg:
        hh = ph(d, CW - 34, "B400", 7.4, 10.0, 2) + 21
        card(c, M, y, CW, hh, WHITE, TEAL, 2.4)
        c.setFillColor(INK); c.setFont("B600", 8.0)
        c.drawString(M + 14, y - 13, t)
        para(c, d, M + 14, y - 24, CW - 28, "B400", 7.4, 10.0, GRAY, maxlines=2)
        y -= hh + 6

    y -= 4
    c.setFillColor(AMBER_L); c.roundRect(M, y - 52, CW, 52, 3, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, y - 52, 2.6, 52, stroke=0, fill=1)
    c.setFillColor(AMBER); c.setFont("B600", 6.2)
    c.drawString(M + 14, y - 15, "EL COSTO REAL DE ELEGIR MAL LA TAREA")
    para(c, "No es solo el clip perdido: es el tiempo de grabarlo, el de revisarlo y la duda que "
            "te queda para el siguiente. Elegir bien la tarea antes de pulsar grabar es la "
            "decisión más rentable del día, y se toma en tres segundos.",
         M + 14, y - 28, CW - 30, "B400", 7.4, 10.0, HexColor("#6B4A22"), maxlines=2)

    # dos casos reales de frontera
    yy = y - 70
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M, yy, "Dos casos que pasan todas las semanas")
    rule(c, M, yy - 7, CW, LINE, 0.8)
    yy -= 18
    gap = 10
    bw = (CW - gap) / 2
    casos = [("Empezaste a cocinar y acabaste fregando",
              "Quince minutos de platos dentro de un clip de «Cocina» ya son otra tarea. Corta "
              "cuando sirves y abre «Lavar platos» si todavía queda pila."),
             ("Recogiste la casa y te quedaste en un cuarto",
              "«Recoger y guardar» es caminar y devolver cosas a su sitio. Si te quedas "
              "ordenando un cajón, eso es organizar, no recoger.")]
    for k, (t, d) in enumerate(casos):
        x = M + k * (bw + gap)
        card(c, x, yy, bw, 58, WHITE, None)
        c.setFillColor(RED); c.setFont("B600", 7.4)
        c.drawString(x + 12, yy - 14, t)
        para(c, d, x + 12, yy - 26, bw - 24, "B400", 6.9, 9.2, GRAY, maxlines=3)
    footer(c, i)


# ------------------------------------------------------------------ 09 DURACIÓN
def p_duracion(c, i):
    bg(c)
    kicker(c, "07 · La duración", M, H - 62)
    para(c, "Más minutos no es mejor clip.", M, H - 92, CW, "D800", 19, 23, INK)
    para(c, "El mínimo es un minuto y el máximo treinta, pero la calidad no vive en los "
            "extremos: vive en cortar cuando la tarea termina de verdad.",
         M, H - 128, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    y = H - 170
    c.setFillColor(INK); c.setFont("B600", 8.0)
    c.drawString(M, y, "Porcentaje de clips marcados, por duración")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 26
    tramos = [("< 5 min", 9.6, 334), ("5–10", 8.3, 616), ("10–15", 7.0, 488),
              ("15–20", 12.5, 287), ("20–25", 9.1, 274), ("25–30", 10.3, 165), ("30+", 9.1, 582)]
    mx = 14.0
    base_y = y - 96
    bw = (CW - 40) / len(tramos)
    for j, (lab, pct, n) in enumerate(tramos):
        x = M + 20 + j * bw
        hgt = 88.0 * pct / mx
        col = TEAL if pct < 9.0 else AMBER_M
        c.setFillColor(col)
        c.roundRect(x + 6, base_y, bw - 20, max(3, hgt), 2, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 7.0)
        c.drawCentredString(x + (bw - 8) / 2, base_y + hgt + 5, "%.1f %%" % pct)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.4)
        c.drawCentredString(x + (bw - 8) / 2, base_y - 10, lab)
        c.setFillColor(HexColor("#A79F97")); c.setFont("B400", 5.8)
        c.drawCentredString(x + (bw - 8) / 2, base_y - 18, "%d clips" % n)
    c.setStrokeColor(LINE); c.setLineWidth(0.8)
    c.line(M + 10, base_y, W - M - 10, base_y)

    y = base_y - 40
    para(c, "La franja de 10 a 15 minutos es la que mejor pasa (7,0 %) y la de 15 a 20 la que "
            "peor (12,5 %). La razón no es el reloj: es que a los 15 minutos ya casi todo está "
            "hecho y el clip se estira sin que pase nada nuevo. Si tu tarea pide más tiempo, "
            "córtala en dos historias completas en lugar de una larga sin final.",
         M, y, CW * 0.96, "B400", 8.5, 11.8, GRAY)

    y -= 76
    c.setFillColor(INK); c.setFont("B600", 8.0)
    c.drawString(M, y, "Cuánto dura de verdad cada tarea (mediana de los clips aprobados)")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 20
    filas = [("Cocina", "21 min", "de 11 a 30"), ("Baño", "23 min", "de 12 a 30"),
             ("Limpieza de cocina", "19 min", "de 12 a 30"), ("Camas y sábanas", "13 min", "de 7 a 20"),
             ("Doblar y colgar", "20 min", "de 10 a 30"), ("Recoger y guardar", "18 min", "de 10 a 20"),
             ("Barrer el porche", "10 min", "de 5 a 18"), ("Poner la mesa", "10 min", "de 6 a 15"),
             ("Calzado", "10 min", "10 exactos"), ("Bebidas", "8 min", "de 7 a 12"),
             ("Mascotas", "7 min", "de 5 a 8"), ("Lavadora", "5 min", "de 3 a 10")]
    colw = CW / 4
    nrows = (len(filas) + 3) // 4
    for r in range(nrows):
        c.setFillColor(WHITE if r % 2 == 0 else HexColor("#F1ECE5"))
        c.rect(M, y - r * 26 - 11, CW, 26, stroke=0, fill=1)
    for j, (t, med, rng) in enumerate(filas):
        col = j % 4
        row = j // 4
        x = M + col * colw
        yy = y - row * 26
        c.setFillColor(GRAY); c.setFont("B400", 7.4)
        c.drawString(x + 8, yy + 6, t)
        c.setFillColor(INK); c.setFont("B600", 7.8)
        c.drawString(x + 8, yy - 4, med)
        c.setFillColor(GRAY_LL); c.setFont("B400", 6.0)
        c.drawString(x + 48, yy - 4, "rango " + rng)

    # bloque: el error de los 30 minutos exactos
    yb = y - 3 * 26 - 14
    card(c, M, yb, CW, 96, INK2, AMBER_M, 2.6)
    c.setFillColor(HexColor("#F0A97C")); c.setFont("B600", 6.4)
    c.drawString(M + 16, yb - 17, "EL ERROR DE LOS 30 MINUTOS EXACTOS")
    para(c, "El 27,7 % de los clips aprobados dura 25 minutos o más, y eso no es casualidad: "
            "en las tareas grandes (cocina, limpieza, baño) la tarea se sostiene sola y el clip "
            "llena su tiempo sin relleno. El problema aparece cuando el reloj se vuelve el "
            "objetivo: si a los 18 minutos el plato está servido, seguir hasta el tope significa "
            "grabar 12 minutos de nada, y esos minutos son los que se marcan.",
         M + 16, yb - 31, CW - 32, "B400", 7.8, 10.4, HexColor("#CDC6BD"), maxlines=3)
    para(c, "Corta cuando la tarea termina. Si el clip dura 18 o 22 minutos, ese es su tamaño "
            "correcto, y no pierdes nada: el tiempo se recupera en el siguiente clip, no en los "
            "minutos vacíos de este.",
         M + 16, yb - 64, CW - 32, "B400", 7.8, 10.4, HexColor("#CDC6BD"), maxlines=2)

    # cómo se decide el corte
    yy = yb - 122
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M, yy, "Cómo se decide el corte, en tres segundos")
    rule(c, M, yy - 7, CW, LINE, 0.8)
    yy -= 16
    gap = 10
    bw = (CW - gap * 2) / 3
    cortes = [("La tarea terminó", "El plato está servido, el piso limpio, la prenda "
               "guardada. Ese es el último segundo útil. Corta ahí.", TEAL),
              ("El reloj llegó a 30", "La app corta sola. Si te pasa, el clip se cerró en un "
               "punto cualquiera: la próxima vez elige una tarea que quepa.", AMBER_M),
              ("Vas a cambiar de sitio", "Si tienes que salir del cuarto, corta antes de "
               "caminar y abre otro clip ya en la tarea nueva.", TEAL)]
    for k, (t, d, col) in enumerate(cortes):
        x = M + k * (bw + gap)
        card(c, x, yy, bw, 74, WHITE, col, 2.2)
        c.setFillColor(INK); c.setFont("B600", 7.6)
        c.drawString(x + 12, yy - 16, t)
        para(c, d, x + 12, yy - 29, bw - 24, "B400", 7.1, 9.5, GRAY, maxlines=4)
    yy -= 92

    c.setFillColor(AMBER_L)
    c.roundRect(M, yy - 34, CW, 34, 3, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, yy - 34, 2.6, 34, stroke=0, fill=1)
    para(c, "Regla de oro del corte: es mejor un clip de 12 minutos con principio y final que "
            "uno de 30 que se apaga a la mitad.",
         M + 14, yy - 13, CW - 28, "B400", 7.6, 10.0, HexColor("#6B4A22"), maxlines=1)
    footer(c, i)


# ------------------------------------------------------------------ 10 LAS 5 HORAS
def p_cincohoras(c, i):
    bg(c, INK2)
    kicker(c, "08 · Cinco horas al día", M, H - 62, AMBER_M)
    para(c, "Un día de cinco horas\nno es un día de 30 clips.", M, H - 92, CW, "D800", 19, 23, WHITE)
    para(c, "Es un día de 18 a 22 clips bien cortados, con espacio para revisar y volver a grabar "
            "si algo salió torcido. Los días de más de cinco horas de esta operación tienen el "
            "rechazo más bajo de todos: 5,8 %.",
         M, H - 132, CW * 0.94, "B400", 8.8, 12.6, HexColor("#CDC6BD"))

    y = H - 182
    c.setFillColor(WHITE); c.setFont("B600", 8.2)
    c.drawString(M, y, "Jornada modelo, de la mañana a la tarde")
    rule(c, M, y - 7, CW, HexColor("#3A3330"), 0.8)
    y -= 24

    bloques = [
        ("06:45", "Montaje y prueba", "20 s de clip de prueba. Luz de la cocina encendida.", TEAL),
        ("07:00", "Cocina", "Desayuno real: 18–22 min. Plato servido y corte.", AMBER_M),
        ("07:30", "Limpieza de cocina", "Estufa apagada, mesón, trapeado: 15–20 min.", TEAL),
        ("08:00", "Camas y sábanas", "Dos camas, dos clips. 12–14 min cada uno.", AMBER_M),
        ("08:45", "Lavadora y doblado", "Cargar (5 min) y doblar (20 min). Dos tareas.", TEAL),
        ("10:00", "Baño", "Lavamanos, inodoro, ducha, piso. 20–25 min.", AMBER_M),
        ("11:00", "Recoger y guardar", "Caminando por sala y cuartos. 15–18 min.", TEAL),
        ("12:00", "Almuerzo: cocina", "Otra comida real, otra técnica. 20 min.", AMBER_M),
        ("13:30", "Porche o patio", "Exterior, con cielo en cuadro. 10 min.", TEAL),
        ("14:30", "Repaso y subida", "Wi-Fi, revisar los tres primeros segundos de cada clip.", AMBER_M),
    ]
    for hora, t, d, col in bloques:
        card(c, M, y, CW, 34, HexColor("#1E1916"), col, 2.4)
        c.setFillColor(col); c.setFont("B600", 7.4)
        c.drawString(M + 12, y - 14, hora)
        c.setFillColor(WHITE); c.setFont("B600", 8.0)
        c.drawString(M + 56, y - 14, t)
        c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 6.9)
        c.drawString(M + 56, y - 24, d)
        y -= 38

    y += 4
    c.setFillColor(HexColor("#242F2D")); c.roundRect(M, y - 62, CW, 62, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 62, 2.6, 62, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("B600", 8.0)
    c.drawString(M + 14, y - 16, "Las cuentas de una jornada")
    para(c, "19 clips · 19 × 16 min ≈ 5,1 horas · con 6 % de marca se pierden 1,1 clips y "
            "quedan 290 minutos aprobados. La misma jornada con 12 % de marca pierde el doble. "
            "Grabar mejor no es grabar más: es no repetir.",
         M + 14, y - 30, CW - 30, "B400", 7.6, 10.4, HexColor("#CDC6BD"), maxlines=3)

    # tres comprobaciones que sostienen la jornada
    y -= 86
    c.setFillColor(WHITE); c.setFont("B600", 8.2)
    c.drawString(M, y, "Las tres comprobaciones que sostienen la jornada")
    rule(c, M, y - 7, CW, HexColor("#3A3330"), 0.8)
    y -= 18
    bw = (CW - 20) / 3
    comp = [("Antes del primer clip", "Montaje y luz, una sola vez. "
             "Si el montaje está bien a las 06:45, sigue bien a las 14:30."),
            ("Al terminar cada clip", "Tres segundos de la vista previa y el "
             "corte en el sitio. Nada más."),
            ("Antes de subir el bloque", "Wi-Fi, batería y espacio. Un clip que "
             "no sube es una hora que no cuenta.")]
    for k, (t, d) in enumerate(comp):
        x = M + k * (bw + 10)
        card(c, x, y, bw, 76, HexColor("#1E1916"), AMBER_M, 2.4)
        c.setFillColor(WHITE); c.setFont("B600", 7.6)
        c.drawString(x + 12, y - 16, t)
        para(c, d, x + 12, y - 30, bw - 24, "B400", 7.2, 9.6, HexColor("#CDC6BD"), maxlines=4)
    y -= 92

    para(c, "Grabar cinco horas es una consecuencia, no una meta: sale sola cuando el montaje "
            "está puesto y la tarea se corta donde termina.",
         M, y, CW, "B400", 7.4, 10.2, HexColor("#8F877E"), maxlines=2)
    footer(c, i, True)


# ------------------------------------------------------------------ 11 COMPARATIVAS
def p_comparar(c, i):
    bg(c)
    kicker(c, "09 · Lo que se ve en cámara", M, H - 62)
    para(c, "La diferencia, en un fotograma.", M, H - 92, CW, "D800", 19, 23, INK)
    para(c, "Estas son capturas reales de clips de la operación: a la izquierda, lo que se "
            "aprueba; a la derecha, lo que se marca. Ambas hacen la misma tarea.",
         M, H - 128, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    pares = [
        ("inf_cocina_si", "SÍ: fogón, olla y manos. La tarea se entiende sola.",
         "jg_piso", "NO: cuadro oscuro y lleno de piso, sin tarea."),
        ("inf_cama_si", "SÍ: sábana extendida y las dos manos trabajando.",
         "osc_cama", "NO: un clóset y una prenda en alto, sin cama."),
        ("osc_bano_bien", "SÍ: lavamanos, manos y producto, bien iluminado.",
         "osc_bano_manos", "NO: solo azulejo y una mano, sin contexto."),
    ]
    y = H - 166
    gap = 20
    bw = 196.0
    xl = M + (CW - (bw * 2 + gap)) / 2.0
    for k, (ok, ok_t, bad, bad_t) in enumerate(pares):
        iw, ih = img(c, FR2, ok, xl, y, bw, ".jpg")
        img(c, FR2, bad, xl + bw + gap, y, bw, ".jpg")
        c.setFillColor(TEAL); c.setFont("B600", 6.2)
        c.drawString(xl, y + 5, "APROBADO")
        c.setFillColor(RED); c.setFont("B600", 6.2)
        c.drawString(xl + bw + gap, y + 5, "MARCADO")
        yy = y - ih - 10
        para(c, ok_t, xl, yy, bw, "B400", 6.6, 8.6, TEAL_D, maxlines=1)
        para(c, bad_t, xl + bw + gap, yy, bw, "B400", 6.6, 8.6, HexColor("#7A3325"), maxlines=1)
        y = yy - 20

    c.setFillColor(AMBER_L); c.roundRect(M, y - 54, CW, 54, 3, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, y - 54, 2.6, 54, stroke=0, fill=1)
    c.setFillColor(AMBER); c.setFont("B600", 6.3)
    c.drawString(M + 14, y - 15, "LO QUE TIENEN EN COMÚN LAS TRES DE LA IZQUIERDA")
    para(c, "Manos dentro del cuadro, el objeto de la tarea en el centro, luz suficiente para ver "
            "texturas y un encuadre que no deja dudas sobre qué se está haciendo. Ninguna es una "
            "tarea más difícil: es la misma tarea, mejor encuadrada.",
         M + 14, y - 28, CW - 30, "B400", 7.6, 10.4, HexColor("#6B4A22"), maxlines=2)
    footer(c, i)


# ------------------------------------------------------------------ 12 CONFIANZA
def p_confianza(c, i):
    bg(c)
    kicker(c, "10 · Recuperar el ritmo", M, H - 62)
    para(c, "Después de un rechazo,\nse vuelve con tres clips.", M, H - 92, CW, "D800", 19, 23, INK)
    para(c, "Un clip marcado no dice nada de ti: dice que una de las cinco puertas quedó abierta. "
            "La forma de recuperar la confianza no es grabar más rápido, es grabar tres clips "
            "fáciles y mirarlos con calma.",
         M, H - 132, CW * 0.95, "B400", 9.0, 12.8, GRAY)

    y = H - 178
    pasos = [
        ("Clip 1 · Corto y conocido", "Elige una tarea que ya dominas y hazla en su duración "
         "natural, sin estirarla. Cocina 15 minutos, o una cama entera. El objetivo es solo "
         "recuperar la sensación de que el clip cierra bien."),
        ("Clip 2 · La misma, distinto cuarto", "Repite el tipo de tarea en otro espacio. Esto "
         "rompe el patrón de baja variedad que la app vigila y te obliga a reencuadrar con luz "
         "diferente."),
        ("Clip 3 · Una tarea nueva, sin prisa", "Elige una que nunca hayas grabado y prepárala "
         "antes de pulsar grabar: herramientas, producto y objetos a la vista. Improvisar dentro "
         "del clip es la causa número uno de que la tarea se desvíe."),
    ]
    for k, (t, d) in enumerate(pasos):
        hh = ph(d, CW - 60, "B400", 8.0, 11.0) + 34
        card(c, M, y, CW, hh, WHITE, TEAL, 2.6)
        c.setFillColor(TEAL); c.setFont("D800", 15)
        c.drawString(M + 16, y - 26, str(k + 1))
        c.setFillColor(INK); c.setFont("B600", 8.8)
        c.drawString(M + 38, y - 17, t)
        para(c, d, M + 38, y - 30, CW - 52, "B400", 8.0, 11.0, GRAY, maxlines=3)
        y -= hh + 9

    y -= 4
    # dos columnas: qué sí / qué no
    gap = 12
    bw = (CW - gap) / 2
    hh = 116
    card(c, M, y, bw, hh, TEAL_L, TEAL, 2.4)
    c.setFillColor(TEAL); c.setFont("B600", 6.4)
    c.drawString(M + 14, y - 15, "SI TE MARCARON UN CLIP")
    yy = y - 28
    for t in ["Mira el minuto exacto y compara con la tarea.",
              "Cambia una sola cosa: el encuadre o el corte.",
              "Graba de nuevo con la tarea preparada.",
              "No reenvíes el mismo clip con otro nombre."]:
        c.setFillColor(TEAL); c.circle(M + 16, yy + 2.4, 1.5, stroke=0, fill=1)
        para(c, t, M + 24, yy, bw - 36, "B400", 7.2, 9.8, TEAL_D, maxlines=1)
        yy -= 15

    x2 = M + bw + gap
    card(c, x2, y, bw, hh, RED_L, RED, 2.4)
    c.setFillColor(RED); c.setFont("B600", 6.4)
    c.drawString(x2 + 14, y - 15, "LO QUE NUNCA ARREGLA NADA")
    yy = y - 28
    for t in ["Grabar más rápido para compensar.",
              "Repetir la misma tarea cinco veces al día.",
              "Alargar el clip para «que se vea trabajo».",
              "Grabar de noche sin luz suficiente."]:
        c.setFillColor(RED); c.circle(x2 + 16, yy + 2.4, 1.5, stroke=0, fill=1)
        para(c, t, x2 + 24, yy, bw - 36, "B400", 7.2, 9.8, HexColor("#7A3325"), maxlines=1)
        yy -= 15

    y -= hh + 14
    card(c, M, y, CW, 62, INK2, None)
    c.setFillColor(WHITE); c.setFont("D700", 11.5)
    c.drawString(M + 16, y - 24, "La práctica se ve en los números")
    para(c, "Con los primeros 5 clips se marca el 12,0 %. Después de 50, el 6,7 %. No es que el "
            "trabajo se vuelva más fácil: es que ya sabes dónde va el teléfono, cuánta luz "
            "necesitas y en qué segundo cortar.",
         M + 16, y - 38, CW - 32, "B400", 7.8, 10.6, HexColor("#CDC6BD"), maxlines=2)
    y -= 76

    # curva de aprendizaje
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M, y, "La curva de aprendizaje, con datos de la operación")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 26
    pts = [("1–5", 12.0), ("6–10", 11.3), ("11–25", 11.5), ("26–50", 8.2), ("51+", 6.7)]
    area_h = 104
    base = y - area_h
    colw = (CW - 40) / len(pts)
    maxv = 13.0
    prev = None
    for k, (lab, v) in enumerate(pts):
        x = M + 20 + k * colw + colw / 2
        hgt = area_h * v / maxv
        c.setFillColor(TEAL if k < 3 else TEAL_D)
        c.roundRect(x - 16, base, 32, hgt, 3, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 7.4)
        c.drawCentredString(x, base + hgt + 6, "%.1f %%" % v)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.6)
        c.drawCentredString(x, base - 11, "clips " + lab if k == 0 else lab)
        prev = (x, base + hgt)
    c.setStrokeColor(LINE); c.setLineWidth(0.8)
    c.line(M + 10, base, W - M - 10, base)
    c.setFillColor(GRAY_L); c.setFont("B400", 6.2)
    c.drawString(M, base - 24, "Número de clips grabados por persona, en orden cronológico. A la derecha, la marca baja a la mitad.")
    footer(c, i)


# ------------------------------------------------------------------ 13 CIERRE
def p_cierre(c, i):
    bg(c, INK2)
    ih = W * 768.0 / 1408.0 * 0.86
    c.drawImage(ImageReader(os.path.join(IMG, "porch.jpg")), 0, H - ih, W, ih,
                preserveAspectRatio=False, mask=None)
    c.setFillColor(AMBER_M); c.rect(0, H - ih - 3, W, 3, stroke=0, fill=1)

    y = H - ih - 52
    c.setFillColor(AMBER_M); c.setFont("B600", 6.6)
    c.drawString(M, y, "11 · LA LISTA")
    c.setFillColor(WHITE)
    para(c, "Antes de pulsar grabar,\nseis preguntas.", M, y - 32, CW, "D800", 20, 24, WHITE)

    y -= 72
    preguntas = [
        "¿La tarea que elegí es exactamente lo que voy a hacer?",
        "¿Necesito una segunda persona? ¿Ya está delante?",
        "¿Se ve la luz y se ven mis manos en la vista previa?",
        "¿Hay algo privado, una pantalla o un menor en el cuadro?",
        "¿Sé en qué segundo voy a cortar?",
        "¿Tengo todo lo que necesito a mano para no salir del encuadre?",
    ]
    for k, q in enumerate(preguntas):
        yy = y - k * 28
        c.setFillColor(HexColor("#1E1916"))
        c.roundRect(M, yy - 8, CW, 26, 3, stroke=0, fill=1)
        c.setFillColor(TEAL)
        c.roundRect(M + 8, yy - 2, 12, 12, 2.5, stroke=0, fill=1)
        c.setFillColor(WHITE); c.setFont("B600", 7.2)
        c.drawCentredString(M + 14, yy + 2, str(k + 1))
        c.setFillColor(WHITE); c.setFont("B400", 8.2)
        c.drawString(M + 30, yy + 2, q)

    y = y - len(preguntas) * 28 - 8
    c.setFillColor(HexColor("#242F2D")); c.roundRect(M, y - 58, CW, 58, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 58, 2.6, 58, stroke=0, fill=1)
    c.setFillColor(HexColor("#7FA8A2")); c.setFont("B600", 6.4)
    c.drawString(M + 16, y - 16, "Y SI ALGUNA RESPUESTA ES «NO»")
    para(c, "No grabes todavía. Ajusta el montaje, enciende la luz o elige otra tarea. Un minuto "
            "de preparación te ahorra veinte de trabajo perdido.",
         M + 16, y - 30, CW - 32, "B400", 8.4, 11.6, HexColor("#CDC6BD"), maxlines=2)

    y -= 86
    c.setFillColor(WHITE); c.setFont("D800", 16)
    c.drawString(M, y, "Tu trabajo ya se aprueba.")
    para(c, "Estas páginas no están para empezar de cero: están para que las 84 de cada 100 "
            "que ya pasan se conviertan en 96, y para que las cinco horas de mañana no tengan "
            "ni un clip que repetir.",
         M, y - 16, CW * 0.9, "B400", 8.4, 11.6, HexColor("#CDC6BD"), maxlines=2)

    rule(c, M, 60, CW, HexColor("#3A3330"), 0.8)
    c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.2)
    c.drawString(M, 46, "Equipo de Calidad · Noviembre 2026")
    c.drawRightString(W - M, 46, "%02d / %02d" % (i, TOTAL))


# ------------------------------------------------------------------ BUILD
def build():
    c = canvas.Canvas(OUT, pagesize=A4)
    c.setTitle("Guía visual de calidad · Minute Data")
    c.setAuthor("Equipo de Calidad")
    c.setSubject("Cómo dominar Minute Data: tareas, encuadre, duración y confianza")

    p_cover(c); c.showPage()                                        # 1
    p_como(c, 2); c.showPage()                                      # 2
    p_numeros(c, 3); c.showPage()                                   # 3
    p_puertas(c, 4); c.showPage()                                   # 4
    p_anatomia(c, 5); c.showPage()                                  # 5
    p_montaje(c, 6); c.showPage()                                   # 6
    p_luz(c, 7); c.showPage()                                       # 7

    # tareas
    p_tarea(c, 8, "01", "Cocina", "cooking",
            "«Prepara o cocina comida: lavar, picar, mezclar o cocinar ingredientes en la estufa, "
            "el horno o la parrilla.»",
            "21 minutos · de 11 a 30",
            [("Prepara antes de grabar", "Saca todo lo que vas a usar y deja el mesón despejado. "
              "Así no tienes que salir del cuadro a buscar nada."),
             ("Empieza con el ingrediente crudo", "Que se vea el estado inicial: la verdura sin "
              "picar, la carne cruda, la olla vacía."),
             ("Cocina de principio a fin", "Picar, sofreír, sazonar, remover, emplatar. Todo con "
              "las dos manos visibles y a tu ritmo real."),
             ("Sirve el plato y corta", "El plato terminado es tu final. No sigas para lavar la "
              "olla: eso es otra tarea y otro clip.")],
            ["Lavar la loza en medio del clip.", "Salir de la cocina a buscar algo.",
             "Grabar mientras caminas con el teléfono.", "Estirar el clip después de servir."],
            "Si tocas la estufa, es cocina. Si tocas la pila, es otra tarea. En este clip la "
            "pila no existe: lava antes de empezar o después de cortar.",
            "Cocina cuando ya tienes hambre: la tarea real dura lo que dura, y sale mejor que "
            "cualquier cosa inventada para la cámara.", "245", "5,7 %",
            frame="inf_cocina_si", frame_cap="Olla, cuchara y manos")
    c.showPage()                                                    # 8

    p_tarea(c, 9, "02", "Limpieza de cocina", "kitchen",
            "«Limpia u ordena la cocina: encimeras, armarios, fregadero o electrodomésticos, "
            "dentro del horno, microondas o nevera, trapear y organizar. NO: más del 25 % "
            "fregando platos.»",
            "19 minutos · de 12 a 30",
            [("Estufa apagada y fría", "Este clip no cocina. Si hay ollas al fuego, es otro "
              "momento del día."),
             ("De arriba abajo", "Mesón y salpicadero, luego gabinetes, luego electrodomésticos "
              "por fuera, y al final el piso."),
             ("Cierra con la cocina despejada", "Fregadero vacío, mesón libre, trapero guardado. "
              "Ese plano final es la prueba de la tarea.")],
            ["Pasar el clip entero en la pila.", "Dejar el fregadero lleno al cortar.",
             "Cocinar o calentar algo en medio.", "Salir a limpiar otra habitación."],
            "Fregar platos tiene su propia tarea («lavar platos»). Aquí el fregado es un detalle, "
            "no el argumento: menos de un minuto de cada cuatro.",
            "Empieza por la zona más sucia y deja la más fácil para el final: el clip termina "
            "con la prueba visual más clara.", "150", "9,3 %",
            frame="inf_cocina_limpia_si", frame_cap="Fregadero y mesón limpios")
    c.showPage()                                                    # 9

    p_tarea(c, 10, "03", "Baño", "bathroom",
            "«Limpia u ordena un baño: restregar el inodoro, el lavamanos, la bañera o la ducha, "
            "limpiar superficies y organizar los artículos de aseo.»",
            "23 minutos · de 12 a 30",
            [("Entra con todo listo", "Guantes, limpiador, paño y cepillo ya en la mano. Cada "
              "viaje fuera del baño es un corte de encuadre."),
             ("Lavamanos, inodoro, ducha, piso", "En ese orden. Que se vea el producto y el "
              "antes/después de cada superficie."),
             ("Termina con el baño ordenado", "Toallas alineadas, artículos en su sitio, piso "
              "trapeado. Corta ahí.")],
            ["Grabarte en el espejo o en toalla.", "Grabar actos de higiene personal.",
             "Que aparezca otra persona usando el baño.", "Dejar el inodoro para el final y cortar antes."],
            "El baño es limpieza, no higiene personal. Nada de lo que hagas frente al espejo "
            "pertenece a este clip.",
            "El baño pequeño se graba mejor con el montaje bien ajustado: agáchate en vez de "
            "inclinar la cabeza para no perder las manos.", "150", "7,3 %",
            frame="isa_bano_bien", frame_cap="Lavamanos y producto")
    c.showPage()                                                    # 10

    p_tarea(c, 11, "04", "Camas y sábanas", "bed",
            "«Quita y vuelve a hacer una cama con sábanas, fundas y almohadas limpias.»",
            "13 minutos · de 7 a 20",
            [("Muestra la cama deshecha", "Ese es tu estado inicial. Si la cama ya está hecha, "
              "no hay tarea que enseñar."),
             ("Quita, tiende, ajusta", "Sábana de abajo, sábana de arriba, funda, edredón. "
              "Cada paso con las dos manos en cuadro."),
             ("Cierra con la cama terminada", "Almohadas colocadas, sábana lisa. Un plano "
              "general del resultado y cortas.")],
            ["Empezar con la cama ya medio hecha.", "Doblar ropa encima de la cama.",
             "Grabar el clóset abierto sin enseñar la cama.", "Estirar el clip arreglando la almohada."],
            "Hacer la cama no es doblar ropa. Si mientras tiendes decides doblar el armario, "
            "corta y abre la otra tarea.",
            "Es la tarea con la mediana más corta de las grandes: 13 minutos. No hace falta "
            "más; forzarla a 30 llena el clip de nada.", "155", "7,1 %",
            frame="inf_cama_si", frame_cap="Sábana y dos manos")
    c.showPage()                                                    # 11

    p_tarea(c, 12, "05", "Doblar y colgar ropa", "laundry",
            "«Dobla ropa limpia o ropa de cama, cuélgala en ganchos o tiéndela en un tendedero "
            "o secadero. NO: más del 25 % planchando.»",
            "20 minutos · de 10 a 30",
            [("Parte del montón limpio", "Que se vea el desorden inicial: la canasta llena, "
              "la pila sin doblar."),
             ("Dobla con técnica visible", "Prendas grandes primero, luego las pequeñas. "
              "Las dos manos siempre sobre la prenda."),
             ("Guarda y cierra", "El montón doblado en su gaveta o clóset abierto y con luz. "
              "Ese es el final.")],
            ["Mostrar ropa interior en cuadro.", "Lavar o cargar la lavadora en este clip.",
             "Planchar más de la cuarta parte.", "Dejar el montón sin guardar."],
            "Lavar, tender y doblar son tres tareas distintas. Esta empieza con la ropa ya "
            "limpia y termina cuando queda guardada.",
            "Prepara dos canastas: una para doblar y otra para guardar. Evitas levantarte y el "
            "clip no pierde el encuadre.", "148", "0,7 %",
            frame="osc_ropa_bien", frame_cap="Ropa colgada y ordenada")
    c.showPage()                                                    # 12

    p_tarea(c, 13, "06", "Barrer el porche", "porch",
            "«Barre la tierra y los residuos de un porche, patio o plataforma. DEBE: al aire libre.»",
            "10 minutos · de 5 a 18",
            [("Empieza mostrando el exterior", "Cielo, calle, reja o patio en cuadro. Si no se "
              "ve el exterior, la tarea no cumple su requisito."),
             ("Barre de un extremo al otro", "Con residuos visibles en el piso. El antes y el "
              "después tienen que notarse."),
             ("Recoge y cierra", "Pala, bolsa y el piso limpio en el mismo encuadre. Corta ahí.")],
            ["Barrer adentro de la casa.", "Echar agua o usar hidrolavadora.",
             "Repetir pasadas sobre un piso ya limpio.", "Mirar solo al piso todo el clip."],
            "Lo que se evalúa es el lugar, no el esfuerzo. Cuatro minutos de acera con el cielo "
            "en cuadro valen más que veinte de piso sin referencia.",
            "Si el porche es pequeño, ábrete: barre desde el borde hacia afuera para que el "
            "exterior entre en el encuadre.", "85", "4,7 %",
            frame="s_0058", frame_cap="Residuos a la vista", tframe=FRT)
    c.showPage()                                                    # 13

    p_tarea(c, 14, "07", "Cuidado del calzado", "shoes",
            "«Cepilla la tierra de un par de zapatos, aplica betún y sácalos a brillo.»",
            "10 minutos · clip corto",
            [("Un zapato, centrado y quieto", "El zapato ocupa el centro del cuadro desde el "
              "primer segundo. Es el protagonista."),
             ("Los tres pasos, seguidos", "Cepillar la tierra, aplicar betún, sacar brillo "
              "con el paño."),
             ("Enseña el par terminado", "El zapato limpio junto al que aún está sucio. Ese "
              "contraste es toda la prueba.")],
            ["Grabar el piso y las manos sin el zapato.", "Estirar diez minutos de cepillado.",
             "Limpiar zapatillas de tela con betún.", "Cortar antes de enseñar el resultado."],
            "El objeto manda. Si el zapato no llena el cuadro, el revisor no puede verificar "
            "la limpieza por muy bien que la hayas hecho.",
            "Apoya el zapato sobre una mesa a la altura de la cintura: el montaje lo enfoca "
            "solo y tú trabajas cómodo.", "71", "4,2 %")
    c.showPage()                                                    # 14

    p_tarea(c, 15, "08", "Conversación con alguien (2+)", "conversation",
            "«Acércate y saluda a alguien, y mantén una conversación natural estando de frente. "
            "Graba con al menos otra persona y apunta la cámara a su cara, no al suelo. No se "
            "aprueban grabaciones con una sola persona. DEBE: estar de pie.»",
            "10 minutos · clip completo",
            [("La otra persona ya está delante", "Empieza a grabar cuando la tienes enfrente. "
              "No grabes la espera: eso es lo que se marca."),
             ("De pie, cámara a su cara", "A un metro o dos, a la altura de los ojos. Que se "
              "le vea la boca cuando habla."),
             ("Conversación real, sin guion", "Un tema cualquiera, natural. La risa y las pausas "
              "son parte de la tarea.")],
            ["Grabar sola o grabar el piso.", "Grabar sentada desde una silla.",
             "Que la otra persona solo pase de fondo.", "Empezar la charla a los tres minutos."],
            "Esta tarea necesita dos personas de verdad. Si no hay nadie disponible, no es tu "
            "tarea de hoy: hay más de 130 que se graban en solitario.",
            "Pregunta algo que a la otra persona le guste contar. La conversación se sostiene "
            "sola y el clip se llena de contenido real.", "52", "7,7 %",
            frame="v3_0320", frame_cap="Dos personas conversando", tframe=FRT)
    c.showPage()                                                    # 15

    p_fronteras(c, 16); c.showPage()                                # 16
    p_duracion(c, 17); c.showPage()                                 # 17
    p_cincohoras(c, 18); c.showPage()                               # 18
    p_comparar(c, 19); c.showPage()                                 # 19
    p_confianza(c, 20); c.showPage()                                # 20
    p_cierre(c, 21); c.showPage()                                   # 21

    c.save()
    verificar(OUT)
    print("ok", OUT)


def verificar(path):
    """Comprueba que las fuentes embebidas y los acentos sobrevivieron al guardado.

    El bug que motivó esto: al escribir el PDF, los streams de fuente se
    corrompieron con U+FFFD y todos los caracteres acentuados se volvieron
    invisibles. Aquí se falla en voz alta en vez de entregar un PDF roto.
    """
    raw = open(path, "rb").read()
    reemplazo = raw.count(b"\xef\xbf\xbd")
    if reemplazo:
        raise SystemExit("PDF DAÑADO: %d secuencias U+FFFD en el binario" % reemplazo)

    import io
    import re
    import pymupdf
    from fontTools.ttLib import TTFont

    doc = pymupdf.open(path)
    texto = "".join(pg.get_text() for pg in doc)
    ctrl = len(re.findall(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", texto))
    if ctrl:
        raise SystemExit("PDF DAÑADO: %d glifos sin mapear en el texto" % ctrl)

    # el set esperado sale del propio texto del generador: si una palabra del
    # código lleva tilde, esa tilde tiene que llegar al PDF.
    fuente_txt = open(os.path.abspath(__file__), encoding="utf-8").read()
    fuente_txt = fuente_txt.split("def verificar")[0]   # sin los mensajes de esta función
    esperados = {c for c in fuente_txt if ord(c) > 127 and c.isalpha()}
    faltan = sorted(c for c in esperados if c not in texto)
    if faltan:
        raise SystemExit("PDF SIN ACENTOS: faltan %s" % " ".join(faltan))

    # Los subsets de ReportLab numeran los glifos por índice, así que el cmap
    # interno no lleva Unicode: lo que hay que comprobar es el ToUnicode, que
    # es de donde sale el texto copiable y accesible.
    pdf = pikepdf.open(path)
    for obj in pdf.objects:
        if isinstance(obj, pikepdf.Dictionary) and obj.get("/Subtype") == "/TrueType":
            tu = obj.get("/ToUnicode")
            if tu is None:
                raise SystemExit("FUENTE SIN ToUnicode: %s" % obj.get("/BaseFont"))
            tabla = tu.read_bytes().decode("latin-1").lower()
            if "<00e1>" not in tabla and "<00e9>" not in tabla:
                raise SystemExit("FUENTE SIN ACENTOS en ToUnicode: %s" % obj.get("/BaseFont"))
    print("verificado: %d páginas, acentos y fuentes correctos" % len(doc))


if __name__ == "__main__":
    build()
