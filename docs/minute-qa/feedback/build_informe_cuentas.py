# -*- coding: utf-8 -*-
"""Informe de evidencia visual por cuenta — calidad de video Minute.

Fuentes
  · Supabase `minute_qa_videos` (proyecto gqairkxdsezjodrlvsue): 2.698 videos,
    52 cuentas, 242 marcas. Cifras verificadas el 24 nov 2026.
  · 25 clips descargados de Drive (carpeta 196RDruma-BQg4dGMx80UGOlxAZyHx3rd),
    decodificados a 10 fps y revisados fotograma a fotograma.
  · Ficha oficial de tareas (`public/firebaseai/data/tasks.json`).
"""
import os
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
FR = os.path.join(HERE, "frames2")
OUT = os.path.join(HERE, "INFORME-EVIDENCIA-POR-CUENTA-2026-11-24.pdf")

W, H = A4
M = 44.0
CW = W - 2 * M

INK = HexColor("#14181C")
PAPER = HexColor("#F7F5F2")
PAPER2 = HexColor("#EFEAE3")
LINE = HexColor("#DCD4CA")
GRAY = HexColor("#3F464B")
GRAY_L = HexColor("#7C746C")
WHITE = HexColor("#FFFFFF")
TEAL = HexColor("#0F766E")
TEAL_M = HexColor("#2A9D8F")
TEAL_L = HexColor("#D8E9E5")
AMBER = HexColor("#B45309")
AMBER_M = HexColor("#D97706")
SOFT = HexColor("#5B5450")
DARK2 = HexColor("#1E2429")
RED = HexColor("#962D1E")

for nm, f in [("D500", "D500.ttf"), ("D700", "D700.ttf"), ("D800", "D800.ttf"),
              ("B400", "B400.ttf"), ("B600", "B600.ttf")]:
    pdfmetrics.registerFont(TTFont(nm, os.path.join(FONTS, f)))

TOTAL_PAGES = 19


# --------------------------------------------------------------- helpers
def wrap(text, font, size, maxw):
    words, lines, cur = text.split(), [], ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = wd
    if cur:
        lines.append(cur)
    return lines


def para(c, text, x, y, w, font="B400", size=9.4, lead=13.4, color=GRAY, maxlines=None):
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    for ln in lines:
        c.setFillColor(color)
        c.setFont(font, size)
        c.drawString(x, y, ln)
        y -= lead
    return y


def para_h(text, w, font="B400", size=9.4, lead=13.4, maxlines=None):
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    return len(lines) * lead


def kicker(c, text, x, y, color=AMBER, size=6.4):
    c.setFillColor(color)
    c.setFont("B600", size)
    c.drawString(x, y, text.upper())


def rule(c, x, y, w, color=LINE, lw=0.7):
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.line(x, y, x + w, y)


def page_bg(c, dark=False):
    c.setFillColor(INK if dark else PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)


def footer(c, idx, dark=False):
    c.setFillColor(HexColor("#6E6862") if dark else HexColor("#8A847E"))
    c.setFont("B400", 6.4)
    c.drawString(M, 24, "Informe de calidad de video · evidencia fotograma a fotograma · documento interno")
    c.drawRightString(W - M, 24, "%02d / %02d" % (idx, TOTAL_PAGES))


def frame(c, name, x, y, w, label, size=6.4):
    path = os.path.join(FR, name + ".jpg")
    h = w * 176.0 / 234.0
    c.setFillColor(HexColor("#E4DDD3"))
    c.rect(x - 0.8, y - 0.8, w + 1.6, h + 1.6, stroke=0, fill=1)
    c.drawImage(ImageReader(path), x, y, w, h, mask=None)
    tw = pdfmetrics.stringWidth(label, "B600", 6.2) + 8
    c.setFillColor(INK)
    c.rect(x, y + h - 10.5, tw, 10.5, stroke=0, fill=1)
    c.setFillColor(WHITE)
    c.setFont("B600", 6.2)
    c.drawString(x + 4, y + h - 7.6, label)
    return h


def chip(c, x, y, text, bg, fg=WHITE, size=6.0, pad=5):
    tw = pdfmetrics.stringWidth(text, "B600", size) + pad * 2
    c.setFillColor(bg)
    c.roundRect(x, y - 2, tw, size + 4.4, 2.2, stroke=0, fill=1)
    c.setFillColor(fg)
    c.setFont("B600", size)
    c.drawString(x + pad, y + 0.4, text)
    return tw


def kpi_row(c, y, items):
    n = len(items)
    cw = CW / n
    for i, (big, lab, col) in enumerate(items):
        x = M + i * cw
        c.setFillColor(col)
        c.setFont("D800", 17)
        c.drawString(x, y, big)
        c.setFillColor(GRAY_L)
        c.setFont("B400", 6.6)
        para(c, lab, x, y - 10, cw - 8, "B400", 6.6, 8.4, GRAY_L, maxlines=2)
    return y - 26


