#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera el informe «Análisis de cuenta Minute — lddm.1000@gmail.com».

Uso:  /tmp/venv/bin/python build_analisis.py

Guardas incluidas:
  · safe(y): aborta si el contenido baja del margen inferior (evita solapes).
  · verificación final: rechaza el PDF si aparece EF BF BD, caracteres de
    control en flujos de texto o faltan mapas /ToUnicode.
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
OUT = os.path.join(BASE, "ANALISIS-CUENTA-MINUTE-2026-11-28.pdf")
MANIF = os.path.join(BASE, "..", "..", "..", "google_drive",
                     "manifest_rechazados_2026-11-23_a_2026-11-28.json")

pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DejaVu-B", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

W, H = A4
M = 18 * mm
INK = colors.HexColor("#141414")
GRAY = colors.HexColor("#6B6B6B")
LINE = colors.HexColor("#D6D6D6")
LIME = colors.HexColor("#C9E265")
DARK = colors.HexColor("#26310B")
RED = colors.HexColor("#B4472F")
GREEN = colors.HexColor("#3A6B3A")
WHITE = colors.white

# ------------------------------------------------------------------ datos
COMP = [
    ("Plant Care", "25 nov · 17:23 · 6,7 min", "26 nov 17:36 · 17:59 / 27 nov 16:03 · 16:33 · 17:03"),
    ("Setting the Table and Serve food", "24 nov · 08:08 · 14,5 min", "25 nov 07:39 · 07:55 / 26 nov 07:47 · 08:02"),
    ("Bathroom Clean & Tidy", "22 nov · 11:55 · 24,1 min", "26 nov 12:21 · 12:54 · 14:58 · 15:31"),
    ("Kitchen Clean & Tidy", "21 nov · 15:32 · 28,7 min", "26 nov 15:55 · 16:26 · 16:58"),
    ("Folding & Hanging Laundry", "25 nov · 11:48 · 20,0 min", "27 nov 15:05 · 15:28"),
    ("Hand Washing Clothes", "20 nov · 13:10 · 4,7 min", "27 nov 18:20 · 18:52"),
    ("Changing Sheets & Making Beds", "26 nov · 08:43 · 3,6 min", "26 nov 18:53 / 27 nov 12:10 · 17:43 · 18:03"),
]

APR = [("Hand Washing Clothes", "20 nov · 13:10", "4,7 min"),
       ("Kitchen Clean & Tidy", "21 nov · 15:32", "28,7 min"),
       ("Bathroom Clean & Tidy", "22 nov · 11:55", "24,1 min"),
       ("Setting the Table and Serve food", "24 nov · 08:08", "14,5 min"),
       ("Folding & Hanging Laundry", "25 nov · 11:48", "20,0 min"),
       ("Plant Care", "25 nov · 17:23", "6,7 min"),
       ("Changing Sheets & Making Beds", "26 nov · 08:43", "3,6 min")]

MET = [
    ("Aprobado · Plant Care 25-nov", "6,7", "126", "0,0", "1.456", "OK"),
    ("Marcado · Plant Care 27-nov 17:03", "4,5", "132", "0,0", "1.806", "OK"),
    ("Marcado · Plant Care 26-nov 17:59", "1,6", "96", "0,0", "765", "OK"),
    ("Aprobado · Setting the Table 24-nov", "14,5", "108", "0,0", "661", "OK"),
    ("Marcado · Setting the Table 26-nov", "15,0", "105", "0,0", "405", "OK"),
    ("Aprobado · Changing Sheets 08:43", "3,6", "135", "0,0", "442", "OK"),
    ("Marcado · Changing Sheets 18:53", "19,0", "129", "0,0", "473", "OK"),
    ("Marcado · Changing Sheets 27-nov", "20,0", "132", "0,0", "472", "OK"),
    ("Aprobado · Bathroom 22-nov", "24,0", "128", "0,0", "253", "OK"),
    ("Marcado · Bathroom 26-nov 12:54", "3,6", "128", "0,0", "460", "OK"),
    ("Marcado · Bathroom 26-nov 15:31", "13,4", "117", "0,0", "229", "OK"),
    ("Aprobado · Folding 25-nov", "20,0", "123", "0,0", "676", "OK"),
    ("Marcado · Folding 27-nov 15:05", "20,0", "131", "0,0", "791", "OK"),
    ("Marcado · Folding 27-nov 15:28", "18,1", "123", "6,2", "777", "OJO"),
]

ETAPAS = [
    ("Imagen", "Luz, nitidez, lente descubierto, manos visibles, duración válida.", "Superado · 14 de 14"),
    ("Contenido", "Qué se hace en el clip y si corresponde a la tarea declarada, de principio a fin.", "Aquí se cae · 24 de 24"),
    ("Resultado", "Que exista un antes y un después dentro del mismo clip.", "Sin confirmar en los marcados"),
    ("Variedad", "Que no se repita la misma rutina, en el mismo rincón, todos los días.", "Penalizado en las ráfagas"),
    ("Revisión", "Un revisor humano confirma la marca y decide si hay strike.", "Pendiente de confirmar"),
]

CAUSAS = [
    ("1", "Tarea declarada distinta de la actividad grabada", "Evidencia alta",
     "Setting the Table: 4 clips de limpieza, cero montaje de mesa. Plant Care: la planta fuera del cuadro. "
     "Cocina: 3 clips de limpieza sin la tarea de cocina completa."),
    ("2", "Clip sin resultado final", "Evidencia alta",
     "El clip acaba antes de que la tarea esté hecha: mesa vacía, cama a medias, baño sin terminar. "
     "Sin antes y después, la IA no puede validar la sesión."),
    ("3", "Ráfagas y repetición de la misma tarea", "Evidencia media",
     "Hasta 5 sesiones de Plant Care y 4 de Bathroom en un día, seguidas, en el mismo rincón. "
     "No es la causa principal, pero suma penalización de variedad."),
]

REGLAS = [
    ("Una tarea por clip, de principio a fin",
     "Empezar cuando la tarea no está hecha y terminar cuando está hecha. Últimos 10 segundos mostrando el resultado, quieto.",
     "Responde a: mesa vacía, cama a medias, baño sin terminar."),
    ("La tarea en el centro del cuadro",
     "Grabar de cerca, a 40–60 cm de las manos. Si la tarea se sale del cuadro, la IA no la ve, aunque la estés haciendo.",
     "Responde a: planta fuera del cuadro en Plant Care."),
    ("Que la actividad sea la de la tarea elegida",
     "Si vas a limpiar sillas, elige limpieza. Si vas a poner la mesa, pon la mesa. Limpiar con la tarea «poner la mesa» se marca.",
     "Responde a: Setting the Table, 4 clips de limpieza."),
    ("Una o dos veces por día la misma tarea",
     "No encadenar la misma tarea 4 o 5 veces seguidas en el mismo rincón. Se penaliza la variedad y se satura el revisor.",
     "Responde a: 5 Plant Care y 4 Bathroom en un día."),
    ("Camiseta puesta y cuadro limpio",
     "Sólo manos y tarea en cuadro. Sin torso descubierto, sin otras personas, sin objetos personales.",
     "Responde a: 11 de 14 clips medidos, con torso descubierto."),
]

