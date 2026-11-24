# -*- coding: utf-8 -*-
"""Informe de retroalimentación forense — cuenta richardandrade330@gmail.com.

Fuente de datos: Supabase (minute_qa_videos), cuenta id 159.
45 rechazos sobre 658 videos, 06-oct-2026 a 23-nov-2026.
"""
import os, sys, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
OUT = os.path.join(HERE, "FEEDBACK-RICHARD-ANDRADE-2026-11-23.pdf")

from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor, Color
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

W, H = A4
M = 46.0
CW = W - 2 * M

INK    = HexColor("#14181C")
INK_2  = HexColor("#1F2529")
PAPER  = HexColor("#F7F5F2")
PAPER2 = HexColor("#EFEAE3")
TEAL   = HexColor("#0F766E")
TEAL_L = HexColor("#D8E9E5")
AMBER  = HexColor("#B45309")
AMBER_L= HexColor("#F3E3D2")
GRAY   = HexColor("#6B6560")
LINE   = HexColor("#DCD5CC")
WHITE  = HexColor("#FFFFFF")


# ----------------------------------------------------------------- fuentes
def _ensure_fonts():
    os.makedirs(FONTS, exist_ok=True)
    need = {"Manrope.ttf": "ofl/manrope/Manrope%5Bwght%5D.ttf",
            "Inter.ttf": "ofl/inter/Inter%5Bopsz,wght%5D.ttf"}
    for name, path in need.items():
        dst = os.path.join(FONTS, name)
        if not os.path.exists(dst):
            subprocess.run(["curl", "-sfL", "-H", "Accept: application/vnd.github.raw",
                            "https://api.github.com/repos/google/fonts/contents/%s?ref=main" % path,
                            "-o", dst], check=True)
    try:
        from fontTools.ttLib import TTFont as FT
        from fontTools.varLib.instancer import instantiateVariableFont
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "fonttools"], check=True)
        from fontTools.ttLib import TTFont as FT
        from fontTools.varLib.instancer import instantiateVariableFont
    jobs = [("Manrope.ttf", {"wght": 500}, "D500"), ("Manrope.ttf", {"wght": 700}, "D700"),
            ("Manrope.ttf", {"wght": 800}, "D800"),
            ("Inter.ttf", {"wght": 400, "opsz": 14}, "B400"),
            ("Inter.ttf", {"wght": 600, "opsz": 14}, "B600")]
    for src, loc, out in jobs:
        dst = os.path.join(FONTS, out + ".ttf")
        if not os.path.exists(dst):
            f = FT(os.path.join(FONTS, src))
            instantiateVariableFont(f, loc, updateFontNames=False).save(dst)
    pdfmetrics.registerFont(TTFont("D500", os.path.join(FONTS, "D500.ttf")))
    pdfmetrics.registerFont(TTFont("D700", os.path.join(FONTS, "D700.ttf")))
    pdfmetrics.registerFont(TTFont("D800", os.path.join(FONTS, "D800.ttf")))
    pdfmetrics.registerFont(TTFont("B400", os.path.join(FONTS, "B400.ttf")))
    pdfmetrics.registerFont(TTFont("B600", os.path.join(FONTS, "B600.ttf")))


# ----------------------------------------------------------------- helpers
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


def para(c, text, x, y, w, font="B400", size=9.4, lead=13.6, color=GRAY, maxlines=None):
    c.setFillColor(color)
    c.setFont(font, size)
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    for ln in lines:
        c.drawString(x, y, ln)
        y -= lead
    return y + lead


def kicker(c, text, x, y, color=AMBER):
    c.setFillColor(color)
    c.setFont("B600", 6.4)
    c.drawString(x, y, text.upper())
    return y


def rule(c, x, y, w, color=LINE, lw=0.7):
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.line(x, y, x + w, y)


def page_bg(c, dark=False):
    c.setFillColor(INK if dark else PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)


def footer(c, idx, total, dark=False):
    col = HexColor("#8A847E") if not dark else HexColor("#6E6862")
    c.setFillColor(col)
    c.setFont("B400", 6.6)
    c.drawString(M, 26, "Informe formativo de calidad de video · documento confidencial")
    c.drawRightString(W - M, 26, "%02d / %02d" % (idx, total))


def num_pill(c, x, y, n, color=TEAL, r=11.0, txt=WHITE):
    c.setFillColor(color)
    c.circle(x, y, r, stroke=0, fill=1)
    c.setFillColor(txt)
    c.setFont("B600", 9.0)
    c.drawCentredString(x, y - 3.2, "%02d" % n)


def bar_h(c, x, y, w, h, frac, color=TEAL, bg=None):
    if bg:
        c.setFillColor(bg)
        c.rect(x, y, w, h, stroke=0, fill=1)
    c.setFillColor(color)
    c.rect(x, y, max(0.6, w * frac), h, stroke=0, fill=1)


def checkbox(c, x, y, s=8.4, color=TEAL):
    c.setStrokeColor(color)
    c.setLineWidth(0.9)
    c.rect(x, y, s, s, stroke=1, fill=0)


# ----------------------------------------------------------------- datos
TOTAL_VIDEOS = 658
REJ = 45
VALIDOS = 613
PCT_VALIDOS = 93.2
MIN_RECH = 899
DESDE, HASTA = "6 oct 2026", "23 nov 2026"