# --------------------------------------------------------------- datos
CUENTAS = [
    dict(
        idx=1, email="oscarconfut@hotmail.com", org="Datoric · Residential · Western",
        n=34, apr=18, rech=16, horas=5.2, dias=2, rango="11–12 nov 2026", pct=47.1,
        informe_viejo=10, cap30=0, cortos=0, noche=0,
        diag="Dos días, 34 clips y la mitad marcada. No es un problema de ritmo: es de "
             "objeto de la tarea. Repite el mismo rincón y la misma tarea con variaciones "
             "mínimas, y en varias tomas manipula el objeto sin cambiarlo de estado.",
        tareas=[("Changing Sheets & Making Beds", 12, 7),
                ("Picking Up & Putting Away Items", 10, 4),
                ("Dog Walking", 8, 3), ("Bathroom Clean & Tidy", 4, 2)],
        evid=[
            ("osc_bano_manos", "08:11", "Bathroom · 15,4 min",
             "Dos manos apoyadas en el azulejo, sin esponja ni producto. La ficha pide "
             "inodoro, lavamanos, ducha y superficies, no la pared."),
            ("osc_dobla", "10:13", "Picking Up · 19,3 min",
             "Diez minutos doblando ropa sobre la cama en una tarea de recoger y devolver. "
             "«Picking Up» no es doblar: es caminar y devolver a su sitio."),
            ("osc_recoger_2000", "19:54", "Picking Up · 20,0 min",
             "Corta exacto en 20:00 con ropa todavía en la cama. No cerró la tarea: se agotó el tope."),
            ("osc_perro", "01:35", "Dog Walking · 5,0 min",
             "La correa se ve, pero el encuadre apunta al césped: no se distingue el paseo, "
             "solo el suelo en movimiento."),
        ],
        cierre="En las cuatro, el trabajo existe pero la cámara no lo prueba: la mano sin "
               "objeto, el doblado en una tarea de recoger, el corte en 20:00 y el perro fuera "
               "de cuadro. Ninguna se corrige trabajando más; se corrige encuadrando.",
        contra="Tasa global 9,0 % (242 de 2.698). Esta cuenta: 47,1 %, cinco veces la media y "
               "la más alta de las cinco. Dos días bastan para ver el patrón: no es una racha.",
        plan=["Un solo objeto por clip (la cama, el inodoro, la repisa) con antes y después.",
              "Si vas a doblar ropa, elige «Folding & Hanging Laundry»; si vas a recoger, no te detengas a doblar.",
              "Cierra el clip cuando termines, no cuando llegue a 20:00 o 30:00.",
              "Al pasear al perro, sube la cámara 15°: el perro y el entorno deben verse, no el piso."],
    ),
    dict(
        idx=2, email="jgpp8262@gmail.com", org="Datoric · Commercial · LATAM",
        n=37, apr=24, rech=13, horas=9.5, dias=7, rango="15–22 nov 2026", pct=35.1,
        informe_viejo=10, cap30=8, cortos=1, noche=11,
        diag="Es la cuenta con más actividad nocturna (11 de 37 clips entre las 22:00 y las "
             "05:00) y la que más repite una sola tarea: 28 de 37 son «Warehouse & Logistics "
             "Work», con 12 marcadas. El patrón no es la tarea, es la mano ocupada con el teléfono.",
        tareas=[("Warehouse & Logistics Work", 28, 12),
                ("Construction & Renovation Work", 9, 1)],
        evid=[
            ("jg_telefono", "05:48", "Warehouse · 9,8 min",
             "Mano derecha con el celular encendido frente al lente mientras la izquierda "
             "opera la transpaleta. La tarea es mover carga, no revisar el teléfono."),
            ("jg_piso", "03:04", "Warehouse · 5,8 min",
             "Encuadre al piso y al tablero de la máquina: se adivina el pasillo, no la carga "
             "ni el movimiento que se está haciendo."),
            ("jg_pasillo", "02:31", "Warehouse · 9,4 min",
             "El pasillo y la estantería se ven bien, pero el clip no registra la carga que "
             "entra o sale: sin objeto que cambie de sitio, no hay evidencia de la tarea."),
            ("jg_transpaleta", "01:12", "Warehouse · 3,5 min",
             "Las dos manos en los mandos del equipo y el celular sobre el tablero. Se ve la "
             "máquina, no la carga: sin la caja o el palé, la maniobra no se puede verificar."),
        ],
        cierre="El patrón es la mano ocupada: el teléfono encendido, el encuadre al piso y el "
               "pasillo sin carga. En una tarea industrial el objeto es la caja o el palé; si no "
               "entra en cuadro, la maniobra no se puede verificar.",
        contra="Tasa global 9,0 %. Esta cuenta: 35,1 %. Es también la más nocturna: 11 de sus "
               "37 clips entre las 22:00 y las 05:00, donde el rechazo global sube a 23,2 %.",
        plan=["Deja el celular fuera del cuadro y de la mano: si suena, corta antes.",
              "Encuadra la carga (caja, palé, jaula) y no el piso ni el tablero.",
              "Una maniobra completa por clip: recoger, trasladar, depositar.",
              "Evita grabar de madrugada salvo que el turno sea ese; la luz artificial castiga el clip."],
    ),
    dict(
        idx=3, email="tamboressoncaribedecagua@gmail.com", org="Perle · Residential LATAM",
        n=166, apr=158, rech=8, horas=32.9, dias=19, rango="4–23 nov 2026", pct=4.8,
        informe_viejo=8, cap30=16, cortos=10, noche=23,
        diag="La mejor cuenta de las cinco: 95,2 % de clips aprobados en 33 horas. Sus 8 marcas "
             "son de tres tipos: dos conversaciones «2+» grabadas por una sola persona, dos clips "
             "que se cortan antes de que la cocina termine y dos de madrugada que en la captura "
             "no muestran un error visible.",
        tareas=[("Cooking", 29, 4), ("Machine Laundry", 29, 0),
                ("Have a conversation (2+)", 20, 2), ("Sweep the Porch", 13, 0),
                ("Kitchen Clean & Tidy", 11, 1)],
        evid=[
            ("tam_conv_sola", "04:09", "Conversación 2+ · 10,0 min",
             "Una sola persona en cuadro durante los diez minutos. La tarea pide dos adultos "
             "conversando de frente, con la cámara a la cara del otro."),
            ("tam_conv_corta", "00:30", "Conversación 2+ · 1,0 min",
             "61 segundos en total. Aunque hubiera dos personas, no alcanza para una "
             "conversación natural."),
            ("tam_cocina", "05:41", "Cooking · 8,5 min",
             "Cocina de verdad: la cuchara en la olla y la olla en el fogón. Este clip se marcó "
             "igual; en la captura no se ve el motivo."),
            ("tam_olla", "03:39", "Kitchen Clean · 4,7 min",
             "La olla se escurre sobre el lavaplatos y el clip termina aquí: 4,7 minutos para "
             "una tarea que en esa cocina pide más."),
        ],
        cierre="Es la cuenta con mejor tasa (4,8 %) y la que menos necesita cambiar: dos "
               "conversaciones grabadas por una sola persona y dos clips que terminan antes de que "
               "la cocina esté lista. En los dos de madrugada el motivo no se ve.",
        contra="Tasa global 9,0 %. Esta cuenta: 4,8 %, la mitad de la media, con 33 horas "
               "entregadas en 19 días. Es el punto de comparación para las otras cuatro.",
        plan=["Las tareas «2+» solo cuando la otra persona esté presente y de frente.",
              "Sube el mínimo: ningún clip por debajo de 5 minutos si la tarea tiene fases.",
              "Evita el turno de madrugada si puedes elegirlo: 23 de sus clips son nocturnos.",
              "Todo lo demás ya está bien: no cambies lo que funciona."],
    ),
    dict(
        idx=4, email="d.jodanielm@gmail.com", org="Perle · Residential LATAM",
        n=44, apr=39, rech=5, horas=5.2, dias=10, rango="4–22 nov 2026", pct=11.4,
        informe_viejo=5, cap30=1, cortos=16, noche=2,
        diag="Sus 5 marcas comparten un único patrón medible: la duración. El clip rechazado "
             "promedio dura 2,2 minutos; el aprobado, 7,6. No es contenido, es que el video "
             "termina antes de que la tarea ocurra.",
        tareas=[("Sweep the Porch", 8, 0), ("Cooking", 6, 1),
                ("Moving Items Between Floors", 6, 1), ("Bedroom Clean & Tidy", 5, 0),
                ("Pack and Ship a Box", 2, 2)],
        evid=[
            ("jod_caja", "00:11", "Pack and Ship · 1,2 min",
             "Once segundos con una caja abierta sobre la cama. No se ve cerrar, precintar ni etiquetar."),
            ("jod_caja2", "00:55", "Pack and Ship · 2,0 min",
             "Dos minutos y la caja sigue abierta al cortar. La tarea empieza y no termina."),
            ("jod_mueve", "00:15", "Moving Between Floors · 1,1 min",
             "Dieciocho segundos: se ve bajar la escalera, pero ni lo que se traslada ni el destino."),
            ("jod_tour", "00:37", "House tour 2+ · 2,8 min",
             "Recorrido de la casa por una sola persona; la tarea exige acompañante en cuadro."),
        ],
        cierre="Las cuatro capturas duran entre 1,1 y 2,8 minutos y ninguna muestra el final: "
               "la caja queda abierta, la escalera se baja sin ver qué se lleva. El problema "
               "medible es la duración, no el esfuerzo.",
        contra="Tasa global 9,0 %. Esta cuenta: 11,4 %, apenas por encima de la media. La "
               "diferencia está en la duración: 16 de sus 44 clips no llegan a 3 minutos.",
        plan=["Antes de pulsar grabar: ¿esta tarea tiene al menos tres pasos?",
              "Graba hasta el último paso: cerrar la caja, subir la escalera, colgar la prenda.",
              "Ningún clip de una tarea de proceso por debajo de 4 minutos.",
              "Si no hay segunda persona, no elijas una tarea «2+»."],
    ),
    dict(
        idx=5, email="isabellita_07@hotmail.com", org="Perle · Residential LATAM",
        n=82, apr=61, rech=21, horas=19.2, dias=10, rango="11–21 nov 2026", pct=25.6,
        informe_viejo=10, cap30=13, cortos=3, noche=1,
        diag="Es la cuenta donde el conteo del informe anterior más se desvía: la base registra "
             "21 marcas, no 10. El patrón dominante es el cambio de escena a mitad del clip: "
             "empieza en el baño y termina en el pasillo, o empieza guardando trastos y acaba "
             "fregando el lavaplatos.",
        tareas=[("Cooking", 24, 4), ("Sweep the Porch", 10, 2), ("Kitchen Clean & Tidy", 8, 2),
                ("Plant Care", 8, 2), ("Put Away Kitchen Items", 6, 2),
                ("Bathroom Clean & Tidy", 3, 2)],
        evid=[
            ("isa_bano_bien", "00:41", "Bathroom · 21,9 min",
             "Correcto: producto en la mano y la superficie del baño en cuadro."),
            ("isa_bano_fuera", "15:45", "Bathroom · 21,9 min",
             "Trece minutos después ya no está en el baño: se ve el marco de la puerta y otro "
             "cuarto. Ahí el clip deja de ser «Bathroom Clean & Tidy»."),
            ("isa_guardar_fregar", "02:39", "Put Away Kitchen · 12,1 min",
             "Fregando platos en una tarea de guardar. «Put Away» es guardar lo limpio; lavar es otra tarea."),
            ("isa_cocina", "03:16", "Kitchen Clean · 4,5 min",
             "Casi todo el clip es fregado. La ficha de «Kitchen Clean» admite hasta un 25 %: aquí se pasa."),
        ],
        cierre="De las cinco es la que más cambia de escena. Tres de sus capturas empiezan en el "
               "sitio correcto y siguen en otro: el pasillo, el fregadero, el piso. Cortar al "
               "salir del cuarto convertiría esas tres marcas en clips válidos.",
        contra="Tasa global 9,0 %. Esta cuenta: 25,6 %, casi el triple. Con 19 horas entregadas "
               "es la segunda con más volumen: el patrón se repite, no es un clip suelto.",
        plan=["Un cuarto por clip: si sales del baño, corta y abre otra tarea.",
              "«Put Away Kitchen Items» empieza con los platos ya limpios, no fregándolos.",
              "Cierra la limpieza con la superficie despejada y visible antes de cortar.",
              "13 de sus clips llegan al tope de 30:00: revisa si la tarea quedó a medias."],
    ),
]