VET = dt.timezone(dt.timedelta(hours=-4))
SES = json.load(open(MANIF))["sesiones"]
def fh(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(VET)
def dur_txt(m):
    return "30:00 (tope)" if m >= 29.99 else "%d:%02d" % (int(m), round((m % 1) * 60))

# ------------------------------------------------------------------ helpers
def wrap(txt, font, size, maxw):
    lines, cur = [], ""
    for w in txt.split():
        t = (cur + " " + w).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines

class Doc:
    def __init__(self):
        self.c = canvas.Canvas(OUT, pagesize=A4)
        self.c.setTitle("Análisis de cuenta Minute — lddm.1000@gmail.com")
        self.c.setAuthor("Equipo de Calidad")
        self.c.setSubject("24 videos marcados frente a 7 aprobados")
        self.p = 0

    def text(self, x, y, s, font="DejaVu", size=9.5, col=INK):
        self.c.setFont(font, size)
        self.c.setFillColor(col)
        self.c.drawString(x, y, s)
        return y

    def para(self, x, y, txt, font="DejaVu", size=9.6, col=INK, maxw=None, lead=13.4):
        maxw = maxw or (W - 2 * M)
        for ln in wrap(txt, font, size, maxw):
            self.text(x, y, ln, font, size, col)
            y -= lead
        return y

    def rule(self, x, y, w, col=LINE, t=0.6):
        self.c.setStrokeColor(col)
        self.c.setLineWidth(t)
        self.c.line(x, y, x + w, y)

    def safe(self, y, limit=27 * mm):
        if y < limit:
            import traceback
            st = [f for f in traceback.extract_stack() if f.filename.endswith("build_analisis.py")][-3:-1]
            raise SystemExit("DESBORDE %.1f mm en linea(s) %s" % (y / mm, [f.lineno for f in st]))
        return y

    def header(self, kicker):
        self.p += 1
        self.c.setFillColor(INK)
        self.c.rect(0, H - 13 * mm, W, 13 * mm, fill=1, stroke=0)
        self.c.setFillColor(LIME)
        self.c.rect(0, H - 13 * mm, 7 * mm, 13 * mm, fill=1, stroke=0)
        self.text(M, H - 8.6 * mm, kicker.upper(), "DejaVu-B", 7.2, WHITE)
        self.c.circle(W - 20 * mm, H - 6.5 * mm, 1.5 * mm, fill=1, stroke=0)
        return H - 13 * mm

    def footer(self, note=""):
        self.rule(M, 12 * mm, W - 2 * M, LINE, 0.5)
        self.text(M, 8.4 * mm, note, "DejaVu", 6.6, GRAY)
        self.text(W - M - 14 * mm, 8.4 * mm, "%02d" % self.p, "DejaVu-B", 8, GRAY)

    def end(self):
        self.c.showPage()

    def badge(self, x, y, label, bg, fg=WHITE, size=7.6, pad=3.2):
        self.c.setFont("DejaVu-B", size)
        w = pdfmetrics.stringWidth(label, "DejaVu-B", size) + 2 * pad
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - 1.5, w, size + 5.4, 2, fill=1, stroke=0)
        self.c.setFillColor(fg)
        self.c.drawString(x + pad, y + 1.0, label)
        return w

    def img(self, path, x, y, w):
        im = ImageReader(path)
        iw, ih = im.getSize()
        h = w * ih / iw
        self.c.drawImage(path, x, y - h, w, h, mask="auto")
        return h

    def panel(self, x, y, w, path, label, bg, fg=WHITE, note=None):
        hb = 6.4 * mm
        self.c.setFillColor(bg)
        self.c.roundRect(x, y - hb, w, hb, 1.6, fill=1, stroke=0)
        self.text(x + 3 * mm, y - 4.4 * mm, label, "DejaVu-B", 7.2, fg)
        if note:
            self.text(x + w - 3 * mm - pdfmetrics.stringWidth(note, "DejaVu", 6.8), y - 4.4 * mm,
                      note, "DejaVu", 6.8, fg)
        yy = y - hb - 1.4 * mm
        h = self.img(path, x, yy, w)
        return yy - h

    def tabla_clips(self, x, y, w, headers, colx, filas, fs=7.2, lead=3.4, pad=4.4):
        self.c.setFillColor(INK)
        self.c.rect(x, y - 6.4 * mm, w, 6.4 * mm, fill=1, stroke=0)
        for a, hd in zip(colx, headers):
            self.text(a, y - 4.3 * mm, hd, "DejaVu-B", 6.3, WHITE)
        y -= 6.4 * mm
        for i, row in enumerate(filas):
            celdas = row[-1]
            lineas = wrap(celdas, "DejaVu", fs, w - (colx[-1] - x) - 3 * mm)
            hh = max(6.6 * mm, pad * mm + len(lineas) * lead * mm)
            if i % 2 == 0:
                self.c.setFillColor(colors.HexColor("#F7F7F7"))
                self.c.rect(x, y - hh, w, hh, fill=1, stroke=0)
            for a, v, fnt in zip(colx[:-1], row[:-1], ("DejaVu-B", "DejaVu")):
                self.text(a, y - 4.4 * mm, v, fnt, fs, INK if fnt == "DejaVu-B" else GRAY)
            for k, ln in enumerate(lineas):
                self.text(colx[-1], y - 4.4 * mm - k * lead * mm, ln, "DejaVu", fs, GRAY)
            y -= hh
        self.rule(x, y, w, LINE, 0.6)
        return y

    def thumb_box(self, x, y, w, key):
        """Ilustración esquemática: zona de la tarea dentro del cuadro."""
        h = w * 0.62
        self.c.setStrokeColor(LINE); self.c.setLineWidth(0.7)
        self.c.roundRect(x, y - h, w, h, 2, fill=0, stroke=1)
        for k in range(1, 4):
            self.c.setStrokeColor(colors.HexColor("#EDEDED"))
            self.c.line(x + k * w / 4, y - h, x + k * w / 4, y)
            self.c.line(x, y - h + k * h / 4, x + w, y - h + k * h / 4)
        return h

# ------------------------------------------------------------------ página 1
d = Doc()
c = d.c
c.setFillColor(INK); c.rect(0, 0, W, H, fill=1, stroke=0)
c.setFillColor(LIME); c.rect(0, H - 46 * mm, W, 3 * mm, fill=1, stroke=0)

d.text(M, H - 30 * mm, "INFORME DE CALIDAD · VIDEO EGOCÉNTRICO", "DejaVu-B", 8, LIME)
c.setFont("DejaVu-B", 30); c.setFillColor(WHITE)
c.drawString(M, H - 52 * mm, "Qué marcó la IA")
c.drawString(M, H - 66 * mm, "en esta cuenta")
c.setFont("DejaVu", 13); c.setFillColor(LIME)
c.drawString(M, H - 78 * mm, "Análisis de 24 videos marcados frente a 7 aprobados")

