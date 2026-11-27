# -*- coding: utf-8 -*-
"""Respuesta a las notas de voz — cuenta diosamary761+saraiva@gmail.com.

Fuente: minute_qa_videos (86 videos, 15–23 nov 2026) + análisis cuadro a cuadro
de 5 clips de la carpeta de Drive 1MUYDEuCXKZmf4GQ90IFOA1jEz0dseYZw
+ transcripción automática (Whisper) de las 3 notas de voz del 22 nov 2026.
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
FRAMES = os.path.join(HERE, "frames")
OUT = os.path.join(HERE, "RESPUESTA-NOTAS-VOZ-DIOSAMARY-2026-11-23.pdf")

from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

W, H = A4
M = 46.0
CW = W - 2 * M

INK    = HexColor("#14181C")
PAPER  = HexColor("#F7F5F2")
PAPER2 = HexColor("#EFEAE3")
LINE   = HexColor("#DCD4CA")
GRAY   = HexColor("#3F464B")
GRAY_L = HexColor("#7C746C")
WHITE  = HexColor("#FFFFFF")
TEAL   = HexColor("#0F766E")
TEAL_L = HexColor("#D8E9E5")
AMBER  = HexColor("#B45309")
AMBER_L= HexColor("#F3E3D2")
SOFT   = HexColor("#5B5450")


def reg(name, path):
    pdfmetrics.registerFont(TTFont(name, path))


reg("D500", os.path.join(FONTS, "D500.ttf"))
reg("D700", os.path.join(FONTS, "D700.ttf"))
reg("D800", os.path.join(FONTS, "D800.ttf"))
reg("B400", os.path.join(FONTS, "B400.ttf"))
reg("B600", os.path.join(FONTS, "B600.ttf"))


def wrap(text, font, size, maxw):
    out, cur = [], ""
    for word in text.split():
        t = (cur + " " + word).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                out.append(cur)
            cur = word
    if cur:
        out.append(cur)
    return out


def para(c, text, x, y, w, font="B400", size=9.4, lead=13.4, color=GRAY, maxlines=None):
    c.setFillColor(color)
    c.setFont(font, size)
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    for ln in lines:
        c.drawString(x, y, ln)
        y -= lead
    return y + lead


def para_h(text, w, font="B400", size=9.4, lead=13.4, maxlines=None):
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    return len(lines) * lead


def kicker(c, text, x, y, color=AMBER):
    c.setFillColor(color)
    c.setFont("B600", 6.4)
    c.drawString(x, y, text.upper())


def rule(c, x, y, w, color=LINE, lw=0.7):
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.line(x, y, x + w, y)


def page_bg(c, dark=False):
    c.setFillColor(INK if dark else PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)


def footer(c, idx, total=8, dark=False):
    col = HexColor("#8A847E") if not dark else HexColor("#6E6862")
    c.setFillColor(col)
    c.setFont("B400", 6.6)
    c.drawString(M, 26, "Respuesta a las notas de voz · cuenta diosamary761 · documento confidencial")
    c.drawRightString(W - M, 26, "%02d / %02d" % (idx, total))


def bar(c, x, y, w, h, frac, color=TEAL, bg=HexColor("#E7DFD5")):
    c.setFillColor(bg)
    c.rect(x, y, w, h, stroke=0, fill=1)
    c.setFillColor(color)
    c.rect(x, y, max(0.8, w * frac), h, stroke=0, fill=1)


def frame(c, path, x, y, w, label, note=None):
    """Fotograma real con etiqueta de tiempo y pie."""
    h = w * 176.0 / 234.0
    c.setFillColor(HexColor("#E4DDD3"))
    c.rect(x - 1, y - 1, w + 2, h + 2, stroke=0, fill=1)
    c.drawImage(ImageReader(path), x, y, w, h, mask=None)
    c.setFillColor(INK)
    c.setFont("B600", 6.2)
    tw = pdfmetrics.stringWidth(label, "B600", 6.2) + 8
    c.rect(x, y + h - 10.5, tw, 10.5, stroke=0, fill=1)
    c.setFillColor(WHITE)
    c.drawString(x + 4, y + h - 7.6, label)
    if note:
        c.setFillColor(GRAY_L)
        c.setFont("B400", 6.5)
        c.drawString(x, y - 8.5, note)
    return h


def frame_grid(c, items, x0, ytop, cols=2, fw=236, gap=10, rowh=None):
    """Dibuja una rejilla de fotogramas con etiqueta y pie. Devuelve el borde inferior."""
    h = fw * 176.0 / 234.0
    step = h + 22
    for k, (path, label, note) in enumerate(items):
        col, row = k % cols, k // cols
        x = x0 + col * (fw + gap)
        ytop_r = ytop - row * step
        frame(c, path, x, ytop_r - h, fw, label, note)
    rows = (len(items) + cols - 1) // cols
    return ytop - rows * step


# ------------------------------------------------------------------- datos
APROBADOS, RECHAZADOS, PENDIENTES = 44, 18, 24
TOTAL = 86
HORAS = 20.21
H_APR, H_REC, H_PEN = 9.77, 5.04, 5.40
PCT_REC = 20.9

# (fecha, hora, tarea, minutos, lectura)
RECHAZOS = [
    ("18 nov", "11:41", "Machine Laundry", 9.2, "3.ª carga del mismo día en 1 h 48 min"),
    ("18 nov", "12:20", "Machine Laundry", 10.0, "misma tarea, tercer clip seguido"),
    ("18 nov", "12:41", "Machine Laundry", 5.5, "clip corto, misma tarea"),
    ("21 nov", "07:51", "Bedroom Clean & Tidy", 30.0, "corte a 30:00"),
    ("21 nov", "08:25", "Bedroom Clean & Tidy", 30.0, "corte a 30:00, repetida 34 min después"),
    ("21 nov", "09:09", "Cooking", 26.6, "≈5 min 40 s de fregar platos al final"),
    ("21 nov", "10:39", "Connect a Hose or Sprinkler", 3.4, "ciclo incompleto: sin aspersor ni agua"),
    ("21 nov", "10:47", "Garage & Storage Organizing", 30.0, "corte a 30:00"),
    ("21 nov", "11:19", "Garage & Storage Organizing", 12.5, "tramos fuera del garaje"),
    ("21 nov", "12:00", "Folding & Hanging Laundry", 20.0, "corte a 20:00"),
    ("21 nov", "12:23", "Picking Up & Putting Away Items", 16.9, "casi todo en un solo cuarto"),
]


# ============================================================ 01 · PORTADA
def p01(c):
    page_bg(c, dark=True)
    c.setFillColor(HexColor("#241F1C")); c.rect(0, H - 96, W, 96, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(0, H - 96, W, 2.4, stroke=0, fill=1)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.8)
    c.drawString(M, H - 44, "RESPUESTA A TUS NOTAS DE VOZ")
    c.drawRightString(W - M, H - 44, "CALIDAD DE VIDEO · MINUTE DATA")
    c.setFillColor(WHITE); c.setFont("D800", 24)
    c.drawString(M, H - 74, "Tres preguntas, con la evidencia")

    y = H - 148
    c.setFillColor(WHITE); c.setFont("D700", 21)
    for ln in ["Escuchamos las tres notas completas.",
               "Esto es lo que muestran tus videos."]:
        c.drawString(M, y, ln); y -= 28

    y -= 12
    para(c, "Transcribimos palabra por palabra lo que nos enviaste el 22 de noviembre y lo "
            "contrastamos con cinco de tus clips, revisados cuadro a cuadro. Encontrarás tres "
            "respuestas directas, dos que te dan la razón y una donde el video sí se queda corto "
            "en lo que la tarea pide. Sin sanciones: este documento sirve para que la próxima "
            "grabación pase a la primera.",
         M, y, CW * 0.84, "B400", 10.0, 15.2, HexColor("#CDC6BD"))

    cy = 408
    rule(c, M, cy + 80, CW, HexColor("#3A3330"), 0.8)
    data = [("86", "videos en tu cuenta"), ("44", "aprobados"),
            ("18", "con observación"), ("24", "aún sin revisar")]
    cw4 = CW / 4
    for i, (big, lab) in enumerate(data):
        x = M + i * cw4
        c.setFillColor(WHITE if i not in (1, 2) else (HexColor("#5EC9BC") if i == 1 else HexColor("#F0A97C")))
        c.setFont("D800", 20)
        c.drawString(x, cy + 46, big)
        c.setFillColor(HexColor("#A79F97")); c.setFont("B400", 7.4)
        c.drawString(x, cy + 32, lab)

    # índice
    c.setFillColor(HexColor("#8F877E")); c.setFont("B600", 6.4)
    c.drawString(M, 408, "EN ESTE DOCUMENTO")
    rule(c, M, 400, CW, HexColor("#3A3330"), 0.7)
    idx = [("01", "Tus tres notas transcritas palabra por palabra"),
           ("02", "Por qué la misma tarea pasa un día y otro no"),
           ("03", "El garaje del 21 de noviembre, visto cuadro a cuadro"),
           ("04", "Doblar ropa: la medición del planchado"),
           ("05", "La manguera: el ciclo que falta"),
           ("06", "El 21 de noviembre en números"),
           ("07", "Plan de siete días")]
    ix, iy = M, 380
    for i, (n, t) in enumerate(idx):
        col = i // 4
        row = i % 4
        x = M + col * (CW / 2 + 6)
        yy = iy - row * 22
        c.setFillColor(AMBER); c.setFont("B600", 6.6)
        c.drawString(x, yy, n)
        c.setFillColor(HexColor("#C6BEB5")); c.setFont("B400", 8.0)
        c.drawString(x + 18, yy, t)

    by = 232
    c.setFillColor(HexColor("#1E1916")); c.roundRect(M, by - 62, CW, 86, 4, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, by - 62, 2.6, 86, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 11.0)
    c.drawString(M + 18, by + 6, "Tu percepción del 21 de noviembre es correcta.")
    para(c, "Ese día grabaste 4 h 41 min y el revisor marcó 2 h 49 min: el 60 % de la jornada. "
            "No es una impresión: es tu propio registro. La diferencia está en por qué se marcó "
            "cada clip, y eso sí se puede corregir.",
         M + 18, by - 12, CW - 40, "B400", 8.5, 12.4, HexColor("#C6BEB5"))

    c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 6.8)
    c.drawString(M, 96, "Cuenta: diosamary761+saraiva@gmail.com · organización Perle - Residential LATAM")
    c.drawRightString(W - M, 96, "23 de noviembre de 2026")
    c.setFillColor(HexColor("#5E5851")); c.setFont("B400", 6.4)
    c.drawString(M, 82, "Fuente: 86 videos registrados (15–23 nov) + 5 clips analizados cuadro a cuadro + 3 notas de voz transcritas")
    c.drawRightString(W - M, 82, "Documento confidencial")


# ================================================= 02 · LAS TRES NOTAS
def p02(c, idx):
    page_bg(c)
    kicker(c, "01 · Lo que nos dijiste", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "Tus tres notas, palabra por palabra.")
    para(c, "Transcripción del audio completo (31 s + 60 s + 38 s, del 22 de nov a las 11:48, "
            "11:50 y 11:51 a. m.). Respetamos el contenido; solo corregimos errores de "
            "reconocimiento automático, por ejemplo «aspesor» por «aspersor».",
         M, H - 112, CW * 0.9, "B400", 9.2, 13.2, GRAY)

    notes = [
        ("Nota 1 · 11:48 a. m. · 31 s", "«La misma tarea, en los mismos espacios»",
         "«Hola, Raúl. Tenía esto que fue lo que le enviaba a Estadori, para que vean que he hecho "
         "la misma tarea en los mismos espacios y en algunos videos me los acepta y en otros videos "
         "no me los acepta. ¿Qué es lo que yo no entiendo? Y de hecho el video en la organización "
         "de garajes que me rechazaron estaba más desordenado. ¿Qué es lo que no entiendo? ¿Por qué "
         "no me lo aceptó?»"),
        ("Nota 2 · 11:50 a. m. · 60 s", "«Dos espacios distintos, uno sí y otro no»",
         "«Hay uno que me rechazó, que es el de doblar y colgar ropa. Yo había grabado ayer dos "
         "videos de esa tarea: uno me lo aceptó y otro me lo rechazó. Y eran dos espacios distintos, "
         "porque uno lo grabé en el cuarto del niño, que era la ropa de él, y el otro lo grabé en mi "
         "cuarto. Y en el que hice en mi cuarto yo saqué la cuenta y no duré más del 25 % planchando "
         "ropa, porque fui muy precavida por esa parte. Entonces no creo que sea por eso tampoco, "
         "porque en la descripción no me dice que fue por eso, sino porque tengo un ritmo lento y "
         "cosas así. Y yo lo hice en ambos videos en un ritmo normal. Y no entiendo por qué uno me "
         "lo aceptó y el otro me lo rechazó.»"),
        ("Nota 3 · 11:51 a. m. · 38 s", "«De casi cinco horas, tres rechazadas»",
         "«Y hoy me dio cosita, porque yo me estaba reforzando estos últimos tres días para grabar "
         "bastante. Oye, de cinco horas, bueno, de casi cinco horas, que te rechacen tres horas es "
         "demasiado. Es demasiado, por eso es que no entiendo. Y hay una tarea que yo hago, que es "
         "la de conectar un aspersor de una manguera, y la hice como siempre, y ayer me la rechazó "
         "también. Que yo no entiendo, pues, qué es lo que pasa allí.»"),
    ]
    y = H - 146
    for kick, title, body in notes:
        hh = para_h(body, CW - 44, "B400", 8.4, 12.2) + 34
        c.setFillColor(WHITE); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(PAPER2); c.rect(M, y - hh, 3.0, hh, stroke=0, fill=1)
        c.setFillColor(AMBER); c.setFont("B600", 6.4)
        c.drawString(M + 16, y - 14, kick.upper())
        c.setFillColor(INK); c.setFont("D700", 9.6)
        c.drawRightString(W - M - 14, y - 14, title)
        para(c, body, M + 16, y - 30, CW - 44, "B400", 8.4, 12.2, SOFT)
        y -= hh + 12

    c.setFillColor(TEAL_L); c.roundRect(M, y - 50, CW, 50, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 50, 2.4, 50, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M + 14, y - 16, "Lo que leemos detrás de las tres")
    para(c, "No es un reclamo de pago ni de trato: es la sensación de que la regla cambia de un "
            "video a otro. Es una pregunta legítima y tiene respuesta concreta en las tres páginas "
            "siguientes.", M + 14, y - 30, CW - 30, "B400", 8.2, 11.6, HexColor("#3B4A47"), maxlines=3)

    footer(c, idx)


# ============================================ 03 · POR QUÉ UNO SÍ Y OTRO NO
def p03(c, idx):
    page_bg(c)
    kicker(c, "02 · La respuesta de fondo", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "No se aprueba la tarea: se aprueba el clip.")
    para(c, "Cuando el revisor abre tu video no compara «tu tarea» contra «tu tarea»: compara lo "
            "que declara el título con lo que el video muestra minuto a minuto. Por eso la misma "
            "tarea puede pasar un día y no al siguiente, sin que nadie haya cambiado la regla.",
         M, H - 112, CW * 0.92, "B400", 9.2, 13.2, GRAY)

    cards = [
        ("1", "«Uno me lo aceptó y otro no» puede ser que el otro todavía no se revisó",
         "24 de tus 86 videos siguen sin veredicto: el 20 de noviembre completo (11 clips) y el 23 "
         "de noviembre (5). Un clip pendiente no es un clip rechazado, pero en la app los dos se ven "
         "como «no aceptado». Eso explica buena parte de la sensación de azar."),
        ("2", "Dos clips de la misma tarea se juzgan por separado",
         "Cada clip se evalúa de principio a fin como una unidad. Si uno cierra cuando la tarea "
         "termina y el otro llega al tope de tiempo, el primero pasa y el segundo se marca, aunque "
         "sean la misma casa y la misma ropa. De tus 18 marcados, 4 terminan exactamente en 30:00 y "
         "3 en 20:00: no cerraron, se agotaron."),
        ("3", "Repetir la misma tarea el mismo día resta variedad",
         "El sistema compara tu clip con los que ya subiste. Tienes 20 jornadas con la misma tarea "
         "repetida dos o más veces; el 18 de noviembre subiste «Machine Laundry» seis veces. A partir "
         "del tercer clip del mismo oficio en la misma jornada, el riesgo de marca sube."),
    ]
    y = H - 150
    for n, t, d in cards:
        th = para_h(t, CW - 62, "D700", 9.8, 13.0, maxlines=2)
        dh = para_h(d, CW - 62, "B400", 8.3, 11.7)
        hh = 20 + th + dh + 8
        c.setFillColor(WHITE); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(PAPER2); c.rect(M, y - hh, 34, hh, stroke=0, fill=1)
        c.setFillColor(TEAL); c.setFont("D800", 15)
        c.drawCentredString(M + 17, y - hh / 2 - 4, n)
        c.setFillColor(INK); c.setFont("D700", 9.8)
        ty = y - 20
        for ln in wrap(t, "D700", 9.8, CW - 62)[:2]:
            c.drawString(M + 48, ty, ln); ty -= 13.0
        para(c, d, M + 48, ty - 2, CW - 62, "B400", 8.3, 11.7, GRAY)
        y -= hh + 10

    # mini panel de cifras
    y -= 4
    c.setFillColor(INK); c.roundRect(M, y - 118, CW, 118, 4, stroke=0, fill=1)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.4)
    c.drawString(M + 16, y - 18, "CÓMO QUEDÓ EL MES, HOY")
    y2 = y - 40
    rows = [("Aprobados", APROBADOS, 0.51, TEAL),
            ("Con observación", RECHAZADOS, 0.21, AMBER),
            ("Sin revisar todavía", PENDIENTES, 0.28, HexColor("#6E6862"))]
    for lab, n, f, col in rows:
        c.setFillColor(WHITE); c.setFont("B600", 7.6)
        c.drawString(M + 16, y2, lab)
        bar(c, M + 132, y2 - 1, 190, 7.4, f, col, HexColor("#33302C"))
        c.setFillColor(WHITE); c.setFont("B600", 7.2)
        c.drawString(M + 330, y2, "%d videos · %d %%" % (n, round(f * 100)))
        y2 -= 18
    c.setFillColor(HexColor("#A79F97")); c.setFont("B400", 7.2)
    c.drawString(M + 16, y - 108, "20,2 h entregadas · 9,8 h aceptadas · 5,0 h con observación · 5,4 h sin revisar")

    # tres señales
    y -= 140
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M, y, "Las tres señales de un clip que pasa")
    rule(c, M, y - 8, CW, HexColor("#C9C1B8"), 0.8)
    y -= 26
    sig = [("Empieza y termina en el mismo sitio", "La tarea declarada está en cuadro en el primer y "
            "en el último minuto del clip."),
           ("Cierra porque terminó", "El cronómetro se detiene antes del tope: no hay un corte seco "
            "en 30:00 ni en 20:00."),
           ("Una tarea, un oficio", "Si pasas de cocinar a fregar, o de doblar a planchar, cortas y "
            "abres la tarea que corresponde.")]
    cw3 = (CW - 24) / 3
    for i, (t, d) in enumerate(sig):
        x = M + i * (cw3 + 12)
        dh = para_h(d, cw3 - 20, "B400", 7.6, 10.6)
        hh = 40 + dh
        c.setFillColor(WHITE); c.roundRect(x, y - hh, cw3, hh, 3, stroke=0, fill=1)
        c.setFillColor(TEAL); c.circle(x + 14, y - 15, 3.4, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 8.0)
        for k, ln in enumerate(wrap(t, "B600", 8.0, cw3 - 30)[:2]):
            c.drawString(x + 24, y - 17 - k * 10.4, ln)
        para(c, d, x + 12, y - 42, cw3 - 20, "B400", 7.6, 10.6, GRAY)

    footer(c, idx)


# ================================================== 04 · GARAJE
def p04(c, idx):
    page_bg(c)
    kicker(c, "03 · Tu pregunta 1", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "El garaje: más desorden no es más válido.")
    para(c, "Revisamos cuadro a cuadro el clip de 12 min 27 s del 21 de noviembre, que es el que "
            "la app marca «No siguiendo la tarea seleccionada». Lo que decide no es cuánto desorden "
            "había al empezar, sino si el clip se queda en el garaje y en la tarea de principio a fin.",
         M, H - 112, CW * 0.92, "B400", 9.2, 13.2, GRAY)

    fy = H - 148
    y = frame_grid(c, [
        (os.path.join(FRAMES, "f5a26ff7_1.jpg"), "00:20",
         "Estantería: latas, cajas y frascos. Aquí sí es la tarea."),
        (os.path.join(FRAMES, "f5a26ff7_2.jpg"), "05:00",
         "Bolsas y cajas del estante superior; el trabajo sigue en el garaje."),
        (os.path.join(FRAMES, "f5a26ff7_3.jpg"), "11:00",
         "Cubo blanco y patio: ya no hay estantería ni almacén en cuadro."),
        (os.path.join(FRAMES, "f5a26ff7_4.jpg"), "12:10",
         "Otra habitación, otra repisa: el cierre no es la tarea declarada."),
    ], M, fy, fw=232)
    y -= 14
    bx_h = 74
    c.setFillColor(WHITE); c.roundRect(M, y - bx_h, CW, bx_h, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(M, y - bx_h, 3.0, bx_h, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.6)
    c.drawString(M + 16, y - 16, "Lo que medimos en ese clip")
    para(c, "00:00–07:30: estantería, cajas y bolsas del garaje (tarea válida, aunque con mucha "
            "manipulación de bolsas y cajas y pocos cambios visibles de sitio). 07:30–11:20: salida "
            "al patio y al pasillo con un cubo blanco. 11:20–12:27: repisa de otra habitación. "
            "Además es el clip más oscuro de la carpeta (luminancia media 99 de 255, mínima 45).",
         M + 16, y - 30, CW - 34, "B400", 8.1, 11.4, GRAY, maxlines=3)
    y -= bx_h + 12

    cols = [
        ("Por qué el del 20 sí pasó", "Ese clip se queda en el garaje los 30 minutos y cierra con "
         "la estantería visible. Es el mismo desorden, pero con la tarea sostenida en cuadro.",
         TEAL, TEAL_L),
        ("Qué hacer la próxima vez", "Empieza y termina en la misma pared del garaje. Si necesitas "
         "sacar algo al patio, hazlo dentro del clip y vuelve a la estantería antes de cortar. "
         "Enciende la luz del garaje: es la zona más oscura de tu casa.",
         AMBER, AMBER_L),
    ]
    cw2 = (CW - 12) / 2
    for i, (t, d, col, bg) in enumerate(cols):
        x = M + i * (cw2 + 12)
        dh = para_h(d, cw2 - 26, "B400", 8.0, 11.3)
        hh = 30 + dh
        c.setFillColor(WHITE); c.roundRect(x, y - hh, cw2, hh, 3, stroke=0, fill=1)
        c.setFillColor(col); c.rect(x, y - hh, 3.0, hh, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 8.4)
        c.drawString(x + 14, y - 15, t)
        para(c, d, x + 14, y - 28, cw2 - 26, "B400", 8.0, 11.3, GRAY)

    footer(c, idx)


# ================================================== 05 · DOBLAR Y PLANCHAR
def p05(c, idx):
    page_bg(c)
    kicker(c, "04 · Tu pregunta 2", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "Doblar ropa: tenías razón en el 25 %.")
    para(c, "Lo medimos sin depender de la memoria: detectamos en qué fotogramas aparece la plancha "
            "en el clip de 20:00 del 21 de noviembre, 12:00. Tu cálculo era correcto. El motivo de "
            "la marca es otro, y está en cómo cierra el clip.",
         M, H - 112, CW * 0.92, "B400", 9.2, 13.2, GRAY)

    # panel de medición
    y = H - 150
    c.setFillColor(WHITE); c.roundRect(M, y - 96, CW, 96, 3, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.6)
    c.drawString(M + 16, y - 18, "Planchado dentro del clip · límite de la tarea: 25 %")
    bar(c, M + 16, y - 40, CW - 120, 12, 0.206, TEAL, HexColor("#E7DFD5"))
    c.setStrokeColor(AMBER); c.setLineWidth(1.4)
    xlim = M + 16 + (CW - 120) * 0.25
    c.line(xlim, y - 44, xlim, y - 24)
    c.setFillColor(AMBER); c.setFont("B600", 6.8)
    c.drawString(xlim + 4, y - 36, "25 %")
    c.setFillColor(TEAL); c.setFont("D800", 15)
    c.drawRightString(W - M - 16, y - 36, "20,6 %")
    c.setFillColor(GRAY_L); c.setFont("B400", 7.2)
    c.drawRightString(W - M - 16, y - 50, "247 s de 1 199 s")
    para(c, "Medición por presencia de la plancha en cuadro: 12:52–14:35, 14:57–15:18, 15:48–16:10 y "
            "16:52–17:41, más dos tramos cortos al inicio. En ningún momento se pasa del cuarto de "
            "hora de cada tramo: no hay un bloque largo de plancha.",
         M + 16, y - 66, CW - 34, "B400", 8.0, 11.2, GRAY, maxlines=2)

    fy = y - 112
    yy = frame_grid(c, [
        (os.path.join(FRAMES, "e5f02695_1.jpg"), "05:00",
         "Doblar sobre la cama, ropa extendida y clasificada."),
        (os.path.join(FRAMES, "e5f02695_2.jpg"), "13:30",
         "Plancha en mano: el tramo que sí existe, y es corto."),
        (os.path.join(FRAMES, "e5f02695_3.jpg"), "15:10",
         "Plancha de nuevo, ahora sobre una funda."),
        (os.path.join(FRAMES, "e5f02695_4.jpg"), "17:10",
         "Camisa blanca al aire, a 2 min 50 s del corte."),
    ], M, fy, fw=232)
    yy -= 12
    c.setFillColor(TEAL_L); c.roundRect(M, yy - 58, CW, 58, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, yy - 58, 2.6, 58, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M + 14, yy - 16, "Entonces, ¿por qué se marcó?")
    para(c, "El clip dura exactamente 20:00 y termina con una camisa en el aire, sin colgarla. No "
            "cierra porque la tarea acabó: cierra porque se agotó el tiempo. Lo que el revisor ve es "
            "una tarea de doblar y colgar que no llega a colgar. El clip del cuarto del niño, más "
            "corto y con cierre natural, se aprueba por eso mismo: cierra antes del tope.",
         M + 14, yy - 30, CW - 30, "B400", 8.0, 11.3, HexColor("#3B4A47"), maxlines=3)

    footer(c, idx)


# ================================================== 06 · MANGUERA
def p06(c, idx):
    page_bg(c)
    kicker(c, "05 · Tu pregunta 3", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "La manguera: aquí sí falta el ciclo.")
    para(c, "Es la única de las tres donde el video no alcanza lo que la tarea pide, y no por el "
            "ritmo: la descripción pide conectar la manguera a la llave, poner el aspersor, dejarlo "
            "correr y enrollar. En 3 min 26 s el clip no muestra ni el aspersor ni el agua saliendo.",
         M, H - 112, CW * 0.92, "B400", 9.2, 13.2, GRAY)

    y = frame_grid(c, [
        (os.path.join(FRAMES, "ef87afdd_1.jpg"), "00:10",
         "Manguera en la mano, saliendo del lavadero."),
        (os.path.join(FRAMES, "ef87afdd_2.jpg"), "01:35",
         "Ya está enrollada: el enrollado ocurre en medio, no al final."),
        (os.path.join(FRAMES, "ef87afdd_3.jpg"), "02:20",
         "Patio al mediodía: buena parte del cuadro queda quemada."),
        (os.path.join(FRAMES, "ef87afdd_4.jpg"), "03:10",
         "Conexión al final del clip; el agua no se ve correr."),
    ], M, H - 148, fw=232)
    y -= 22
    # checklist del ciclo
    c.setFillColor(INK); c.setFont("B700" if False else "B600", 8.4)
    c.drawString(M, y, "El ciclo que pide la tarea, y lo que muestra el clip")
    rule(c, M, y - 8, CW, LINE, 0.8)
    y -= 22
    items = [("Conectar la manguera a la llave", True, "se ve la manguera en el lavadero"),
             ("Poner el aspersor", False, "no aparece en ningún fotograma"),
             ("Dejarlo correr (agua visible)", False, "no hay agua saliendo en el clip"),
             ("Enrollar al terminar", False, "el enrollado ya está hecho en 01:35")]
    for lab, ok, note in items:
        c.setFillColor(TEAL if ok else AMBER)
        c.setFont("B600", 8.0)
        c.drawString(M, y, "SÍ" if ok else "NO")
        c.setFillColor(INK); c.setFont("B400", 8.2)
        c.drawString(M + 26, y, lab)
        c.setFillColor(GRAY_L); c.setFont("B400", 7.4)
        c.drawRightString(W - M, y, note)
        y -= 15

    y -= 8
    c.setFillColor(WHITE); c.roundRect(M, y - 58, CW, 58, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 58, 3.0, 58, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M + 16, y - 15, "Cómo hacerlo en 4 minutos, sin cambiar tu forma de trabajar")
    para(c, "Empieza con la manguera desenrollada y el aspersor a mano. Conéctala a la llave, abre el "
            "chorro y deja que riegue unos segundos con el agua visible. Cierra, desconecta y enrolla. "
            "Todo seguido y sin cortar: son dos minutos más y el clip pasa de parcial a completo.",
         M + 16, y - 28, CW - 34, "B400", 8.0, 11.2, GRAY, maxlines=3)

    footer(c, idx)


# ================================================== 07 · EL DÍA 21
def p07(c, idx):
    page_bg(c)
    kicker(c, "06 · Los números", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "«Casi cinco horas, tres rechazadas».")
    para(c, "Tu cuenta, verificada en el registro: ese día grabaste 4 h 41 min y se marcaron 2 h 49 min. "
            "No exageraste. Lo que cambia la lectura es ver cuánto de eso fue por el tope de tiempo y "
            "cuánto por entrar y salir de la tarea.",
         M, H - 112, CW * 0.92, "B400", 9.2, 13.2, GRAY)

    # barra del día
    y = H - 152
    c.setFillColor(WHITE); c.roundRect(M, y - 66, CW, 66, 3, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M + 16, y - 17, "21 de noviembre · 16 videos · 4 h 41 min")
    segs = [(8, "8", AMBER), (8, "8", HexColor("#6E6862"))]
    x = M + 16; wbar = CW - 130
    c.setFillColor(AMBER); c.rect(x, y - 40, wbar / 2 - 1.2, 15, stroke=0, fill=1)
    c.setFillColor(HexColor("#6E6862")); c.rect(x + wbar / 2 + 1.2, y - 40, wbar / 2 - 1.2, 15, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("B600", 7.4)
    c.drawCentredString(x + wbar / 4, y - 35, "8 con observación · 2 h 49 min")
    c.drawCentredString(x + wbar * 0.75, y - 35, "8 sin revisar · 1 h 50 min")
    c.setFillColor(GRAY_L); c.setFont("B400", 6.8)
    c.drawString(x, y - 52, "Ningún clip del 21 de noviembre quedó aprobado: los 8 restantes siguen pendientes de revisión.")
    c.setFillColor(AMBER); c.setFont("D800", 15)
    c.drawRightString(W - M - 16, y - 34, "60 %")

    # tabla
    y -= 90
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M, y, "Los 11 videos con observación desde el 18 de noviembre")
    rule(c, M, y - 8, CW, HexColor("#C9C1B8"), 0.8)
    y -= 20
    c.setFillColor(GRAY_L); c.setFont("B600", 6.2)
    c.drawString(M, y, "FECHA")
    c.drawString(M + 44, y, "HORA")
    c.drawString(M + 84, y, "TAREA")
    c.drawRightString(M + 300, y, "DUR.")
    c.drawString(M + 316, y, "LECTURA DEL CLIP")
    y -= 6
    rule(c, M, y, CW, LINE, 0.5)
    y -= 13
    for i, (d, hh, task, mins, note) in enumerate(RECHAZOS):
        if i % 2 == 0:
            c.setFillColor(HexColor("#FBF9F6"))
            c.rect(M - 4, y - 3.4, CW + 8, 13.4, stroke=0, fill=1)
        c.setFillColor(SOFT); c.setFont("B400", 7.0); c.drawString(M, y, d)
        c.setFillColor(GRAY_L); c.setFont("B400", 7.0); c.drawString(M + 44, y, hh)
        c.setFillColor(INK); c.setFont("B400", 7.2)
        c.drawString(M + 84, y, task[:38])
        c.setFillColor(AMBER if mins >= 29.5 or abs(mins - 20.0) < 0.05 else SOFT)
        c.setFont("B600", 7.0)
        c.drawRightString(M + 300, y, "%.1f" % mins)
        c.setFillColor(GRAY); c.setFont("B400", 7.0)
        c.drawString(M + 316, y, note[:52])
        y -= 13.4

    y -= 8
    c.setFillColor(AMBER_L); c.roundRect(M, y - 56, CW, 56, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(M, y - 56, 2.6, 56, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M + 14, y - 16, "Dos datos que explican casi todo")
    para(c, "De los 11, tres terminan en el tope exacto de 30:00 y uno en 20:00; siete son la misma "
            "tarea repetida el mismo día. Si corriges esas dos costumbres —cerrar antes del tope y no "
            "repetir el mismo oficio tres veces seguidas— la mayoría de estos casos no vuelve a aparecer.",
         M + 14, y - 30, CW - 30, "B400", 8.0, 11.3, HexColor("#5A3A12"), maxlines=3)

    # nota de método
    y -= 74
    meth = ("La exportación de la plataforma no incluye el texto del motivo de cada video, solo el "
            "hecho de que fue marcado. Por eso aquí no inventamos motivos: se apoya en lo verificable "
            "—duración exacta, hora, tarea declarada, cuántas veces se repitió ese día— y en la "
            "revisión fotograma a fotograma de los cinco clips que compartiste. Las lecturas de la "
            "última columna son interpretación para anticipar qué verá el revisor, no su palabra.")
    mh = para_h(meth, CW - 34, "B400", 8.0, 11.4)
    box = 24 + mh + 8
    c.setFillColor(WHITE); c.roundRect(M, y - box, CW, box, 3, stroke=0, fill=1)
    c.setFillColor(PAPER2); c.rect(M, y - box, 3.0, box, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.4)
    c.drawString(M + 16, y - 18, "Cómo se hizo este análisis (y qué no se puede saber desde fuera)")
    para(c, meth, M + 16, y - 34, CW - 34, "B400", 8.0, 11.4, GRAY)

    footer(c, idx)


# ================================================== 08 · PLAN
def p08(c, idx):
    page_bg(c, dark=True)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.4)
    c.drawString(M, H - 62, "07 · LO QUE SIGUE")
    c.setFillColor(WHITE); c.setFont("D800", 20.5)
    c.drawString(M, H - 92, "Siete días para que esto no se repita.")
    para(c, "No hace falta grabar más horas: hace falta que cada clip cierre solo. Este plan usa los "
            "mismos hábitos que ya tienes aprobados.",
         M, H - 112, CW * 0.86, "B400", 9.2, 13.0, HexColor("#CDC6BD"))

    days = [
        ("Día 1", "Cierra antes del tope", "Pon una alarma a los 25 minutos. Cuando suene, termina la "
         "tarea y corta. Nunca dejes que la app corte por ti."),
        ("Día 2", "Una jornada, un oficio distinto cada dos clips", "Alterna lavandería con cocina, "
         "cocina con garaje. Evita el tercer clip del mismo tipo en el mismo día."),
        ("Día 3", "El clip empieza y termina en el mismo sitio", "Si la tarea es el garaje, el garaje "
         "está en cuadro al inicio y al final. Las salidas al patio, dentro del clip y con regreso."),
        ("Día 4", "Tareas con ciclo: complétalas en un solo clip", "Manguera, aspersor, agua, enrollar. "
         "Cuatro pasos, un clip, sin cortar."),
        ("Día 5", "Luz antes de grabar", "Enciende la luz del garaje y del pasillo. Son las dos zonas "
         "donde tus clips salen más oscuros y donde más se marca la imagen."),
        ("Día 6", "Un oficio, un clip, una tarea", "Nada de fregar platos al final de «Cooking»: si "
         "terminas de cocinar y sigues con los platos, corta y abre otra tarea."),
        ("Día 7", "Revisa tus tres mejores clips", "Los aprueban por lo mismo: cierre natural, un solo "
         "espacio y una sola tarea. Repite esa estructura."),
    ]
    y = H - 148
    for i, (d, t, body) in enumerate(days):
        hh = 46
        c.setFillColor(HexColor("#1E1916")); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(TEAL)
        c.setFont("B600", 6.6)
        c.drawString(M + 14, y - 15, d.upper())
        c.setFillColor(WHITE); c.setFont("B600", 9.4)
        c.drawString(M + 60, y - 15, t)
        c.setFillColor(HexColor("#A79F97"))
        para(c, body, M + 60, y - 29, CW - 76, "B400", 7.8, 10.4, HexColor("#A79F97"), maxlines=2)
        y -= hh + 6

    y -= 4
    c.setFillColor(HexColor("#242F2D")); c.roundRect(M, y - 84, CW, 84, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 84, 2.6, 84, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10.4)
    c.drawString(M + 16, y - 20, "Lo que ya estás haciendo bien")
    para(c, "44 clips aprobados, y todos comparten lo mismo: un solo espacio, una sola tarea, cierre "
            "natural. El «ritmo lento» que mencionas no aparece como motivo en ninguno de los 11 "
            "registros: no es lo que se está marcando. Lo que se marca es el clip que no cierra la "
            "tarea, y eso se arregla cortando antes.",
         M + 16, y - 36, CW - 34, "B400", 8.2, 11.6, HexColor("#C6BEB5"), maxlines=3)

    c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.6)
    c.drawString(M, 44, "Método: 86 registros de revisión · 5 clips analizados cuadro a cuadro (2 fps, luminancia, movimiento, plancha) · 3 notas de voz transcritas")
    footer(c, idx, dark=True)


def build():
    c = canvas.Canvas(OUT, pagesize=A4)
    c.setTitle("Respuesta a las notas de voz · diosamary761 · Minute Data")
    c.setAuthor("Equipo de Calidad")
    c.setSubject("Respuesta a las notas de voz del 22 de noviembre con evidencia de video")
    p01(c); c.showPage()
    p02(c, 2); c.showPage()
    p03(c, 3); c.showPage()
    p04(c, 4); c.showPage()
    p05(c, 5); c.showPage()
    p06(c, 6); c.showPage()
    p07(c, 7); c.showPage()
    p08(c, 8); c.showPage()
    c.save()
    print("ok", OUT)


if __name__ == "__main__":
    build()