PATRONES = [
    ("El clip llega justo al tope",
     "68 de 242 marcas terminan en 30:00 (54) o en 20:00 (14)",
     "Cuando el cronómetro se detiene en el tope, la tarea quedó a medias. El clip no cerró: se agotó."),
    ("Cambio de escena a mitad",
     "Rincón, cuarto o piso distinto antes de terminar",
     "La tarea declarada deja de estar en cuadro. Es la causa más frecuente de «no siguiendo la tarea»."),
    ("Manos sin objeto",
     "Frotar la pared, sostener el aire, tocar sin cambiar nada",
     "El objeto de la tarea no está en cuadro o no cambia de estado: parece que se actúa."),
    ("Tareas «2+» grabadas en solitario",
     "15 de 119 clips de dos personas fueron marcados (12,6 %)",
     "Si la tarea dice 2+, la segunda persona tiene que estar, de frente y en cuadro."),
    ("Clips que terminan antes de empezar",
     "11 marcados por debajo de 3 minutos",
     "Una tarea de proceso no cabe en un minuto: se ve el inicio y nunca el resultado."),
    ("Grabar de madrugada",
     "23,2 % de rechazo entre 22:00 y 06:00 frente a 8,9 % de día",
     "138 clips nocturnos en la base, 32 marcados. La luz artificial castiga la imagen."),
]