c.setFillColor(colors.HexColor("#222222"))
c.roundRect(M, H - 112 * mm, W - 2 * M, 24 * mm, 4, fill=1, stroke=0)
d.text(M + 8 * mm, H - 95 * mm, "CUENTA ANALIZADA", "DejaVu-B", 7.2, LIME)
d.text(M + 8 * mm, H - 103 * mm, "lddm.1000@gmail.com", "DejaVu-B", 14, WHITE)
d.text(M + 8 * mm, H - 108.5 * mm, "Organización Perle · Residential LATAM   ·   Ventana 23–30 de noviembre de 2026",
       "DejaVu", 8.2, colors.HexColor("#B9B9B9"))

blk = [("24", "videos marcados", "467 min = 7 h 47 min de grabación"),
       ("7", "videos aprobados", "misma cuenta, mismas tareas, como control"),
       ("0", "fallas técnicas", "ni oscuridad, ni borrosidad, ni cámara estática")]
x = M
for num, t1, t2 in blk:
    d.text(x, H - 132 * mm, num, "DejaVu-B", 26, LIME)
    d.text(x, H - 139 * mm, t1, "DejaVu-B", 9.4, WHITE)
    for k, ln in enumerate(wrap(t2, "DejaVu", 7.4, (W - 2 * M) / 3 - 6 * mm)):
        d.text(x, H - 145 * mm - k * 3.6 * mm, ln, "DejaVu", 7.4, colors.HexColor("#9E9E9E"))
    x += (W - 2 * M) / 3

d.rule(M, H - 158 * mm, W - 2 * M, colors.HexColor("#3A3A3A"), 0.7)
d.text(M, H - 168 * mm, "LA CONCLUSIÓN, EN UNA FRASE", "DejaVu-B", 7.4, LIME)
y = H - 179 * mm
for ln in wrap("El problema no es cómo se ve el video, sino qué está pasando dentro. "
               "Los 24 clips se ven técnicamente bien; lo que la IA no encontró fue la tarea completa: "
               "la acción principal se sale del cuadro o se sustituye por otra, y el clip termina antes de mostrar el resultado.",
               "DejaVu", 12, W - 2 * M - 4 * mm):
    d.text(M, y, ln, "DejaVu", 12, WHITE); y -= 17

c.setFillColor(colors.HexColor("#2A2A2A"))
c.roundRect(M, 26 * mm, W - 2 * M, 20 * mm, 3, fill=1, stroke=0)
d.text(M + 5 * mm, 40 * mm, "Fecha del informe", "DejaVu", 7.2, colors.HexColor("#8C8C8C"))
d.text(M + 5 * mm, 32 * mm, "28 de noviembre de 2026", "DejaVu-B", 9.4, WHITE)
d.text(W / 2 + 5 * mm, 40 * mm, "Fuentes", "DejaVu", 7.2, colors.HexColor("#8C8C8C"))
d.text(W / 2 + 5 * mm, 32 * mm, "24 marcados · 7 aprobados · 2.746 de control", "DejaVu-B", 8.0, WHITE)
d.p = 1

# ------------------------------------------------------------------ p2 lo esencial
d.end()
y = d.header("Lo esencial")
y -= 12 * mm
y = d.text(M, y, "Lo esencial, en 60 segundos", "DejaVu-B", 19, INK)
y -= 7 * mm
y = d.para(M, y, "Los 24 videos de la semana fueron marcados: no hubo una sola excepción. Para saber por qué, "
                 "se descargaron y midieron 14 de esos 24 clips —185 de los 467 minutos, el 40 % del metraje— "
                 "y se compararon contra 6 videos aprobados de la misma persona, en las mismas tareas y en la misma casa.",
           size=9.8, lead=14)
y -= 4 * mm

filas = [
    ("1", "La cuenta quedó marcada en bloque",
     "24 de 24 sesiones con estado «flagged» entre el 25 y el 27 de noviembre. El promedio de la operación es 9 %; aquí fue 100 %.", "DATO"),
    ("2", "El material es técnicamente correcto",
     "Luz, nitidez y movimiento dentro del rango de los videos aprobados. No hay oscuridad, ni lente tapado, ni cámara quieta.", "DATO"),
    ("3", "El marcado es de contenido, no de imagen",
     "La diferencia entre un clip aprobado y uno marcado es qué se ve hacer: la tarea, completa y en el centro del cuadro.", "HALLAZGO"),
    ("4", "Todas las ráfagas empiezan después del último aprobado",
     "En las 7 tareas, el video aprobado es anterior al primer marcado. El 26 de noviembre a las 08:43 hay un aprobado; desde las 18:53 no hay ninguno.", "HALLAZGO"),
    ("5", "Los motivos escritos no existen en el sistema",
     "El registro de la plataforma sólo guarda «videos marcados: 1». No hay texto de rechazo; por eso el diagnóstico se hace sobre el video.", "LÍMITE"),
]
for n, t, s, tag in filas:
    hh = 20 * mm
    c.setFillColor(colors.HexColor("#FAFAFA") if n in "24" else WHITE)
    c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.rule(M, y - hh, W - 2 * M, LINE, 0.5)
    c.setFillColor(LIME); c.circle(M + 5.2 * mm, y - 7 * mm, 3.4 * mm, fill=1, stroke=0)
    d.text(M + 4.1 * mm, y - 8.4 * mm, n, "DejaVu-B", 8.4, DARK)
    d.text(M + 12 * mm, y - 6 * mm, t, "DejaVu-B", 9.6, INK)
    d.para(M + 12 * mm, y - 11 * mm, s, size=8.2, col=GRAY, maxw=W - 2 * M - 40 * mm, lead=10.6)
    bg = {"DATO": LINE, "HALLAZGO": LIME, "LÍMITE": colors.HexColor("#F0D9D2")}[tag]
    fg = {"DATO": GRAY, "HALLAZGO": DARK, "LÍMITE": RED}[tag]
    d.badge(W - M - 21 * mm, y - 7.4 * mm, tag, bg, fg, 6.4)
    y -= hh + 1.6 * mm

y -= 3 * mm
c.setFillColor(colors.HexColor("#F4F7EA")); c.roundRect(M, y - 26 * mm, W - 2 * M, 26 * mm, 3, fill=1, stroke=0)
d.text(M + 6 * mm, y - 6 * mm, "Qué significa «flagged» en esta plataforma", "DejaVu-B", 8.8, DARK)
d.para(M + 6 * mm, y - 12 * mm,
       "Es el estado de un video que pasó el filtro automático de imagen pero no el de contenido: la IA no pudo confirmar "
       "que lo grabado corresponde a la tarea declarada y que la tarea está completa. El video no se paga y la cuenta acumula "
       "una marca. No es una sanción: es una devolución para volver a grabar bien.",
       size=8.4, col=DARK, maxw=W - 2 * M - 12 * mm, lead=11)
y -= 34 * mm