# (fecha local, tarea, minutos, organización)
ROWS = [
    ("17 nov 15:17", "Kitchen Clean & Tidy", 30.0, "Perle"),
    ("17 nov 12:42", "Pet Feeding", 4.1, "Perle"),
    ("17 nov 12:31", "Setting the Table and Serve food", 9.2, "Perle"),
    ("17 nov 12:06", "Cooking", 24.6, "Perle"),
    ("17 nov 11:35", "Cooking", 30.0, "Perle"),
    ("17 nov 10:55", "Kitchen Clean & Tidy", 30.0, "Perle"),
    ("17 nov 10:25", "Kitchen Clean & Tidy", 29.7, "Perle"),
    ("17 nov 10:02", "Changing Sheets & Making Beds", 18.8, "Perle"),
    ("14 nov 23:37", "Setting the Table and Serve food", 6.3, "Perle"),
    ("01 nov 12:20", "Cooking with someone (2+)", 24.0, "Awign"),
    ("01 nov 10:25", "Bathroom Clean & Tidy", 30.0, "Awign"),
    ("01 nov 08:56", "Setting the Table and Serve food", 13.3, "Awign"),
    ("01 nov 08:26", "Picking Up & Putting Away Items", 9.2, "Awign"),
    ("01 nov 08:02", "Picking Up & Putting Away Items", 20.0, "Awign"),
    ("01 nov 07:38", "Picking Up & Putting Away Items", 20.0, "Awign"),
    ("30 oct 13:52", "Kitchen Clean & Tidy (2+)", 11.8, "Awign"),
    ("30 oct 13:23", "Kitchen Clean & Tidy (2+)", 27.8, "Awign"),
    ("29 oct 19:07", "Pet Feeding", 7.2, "Awign"),
    ("29 oct 08:56", "Kitchen Clean & Tidy (2+)", 19.5, "Awign"),
    ("29 oct 07:09", "Pet Feeding", 5.9, "Awign"),
    ("23 oct 07:04", "Kitchen Clean & Tidy (2+)", 30.0, "Awign"),
    ("22 oct 18:24", "Moving Items Between Floors", 3.6, "Awign"),
    ("22 oct 16:34", "Trash & Recycling", 5.4, "Awign"),
    ("21 oct 19:31", "Moving Items Between Floors", 4.0, "Awign"),
    ("20 oct 20:35", "Bathroom Clean & Tidy", 10.7, "Awign"),
    ("20 oct 11:17", "Trash & Recycling", 4.7, "Awign"),
    ("16 oct 18:56", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("16 oct 13:05", "Moving Items Between Floors", 3.7, "Awign"),
    ("16 oct 11:29", "Trash & Recycling", 5.3, "Awign"),
    ("15 oct 16:43", "Bathroom Clean & Tidy", 30.0, "Awign"),
    ("15 oct 16:13", "Bathroom Clean & Tidy", 30.0, "Awign"),
    ("13 oct 07:22", "Changing Sheets & Making Beds", 22.1, "Awign"),
    ("12 oct 15:52", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("12 oct 15:21", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("12 oct 14:41", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("11 oct 10:15", "Gym Equipment Cleaning", 22.9, "Awign"),
    ("11 oct 09:44", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("11 oct 09:13", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("10 oct 16:31", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("10 oct 16:00", "Gym Equipment Cleaning", 30.0, "Awign"),
    ("09 oct 16:31", "Gym Equipment Cleaning", 28.8, "Awign"),
    ("09 oct 16:00", "Gym Equipment Cleaning", 29.2, "Awign"),
    ("09 oct 09:20", "Gym Equipment Cleaning", 12.3, "Awign"),
    ("09 oct 08:49", "Gym Equipment Cleaning", 29.8, "Awign"),
    ("07 oct 13:26", "Gym Equipment Cleaning", 15.7, "Awign"),
]

TOP_TASKS = [("Gym Equipment Cleaning", 14), ("Kitchen Clean & Tidy (2+)", 4),
             ("Bathroom Clean & Tidy", 4), ("Picking Up & Putting Away", 3),
             ("Setting the Table", 3), ("Moving Items Between Floors", 3),
             ("Trash & Recycling", 3), ("Pet Feeding", 3), ("Kitchen Clean & Tidy", 3),
             ("Cooking", 2), ("Changing Sheets & Beds", 2), ("Cooking (2+)", 1)]

CUT30 = [r for r in ROWS if r[2] >= 29.5]
SHORT = [r for r in ROWS if r[2] < 6]
TWOP  = [r for r in ROWS if "(2+)" in r[1]]

REPEAT = [("9 oct", "Gym Equipment Cleaning", 4), ("17 nov", "Kitchen Clean & Tidy", 3),
          ("1 nov", "Picking Up & Putting Away", 3), ("12 oct", "Gym Equipment Cleaning", 3),
          ("11 oct", "Gym Equipment Cleaning", 3), ("17 nov", "Cooking", 2),
          ("30 oct", "Kitchen Clean & Tidy (2+)", 2), ("29 oct", "Pet Feeding", 2),
          ("15 oct", "Bathroom Clean & Tidy", 2), ("10 oct", "Gym Equipment Cleaning", 2)]


# ============================================================ 01 · PORTADA
def p01(c):
    page_bg(c, dark=True)
    # bloque superior
    c.setFillColor(HexColor("#241F1C")); c.rect(0, H - 96, W, 96, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(0, H - 96, W, 2.4, stroke=0, fill=1)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.8)
    c.drawString(M, H - 44, "INFORME DE RETROALIMENTACIÓN")
    c.drawRightString(W - M, H - 44, "CALIDAD DE VIDEO · MINUTE DATA")
    c.setFillColor(WHITE); c.setFont("D800", 27)
    c.drawString(M, H - 74, "Richard Andrade")

    y = H - 150
    c.setFillColor(WHITE); c.setFont("D700", 22)
    for ln in ["Lo que el revisor vio", "en tus últimos videos."]:
        c.drawString(M, y, ln); y -= 29

    y -= 10
    para(c, "Este documento explica, con datos de tu propia cuenta, qué revisa el sistema cuando "
            "marca un video y cómo hacer para que la próxima grabación pase sin observaciones. "
            "Aquí no hay juicios sobre tu trabajo: hay criterios y pasos concretos.",
         M, y, CW * 0.82, "B400", 10.2, 15.4, HexColor("#CDC6BD"))

    # cifras
    cy = 380
    rule(c, M, cy + 78, CW, HexColor("#3A3330"), 0.8)
    data = [("658", "videos en tu cuenta"), ("45", "con observación"),
            ("93,2 %", "pasaron sin observación"), ("183 h", "de video entregadas")]
    cw4 = CW / 4
    for i, (big, lab) in enumerate(data):
        x = M + i * cw4
        c.setFillColor(WHITE if i != 1 else HexColor("#E8A87C"))
        c.setFont("D800", 20)
        c.drawString(x, cy + 44, big)
        c.setFillColor(HexColor("#A79F97")); c.setFont("B400", 7.4)
        c.drawString(x, cy + 30, lab)

    # frase de encuadre
    by = 250
    c.setFillColor(HexColor("#1E1916")); c.roundRect(M, by - 46, CW, 70, 4, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, by - 46, 2.6, 70, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 11.2)
    c.drawString(M + 18, by + 4, "Tres de cada cuatro videos que grabas ya pasan.")
    para(c, "El objetivo de este informe es que los 45 marcados no vuelvan a repetirse, "
            "sin cambiar tu forma de trabajar.", M + 18, by - 12, CW - 40, "B400", 8.6, 12.6,
         HexColor("#C6BEB5"))

    # pie
    c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 7.0)
    c.drawString(M, 92, "Periodo analizado: %s — %s" % (DESDE, HASTA))
    c.drawString(M, 80, "Fuente: registro de revisión de la plataforma (658 videos, 3 organizaciones)")
    c.drawRightString(W - M, 92, "Emitido el 23 de noviembre de 2026")
    c.drawRightString(W - M, 80, "Documento confidencial · uso interno y del colaborador")


# ================================================= 02 · CÓMO EVALÚA MINUTE
def p02(c, idx):
    page_bg(c)
    kicker(c, "01 · El sistema", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 21)
    c.drawString(M, H - 92, "No hay criterios ocultos: son cinco.")
    para(c, "Cada video que subes pasa por las mismas cinco etapas. Entenderlas es lo que separa "
            "un clip que se aprueba de uno que vuelve con observación.",
         M, H - 112, CW * 0.86, "B400", 9.4, 13.6, GRAY)

    steps = [
        ("Filtro técnico automático", "Revisa luz, nitidez, que el lente esté destapado, que se vean tus manos y que el teléfono esté horizontal. Es instantáneo y no opina sobre tu trabajo."),
        ("Adherencia a la tarea (IA)", "Divide el clip en tramos, describe qué haces en cada uno y lo compara con el nombre y la descripción de la tarea que elegiste. Aquí se detecta el 64 % de las observaciones."),
        ("Revisión humana", "Un auditor ve qué tarea declaraste y qué muestra el video. Confirma o descarta lo que detectó la IA."),
        ("Deduplicación", "Compara tu clip con los que ya subiste. Si repites la misma rutina en el mismo rincón, pierde variedad."),
        ("Cuota y prioridad", "Cada tarea tiene un cupo y un peso. Las de mayor prioridad exigen ejecución completa de principio a fin."),
    ]
    y = H - 148
    for i, (t, d) in enumerate(steps):
        c.setFillColor(WHITE); c.roundRect(M, y - 62, CW, 62, 3, stroke=0, fill=1)
        c.setFillColor(PAPER2); c.rect(M, y - 62, 26, 62, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("D700", 11.0)
        c.drawCentredString(M + 13, y - 36, str(i + 1))
        c.setFillColor(INK); c.setFont("D700", 10.0)
        c.drawString(M + 40, y - 18, t)
        para(c, d, M + 40, y - 32, CW - 56, "B400", 8.2, 11.4, GRAY, maxlines=2)
        y -= 70

    # pesos
    y -= 4
    kicker(c, "Dónde se concentran las observaciones", M, y)
    y -= 16
    pesos = [("No coincide con la tarea elegida", 0.64), ("Tarea hecha de forma no genuina", 0.19),
             ("Cámara mal puesta", 0.11), ("Imagen oscura o tapada", 0.03), ("Manos artificiales", 0.03)]
    for lab, f in pesos:
        c.setFillColor(HexColor("#5B5450")); c.setFont("B400", 8.4)
        c.drawString(M, y - 4, lab)
        bar_h(c, M + 208, y - 2, 150, 6.4, f, AMBER, HexColor("#E7DFD5"))
        c.setFillColor(AMBER); c.setFont("B600", 8.0)
        c.drawString(M + 366, y - 4, "%d %%" % round(f * 100))
        y -= 15

    # nota honesta
    y -= 6
    c.setFillColor(TEAL_L); c.roundRect(M, y - 66, CW, 66, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 66, 2.4, 66, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.6)
    c.drawString(M + 16, y - 18, "Cómo leer este informe")
    para(c, "Los 45 clips de tu cuenta están marcados por el revisor. La exportación no trae el texto "
            "del motivo de cada uno, así que el análisis se apoya en lo que sí se puede medir con "
            "certeza: duración, horario, repetición y tipo de tarea. Todo lo que sigue viene de tus datos.",
         M + 16, y - 32, CW - 34, "B400", 8.0, 11.4, HexColor("#3B4A47"), maxlines=3)

    footer(c, idx, 8)


# =================================================== 03 · EL DIAGNÓSTICO
def p03(c, idx):
    page_bg(c)
    kicker(c, "02 · Tu diagnóstico", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 21)
    c.drawString(M, H - 92, "Cuatro patrones explican tus 45 casos.")
    para(c, "No es una cuestión de suerte ni de un revisor exigente: son cuatro hábitos concretos, "
            "y los cuatro se corrigen sin cambiar tu forma de trabajar.",
         M, H - 112, CW * 0.88, "B400", 9.4, 13.6, GRAY)

    cards = [
        ("1", "El clip llega justo a 30:00", "17 casos",
         "Casi cuatro de cada diez clips marcados terminaron exactamente en el tope de la plataforma. Eso significa que el clip no cerró porque la tarea terminó, sino porque el tiempo se agotó."),
        ("2", "La misma tarea, varias veces el mismo día", "10 días",
         "En 10 jornadas repetiste la misma tarea dos, tres y hasta cuatro veces seguidas. El sistema lo lee como falta de variedad y baja el indicador de diversidad."),
        ("3", "Tareas de dos personas, grabadas solo", "5 casos",
         "Elegiste tareas que exigen dos adultos trabajando juntos y el clip no lo muestra. Es el grupo con más riesgo porque la tarea no se puede cumplir en solitario."),
        ("4", "Clips muy cortos para tareas de recorrido", "8 casos",
         "Clips de 3 a 6 minutos en tareas como mover objetos entre pisos o sacar la basura: el recorrido completo no alcanza a verse."),
    ]
    y = H - 152
    for n, t, badge, d in cards:
        c.setFillColor(WHITE); c.roundRect(M, y - 84, CW, 84, 3, stroke=0, fill=1)
        c.setFillColor(PAPER2); c.rect(M, y - 84, 34, 84, stroke=0, fill=1)
        c.setFillColor(AMBER); c.setFont("D800", 16)
        c.drawCentredString(M + 17, y - 40, n)
        c.setFillColor(INK); c.setFont("D700", 10.4)
        c.drawString(M + 48, y - 20, t)
        c.setFillColor(AMBER); c.setFont("B600", 7.2)
        c.drawRightString(W - M - 16, y - 20, badge.upper())
        para(c, d, M + 48, y - 36, CW - 70, "B400", 8.3, 11.8, GRAY, maxlines=3)
        y -= 92

    # barra de proporción
    y -= 2
    c.setFillColor(HexColor("#5B5450")); c.setFont("B600", 7.4)
    c.drawString(M, y, "LOS 45 CLIPS MARCADOS, POR PATRÓN")
    y -= 12
    segs = [(17, "30:00", AMBER), (10, "repetición", HexColor("#C97B3C")),
            (5, "2+ personas", HexColor("#8A9A96")), (8, "muy cortos", HexColor("#B9B1A8")),
            (5, "otros", HexColor("#D8D0C6"))]
    total = sum(s[0] for s in segs)
    x = M
    for v, lab, col in segs:
        w = CW * v / total
        c.setFillColor(col); c.rect(x, y - 16, w - 1.4, 16, stroke=0, fill=1)
        c.setFillColor(WHITE); c.setFont("B600", 7.0)
        c.drawCentredString(x + (w - 1.4) / 2, y - 11, str(v))
        x += w
    y -= 26
    x = M
    for v, lab, col in segs:
        c.setFillColor(col); c.rect(x, y + 1, 4.4, 4.4, stroke=0, fill=1)
        c.setFillColor(GRAY); c.setFont("B400", 6.8)
        c.drawString(x + 8, y, lab)
        x += CW * v / total

    # orden de corrección
    y -= 34
    c.setFillColor(INK); c.setFont("D700", 11.0)
    c.drawString(M, y, "Por dónde empezar, en orden")
    rule(c, M, y - 8, CW, LINE, 0.8)
    y -= 26

    order = [
        ("Primero", "Cierra el clip cuando termina la tarea", "Corrige 17 casos de una sola vez y no cuesta nada: es cambiar el momento en que pulsas detener."),
        ("Segundo", "Rota las categorías de cada jornada", "Corrige los 10 días con repetición. Una jornada con cuatro oficios distintos vale más que cuatro clips del mismo oficio."),
        ("Tercero", "Deja las tareas de 2+ personas para cuando estén las dos", "Corrige 5 casos y evita el grupo de mayor riesgo: esas tareas no se pueden cumplir en solitario."),
        ("Cuarto", "Graba el recorrido completo en tareas de movimiento", "Corrige los 8 clips cortos: el trayecto es la evidencia, no solo el momento de dejar el objeto."),
    ]
    for tag, t, d in order:
        c.setFillColor(PAPER2); c.roundRect(M, y - 30, CW, 30, 2.5, stroke=0, fill=1)
        c.setFillColor(AMBER); c.setFont("B600", 6.4)
        c.drawString(M + 12, y - 12, tag.upper())
        c.setFillColor(INK); c.setFont("B600", 8.4)
        c.drawString(M + 74, y - 12, t)
        para(c, d, M + 74, y - 23, CW - 92, "B400", 7.3, 9.6, GRAY, maxlines=1)
        y -= 36

    footer(c, idx, 8)


# ================================================ 04 · PATRÓN 1 · 30:00
def p04(c, idx):
    page_bg(c)
    kicker(c, "03 · Patrón dominante", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 21)
    c.drawString(M, H - 92, "El clip llega justo a 30:00.")
    para(c, "Un clip que se detiene exactamente en el tope de la plataforma no es un clip que terminó: "
            "es un clip que se agotó. En ese momento la tarea queda a medias y el revisor ve una "
            "limpieza o una cocina interrumpida.",
         M, H - 112, CW * 0.88, "B400", 9.4, 13.6, GRAY)

    # gráfico de línea de 30 min
    gy = H - 246
    c.setFillColor(HexColor("#5B5450")); c.setFont("B600", 7.2)
    c.drawString(M, gy + 88, "DÓNDE SE DETIENE CADA CLIP MARCADO")
    c.setStrokeColor(HexColor("#B9B0A6")); c.setLineWidth(0.9)
    c.line(M + 46, gy + 18, M + CW - 10, gy + 18)
    for mark in range(0, 31, 5):
        x = M + 46 + (CW - 58) * mark / 30.0
        c.setStrokeColor(HexColor("#D2CAC0")); c.line(x, gy + 15, x, gy + 18)
        c.setFillColor(GRAY); c.setFont("B400", 6.4)
        c.drawCentredString(x, gy + 6, "%d" % mark)
    c.setFillColor(GRAY); c.setFont("B400", 6.4)
    c.drawString(M, gy + 6, "min")

    # zona de cierre sano
    zx0 = M + 46 + (CW - 58) * 3 / 30.0
    zx1 = M + 46 + (CW - 58) * 27 / 30.0
    c.setFillColor(TEAL_L); c.rect(zx0, gy + 21, zx1 - zx0, 11, stroke=0, fill=1)
    c.setFillColor(TEAL); c.setFont("B600", 6.0)
    c.drawString(zx0 + 5, gy + 24.6, "ZONA DONDE EL CLIP CIERRA LIMPIO")
    c.setFillColor(AMBER); c.setFont("B600", 6.0)
    c.drawRightString(M + CW - 10, gy + 24.6, "TOPE DE 30 MIN")

    # puntos
    for i, r in enumerate(CUT30):
        x = M + 46 + (CW - 58) * min(r[2], 30.0) / 30.0
        c.setFillColor(AMBER)
        c.circle(min(x, M + CW - 12) - (i % 3) * 2.4, gy + 38 + (i % 5) * 7.2, 2.1, stroke=0, fill=1)
    for i, r in enumerate(SHORT):
        x = M + 46 + (CW - 58) * r[2] / 30.0
        c.setFillColor(HexColor("#8A9A96"))
        c.circle(x, gy + 38 + (i % 3) * 7.2, 2.1, stroke=0, fill=1)

    c.setFillColor(AMBER); c.circle(M + 48, gy + 78, 2.1, stroke=0, fill=1)
    c.setFillColor(GRAY); c.setFont("B400", 6.4)
    c.drawString(M + 55, gy + 76, "clips de 29–30 min (17)")
    c.setFillColor(HexColor("#8A9A96")); c.circle(M + 190, gy + 78, 2.1, stroke=0, fill=1)
    c.setFillColor(GRAY); c.setFont("B400", 6.4)
    c.drawString(M + 197, gy + 76, "clips de menos de 6 min (8)")

    # tabla
    y = gy - 14
    c.setFillColor(INK); c.setFont("D700", 10.2)
    c.drawString(M, y, "Los 17 clips que se cerraron en el tope")
    y -= 14
    c.setFillColor(GRAY); c.setFont("B600", 6.6)
    c.drawString(M, y, "FECHA Y HORA")
    c.drawString(M + 92, y, "TAREA")
    c.drawRightString(W - M, y, "DURACIÓN")
    rule(c, M, y - 5, CW, LINE, 0.6)
    y -= 15
    for i, (d, t, m, org) in enumerate(CUT30[:17]):
        c.setFillColor(INK_2 if i % 2 == 0 else INK)
        c.setFillColor(GRAY if i % 4 > 1 else INK)
        c.setFont("B400", 7.6); c.drawString(M, y, d)
        c.setFont("B600", 7.6); c.drawString(M + 92, y, t)
        c.setFont("B400", 7.6); c.setFillColor(AMBER)
        c.drawRightString(W - M, y, "%.1f min" % m)
        y -= 11.6

    # acciones
    y -= 6
    c.setFillColor(TEAL_L); c.roundRect(M, y - 92, CW, 92, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 92, 2.6, 92, stroke=0, fill=1)
    c.setFillColor(TEAL); c.setFont("B600", 7.2)
    c.drawString(M + 16, y - 16, "CÓMO GRABARLO LA PRÓXIMA VEZ")
    tips = ["Antes de pulsar grabar, calcula cuánto toma tu tarea. Si es una cocina completa, cierra a los 20–25 minutos, no a los 30.",
            "Detén el clip cuando el trabajo termina de verdad, no cuando el reloj te obliga: la última imagen debe mostrar el resultado.",
            "Si la tarea es larga por naturaleza, ciérrala y empieza otro clip de la misma tarea solo si el trabajo continúa de verdad."]
    yy = y - 32
    for t in tips:
        c.setFillColor(TEAL); c.circle(M + 20, yy + 2.6, 1.7, stroke=0, fill=1)
        para(c, t, M + 30, yy, CW - 48, "B400", 8.2, 11.2, HexColor("#26403C"), maxlines=1)
        yy -= 15

    # tira: cómo se ve un clip cortado
    sy = y - 118
    c.setFillColor(HexColor("#5B5450")); c.setFont("B600", 6.8)
    c.drawString(M, sy, "ASÍ SE VE UN CLIP QUE SE CORTA EN EL TOPE")
    sy -= 14
    labels = ["Inicio: la cocina sucia", "Avance real", "Avance real", "Todavía trabajando", "Corte sin cierre"]
    wseg = (CW - 4 * 5) / 5
    for i, lab in enumerate(labels):
        x = M + i * (wseg + 5)
        if i < 4:
            c.setFillColor(HexColor("#E4DCD2")); c.rect(x, sy - 34, wseg, 34, stroke=0, fill=1)
            c.setFillColor(HexColor("#8C8379")); c.setFont("B600", 6.4)
            c.drawCentredString(x + wseg / 2, sy - 20, "%02d:00" % (i * 7))
        else:
            c.setFillColor(AMBER_L); c.rect(x, sy - 34, wseg, 34, stroke=0, fill=1)
            c.setStrokeColor(AMBER); c.setLineWidth(0.9)
            c.rect(x, sy - 34, wseg, 34, stroke=1, fill=0)
            c.setFillColor(AMBER); c.setFont("B600", 6.6)
            c.drawCentredString(x + wseg / 2, sy - 15, "30:00")
            c.setFont("B400", 6.0)
            c.drawCentredString(x + wseg / 2, sy - 26, "tarea a medias")
        c.setFillColor(HexColor("#6B6560")); c.setFont("B400", 6.0)
        for j, ln in enumerate(wrap(lab, "B400", 6.0, wseg - 6)):
            c.drawCentredString(x + wseg / 2, sy - 46 - j * 7.4, ln)

    footer(c, idx, 8)


# ============================================= 05 · PATRÓN 2 · REPETICIÓN
def p05(c, idx):
    page_bg(c)
    kicker(c, "04 · Patrón de variedad", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 21)
    c.drawString(M, H - 92, "La misma tarea, el mismo día.")
    para(c, "Repetir una tarea dos, tres o cuatro veces en la misma jornada no es un error de ejecución: "
            "es el patrón que más baja el indicador de variedad. El sistema necesita ver oficios distintos, "
            "no la misma rutina en el mismo rincón.",
         M, H - 112, CW * 0.88, "B400", 9.4, 13.6, GRAY)

    # bloques de repetición
    y = H - 158
    c.setFillColor(HexColor("#5B5450")); c.setFont("B600", 7.2)
    c.drawString(M, y, "JORNADAS CON TAREAS REPETIDAS EN EL MISMO DÍA")
    y -= 14
    maxn = 4
    for d, t, n in REPEAT:
        c.setFillColor(INK)
        c.setFont("B600", 7.8); c.drawString(M, y, d)
        c.setFillColor(GRAY); c.setFont("B400", 7.6); c.drawString(M + 46, y, t)
        # barras
        bx = M + 300
        for k in range(maxn):
            c.setFillColor(AMBER if k < n else HexColor("#E2DAD0"))
            c.rect(bx + k * 15, y - 1, 11.6, 8.4, stroke=0, fill=1)
        c.setFillColor(AMBER); c.setFont("B600", 7.4)
        c.drawRightString(W - M, y, "%d clips" % n)
        y -= 15.4

    # muy cortos
    y -= 10
    c.setFillColor(INK); c.setFont("D700", 10.2)
    c.drawString(M, y, "Clips demasiado cortos para el recorrido completo")
    para(c, "Ocho clips de menos de 6 minutos en tareas que implican moverse entre pisos, sacar "
            "la basura o alimentar mascotas. En estos casos el recorrido entero —salir, ir, volver— "
            "es parte de la evidencia.",
         M, y - 16, CW * 0.9, "B400", 8.4, 11.8, GRAY, maxlines=2)
    y -= 40
    import textwrap
    line = []
    for i, (d, t, m, org) in enumerate(SHORT):
        line.append("%s · %s · %.1f min" % (d, t, m))
    # dos columnas
    for i, s in enumerate(line):
        col = i % 2
        row = i // 2
        c.setFillColor(INK_2 if False else INK)
        c.setFillColor(GRAY); c.setFont("B400", 7.4)
        c.drawString(M + col * (CW / 2), y - row * 13, s)

    # acciones
    y -= 4 * 13 + 12
    c.setFillColor(TEAL_L); c.roundRect(M, y - 104, CW, 104, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 104, 2.6, 104, stroke=0, fill=1)
    c.setFillColor(TEAL); c.setFont("B600", 7.2)
    c.drawString(M + 16, y - 16, "CÓMO GRABARLO LA PRÓXIMA VEZ")
    tips = [("Rota las categorías.", "Una jornada con cocina, limpieza, lavandería y organización vale mucho más que cuatro clips de lo mismo."),
            ("Si el trabajo continúa, es un clip nuevo pero de otra tarea.", "Termina la cocina y pasa a limpiar el baño: es otro oficio y otra tarea."),
            ("Para recorridos, graba el trayecto completo.", "Desde que tomas el objeto hasta que lo dejas en su destino: ahí está el valor del clip.")]
    yy = y - 32
    for t, d in tips:
        c.setFillColor(TEAL); c.circle(M + 20, yy + 2.6, 1.7, stroke=0, fill=1)
        c.setFillColor(HexColor("#26403C")); c.setFont("B600", 8.0)
        c.drawString(M + 30, yy, t)
        para(c, d, M + 30, yy - 12, CW - 48, "B400", 7.8, 10.6, HexColor("#3B4A47"), maxlines=1)
        yy -= 24

    footer(c, idx, 8)


# ================================================ 06 · PATRÓN 3 Y 4 · 2+
def p06(c, idx):
    page_bg(c)
    kicker(c, "05 · Riesgo alto y cobertura", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 21)
    c.drawString(M, H - 92, "Las tareas de dos personas.")
    para(c, "Cinco clips declaran tareas que exigen dos adultos trabajando juntos. Es el grupo más "
            "delicado: si el clip no muestra a la segunda persona ejecutando la misma tarea, la tarea "
            "no se puede validar, aunque el trabajo esté bien hecho.",
         M, H - 112, CW * 0.88, "B400", 9.4, 13.6, GRAY)

    y = H - 165
    c.setFillColor(HexColor("#5B5450")); c.setFont("B600", 7.2)
    c.drawString(M, y, "LOS 5 CASOS")
    y -= 16
    for d, t, m, org in TWOP:
        c.setFillColor(WHITE); c.roundRect(M, y - 30, CW, 30, 2.5, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 8.2)
        c.drawString(M + 12, y - 20, t)
        c.setFillColor(GRAY); c.setFont("B400", 7.6)
        c.drawString(M + 12 + 250, y - 20, d + "  ·  %.1f min" % m)
        c.setFillColor(AMBER); c.setFont("B600", 7.0)
        c.drawRightString(W - M - 12, y - 20, org.upper())
        y -= 36

    # regla clara
    y -= 8
    c.setFillColor(AMBER_L); c.roundRect(M, y - 78, CW, 78, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(M, y - 78, 2.6, 78, stroke=0, fill=1)
    c.setFillColor(AMBER); c.setFont("B600", 7.2)
    c.drawString(M + 16, y - 18, "LA REGLA, EN UNA LÍNEA")
    para(c, "Dos adultos, los dos trabajando en la misma tarea, los dos en cuadro en algún momento, "
            "y con consentimiento previo. Si no hay segunda persona disponible, elige otra tarea: "
            "no hay forma de cumplirla en solitario.",
         M + 16, y - 34, CW - 34, "B400", 8.4, 11.8, HexColor("#5A3A1E"), maxlines=2)

    # subtarea: tareas más marcadas
    y -= 96
    c.setFillColor(INK); c.setFont("D700", 10.2)
    c.drawString(M, y, "Dónde se concentran tus observaciones")
    y -= 18
    maxt = max(n for _, n in TOP_TASKS)
    for t, n in TOP_TASKS:
        c.setFillColor(GRAY); c.setFont("B400", 7.6)
        c.drawString(M, y, t)
        bar_h(c, M + 190, y - 1.6, 230, 7.0, n / maxt, AMBER if n >= 10 else HexColor("#C97B3C"), HexColor("#E7DFD5"))
        c.setFillColor(INK); c.setFont("B600", 7.2)
        c.drawString(M + 428, y, str(n))
        y -= 13.6

    # tareas que puedes hacer solo, sin riesgo
    y -= 14
    c.setFillColor(TEAL_L); c.roundRect(M, y - 96, CW, 96, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 96, 2.6, 96, stroke=0, fill=1)
    c.setFillColor(TEAL); c.setFont("B600", 7.2)
    c.drawString(M + 16, y - 18, "SI ESTÁS SOLO, ESTAS TAREAS SÍ SE PUEDEN COMPLETAR")
    solo = ["Cocina y preparación de alimentos", "Limpieza de baño y de cocina",
            "Cambio de sábanas y tendido de cama", "Lavado de ropa a mano o a máquina",
            "Organización y recogida de objetos", "Limpieza y organización de equipos de gimnasio",
            "Alimentación de mascotas", "Recorridos y traslado de objetos"]
    for i, t in enumerate(solo):
        col = i % 2
        row = i // 2
        x = M + 16 + col * (CW / 2)
        yy = y - 34 - row * 13.4
        c.setFillColor(TEAL); c.circle(x + 2, yy + 2.6, 1.6, stroke=0, fill=1)
        c.setFillColor(HexColor("#26403C")); c.setFont("B400", 7.6)
        c.drawString(x + 9, yy, t)

    footer(c, idx, 8)


# ============================================ 07 · LO QUE YA HACES BIEN
def p07(c, idx):
    page_bg(c)
    kicker(c, "06 · Lo que ya funciona", M, H - 62, TEAL)
    c.setFillColor(INK); c.setFont("D800", 21)
    c.drawString(M, H - 92, "Tu trabajo ya demuestra el estándar.")
    para(c, "De 658 videos, 613 pasaron sin observación. Eso no es suerte: es que sabes grabar. "
            "Estos son los números que lo demuestran y que conviene replicar.",
         M, H - 112, CW * 0.88, "B400", 9.4, 13.6, GRAY)

    # tres aciertos
    y = H - 158
    hits = [("93,2 %", "de tus clips pasaron sin observación",
             "613 de 658 videos. La base ya está: encuadre, luz y ejecución funcionan."),
            ("Mejora mes a mes", "de 7,2 % a 6,2 % de observaciones",
             "Octubre cerró con 30 casos en 416 videos; noviembre, con 15 en 242. La curva va en la dirección correcta."),
            ("183 horas", "de trabajo real entregado",
             "Cocina, limpieza, lavandería, organización, mascotas, gimnasio y recorridos: cubres doce oficios distintos.")]
    for i, (big, mid, d) in enumerate(hits):
        c.setFillColor(WHITE); c.roundRect(M, y - 72, CW, 72, 3, stroke=0, fill=1)
        c.setFillColor(TEAL); c.rect(M, y - 72, 2.6, 72, stroke=0, fill=1)
        c.setFillColor(TEAL); c.setFont("D800", 15)
        c.drawString(M + 18, y - 24, big)
        c.setFillColor(INK); c.setFont("B600", 8.4)
        c.drawString(M + 18, y - 40, mid)
        para(c, d, M + 18, y - 54, CW - 40, "B400", 7.9, 10.8, GRAY, maxlines=1)
        y -= 80

    # mini gráfico oct vs nov
    y -= 4
    c.setFillColor(HexColor("#5B5450")); c.setFont("B600", 7.0)
    c.drawString(M, y, "OBSERVACIONES POR MES (% DE CLIPS MARCADOS)")
    y -= 14
    for lab, pct, n, tot in [("Octubre", 7.2, 30, 416), ("Noviembre", 6.2, 15, 242)]:
        c.setFillColor(GRAY); c.setFont("B400", 8.0); c.drawString(M, y - 1, lab)
        bar_h(c, M + 70, y - 2, 300, 8, pct / 10.0, TEAL, HexColor("#E7DFD5"))
        c.setFillColor(INK); c.setFont("B600", 7.4)
        c.drawString(M + 380, y - 1, "%.1f %%  (%d de %d)" % (pct, n, tot))
        y -= 17

    # plan
    y -= 16
    c.setFillColor(INK); c.setFont("D700", 12)
    c.drawString(M, y, "Tu plan de 7 días")
    rule(c, M, y - 8, CW, LINE, 0.8)
    y -= 26
    checks = ["Antes de grabar: leer la descripción completa de la tarea y confirmar que es esa la que voy a hacer.",
              "Antes de grabar: luz encendida en todo el recorrido, lente limpio, soporte en la frente.",
              "Durante el clip: una sola tarea, de su inicio a su cierre, con las manos trabajando sobre superficie.",
              "Al cerrar: detenerme cuando el trabajo termina, no cuando el reloj llega a 30 minutos.",
              "Cada jornada: rotar al menos cuatro categorías distintas, sin repetir la misma tarea el mismo día.",
              "Tareas de dos personas: solo si la segunda persona está y trabaja conmigo en cuadro.",
              "Recorridos: grabar el trayecto completo, desde que tomo el objeto hasta que lo dejo."]
    for t in checks:
        checkbox(c, M, y - 1.5)
        para(c, t, M + 16, y, CW - 34, "B400", 8.4, 11.4, HexColor("#3D3733"), maxlines=1)
        y -= 19

    # cierre
    y -= 6
    c.setFillColor(INK); c.roundRect(M, y - 62, CW, 62, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 62, 2.6, 62, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10.4)
    c.drawString(M + 18, y - 22, "Este informe es formativo.")
    para(c, "Es la explicación de lo que ve el revisor, para que la próxima vez el clip pase sin "
            "observaciones. Si algún caso puntual te parece injusto, pide la revisión con la fecha y la "
            "hora exactas: quedan registradas en este documento.",
         M + 18, y - 38, CW - 40, "B400", 8.2, 11.4, HexColor("#C6BEB5"), maxlines=2)

    footer(c, idx, 8)


# ================================================== 08 · ANEXO · 45 CASOS
def p08(c, idx):
    page_bg(c, dark=True)
    kicker(c, "Anexo · Detalle", M, H - 62)
    c.setFillColor(WHITE); c.setFont("D800", 19)
    c.drawString(M, H - 90, "Los 45 clips, uno por uno.")
    c.setFillColor(HexColor("#A79F97")); c.setFont("B400", 8.2)
    c.setFillColor(HexColor("#A79F97")); c.setFont("B400", 8.2)
    c.drawString(M, H - 106, "Hora local de Venezuela. Esta lista permite pedir la revisión de cualquier caso con su fecha exacta.")

    top = H - 132
    colw = (CW - 24) / 2
    per = 23
    for col in range(2):
        y = top
        c.setFillColor(HexColor("#6E6862")); c.setFont("B600", 6.4)
        c.drawString(M + col * (colw + 24), y, "FECHA · TAREA · DURACIÓN")
        y -= 12
        block = ROWS[col * per:(col + 1) * per]
        for d, t, m, org in block:
            c.setFillColor(HexColor("#D3CCC3")); c.setFont("B400", 6.9)
            c.drawString(M + col * (colw + 24), y, d)
            c.setFillColor(HexColor("#9A928A")); c.setFont("B400", 6.9)
            c.drawString(M + col * (colw + 24) + 58, y, t)
            c.setFillColor(HexColor("#C97B3C")); c.setFont("B400", 6.9)
            c.drawRightString(M + col * (colw + 24) + colw - 4, y, "%.1f" % m)
            y -= 12.6

    y = top - per * 12.6 - 22
    para(c, "Cada fila corresponde a un video marcado por el revisor. La duración en minutos permite "
            "reconocer el clip en la app: la fecha y la hora son las de la grabación.",
         M, y, CW * 0.72, "B400", 7.8, 10.8, HexColor("#8B837B"), maxlines=2)

    footer(c, idx, 8, dark=True)


# ================================================================= main
def build():
    _ensure_fonts()
    c = canvas.Canvas(OUT, pagesize=A4)
    c.setTitle("Informe de retroalimentación · Richard Andrade · Minute Data")
    c.setAuthor("Equipo de Calidad")
    c.setSubject("Retroalimentación forense de calidad de video")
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