# ============================================================ 01 · PORTADA
def p01(c):
    page_bg(c, True)
    c.setFillColor(HexColor("#241F1C")); c.rect(0, H - 104, W, 104, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(0, H - 104, W, 2.6, stroke=0, fill=1)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.6)
    c.drawString(M, H - 42, "INFORME DE CALIDAD DE VIDEO · EVIDENCIA VISUAL")
    c.drawRightString(W - M, H - 42, "MINUTE DATA · 5 CUENTAS")
    c.setFillColor(WHITE); c.setFont("D800", 25)
    c.drawString(M, H - 74, "Por qué rechazan los videos")
    c.setFillColor(HexColor("#B9B1A8")); c.setFont("B400", 8.6)
    c.drawString(M, H - 90, "25 clips abiertos fotograma a fotograma · 2.698 videos de la base · 242 marcas")

    y = H - 150
    c.setFillColor(WHITE); c.setFont("D700", 19)
    for ln in ["Cada captura de este documento",
               "sale de un video real de una cuenta real."]:
        c.drawString(M, y, ln); y -= 26

    y -= 14
    para(c, "El informe de cinco cuentas que acompaña a este documento salió vacío: sin "
            "organización, sin tarea, sin motivo y con la tabla de videos en cero. Aquí está "
            "reconstruido con datos de la plataforma y con los clips que sí se pueden abrir. "
            "Cada cuenta tiene su sección; al final, cuatro hojas para compartir.",
         M, y, CW * 0.86, "B400", 9.8, 14.6, HexColor("#CDC6BD"))

    strip = ["osc_bano_manos", "jg_telefono", "isa_guardar_fregar", "tam_conv_sola"]
    sw = (CW - 3 * 8) / 4
    sy = 486
    for i, nm in enumerate(strip):
        path = os.path.join(FR, nm + ".jpg")
        if os.path.exists(path):
            c.drawImage(ImageReader(path), M + i * (sw + 8), sy, sw, sw * 176 / 234, mask=None)
    c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 6.2)
    c.drawString(M, sy - 10, "Cuatro de los 25 clips revisados: manos sin objeto, teléfono frente al lente, "
                             "fregadero en una tarea de guardar y una tarea de dos personas grabada en solitario.")

    cy = 392
    rule(c, M, cy + 78, CW, HexColor("#3A3330"), 0.8)
    for i, (big, lab) in enumerate([("2.698", "videos en la base"),
                                    ("25", "clips revisados cuadro a cuadro"),
                                    ("242", "marcados (9,0 %)"),
                                    ("5", "cuentas, una sección cada una")]):
        x = M + i * (CW / 4)
        c.setFillColor(WHITE if i != 2 else HexColor("#F0A97C"))
        c.setFont("D800", 18)
        c.drawString(x, cy + 44, big)
        para(c, lab, x, cy + 32, CW / 4 - 8, "B400", 7.0, 9.0, HexColor("#A79F97"), maxlines=2)

    c.setFillColor(HexColor("#1E1916")); c.roundRect(M, 332, CW, 74, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(M, 332, 2.6, 74, stroke=0, fill=1)
    c.setFillColor(HexColor("#F0A97C")); c.setFont("B600", 6.2)
    c.drawString(M + 16, 390, "LO QUE EL INFORME ANTERIOR CONTABA")
    c.setFillColor(WHITE); c.setFont("D700", 9.6)
    c.drawString(M + 16, 376, "10 marcas en tres cuentas")
    c.setFillColor(HexColor("#C6BEB5")); c.setFont("B400", 7.4)
    c.drawString(M + 16, 362, "La base registra 16 en oscarconfut, 13 en jgpp8262 y 21 en isabellita_07.")
    c.setFillColor(HexColor("#8F877E")); c.setFont("B400", 7.0)
    c.drawString(M + 16, 348, "En las otras dos los totales coinciden, pero el motivo de cada rechazo "
                              "no venía en el documento: se reconstruyó abriendo el clip.")

    c.setFillColor(HexColor("#8F877E")); c.setFont("B600", 6.4)
    c.drawString(M, 300, "CONTENIDO")
    rule(c, M, 292, CW, HexColor("#3A3330"), 0.7)
    idx = [("01", "oscarconfut@hotmail.com", "16 marcas · 47,1 %", "04"),
           ("02", "jgpp8262@gmail.com", "13 marcas · 35,1 %", "06"),
           ("03", "tamboressoncaribedecagua", "8 marcas · 4,8 %", "08"),
           ("04", "d.jodanielm@gmail.com", "5 marcas · 11,4 %", "10"),
           ("05", "isabellita_07@hotmail.com", "21 marcas · 25,6 %", "12"),
           ("06", "Patrones comunes a las cinco", "", "14"),
           ("07", "Hojas para compartir", "4 imágenes · 1080 × 1620", "15")]
    for i, (n, t, d, pg) in enumerate(idx):
        col, row = i // 4, i % 4
        x = M + col * (CW / 2 + 4)
        yy = 272 - row * 20
        c.setFillColor(AMBER); c.setFont("B600", 6.4)
        c.drawString(x, yy, n)
        c.setFillColor(HexColor("#C6BEB5")); c.setFont("B400", 8.2)
        c.drawString(x + 17, yy, t)
        c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 6.8)
        c.drawRightString(x + CW / 2 - 30, yy, pg)
        if d:
            c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 7.0)
            c.drawString(x + 17, yy - 8.6, d)

    by = 150
    c.setFillColor(HexColor("#1E1916")); c.roundRect(M, by - 62, CW, 82, 4, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, by - 62, 2.6, 82, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10.6)
    c.drawString(M + 18, by + 2, "No es una cuestión de suerte ni de un revisor distinto.")
    para(c, "De los 25 clips abiertos, en 20 el motivo se ve en la imagen: el objeto de la tarea "
            "fuera de cuadro, el clip cortado en el tope, la mano ocupada con el teléfono o el "
            "cuarto equivocado. En los otros 5 el fotograma no lo explica: lo decimos tal cual. "
            "Eso se corrige.",
         M + 18, by - 14, CW - 40, "B400", 8.4, 11.6, HexColor("#C6BEB5"), maxlines=3)

    c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.2)
    c.drawString(M, 64, "Fuente: minute_qa_videos, 2.698 registros del 2 sep al 23 nov 2026 · 21 clips "
                        "H.264 234×176 a 10 fps · ficha oficial de tareas")
    c.drawString(M, 52, "Cuentas de referencia ya entregadas: diosamary761+saraiva (18 marcas) y "
                        "richardandrade330 (45 marcas)")
    c.drawString(M, 40, "Documento interno · 24 de noviembre de 2026")