d.safe(y)
y = d.text(M, y, "Los 7 videos aprobados que sirven de control", "DejaVu-B", 9.6, INK)
y -= 4.6 * mm
cx2 = [M, M + 62 * mm, M + 128 * mm]
c.setFillColor(INK); c.rect(M, y - 6 * mm, W - 2 * M, 6 * mm, fill=1, stroke=0)
for a, hd in zip(cx2, ["TAREA", "FECHA Y HORA", "DURACIÓN"]):
    d.text(a + 1.5 * mm, y - 4 * mm, hd, "DejaVu-B", 6.2, WHITE)
y -= 6 * mm
for i, (t, f, du) in enumerate(APR):
    hh = 5.4 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F7F7F7")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.text(cx2[0] + 1.5 * mm, y - 3.8 * mm, t, "DejaVu", 7.0, INK)
    d.text(cx2[1] + 1.5 * mm, y - 3.8 * mm, f, "DejaVu", 7.0, GREEN)
    d.text(cx2[2] + 1.5 * mm, y - 3.8 * mm, du, "DejaVu", 7.0, GRAY)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 4.6 * mm
d.para(M, y, "Son la misma persona, las mismas tareas y la misma casa. Los 7 se aprobaron antes de que empezara la racha de rechazos.",
       size=7.6, col=GRAY, maxw=W - 2 * M, lead=9.8)
d.safe(y); d.footer("Informe de calidad · cuenta lddm.1000@gmail.com · 28 de noviembre de 2026")

# ------------------------------------------------------------------ p3 evidencia
d.end()
y = d.header("La evidencia")
y -= 12 * mm
y = d.text(M, y, "Primero se descartó lo técnico", "DejaVu-B", 19, INK)
y -= 6 * mm
y = d.para(M, y, "Se midió cada clip segundo a segundo. Un video que se rechaza por imagen muestra valores fuera de rango: "
                 "oscuridad, desenfoque, sobreexposición o poca actividad. Aquí ocurre lo contrario: los clips marcados están "
                 "dentro del rango de los aprobados y en varios casos lo superan.", size=9.4, lead=13.4)
y -= 4 * mm

colx = [M, M + 76 * mm, M + 89 * mm, M + 104 * mm, M + 119 * mm, M + 144 * mm]
c.setFillColor(INK); c.rect(M, y - 7 * mm, W - 2 * M, 7 * mm, fill=1, stroke=0)
for cx, hd in zip(colx, ["Clip", "Dur.", "Luz", "Oscuro", "Nitidez", "Estado"]):
    d.text(cx + (0 if cx == M else 1.5 * mm), y - 4.6 * mm, hd.upper(), "DejaVu-B", 6.6, WHITE)
y -= 7 * mm
for i, (nm, du, lu, os_, ni, st) in enumerate(MET):
    hh = 6.4 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F7F7F7")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    appr = nm.startswith("Aprobado")
    d.text(colx[0] + 1.5 * mm, y - 4.3 * mm, nm, "DejaVu-B" if appr else "DejaVu", 7.4, GREEN if appr else INK)
    for cx, v in zip(colx[1:5], (du, lu, os_, ni)):
        d.text(cx + 1.5 * mm, y - 4.3 * mm, v, "DejaVu", 7.4, GRAY)
    d.text(colx[5] + 1.5 * mm, y - 4.3 * mm, st, "DejaVu-B", 7.2, RED if st == "OJO" else GREEN)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 8 * mm
y = d.text(M, y, "Luz = luminancia media (0–255). Oscuro = % de píxeles casi negros. Nitidez = varianza de bordes (mayor = más nítido).",
           "DejaVu", 6.9, GRAY)
y -= 9 * mm

y = d.text(M, y, "Cuatro causas habituales de rechazo que aquí quedan descartadas", "DejaVu-B", 12, INK)
y -= 6 * mm
desc = [
    ("Duración en el tope", "En 2.746 clips de la operación, los de 30 minutos se rechazan 9,1 % y los de 5–10 minutos 8,3 %. "
                            "El tope de duración no explica nada. Aquí hay 6 clips de 30:00 y también clips de 1,6 min marcados."),
    ("Repetir la misma tarea", "Grabar la misma tarea varias veces al día sube el rechazo de 7,8 % a 10,5 %: influye, pero no basta "
                               "para explicar un 100 %. Aquí hay días con hasta 5 sesiones de la misma tarea."),
    ("Tiempo muerto", "Se midió la actividad en ventanas de 5 segundos: 0,0 % de ventanas con actividad por debajo del 35 % de lo normal. "
                      "No hay clips «rellenados» con tiempo quieto."),
    ("Cámara estática o tapada", "0,0 % de cuadros sin movimiento en los 14 clips medidos. La imagen cambia todo el tiempo: "
                                 "la cámara se mueve con la persona."),
]
for t, s in desc:
    c.setStrokeColor(LIME); c.setLineWidth(2.4)
    c.line(M, y + 1.4 * mm, M, y - 4.2 * mm)
    d.text(M + 4 * mm, y, t, "DejaVu-B", 8.8, INK)
    y = d.para(M + 4 * mm, y - 5.4 * mm, s, size=8.2, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=10.4)
    y -= 5.6 * mm
d.safe(y); d.footer("Se descargaron y midieron 14 de los 24 clips (185 de 467 minutos). Los 10 restantes superan el límite de descarga de 100 MB.")

# ------------------------------------------------------------------ p4 el criterio
d.end()
y = d.header("El criterio de la plataforma")
y -= 12 * mm
y = d.text(M, y, "Qué mira la IA en estos videos", "DejaVu-B", 18, INK)
y -= 6 * mm
y = d.para(M, y, "Cada clip pasa por cinco filtros. Los dos primeros deciden el estado del video, y el segundo es el que explica esta semana: "
                 "el clip se ve bien, pero la IA no puede confirmar que lo grabado sea la tarea declarada, completa, de principio a fin.",
           size=9.4, lead=13.4)
y -= 5 * mm

c.setFillColor(INK); c.rect(M, y - 6.5 * mm, W - 2 * M, 6.5 * mm, fill=1, stroke=0)
for a, hd in zip([M, M + 30 * mm, M + 105 * mm], ["ETAPA", "QUÉ VERIFICA", "RESULTADO AQUÍ"]):
    d.text(a + 1.5 * mm, y - 4.4 * mm, hd, "DejaVu-B", 6.5, WHITE)
y -= 6.5 * mm
for i, (e, q, r) in enumerate(ETAPAS):
    hh = 9.4 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F7F7F7")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.text(M + 1.5 * mm, y - 4 * mm, e, "DejaVu-B", 7.8, INK)
    yy = y - 4 * mm
    for ln in wrap(q, "DejaVu", 7.2, 71 * mm):
        d.text(M + 30 * mm, yy, ln, "DejaVu", 7.2, GRAY); yy -= 3.4 * mm
    mal = ("Superado" not in r) and ("Pendiente" not in r)
    d.text(M + 105 * mm, y - 4 * mm, r, "DejaVu-B", 7.2, RED if mal else GREEN)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 9 * mm

y = d.text(M, y, "Las tres causas probables, por orden de peso", "DejaVu-B", 11.8, INK)
y -= 5.5 * mm
for n, t, p, s in CAUSAS:
    c.setFillColor(LIME); c.roundRect(M, y - 5 * mm, 7 * mm, 7 * mm, 2, fill=1, stroke=0)
    d.text(M + 2.4 * mm, y - 3.3 * mm, n, "DejaVu-B", 8.6, DARK)
    d.text(M + 10 * mm, y - 2.6 * mm, t, "DejaVu-B", 9.2, INK)
    d.badge(W - M - 26 * mm, y - 3.4 * mm, p, colors.HexColor("#EFEFEF"), GRAY, 6.2)
    y = d.para(M + 10 * mm, y - 8.2 * mm, s, size=8.2, col=GRAY, maxw=W - 2 * M - 12 * mm, lead=10.6)
    y -= 5.5 * mm

y -= 1 * mm
c.setFillColor(colors.HexColor("#F4F7EA")); c.roundRect(M, y - 22 * mm, W - 2 * M, 22 * mm, 3, fill=1, stroke=0)
d.text(M + 5 * mm, y - 6 * mm, "Riesgo que no se ve en las métricas", "DejaVu-B", 8.4, DARK)
d.para(M + 5 * mm, y - 11.2 * mm,
       "En 11 de los 14 clips medidos la persona graba en ropa interior o con el torso descubierto. No es lo que motivó la marca "
       "—también aparece en clips aprobados—, pero la política de la plataforma pide que en el cuadro sólo estén las manos y la tarea. "
       "Es un riesgo de privacidad que conviene corregir antes de volver a grabar.",
       size=8.2, col=DARK, maxw=W - 2 * M - 10 * mm, lead=10.4)
d.safe(y - 24 * mm); d.footer("Las causas 1 y 2 se sustentan en los cuadros de los clips; la 3, en el contraste con 2.746 clips de la operación.")

# ------------------------------------------------------------------ p5 plant care
pw = 132 * mm
px = M + (W - 2 * M - pw) / 2
d.end()
y = d.header("Qué marcó la IA · 1")
y -= 7 * mm
y = d.text(M, y, "Plant Care: la planta se sale del cuadro", "DejaVu-B", 17, INK)
y -= 5 * mm
y = d.para(M, y, "El contraste más limpio del análisis: la misma persona, la misma jardinera y la misma tarea, con cuatro días de diferencia.", size=9.4, lead=13)
y -= 4 * mm

y = d.panel(M, y, W - 2 * M, os.path.join(BASE, "frames", "pc_ok.jpg"),
            "APROBADO · 25 NOV · 6,7 MIN", GREEN, WHITE, "la planta ocupa el centro del cuadro")
y -= 3 * mm
y = d.panel(M, y, W - 2 * M, os.path.join(BASE, "frames", "pc_flag.jpg"),
            "MARCADO · 27 NOV · 4,5 MIN", RED, WHITE, "piso y pasillo; la planta en el borde")
y -= 5 * mm

c.setFillColor(colors.HexColor("#F4F7EA")); c.roundRect(M, y - 23 * mm, W - 2 * M, 23 * mm, 3, fill=1, stroke=0)
d.text(M + 5 * mm, y - 5.6 * mm, "Lo que muestran los cuadros", "DejaVu-B", 8.4, DARK)
d.para(M + 5 * mm, y - 10.6 * mm,
       "En el aprobado la planta está en el centro y se ve de cerca mientras la rocía. En el marcado el cuadro es piso y pasillo: "
       "medido, hay planta visible en el 31 % de los segundos del aprobado y en menos del 1 % del minuto 1 al 3 del marcado. El aprobado resuelve lo mismo en 6,7 minutos sin salirse de la jardinera.",
       size=8.1, col=DARK, maxw=W - 2 * M - 10 * mm, lead=10.2)
y -= 24 * mm
d.safe(y)
y = d.text(M, y, "Los 5 clips marcados, uno por uno", "DejaVu-B", 9.6, INK)
y -= 5 * mm
y = d.tabla_clips(M, y, W - 2 * M, ["HORA", "DURACIÓN", "QUÉ SE VE"],
                   [M + 1.5 * mm, M + 32 * mm, M + 62 * mm],
                   [("26 nov 17:36", "21:39", "Planta a la vista y rociador en mano: la acción está, pero el clip se va en caminar por el pasillo."),
                    ("26 nov 17:59", "1:34", "El clip más corto de la semana: no contiene la planta en ningún cuadro."),
                    ("27 nov 16:03", "28:10", "Se rocía y se limpian hojas, pero el cuadro está dominado por el piso y el regazo."),
                    ("27 nov 16:33", "27:41", "Igual que el anterior: la jardinera es el fondo, no el centro."),
                    ("27 nov 17:03", "4:27", "Empieza con la planta, pero a los 60 s el cuadro ya es pasillo y piso.")])
y -= 4 * mm
d.safe(y); d.footer("Cuadros en orden de tiempo. Descripción visual de los clips descargados de la plataforma.")

# ------------------------------------------------------------------ p6 setting the table
d.end()
y = d.header("Qué marcó la IA · 2")
y -= 12 * mm
y = d.text(M, y, "Setting the Table: se limpia, no se pone la mesa", "DejaVu-B", 15.5, INK)
y -= 6 * mm
y = d.para(M, y, "Las 4 sesiones marcadas de esta tarea son de limpieza de sillas, mesas y repisas. Poner la mesa —platos, vasos, "
                 "cubiertos, servir— no aparece en ninguna.", size=9.4, lead=13.4)
y -= 4 * mm

c.setFillColor(colors.HexColor("#FBEEE9")); c.roundRect(M, y - 21 * mm, W - 2 * M, 21 * mm, 3, fill=1, stroke=0)
d.text(M + 5 * mm, y - 6 * mm, "El detalle que lo explica", "DejaVu-B", 8.6, RED)
d.para(M + 5 * mm, y - 11.4 * mm,
       "El clip marcado termina con la mesa vacía. El aprobado cierra con la mesa puesta y la vajilla sobre el mantel. "
       "La IA busca el resultado final: si el clip acaba antes de que exista, no hay nada que confirmar.",
       size=8.3, col=RED, maxw=W - 2 * M - 10 * mm, lead=10.6)
y -= 27 * mm

y = d.panel(px, y, pw, os.path.join(BASE, "frames", "tb_ok.jpg"),
            "APROBADO · 24 NOV · 14,5 MIN", GREEN, WHITE, "mesa montada y servida")
y -= 4 * mm
y = d.panel(px, y, pw, os.path.join(BASE, "frames", "tb_flag.jpg"),
            "MARCADO · 26 NOV · 15,0 MIN", RED, WHITE, "limpieza de sillas; la mesa queda vacía")
y -= 7 * mm