# ================================================= 02 · MÉTODO
def p02(c, idx):
    page_bg(c)
    kicker(c, "00 · Cómo se hizo", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20)
    c.drawString(M, H - 90, "El informe anterior no tenía datos. Este sí.")
    para(c, "Antes de mirar un solo video comparamos el PDF de cinco cuentas con lo que hay en "
            "la base. Los totales cuadran en dos cuentas y fallan en tres; y el cuerpo del "
            "informe está en blanco.",
         M, H - 110, CW * 0.9, "B400", 9.2, 13.0, GRAY)

    y = H - 150
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "Informe previo frente a la base de datos")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 20
    cols = [("CUENTA", 0), ("INFORME", 232), ("BASE", 292), ("MARCAS INF.", 344),
            ("MARCAS BASE", 412), ("LECTURA", 480)]
    c.setFillColor(GRAY_L); c.setFont("B600", 6.0)
    for t, dx in cols:
        c.drawString(M + dx, y, t)
    y -= 6
    rule(c, M, y, CW, LINE, 0.5)
    y -= 12
    rows = [("oscarconfut@hotmail.com", 34, 34, 10, 16, "faltan 6"),
            ("jgpp8262@gmail.com", 37, 37, 10, 13, "faltan 3"),
            ("tamboressoncaribedecagua", 166, 166, 8, 8, "cuadra"),
            ("d.jodanielm@gmail.com", 44, 44, 5, 5, "cuadra"),
            ("isabellita_07@hotmail.com", 82, 82, 10, 21, "faltan 11")]
    for i, (acc, a, b, ci, cb, note) in enumerate(rows):
        if i % 2 == 0:
            c.setFillColor(HexColor("#FBF9F6"))
            c.rect(M - 4, y - 3.6, CW + 8, 13.6, stroke=0, fill=1)
        c.setFillColor(SOFT); c.setFont("B400", 6.9)
        c.drawString(M, y, acc)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.9)
        c.drawString(M + 232, y, str(a))
        c.drawString(M + 292, y, str(b))
        c.setFillColor(AMBER if ci != cb else TEAL); c.setFont("B600", 6.9)
        c.drawString(M + 344, y, str(ci))
        c.drawString(M + 412, y, str(cb))
        c.setFillColor(AMBER if ci != cb else TEAL); c.setFont("B400", 6.6)
        c.drawString(M + 480, y, note)
        y -= 13.6

    y -= 8
    c.setFillColor(WHITE); c.roundRect(M, y - 74, CW, 74, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(M, y - 74, 2.8, 74, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M + 15, y - 16, "Qué faltaba exactamente")
    para(c, "El PDF trae «Organización: N/A», «Patrón dominante: tarea N/A con 0 rechazos», la "
            "tabla de videos marcados vacía y la columna de motivos en blanco. El motor no "
            "encontró las columnas de organización ni de motivo y siguió adelante sin avisar.",
         M + 15, y - 30, CW - 32, "B400", 8.0, 11.2, GRAY, maxlines=3)
    y -= 86

    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "Cómo se reconstruyó")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 22
    steps = [
        ("1", "Base de datos", "2.698 videos de 52 cuentas. De ahí salen los totales reales, las "
         "fechas, las duraciones exactas, el horario y la tarea declarada de cada clip."),
        ("2", "Los 25 clips", "Se descargaron de Drive (234×176, 10 fps) y se decodificaron "
         "fotograma a fotograma: se midió luminancia, movimiento y nitidez, y después se abrió "
         "cada tira de imágenes una por una."),
        ("3", "Cruce por identificador", "El nombre del archivo lleva el UUID del video. Con él "
         "se unió cada clip a su fila de la base: cuenta, tarea, fecha, duración y veredicto."),
        ("4", "Ficha de la tarea", "Para cada tarea se leyó la descripción oficial de la API: qué "
         "pide, qué prohíbe y si exige dos personas. El juicio se hace contra ese texto."),
    ]
    for n, t, d in steps:
        dh = para_h(d, CW - 92, "B400", 7.8, 11.0)
        hh = max(30, dh + 16)
        c.setFillColor(WHITE); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(PAPER2); c.rect(M, y - hh, 26, hh, stroke=0, fill=1)
        c.setFillColor(TEAL); c.setFont("D700", 10)
        c.drawCentredString(M + 13, y - hh / 2 - 3.5, n)
        c.setFillColor(INK); c.setFont("B600", 8.0)
        c.drawString(M + 38, y - 14, t)
        para(c, d, M + 38, y - 26, CW - 52, "B400", 7.8, 11.0, GRAY, maxlines=3)
        y -= hh + 7

    y -= 2
    c.setFillColor(TEAL_L); c.roundRect(M, y - 56, CW, 56, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 56, 2.4, 56, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 7.8)
    c.drawString(M + 14, y - 15, "Lo que este documento no puede decir")
    para(c, "La base no guarda el texto del motivo de cada rechazo. Cuando el motivo aparece en "
            "la pantalla de la app lo citamos textualmente; cuando no, la lectura del clip es "
            "nuestra interpretación de lo que el revisor ve, no su palabra.",
         M + 14, y - 28, CW - 30, "B400", 7.8, 10.8, HexColor("#3B4A47"), maxlines=3)

    y -= 70
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "El único motivo que la app escribe con todas las letras")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 16
    shot = os.path.join(HERE, "frames", "app_garage_nosigue_21nov.png")
    ih = 150
    iw_ = ih * 573 / 1279
    if os.path.exists(shot):
        c.drawImage(ImageReader(shot), M, y - ih, iw_, ih, mask=None)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.2)
        c.drawString(M, y - ih - 9, "Captura de la app · 21 nov 2026")
    xr2 = M + iw_ + 20
    wr2 = CW - iw_ - 22
    c.setFillColor(AMBER); c.setFont("B600", 6.4)
    c.drawString(xr2, y - 12, "NO SIGUIENDO LA TAREA SELECCIONADA · 63,9 % DE LAS MARCAS")
    c.setFillColor(INK); c.setFont("D700", 10.5)
    c.drawString(xr2, y - 28, "«No siguiendo la tarea seleccionada»")
    para(c, "«El usuario no está realizando actividades relacionadas con el nombre de la tarea "
            "seleccionada o claramente se encuentra en el entorno incorrecto especificado por la "
            "descripción de la tarea.»",
         xr2, y - 44, wr2, "B400", 8.4, 11.8, GRAY, maxlines=4)
    para(c, "Ese texto es literal, copiado de la pantalla. En el resto de las marcas la app solo "
            "guarda una bandera; el motivo que aparece aquí sale de abrir el clip y contrastarlo "
            "con la ficha de la tarea.",
         xr2, y - 86, wr2, "B400", 7.4, 10.4, GRAY_L, maxlines=4)

    footer(c, idx)


# ================================================= 03 · PANORAMA
def p03(c, idx):
    page_bg(c)
    kicker(c, "00 · El panorama", M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 20)
    c.drawString(M, H - 90, "Cinco cuentas, cinco problemas distintos.")
    para(c, "La tasa de rechazo de la base entera es 9,0 %. Cuatro de estas cinco cuentas están "
            "por encima; una está muy por debajo. No comparten causa: comparten síntomas.",
         M, H - 110, CW * 0.9, "B400", 9.2, 13.0, GRAY)

    y = H - 160
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "Tasa de rechazo sobre clips revisados")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 26
    maxw = CW - 300
    for cu in CUENTAS:
        c.setFillColor(SOFT); c.setFont("B400", 7.4)
        c.drawString(M, y, cu["email"])
        c.setFillColor(HexColor("#E7DFD5"))
        c.rect(M + 210, y - 1.5, maxw, 8, stroke=0, fill=1)
        c.setFillColor(AMBER if cu["pct"] > 15 else (AMBER_M if cu["pct"] > 10 else TEAL))
        c.rect(M + 210, y - 1.5, max(1.0, maxw * cu["pct"] / 50.0), 8, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 7.4)
        c.drawString(M + 216 + maxw, y, "%.1f %%" % cu["pct"])
        c.setFillColor(HexColor("#C9C1B8")); c.setFont("B400", 6.4)
        c.drawString(M + 216 + maxw + 30, y, "%d / %d" % (cu["rech"], cu["n"]))
        y -= 19

    y += 6
    c.setStrokeColor(TEAL); c.setLineWidth(0.8); c.setDash(2, 2)
    refx = M + 210 + maxw * (9.0 / 50.0)
    c.line(refx, y + 8, refx, y + 8 + 19 * 5 - 4)
    c.setDash()
    c.setFillColor(TEAL); c.setFont("B600", 6.0)
    c.drawString(refx + 3, y + 10 + 19 * 5 - 6, "media 9,0 %")

    y -= 26
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "Qué tarea concentra cada cuenta")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 20
    cw3 = (CW - 20) / 3
    for i, cu in enumerate(CUENTAS):
        x = M + (i % 3) * (cw3 + 10)
        if i == 3:
            y -= 62
        top = cu["tareas"][0]
        c.setFillColor(WHITE); c.roundRect(x, y - 52, cw3, 52, 3, stroke=0, fill=1)
        c.setFillColor(TEAL if cu["pct"] < 10 else AMBER); c.rect(x, y - 52, 2.4, 52, stroke=0, fill=1)
        para(c, top[0], x + 12, y - 14, cw3 - 22, "B600", 7.4, 9.6, INK, maxlines=2)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.8)
        c.drawString(x + 12, y - 38, "%d clips · %d marcados" % (top[1], top[2]))
        c.setFillColor(TEAL); c.setFont("B600", 6.4)
        c.drawString(x + 12, y - 47, cu["email"].split("@")[0][:24])

    y -= 74
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "Las dos cuentas que ya tienen informe propio")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 22
    for acc, n, r, pct, note in [
            ("diosamary761+saraiva", 86, 18, 20.9, "Respuesta a sus 3 notas de voz (23 nov)"),
            ("richardandrade330", 658, 45, 6.8, "Feedback de 8 páginas con plan de 7 días (23 nov)")]:
        c.setFillColor(PAPER2); c.roundRect(M, y - 26, CW, 26, 2.5, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 7.6)
        c.drawString(M + 12, y - 11, acc)
        c.setFillColor(GRAY_L); c.setFont("B400", 7.0)
        c.drawString(M + 168, y - 11, "%d videos · %d marcados · %.1f %%" % (n, r, pct))
        c.setFillColor(TEAL); c.setFont("B400", 6.8)
        c.drawRightString(W - M - 12, y - 11, note)
        y -= 30

    y -= 16
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M, y, "Los números · 4 al 23 de noviembre de 2026")
    rule(c, M, y - 7, CW, HexColor("#C9C1B8"), 0.8)
    y -= 20
    for t, dx in [("CUENTA", 0), ("VIDEOS", 214), ("APROBADOS", 264), ("MARCAS", 334),
                  ("TASA", 384), ("HORAS", 430), ("DÍAS", 480)]:
        c.setFillColor(GRAY_L); c.setFont("B600", 6.0)
        c.drawString(M + dx, y, t)
    y -= 14
    total_n = sum(x["n"] for x in CUENTAS)
    total_r = sum(x["rech"] for x in CUENTAS)
    total_h = sum(x["horas"] for x in CUENTAS)
    for i, cu in enumerate(CUENTAS):
        if i % 2 == 0:
            c.setFillColor(HexColor("#FBF9F6")); c.rect(M - 4, y - 4, CW + 8, 14, stroke=0, fill=1)
        c.setFillColor(SOFT); c.setFont("B400", 6.9)
        c.drawString(M, y, cu["email"])
        c.setFillColor(GRAY_L); c.setFont("B400", 6.9)
        for dx, val in [(214, cu["n"]), (264, cu["apr"]), (384, "%.1f %%" % cu["pct"]),
                        (430, "%.1f" % cu["horas"]), (480, cu["dias"])]:
            c.drawString(M + dx, y, str(val))
        c.setFillColor(AMBER if cu["pct"] > 15 else TEAL); c.setFont("B600", 6.9)
        c.drawString(M + 334, y, str(cu["rech"]))
        y -= 14
    rule(c, M, y + 5, CW, LINE, 0.6)
    y -= 9
    c.setFillColor(INK); c.setFont("B600", 6.9)
    c.drawString(M, y, "Las cinco juntas")
    for dx, val in [(214, total_n), (264, total_n - total_r), (334, total_r),
                    (384, "%.1f %%" % (100.0 * total_r / total_n)), (430, "%.1f" % total_h)]:
        c.drawString(M + dx, y, str(val))

    footer(c, idx)