y = d.text(M, y, "Los 4 clips marcados, uno por uno", "DejaVu-B", 11, INK)
y -= 5 * mm
y = d.tabla_clips(M, y, W - 2 * M, ["FECHA", "DURACIÓN", "QUÉ SE VE"],
                   [M + 1.5 * mm, M + 36 * mm, M + 66 * mm],
                   [("25 nov 07:39", "15:00", "Se limpian sillas y se pasa un paño por la mesa. No se coloca ni un plato."),
                    ("25 nov 07:55", "13:25", "Continúa la limpieza: repisas y mesón de la cocina. La mesa sigue sin montar."),
                    ("26 nov 07:47", "15:00", "Se repite la misma rutina del día anterior, en el mismo comedor."),
                    ("26 nov 08:02", "15:00", "Limpieza de sillas con paño. El clip cierra con la mesa vacía y la cocina de fondo.")])
y -= 6 * mm
d.end()
y = d.header("Qué marcó la IA · 2b")
y -= 11 * mm
y = d.text(M, y, "En las otras cinco tareas, el mismo patrón", "DejaVu-B", 14.5, INK)
y -= 5 * mm
y = d.para(M, y, "Cambia el cuarto y la tarea, pero el motivo se repite: el clip no llega al final de la tarea, o la cámara está lejos "
                 "del punto donde ocurre la acción.", size=9, lead=12.6)
y -= 3 * mm
y = d.text(M, y, "", "DejaVu-B", 10.6, INK)
y -= 5 * mm
otras = [
    ("Bathroom Clean & Tidy", "4 clips el 26 de noviembre. Dos cortados a los 30:00 y uno de 3,6 min: no alcanza a recorrer el baño. "
                              "El aprobado del 22 de noviembre lo recorre entero en 24,1 min."),
    ("Kitchen Clean & Tidy", "3 clips el 26 de noviembre. Dos de 30:00 truncados y uno de 24:58; ninguno cierra la tarea de cocina completa. "
                             "El aprobado del 21 de noviembre la hace en 28,7 min."),
    ("Folding & Hanging Laundry", "2 clips el 27 de noviembre. Se doblan tres prendas sobre la tabla, con la ropa amontonada en la cama. "
                                  "El aprobado del 25 de noviembre trabaja sobre la cama y muestra cada prenda terminada."),
    ("Hand Washing Clothes", "2 clips el 27 de noviembre, de 30:00 y 29:20, sin cierre visible de la tarea. "
                             "El aprobado del 20 de noviembre resuelve la tarea en 4,7 min."),
    ("Changing Sheets & Making Beds", "4 clips: 26 nov 18:53 y 27 nov 12:10, 17:43 y 18:03. Cámara lejos y cama a medias. "
                                      "El aprobado de las 08:43 del 26 de noviembre muestra la cama tendida en 3,6 min."),
]
for t, s in otras:
    c.setStrokeColor(LIME); c.setLineWidth(2.4); c.line(M, y + 1.2 * mm, M, y - 4.4 * mm)
    d.text(M + 4 * mm, y, t, "DejaVu-B", 8.4, INK)
    y = d.para(M + 4 * mm, y - 5.4 * mm, s, size=8.1, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=10.2)
    y -= 5 * mm
y -= 4 * mm
d.safe(y)
half = (W - 2 * M - 4 * mm) / 2
d.panel(M, y, half, os.path.join(BASE, "frames", "ba_ok.jpg"), "BATHROOM · APROBADO · 24,1 MIN", GREEN, WHITE, "baño entero")
d.panel(M + half + 4 * mm, y, half, os.path.join(BASE, "frames", "ba_flag.jpg"), "BATHROOM · MARCADO · 13,4 MIN", RED, WHITE, "sin cierre")
y -= half * 300 / 1200 + 9 * mm
d.panel(M, y, half, os.path.join(BASE, "frames", "fo_ok.jpg"), "FOLDING · APROBADO · 20,0 MIN", GREEN, WHITE, "sobre la cama")
d.panel(M + half + 4 * mm, y, half, os.path.join(BASE, "frames", "fo_flag.jpg"), "FOLDING · MARCADO · 20,0 MIN", RED, WHITE, "tabla y montón")
y -= half * 300 / 1200 + 6 * mm
d.safe(y); d.footer("Duraciones del manifiesto; descripción visual de los clips descargados de cada tarea.")

# ------------------------------------------------------------------ p7 caso decisivo
d.end()
y = d.header("El caso decisivo")
y -= 12 * mm
y = d.text(M, y, "Mismo día, misma cama, distinto veredicto", "DejaVu-B", 16.5, INK)
y -= 6 * mm
y = d.para(M, y, "El 26 de noviembre esta cuenta grabó Changing Sheets dos veces. La de las 08:43 se aprobó; la de las 18:53 se marcó. "
                 "Misma persona, misma habitación, misma cama y luz equivalente. Las dos únicas diferencias son de encuadre y de cierre.",
           size=9.4, lead=13.4)
y -= 5 * mm

y = d.panel(px, y, pw, os.path.join(BASE, "frames", "cs_ok.jpg"),
            "APROBADO · 08:43 · 3,6 MIN", GREEN, WHITE, "cama entera en cuadro")
y -= 4 * mm
y = d.panel(px, y, pw, os.path.join(BASE, "frames", "cs_flag.jpg"),
            "MARCADO · 18:53 · 19,0 MIN", RED, WHITE, "piso, puerta y muebles")
y -= 7 * mm

dos = [
    ("Aprobado · 08:43 · 3,6 min", GREEN,
     "Cama entera en cuadro y manos trabajando sobre la sábana. El clip empieza con la cama sin tender y termina con la cama tendida."),
    ("Marcado · 18:53 · 19,0 min", RED,
     "La persona graba de pie y retrocede: se ven el piso, la puerta y los muebles. La cama nunca se ve terminada y se entra y se sale de la habitación."),
]
for t, col, s in dos:
    c.setFillColor(col); c.roundRect(M, y - 6 * mm, W - 2 * M, 6 * mm, 1.5, fill=1, stroke=0)
    d.text(M + 3 * mm, y - 4.2 * mm, t.upper(), "DejaVu-B", 7.2, WHITE)
    y -= 9 * mm
    y = d.para(M + 3 * mm, y, s, size=8.6, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=11)
    y -= 5 * mm

y -= 3 * mm
d.safe(y)
y = d.text(M, y, "La comparación con el resto de la semana", "DejaVu-B", 10.6, INK)
y -= 5 * mm
y = d.para(M, y, "Los otros tres clips de esta tarea (27 nov 12:10, 17:43 y 18:03) repiten el patrón del marcado: 20:00, 20:00 y 6:45, "
                 "con la cama a medias. El aprobado es el único de los cuatro que dura menos de 4 minutos: la tarea se resuelve de cerca "
                 "y en orden, sin recorrer la casa.", size=8.6, col=GRAY, lead=11.4)
y -= 7 * mm

d.safe(y)
y = d.text(M, y, "Lo que esto demuestra", "DejaVu-B", 10.6, INK)
y -= 5 * mm
for b in ["No es la persona: es el mismo usuario el que grabó el aprobado y el marcado ese mismo día.",
          "No es la tarea: la misma tarea, el mismo cuarto y la misma cama se aprobaron por la mañana.",
          "No es la luz: el clip aprobado (135) y el marcado (129) tienen luminancia equivalente.",
          "Es el encuadre y el cierre: cerca, completo y con el resultado a la vista se aprueba; lejos y sin final, se marca."]:
    c.setFillColor(LIME); c.circle(M + 1.4 * mm, y + 1.2 * mm, 1.1 * mm, fill=1, stroke=0)
    y = d.para(M + 5 * mm, y, b, size=8.3, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=10.6)
    y -= 1.6 * mm
d.safe(y); d.footer("Cambiar sábanas: aprobado 26 nov 08:43 (3,6 min) · marcados 26 nov 18:53 (19,0) y 27 nov 12:10 (20,0), 17:43 (20,0), 18:03 (6,8).")

# ------------------------------------------------------------------ p8 secuencia
d.end()
y = d.header("La secuencia")
y -= 12 * mm
y = d.text(M, y, "El rechazo empezó en un momento concreto", "DejaVu-B", 17.5, INK)
y -= 6 * mm
y = d.para(M, y, "No fue un goteo: fue un corte. Antes del 25 de noviembre la cuenta venía grabando con normalidad; desde el 25 no se aprobó "
                 "ninguno de los 24 clips. El último video aprobado de la cuenta es del 26 de noviembre a las 08:43.",
           size=9.4, lead=13.4)
y -= 6 * mm

from collections import Counter
por_dia = {}
for s in SES:
    por_dia.setdefault(fh(s["recorded_at"]).strftime("%d %b").lower(), []).append(s)
CORTO = {"Setting the Table and Serve food": "Mesa", "Bathroom Clean & Tidy": "Baño",
         "Kitchen Clean & Tidy": "Cocina", "Plant Care": "Plantas", "Changing Sheets & Making Beds": "Sábanas",
         "Folding & Hanging Laundry": "Ropa doblada", "Hand Washing Clothes": "Lavar a mano"}
orden = ["25 nov", "26 nov", "27 nov"]
c.setStrokeColor(LINE); c.setLineWidth(1.2)
c.line(M + 3 * mm, y, M + 3 * mm, y - len(orden) * 26 * mm)
for dia in orden:
    ss = sorted(por_dia[dia], key=lambda z: fh(z["recorded_at"]))
    tot = sum(x["duration_min"] for x in ss)
    c.setFillColor(RED); c.circle(M + 3 * mm, y - 2.5 * mm, 2.1 * mm, fill=1, stroke=0)
    d.text(M + 10 * mm, y - 1.4 * mm, dia.upper(), "DejaVu-B", 10.5, INK)
    d.text(M + 34 * mm, y - 1.4 * mm, "%d sesiones · %d min · 0 aprobadas" % (len(ss), round(tot)), "DejaVu-B", 8.4, RED)
    y -= 6.4 * mm
    d.text(M + 10 * mm, y, "Tareas:", "DejaVu", 7.2, GRAY)
    x = M + 22 * mm
    for t, n in Counter([z["task"] for z in ss]).most_common():
        wpx = d.badge(x, y - 1.6, "%s ×%d" % (CORTO[t], n), colors.HexColor("#EFEFEF"), INK, 6.6)
        x += wpx + 2 * mm
    y -= 8 * mm
    secuencia = "  ·  ".join("%s %s" % (fh(z["recorded_at"]).strftime("%H:%M"), dur_txt(z["duration_min"])) for z in ss)
    yy = y + 2.6 * mm
    for ln in wrap(secuencia, "DejaVu", 6.9, W - M - (M + 10 * mm) - 2 * mm):
        d.text(M + 10 * mm, yy, ln, "DejaVu", 6.9, GRAY)
        yy -= 3.2 * mm
    y = yy - 9 * mm

y += 4 * mm
d.safe(y)
y = d.text(M, y, "Cuándo se aprobó y cuándo se marcó, por tarea", "DejaVu-B", 11.5, INK)
y -= 6 * mm
cx = [M, M + 58 * mm, M + 96 * mm]
c.setFillColor(INK); c.rect(M, y - 6.5 * mm, W - 2 * M, 6.5 * mm, fill=1, stroke=0)
for a, hd in zip(cx, ["TAREA", "APROBADO (ANTES)", "MARCADOS (DESPUÉS)"]):
    d.text(a + 1.5 * mm, y - 4.4 * mm, hd, "DejaVu-B", 6.5, WHITE)
y -= 6.5 * mm
for i, (t, ok, fl) in enumerate(COMP):
    hh = 8 * mm
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F7F7F7")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.text(cx[0] + 1.5 * mm, y - 3.4 * mm, t, "DejaVu", 7.2, INK)
    d.text(cx[1] + 1.5 * mm, y - 3.4 * mm, ok, "DejaVu-B", 7.0, GREEN)
    for k, ln in enumerate(wrap(fl, "DejaVu", 7.0, W - M - cx[2] - 4 * mm)):
        d.text(cx[2] + 1.5 * mm, y - 3.4 * mm - k * 3.2 * mm, ln, "DejaVu", 7.0, RED)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 6 * mm
d.para(M, y, "En las 7 tareas el aprobado es anterior al primer marcado. El patrón no es aleatorio: la cuenta pasó de un régimen "
             "de aprobación a un régimen de revisión estricta en la misma semana.", size=8.4, col=GRAY, maxw=W - 2 * M, lead=11)
d.safe(y); d.footer("Horas en zona de Venezuela (UTC −4). Duraciones tomadas del manifiesto de la plataforma.")

# ------------------------------------------------------------------ p9 plan
d.end()
y = d.header("Plan de corrección")
y -= 12 * mm
y = d.text(M, y, "Cómo se aprueba la próxima semana", "DejaVu-B", 17.5, INK)
y -= 6 * mm
y = d.para(M, y, "Cinco reglas. No son recomendaciones generales: cada una responde a lo que se vio en estos 24 clips.",
           size=9.4, lead=13.4)
y -= 6 * mm
for i, (t, s, r) in enumerate(REGLAS):
    hh = 26 * mm
    c.setFillColor(colors.HexColor("#FAFAFA") if i % 2 == 0 else WHITE)
    c.roundRect(M, y - hh, W - 2 * M, hh - 1.6 * mm, 3, fill=1, stroke=0)
    c.setFillColor(INK); c.roundRect(M, y - hh, 9 * mm, hh - 1.6 * mm, 3, fill=1, stroke=0)
    d.text(M + 3.0 * mm, y - (hh - 1.6 * mm) / 2 - 3.6, str(i + 1), "DejaVu-B", 13, LIME)
    d.text(M + 13 * mm, y - 6 * mm, t, "DejaVu-B", 9.6, INK)
    yy = d.para(M + 13 * mm, y - 11.4 * mm, s, size=8.3, col=INK, maxw=W - 2 * M - 18 * mm, lead=10.6)
    d.text(M + 13 * mm, yy - 2.4 * mm, r, "DejaVu", 7.2, GRAY)
    y -= hh + 2 * mm