# --------------------------------------------------------- bloque de cuenta
def p_cuenta_ficha(c, idx, cu):
    page_bg(c)
    kicker(c, "Cuenta %02d · %s" % (cu["idx"], cu["org"]), M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 17.5)
    c.drawString(M, H - 88, cu["email"])
    c.setFillColor(GRAY_L); c.setFont("B400", 7.4)
    c.drawString(M, H - 100, "%s · %d días de actividad" % (cu["rango"], cu["dias"]))

    ky = H - 132
    c.setFillColor(WHITE); c.roundRect(M, ky - 34, CW, 46, 3, stroke=0, fill=1)
    kpi_row(c, ky, [(str(cu["n"]), "videos en la cuenta", INK),
                    (str(cu["apr"]), "aprobados", TEAL),
                    (str(cu["rech"]), "con observación", AMBER),
                    ("%.1f %%" % cu["pct"], "tasa de rechazo", AMBER if cu["pct"] > 15 else TEAL_M),
                    ("%.1f h" % cu["horas"], "horas entregadas", INK)])

    xl, wl = M, CW * 0.605
    xr, wr = M + CW * 0.635, CW * 0.365
    y = ky - 64

    dh = para_h(cu["diag"], wl - 30, "B400", 8.4, 11.8)
    hh = 30 + dh
    c.setFillColor(WHITE); c.roundRect(xl, y - hh, wl, hh, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(xl, y - hh, 2.8, hh, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(xl + 14, y - 15, "Lectura de la cuenta")
    para(c, cu["diag"], xl + 14, y - 30, wl - 28, "B400", 8.4, 11.8, GRAY)

    yt = y - hh - 26
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(xl, yt, "Tareas de la cuenta · clips y marcas")
    rule(c, xl, yt - 6, wl, HexColor("#C9C1B8"), 0.8)
    yt -= 18
    bw = wl - 210
    for t, n, r in cu["tareas"]:
        c.setFillColor(SOFT); c.setFont("B400", 7.0)
        c.drawString(xl, yt, t[:38])
        c.setFillColor(HexColor("#E7DFD5"))
        c.rect(xl + 168, yt - 1, bw, 6.4, stroke=0, fill=1)
        if r:
            c.setFillColor(AMBER)
            c.rect(xl + 168, yt - 1, max(2.0, bw * r / max(1, n)), 6.4, stroke=0, fill=1)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.6)
        c.drawRightString(xl + wl, yt, "%d / %d" % (r, n))
        yt -= 13

    yp = yt - 18
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(xl, yp, "Qué corregir en esta cuenta")
    rule(c, xl, yp - 6, wl, HexColor("#C9C1B8"), 0.8)
    yp -= 20
    for p in cu["plan"]:
        c.setFillColor(TEAL); c.circle(xl + 3, yp + 2.4, 1.8, stroke=0, fill=1)
        nh = len(wrap(p, "B400", 7.6, wl - 22))
        para(c, p, xl + 11, yp, wl - 22, "B400", 7.6, 10.4, GRAY)
        yp -= 10.4 * max(1, nh) + 5

    yc = yp - 22
    c.setFillColor(INK); c.setFont("B600", 7.4)
    c.drawString(xl, yc, "La cuenta frente a las otras cuatro")
    rule(c, xl, yc - 6, wl, HexColor("#C9C1B8"), 0.8)
    yc -= 20
    bw2 = wl - 150
    for other in CUENTAS:
        mine = other["idx"] == cu["idx"]
        c.setFillColor(INK if mine else SOFT)
        c.setFont("B600" if mine else "B400", 7.0)
        c.drawString(xl, yc, other["email"].split("@")[0][:22])
        c.setFillColor(HexColor("#E7DFD5"))
        c.rect(xl + 118, yc - 1, bw2, 6.4, stroke=0, fill=1)
        col = AMBER if other["pct"] > 15 else (AMBER_M if other["pct"] > 9 else TEAL)
        if not mine:
            col = HexColor("#CFC7BD")
        c.setFillColor(col)
        c.rect(xl + 118, yc - 1, max(1.5, bw2 * other["pct"] / 50.0), 6.4, stroke=0, fill=1)
        c.setFillColor(INK if mine else GRAY_L); c.setFont("B600" if mine else "B400", 6.8)
        c.drawRightString(xl + wl, yc, "%.1f %%" % other["pct"])
        yc -= 13

    yb = 118
    bh = 74
    c.setFillColor(WHITE); c.roundRect(xl, yb - bh, wl, bh, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(xl, yb - bh, 2.8, bh, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 7.4)
    c.drawString(xl + 14, yb - 16, "Contraste con el resto de la base")
    para(c, cu["contra"], xl + 14, yb - 32, wl - 28, "B400", 7.6, 10.4, GRAY, maxlines=3)

    yr = y
    ph = 108
    c.setFillColor(PAPER2); c.roundRect(xr, yr - ph, wr, ph, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.setFont("B600", 6.2)
    c.drawString(xr + 12, yr - 14, "DATO DEL INFORME ANTERIOR")
    c.setFillColor(INK); c.setFont("D800", 15)
    c.drawString(xr + 12, yr - 33, "%d marcas" % cu["informe_viejo"])
    c.setFillColor(GRAY_L); c.setFont("B400", 6.6)
    c.drawString(xr + 12, yr - 44, "La base registra %d." % cu["rech"])
    if cu["informe_viejo"] != cu["rech"]:
        c.setFillColor(AMBER); c.setFont("B600", 6.6)
        c.drawString(xr + 12, yr - 56, "Diferencia: %d clips sin contar" % (cu["rech"] - cu["informe_viejo"]))
    else:
        c.setFillColor(TEAL); c.setFont("B600", 6.6)
        c.drawString(xr + 12, yr - 56, "Coincide con la base")
    para(c, "El PDF no traía el motivo por video; aquí se reconstruye abriendo el clip.",
         xr + 12, yr - 70, wr - 24, "B400", 6.4, 8.4, GRAY_L, maxlines=2)

    y2 = yr - ph - 16
    c.setFillColor(INK); c.setFont("B600", 7.4)
    c.drawString(xr, y2, "Ritmo y horario")
    rule(c, xr, y2 - 6, wr, HexColor("#C9C1B8"), 0.8)
    y2 -= 20
    for lab, val in [("Clips en el tope (30:00)", cu["cap30"]),
                     ("Clips por debajo de 3 min", cu["cortos"]),
                     ("Clips entre 22:00 y 05:00", cu["noche"])]:
        c.setFillColor(SOFT); c.setFont("B400", 7.0)
        c.drawString(xr, y2, lab)
        c.setFillColor(AMBER if val else TEAL); c.setFont("B600", 7.4)
        c.drawRightString(xr + wr, y2, str(val))
        y2 -= 13

    y3 = y2 - 8
    for f, lab, cap, note in cu["evid"][:2]:
        path = os.path.join(FR, f + ".jpg")
        if not os.path.exists(path):
            continue
        ih = wr * 176 / 234
        yy = y3 - ih
        if yy < 104:
            break
        c.drawImage(ImageReader(path), xr, yy, wr, ih, mask=None)
        c.setFillColor(INK); c.setFont("B600", 6.2)
        c.drawString(xr, yy - 9, "%s · %s" % (lab, cap))
        y3 = yy - 22

    footer(c, idx)


def p_cuenta_evidencia(c, idx, cu, titulo, subtitulo):
    page_bg(c)
    kicker(c, "Cuenta %02d · evidencia" % cu["idx"], M, H - 62)
    c.setFillColor(INK); c.setFont("D800", 16.5)
    c.drawString(M, H - 88, titulo)
    para(c, subtitulo, M, H - 104, CW * 0.94, "B400", 8.2, 11.2, GRAY)

    w2 = (CW - 10) / 2
    ih = w2 * 176 / 234
    used = 2 * (ih + 9 + 8.6 * 3 + 18)
    free = (H - 150) - 178
    y = H - 150 - max(0, (free - used) / 2)
    items = cu["evid"][:4]
    for i in range(0, 4, 2):
        pair = items[i:i + 2]
        for k, (f, lab, cap, note) in enumerate(pair):
            frame(c, f, M + k * (w2 + 10), y - ih, w2, lab)
        yy = y - ih - 9
        for k, (f, lab, cap, note) in enumerate(pair):
            x = M + k * (w2 + 10)
            c.setFillColor(INK); c.setFont("B600", 6.6)
            c.drawString(x, yy, cap)
            para(c, note, x, yy - 8.6, w2, "B400", 6.5, 8.6, GRAY, maxlines=3)
        y = yy - 8.6 * 3 - 18

    by = 104
    c.setFillColor(WHITE); c.roundRect(M, by, CW, 74, 3, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(M, by, 2.8, 74, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 7.6)
    c.drawString(M + 15, by + 58, "Qué comparten estas cuatro capturas")
    para(c, cu["cierre"], M + 15, by + 44, CW * 0.62, "B400", 7.8, 10.6, GRAY, maxlines=3)
    c.setFillColor(TEAL); c.setFont("B600", 6.4)
    c.drawString(M + CW * 0.66, by + 58, "CÓMO LEER LAS CAPTURAS")
    para(c, "Cada imagen es un fotograma del clip real con su minuto exacto. El pie describe qué "
            "se ve en ese instante; no valora el trabajo de la persona.",
         M + CW * 0.66, by + 46, CW * 0.32, "B400", 6.4, 8.6, GRAY_L, maxlines=3)

    footer(c, idx)


# ================================================= 06 · PATRONES
def p06(c, idx):
    page_bg(c, True)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.4)
    c.drawString(M, H - 62, "06 · PATRONES COMUNES")
    c.setFillColor(WHITE); c.setFont("D800", 20)
    c.drawString(M, H - 92, "Seis formas de perder un clip.")
    para(c, "Medido sobre los 2.698 videos de la base: cada patrón tiene su frecuencia y su "
            "corrección. Ninguno depende del ritmo de trabajo.",
         M, H - 112, CW * 0.86, "B400", 9.0, 12.6, HexColor("#CDC6BD"))

    y = H - 152
    for i, (t, dato, d) in enumerate(PATRONES):
        hh = 62
        c.setFillColor(HexColor("#1E1916")); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(AMBER if i < 3 else HexColor("#4A433D")); c.rect(M, y - hh, 2.6, hh, stroke=0, fill=1)
        c.setFillColor(AMBER_M); c.setFont("B600", 6.2)
        c.drawString(M + 14, y - 14, "PATRÓN %02d" % (i + 1))
        c.setFillColor(WHITE); c.setFont("B600", 9.2)
        c.drawString(M + 66, y - 14, t)
        para(c, dato, M + 66, y - 27, CW - 84, "B400", 6.9, 9.0, HexColor("#C6BEB5"), maxlines=1)
        para(c, d, M + 66, y - 39, CW - 84, "B400", 7.4, 9.8, HexColor("#8F877E"), maxlines=2)
        y -= hh + 7

    y -= 6
    c.setFillColor(HexColor("#242F2D")); c.roundRect(M, y - 86, CW, 86, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 86, 2.6, 86, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10)
    c.drawString(M + 16, y - 20, "La regla que resume los seis")
    para(c, "Un clip válido se parece a una sola frase: «esta persona, en este sitio, hizo esto "
            "de principio a fin». Si falta el sitio, la persona o el final, el clip se cae por "
            "donde falte — y casi nunca se cae por cómo lo hizo.",
         M + 16, y - 36, CW - 34, "B400", 8.6, 11.8, HexColor("#C6BEB5"), maxlines=3)

    footer(c, idx, dark=True)


def p07(c, idx):
    """Portadilla de la sección de hojas para compartir."""
    page_bg(c, True)
    c.setFillColor(HexColor("#C9C1B8")); c.setFont("B600", 6.4)
    c.drawString(M, H - 62, "07 · MATERIAL PARA COMPARTIR")
    c.setFillColor(WHITE); c.setFont("D800", 21)
    c.drawString(M, H - 94, "Cuatro hojas para el grupo.")
    para(c, "Cada hoja es una imagen vertical de 1080 × 1620 px, pensada para reenviarse por "
            "WhatsApp y leerse en el teléfono sin ampliar. Van en orden: de lo más fácil de "
            "corregir a lo más estructural. La hoja 2 sola explica el 63,9 % de los rechazos.",
         M, H - 116, CW * 0.84, "B400", 9.2, 13.0, HexColor("#CDC6BD"))

    y = H - 200
    cards = [("1", "Manos de zombi",
              "Las manos están, el objeto no. Dos fotos reales, la prueba de los 3 segundos y las "
              "tres señales que delatan el clip."),
             ("2", "La tarea no coincide",
              "Las seis tareas más grabadas de la base, cada una con su foto correcta, su foto "
              "equivocada y el texto oficial de qué prohíbe la ficha."),
             ("3", "Otros cuatro que cuestan el clip",
              "Corte en el tope, cambio de cuarto, tareas 2+ grabadas en solitario, el celular en "
              "la mano y el horario nocturno."),
             ("4", "Seis preguntas, treinta segundos",
              "La lista de control para repasar justo antes de pulsar grabar. Una hoja para "
              "imprimir o fijar en el teléfono.")]
    cwid = (CW - 14) / 2
    tw, th = 112, 112 * 1620 / 1080
    for i, (n, t, d) in enumerate(cards):
        x = M + (i % 2) * (cwid + 14)
        cy = y - (i // 2) * (th + 34)
        hh = th + 24
        c.setFillColor(HexColor("#1E1916")); c.roundRect(x, cy - hh, cwid, hh, 3, stroke=0, fill=1)
        c.setFillColor(AMBER if i < 3 else TEAL); c.rect(x, cy - hh, 2.4, hh, stroke=0, fill=1)
        pth = os.path.join(FR, "infografia_%d.png" % (i + 1))
        if os.path.exists(pth):
            c.drawImage(ImageReader(pth), x + 10, cy - 10 - th, tw, th, mask=None)
        c.setFillColor(AMBER_M); c.setFont("B600", 6.2)
        c.drawString(x + tw + 20, cy - 20, "HOJA %s DE 4" % n)
        para(c, t, x + tw + 20, cy - 32, cwid - tw - 32, "B600", 8.4, 10.4, WHITE, maxlines=2)
        para(c, d, x + tw + 20, cy - 62, cwid - tw - 32, "B400", 7.2, 9.8,
             HexColor("#9E958C"), maxlines=4)
    y -= 2 * (th + 34) - 4
    c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 6.6)
    c.drawString(M, y - 8, "Los archivos sueltos están en docs/minute-qa/feedback/frames2/: "
                           "infografia_1.png a infografia_4.png, 1080 × 1620 px cada uno.")
    y -= 38
    c.setFillColor(HexColor("#242F2D")); c.roundRect(M, y - 86, CW, 86, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 86, 2.6, 86, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10)
    c.drawString(M + 16, y - 20, "Cómo usarlas")
    para(c, "Se envía una por día durante cuatro días, no las cuatro juntas: una hoja que llega "
            "sola se lee; cuatro que llegan juntas se archivan. Después de la segunda, se puede "
            "pedir a la persona que repita la prueba de los 3 segundos con un clip propio.",
         M + 16, y - 36, CW - 34, "B400", 8.4, 11.6, HexColor("#C6BEB5"), maxlines=3)

    footer(c, idx, dark=True)


def p_infografia(c, k):
    page_bg(c, True)
    path = os.path.join(FR, "infografia_%d.png" % k)
    if not os.path.exists(path):
        c.setFillColor(WHITE); c.setFont("D700", 12)
        c.drawString(M, H / 2, "Infografía %d pendiente" % k)
        return
    src = ImageReader(path)
    iw, ih = src.getSize()
    sc = min((W - 30) / iw, (H - 30) / ih)
    w, h = iw * sc, ih * sc
    c.drawImage(src, (W - w) / 2, (H - h) / 2, w, h, mask=None)


def build():
    c = canvas.Canvas(OUT, pagesize=A4)
    c.setTitle("Informe de calidad de video por cuenta · Minute Data")
    c.setAuthor("Equipo de Calidad")
    c.setSubject("Evidencia fotograma a fotograma de 25 clips rechazados en 5 cuentas")

    pages = [p01, lambda c: p02(c, 2), lambda c: p03(c, 3)]
    n = 4
    for cu in CUENTAS:
        pages.append(lambda c, cu=cu, n=n: p_cuenta_ficha(c, n, cu))
        n += 1
        tit, sub = {
            1: ("El baño, la cama y el perro, sin objeto",
                "Cuatro de sus 16 clips marcados. En los cuatro, lo que falta no es esfuerzo: "
                "es el objeto de la tarea dentro del cuadro."),
            2: ("El teléfono en la mano, la transpaleta debajo",
                "Cuatro de sus 13 marcas, todas en «Warehouse & Logistics Work»: la tarea que "
                "ocupa 28 de sus 37 videos."),
            3: ("Una conversación que nunca tuvo a la segunda persona",
                "Dos de sus 8 marcas, más dos clips de cocina que se cortan antes del final. "
                "Es la cuenta con mejor tasa de las cinco: 95,2 % aprobado."),
            4: ("Clips que terminan antes de que pase algo",
                "Sus 4 marcas principales. Ninguna llega a 3 minutos; el promedio aprobado es 7,6."),
            5: ("Empieza en un cuarto y termina en otro",
                "Cuatro de sus 21 marcas. El cambio de escena es el patrón que más se repite."),
        }[cu["idx"]]
        pages.append(lambda c, cu=cu, n=n, t=tit, s=sub: p_cuenta_evidencia(c, n, cu, t, s))
        n += 1
    pages.append(lambda c, n=n: p06(c, n))
    n += 1
    pages.append(lambda c, n=n: p07(c, n))
    for k in range(1, 5):
        pages.append(lambda c, k=k: p_infografia(c, k))

    global TOTAL_PAGES
    TOTAL_PAGES = len(pages)
    for f in pages:
        f(c)
        c.showPage()
    c.save()
    print("ok", OUT, "pages:", TOTAL_PAGES)


if __name__ == "__main__":
    build()