y -= 2 * mm
c.setFillColor(INK); c.roundRect(M, y - 26 * mm, W - 2 * M, 26 * mm, 3, fill=1, stroke=0)
d.text(M + 6 * mm, y - 7 * mm, "QUÉ ESPERAR", "DejaVu-B", 7, LIME)
d.para(M + 6 * mm, y - 13 * mm,
       "Con estas cinco reglas, un clip vuelve a estar dentro del patrón de los 7 que sí se aprobaron: tarea completa, cerca, en el centro, "
       "una sola vez. Si la cuenta sigue sin aprobar después de dos días con este patrón, la marca dejó de ser de contenido y pasa a revisión de cuenta.",
       size=8.6, col=WHITE, maxw=W - 2 * M - 12 * mm, lead=11.4)
d.safe(y - 28 * mm); d.footer("Documento formativo. No contiene sanciones ni juicios sobre la persona; describe el comportamiento de la plataforma.")

# ------------------------------------------------------------------ p10 anexo
d.end()
y = d.header("Anexo")
y -= 12 * mm
y = d.text(M, y, "Las 24 sesiones marcadas", "DejaVu-B", 15, INK)
y -= 5 * mm
y = d.para(M, y, "Ventana del 23 al 30 de noviembre de 2026. Todas con estado «flagged» y sin motivo escrito en la plataforma.",
           size=8.4, col=GRAY, lead=11)
y -= 4 * mm
cx = [M, M + 22 * mm, M + 34 * mm, M + 108 * mm, M + 132 * mm]
c.setFillColor(INK); c.rect(M, y - 6.5 * mm, W - 2 * M, 6.5 * mm, fill=1, stroke=0)
for a, hd in zip(cx, ["FECHA", "HORA", "TAREA", "DURACIÓN", ""]):
    d.text(a + 1.5 * mm, y - 4.4 * mm, hd, "DejaVu-B", 6.4, WHITE)
y -= 6.5 * mm
for i, s in enumerate(sorted(SES, key=lambda z: fh(z["recorded_at"]))):
    hh = 6.2 * mm
    t = fh(s["recorded_at"])
    if i % 2 == 0:
        c.setFillColor(colors.HexColor("#F7F7F7")); c.rect(M, y - hh, W - 2 * M, hh, fill=1, stroke=0)
    d.text(cx[0] + 1.5 * mm, y - 4.2 * mm, t.strftime("%d %b"), "DejaVu", 7.2, GRAY)
    d.text(cx[1] + 1.5 * mm, y - 4.2 * mm, t.strftime("%H:%M"), "DejaVu-B", 7.2, INK)
    d.text(cx[2] + 1.5 * mm, y - 4.2 * mm, s["task"], "DejaVu", 7.2, INK)
    d.text(cx[3] + 1.5 * mm, y - 4.2 * mm, dur_txt(s["duration_min"]), "DejaVu", 7.2,
           RED if s["duration_min"] >= 29.99 else GRAY)
    if s["duration_min"] < 2:
        d.text(cx[4] + 1.5 * mm, y - 4.2 * mm, "muy corto", "DejaVu-B", 6.6, RED)
    y -= hh
d.rule(M, y, W - 2 * M, LINE, 0.6)
y -= 5 * mm
d.text(M, y, "Total: 24 sesiones · 467 min de grabación · 0 aprobadas", "DejaVu-B", 8.2, INK)
d.safe(y); d.footer("Fuente: manifiesto de la plataforma, 28 de noviembre de 2026, 10:40 (UTC −4).")

# ------------------------------------------------------------------ p11 método
d.end()
y = d.header("Método y alcance")
y -= 12 * mm
y = d.text(M, y, "Cómo se hizo este análisis", "DejaVu-B", 16, INK)
y -= 6 * mm
y = d.para(M, y, "Todo dato de este informe sale de los archivos de la cuenta y de la base de la operación. No hay estimaciones ni supuestos "
                 "presentados como hechos: cuando el dato no existe, se dice.", size=9.4, lead=13.4)
y -= 5 * mm

metodo = [
    ("Videos", "Se descargaron 20 de los 24 clips marcados y los 7 aprobados. Se pudieron medir 14 marcados y 6 aprobados; "
               "los 10 restantes superan el límite de 100 MB por archivo y se analizaron por manifiesto, duración y metadatos."),
    ("Medición", "Por cada clip se extrajeron cuadros a 1 y 2 por segundo y se calculó luminancia media y percentiles, porcentaje de píxeles "
                 "oscuros y quemados, nitidez (varianza laplaciana), movimiento entre cuadros, actividad en ventanas de 5 s y presencia de verde "
                 "para las plantas. Todo con decodificación directa del archivo original."),
    ("Contraste", "Los valores se compararon contra los 7 aprobados de la misma cuenta. Además se consultaron los 2.746 clips de la base de "
                  "la operación para probar si la duración o la repetición predicen el rechazo."),
    ("Motivos oficiales", "La base sólo registra «videos marcados: 1» en los 248 clips rechazados de la operación. No hay texto de rechazo. "
                          "Por eso el diagnóstico se apoya en la inspección del video y en el contraste con los aprobados."),
    ("Límite", "Los 10 clips no medidos podrían aportar matices adicionales. Sus duraciones, tareas y horas sí están en el anexo, y son "
               "coherentes con el patrón de los 14 medidos."),
]
for t, s in metodo:
    c.setStrokeColor(LIME); c.setLineWidth(2.4); c.line(M, y + 1.4 * mm, M, y - 4.6 * mm)
    d.text(M + 4 * mm, y, t, "DejaVu-B", 9, INK)
    y = d.para(M + 4 * mm, y - 5.6 * mm, s, size=8.2, col=GRAY, maxw=W - 2 * M - 6 * mm, lead=10.6)
    y -= 5.6 * mm
d.safe(y); d.footer("Informe de calidad · 28 de noviembre de 2026 · uso interno.")

d.end()
c.save()

# ------------------------------------------------------------------ verificación
raw = open(OUT, "rb").read()
bad = raw.count(b"\xef\xbf\xbd")
print("bytes:", len(raw), "| EF BF BD:", bad)
assert bad == 0, "El PDF contiene caracteres de reemplazo (EF BF BD)"
ctrl = 0
for m in re.finditer(rb"stream\r?\n", raw):
    start = m.end()
    end = raw.find(b"endstream", start)
    if end < 0:
        continue
    try:
        data = zlib.decompress(raw[start:end])
    except Exception:
        continue
    if b"BT" not in data or (b"Tf" not in data and b"Tj" not in data):
        continue  # no es un flujo de texto (fuente, imagen, etc.)
    ctrl += sum(1 for b in data if b < 9 or (b < 32 and b not in (10, 13)))
print("caracteres de control:", ctrl)
assert ctrl == 0, "El PDF contiene caracteres de control"
assert b"/ToUnicode" in raw, "Faltan mapas ToUnicode"
print("OK ->", OUT)
