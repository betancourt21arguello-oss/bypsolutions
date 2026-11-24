# -*- coding: utf-8 -*-
"""Cuatro infografías verticales 1080×1620 para compartir por WhatsApp.

Datos: Supabase `minute_qa_videos` (2.698 videos, 52 cuentas, 242 marcas).
Imágenes: fotogramas reales extraídos de los 21 clips de Drive revisados.
"""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
FR = os.path.join(HERE, "frames2")

W, H = 1080, 1620
PAD = 64

INK = (20, 24, 28)
INK2 = (30, 36, 41)
PAPER = (247, 245, 242)
WHITE = (255, 255, 255)
TEAL = (15, 118, 110)
TEAL_L = (216, 233, 229)
AMBER = (180, 83, 9)
AMBER_M = (217, 119, 6)
GRAY = (63, 70, 75)
GRAY_L = (124, 116, 108)
RED = (150, 45, 30)


def F(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name + ".ttf"), size)


def wrap(draw, text, font, maxw):
    out, cur = [], ""
    for wd in text.split():
        t = (cur + " " + wd).strip()
        if draw.textlength(t, font=font) <= maxw:
            cur = t
        else:
            if cur:
                out.append(cur)
            cur = wd
    if cur:
        out.append(cur)
    return out


def para(draw, text, x, y, maxw, font, fill, lead=None, maxlines=None):
    lines = wrap(draw, text, font, maxw)
    if maxlines:
        lines = lines[:maxlines]
    lead = lead or int(font.size * 1.28)
    for ln in lines:
        draw.text((x, y), ln, font=font, fill=fill)
        y += lead
    return y


def para_h(draw, text, maxw, font, lead=None, maxlines=None):
    lines = wrap(draw, text, font, maxw)
    if maxlines:
        lines = lines[:maxlines]
    lead = lead or int(font.size * 1.28)
    return len(lines) * lead


def rounded(draw, box, r, fill):
    draw.rounded_rectangle(box, radius=r, fill=fill)


def cover(path, w, h):
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    sc = max(w / iw, h / ih)
    im = im.resize((max(1, int(iw * sc)), max(1, int(ih * sc))), Image.LANCZOS)
    iw, ih = im.size
    return im.crop(((iw - w) // 2, (ih - h) // 2, (iw - w) // 2 + w, (ih - h) // 2 + h))


def badge(draw, x, y, text, fill, fg=WHITE, size=18, px=10, py=4):
    f = F("B600", size)
    tw = draw.textlength(text, font=f)
    draw.rounded_rectangle((x, y, x + tw + 2 * px, y + size + 2 * py), radius=4, fill=fill)
    draw.text((x + px, y + py - 1), text, font=f, fill=fg)


def header(img, draw, kicker_txt, title, dark=True, accent=AMBER):
    draw.rectangle((0, 0, W, H), fill=INK if dark else PAPER)
    draw.rectangle((0, 0, W, 10), fill=accent)
    draw.text((PAD, 62), kicker_txt.upper(), font=F("B600", 25), fill=accent if dark else AMBER)
    y = 104
    f = F("D800", 68)
    for ln in wrap(draw, title, f, W - 2 * PAD):
        draw.text((PAD, y), ln, font=f, fill=WHITE if dark else INK)
        y += 78
    return y


def footer(draw, txt, dark=True):
    draw.text((PAD, H - 58), txt, font=F("B400", 24),
              fill=(110, 104, 98) if dark else (150, 143, 135))


# ==================================================== 1 · MANOS ZOMBIS
def info_manos():
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)
    y = header(img, d, "Problema 1 de 4 · el más fácil de corregir", "Manos de zombi")

    y = max(y, 300) + 6
    y = para(d, "Las manos se quedan quietas frente a la cámara en lugar de hacer la tarea. "
                "El revisor ve dos manos en el aire y ningún trabajo. Es la marca más rápida "
                "de detectar y la más rápida de arreglar.",
             PAD, y, W - 2 * PAD, F("B400", 30), (201, 195, 186), 40)

    y += 24
    cw = (W - 2 * PAD - 24) // 2
    fh = int(cw * 176 / 234)
    for x, fn, lab, col, tit, tcol, txt in [
        (PAD, "osc_bano_manos", "NO", RED, "Manos vacías", (240, 170, 150),
         "Frotar la pared, sostener el aire, tocar sin mover nada."),
        (PAD + cw + 24, "osc_bano_bien", "SÍ", TEAL, "Objeto en la mano", (140, 215, 200),
         "El paño toca la superficie y la superficie cambia."),
    ]:
        bg = (40, 32, 30) if lab == "NO" else (20, 42, 38)
        rounded(d, (x, y, x + cw, y + fh + 142), 20, bg)
        img.paste(cover(os.path.join(FR, fn + ".jpg"), cw - 20, fh), (x + 10, y + 10))
        badge(d, x + 10, y + 10, lab, col, WHITE, 26)
        d.text((x + 18, y + fh + 26), tit, font=F("D700", 33), fill=tcol)
        para(d, txt, x + 18, y + fh + 68, cw - 36, F("B400", 26), (190, 190, 186), 33, maxlines=2)
    y = y + fh + 142 + 36

    rounded(d, (PAD, y, W - PAD, y + 172), 20, INK2)
    d.rectangle((PAD, y, PAD + 8, y + 172), fill=TEAL)
    d.text((PAD + 32, y + 22), "La prueba de los 3 segundos", font=F("D700", 33), fill=WHITE)
    para(d, "Pausa el video en cualquier segundo. Si en ese cuadro no se ve el objeto "
            "de la tarea con una mano encima, el clip se puede marcar.",
         PAD + 32, y + 66, W - 2 * PAD - 64, F("B400", 27), (198, 192, 184), 35, maxlines=3)

    y += 202
    d.text((PAD, y), "3 señales de que son manos de zombi", font=F("D700", 31), fill=WHITE)
    y += 50
    for i, (t, s) in enumerate([
        ("Las manos no agarran nada", "Se mueven en el aire, frente al lente."),
        ("Se frota siempre el mismo punto", "Sin producto, sin cambio visible."),
        ("El objeto aparece, pero nunca se mueve", "No hay antes y después."),
    ]):
        d.ellipse((PAD, y, PAD + 36, y + 36), fill=AMBER_M)
        d.text((PAD + 11, y + 6), str(i + 1), font=F("B600", 23), fill=INK)
        d.text((PAD + 54, y + 3), t, font=F("B600", 29), fill=WHITE)
        d.text((PAD + 54, y + 38), s, font=F("B400", 24), fill=(160, 152, 145))
        y += 80

    footer(d, "Minute Data · calidad de video · 1 de 4")
    img.save(os.path.join(FR, "infografia_1.png"))


# ============================================ 2 · TAREA EQUIVOCADA
TAREAS = [
    ("Cocina", 243, 5.8, "inf_cocina_si", "isa_guardar_fregar",
     "Cocinar: preparar o cocinar comida.", "Fregar platos, limpiar la estufa o barrer."),
    ("Cama", 151, 7.3, "inf_cama_si", "osc_dobla",
     "Quitar y poner sábanas, fundas y cobijas.", "Doblar ropa encima de la cama."),
    ("Cocina limpia", 146, 9.6, "inf_cocina_limpia_si", "isa_cocina",
     "Limpiar mesones, lavaplatos y aparatos.", "Más de 25 % fregando platos."),
    ("Baño", 144, 7.6, "isa_bano_bien", "isa_bano_fuera",
     "Inodoro, lavamanos, ducha y superficies.", "Salir al pasillo u otro cuarto."),
    ("Recoger", 139, 12.2, "osc_recoge_bien", "osc_recoger_2000",
     "Caminar recogiendo y devolviendo a su sitio.", "Quedarse en un cuarto y cortar."),
    ("Ropa", 140, 0.7, "osc_ropa_bien", "isa_cama",
     "Doblar, colgar o tender ropa limpia.", "Cambiar la cama en vez de la ropa."),
]


def info_tareas():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    y = header(img, d, "Problema 2 de 4 · el que más rechazos causa",
               "La tarea no coincide", dark=False, accent=AMBER)
    y = max(y, 292)
    y = para(d, "Las seis tareas que más se graban. A la izquierda, lo que SÍ es la tarea; "
                "a la derecha, lo que se cuela en su lugar.",
             PAD, y, W - 2 * PAD, F("B400", 26), GRAY, 33, maxlines=2)

    y += 14
    cw = (W - 2 * PAD - 20) // 2
    th_w = (cw - 52) // 2
    ftxt = F("B400", 21)
    tw = cw - 72
    rows = len(TAREAS) // 2
    band_h = 150
    gy = H - 92 - band_h
    gap = 14
    avail = gy - y - gap * (rows - 1)
    row_h = avail // rows

    def block_h(si, no):
        return int(para_h(d, si, tw, ftxt, 25, maxlines=2)) + 4 + int(para_h(d, no, tw, ftxt, 25, maxlines=2))

    th_h = row_h
    for i in range(rows):
        pair = TAREAS[i * 2:i * 2 + 2]
        mh = max(block_h(p[5], p[6]) for p in pair)
        th_h = min(th_h, row_h - 84 - mh - 46)

    for i, (titulo, n, pct, ok_img, no_img, si, no) in enumerate(TAREAS):
        col, row = i % 2, i // 2
        x = PAD + col * (cw + 20)
        cy = y + row * (row_h + gap)
        rounded(d, (x, cy, x + cw, cy + row_h), 16, WHITE)
        d.text((x + 18, cy + 16), titulo, font=F("D700", 30), fill=INK)
        d.text((x + 18, cy + 54), "%d videos · %.1f %% marcado" % (n, pct),
               font=F("B600", 20), fill=AMBER if pct > 8 else GRAY_L)
        ty = cy + 84
        for k, (fn, lab, col_bg) in enumerate([(ok_img, "SÍ", TEAL), (no_img, "NO", RED)]):
            tx = x + 18 + k * (th_w + 16)
            img.paste(cover(os.path.join(FR, fn + ".jpg"), th_w, th_h), (tx, ty))
            badge(d, tx, ty, lab, col_bg, WHITE, 17, 9, 3)
        hs = int(para_h(d, si, tw, ftxt, 25, maxlines=2))
        ny = ty + th_h + 12
        d.text((x + 18, ny), "SÍ", font=F("B600", 19), fill=TEAL)
        para(d, si, x + 54, ny, tw, ftxt, GRAY, 25, maxlines=2)
        ny2 = ny + hs + 4
        d.text((x + 18, ny2), "NO", font=F("B600", 19), fill=RED)
        para(d, no, x + 54, ny2, tw, ftxt, GRAY, 25, maxlines=2)

    rounded(d, (PAD, gy, W - PAD, gy + band_h), 18, INK)
    d.rectangle((PAD, gy, PAD + 8, gy + band_h), fill=AMBER)
    d.text((PAD + 30, gy + 18), "Por qué esta hoja es la más importante",
           font=F("D700", 30), fill=WHITE)
    para(d, "El 63,9 % de los rechazos es «no siguiendo la tarea seleccionada». Elegir bien "
            "la tarea antes de grabar corrige dos de cada tres marcas.",
         PAD + 30, gy + 60, W - 2 * PAD - 60, F("B400", 24), (198, 192, 184), 31, maxlines=2)

    footer(d, "Minute Data · 6 de las 20 tareas más grabadas · 2 de 4", dark=False)
    img.save(os.path.join(FR, "infografia_2.png"))


# ======================================== 3 · OTROS PROBLEMAS
def info_otros():
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)
    y = header(img, d, "Problema 3 de 4 · los que se repiten en toda la base",
               "Otros cuatro que cuestan el clip", accent=TEAL)
    y = max(y, 296)
    cards = [
        ("Corta en el tope", "68 de 242 marcas",
         "El clip termina en 30:00 o en 20:00 exactos. No cerró la tarea: se agotó el reloj.",
         "osc_recoger_2000", "19:59"),
        ("Cambia de cuarto", "El patrón más visto",
         "Empieza en el baño y sigue en el pasillo. La tarea declarada ya no está en cuadro.",
         "isa_bano_fuera", "15:45"),
        ("Tarea de 2+ en solitario", "15 de 119 clips",
         "La tarea pide dos adultos y el video muestra a uno. Solo, no se aprueba.",
         "tam_conv_sola", "04:06"),
        ("El celular en la mano", "Dos de sus clips revisados",
         "Pantalla encendida frente al lente mientras la otra mano opera la máquina.",
         "jg_telefono", "01:39"),
    ]
    cw = (W - 2 * PAD - 22) // 2
    th = int(cw * 176 / 234)
    ch = th + 186
    for i, (t, dato, txt, f, label) in enumerate(cards):
        x = PAD + (i % 2) * (cw + 22)
        cy = y + (i // 2) * (ch + 12)
        rounded(d, (x, cy, x + cw, cy + ch), 18, INK2)
        img.paste(cover(os.path.join(FR, f + ".jpg"), cw - 16, th), (x + 8, cy + 8))
        badge(d, x + 8, cy + 8, label, (0, 0, 0), WHITE, 19, 10, 5)
        d.text((x + 16, cy + th + 22), t, font=F("D700", 31), fill=WHITE)
        d.text((x + 16, cy + th + 60), dato.upper(), font=F("B600", 20), fill=AMBER_M)
        para(d, txt, x + 16, cy + th + 86, cw - 34, F("B400", 22), (170, 163, 155), 27, maxlines=3)

    y = y + 2 * (ch + 12) + 4
    rounded(d, (PAD, y, W - PAD, y + 150), 18, (24, 47, 45))
    d.rectangle((PAD, y, PAD + 8, y + 150), fill=TEAL)
    d.text((PAD + 30, y + 18), "Y uno de horario", font=F("D700", 31), fill=WHITE)
    para(d, "De noche el rechazo se triplica: 23,2 % entre las 22:00 y las 06:00, frente a "
            "8,9 % de día. Si puedes elegir, graba con luz natural.",
         PAD + 30, y + 58, W - 2 * PAD - 60, F("B400", 26), (186, 198, 194), 33, maxlines=2)

    footer(d, "Minute Data · 2.698 videos analizados · 3 de 4")
    img.save(os.path.join(FR, "infografia_3.png"))


# ============================================ 4 · CHECKLIST
def info_check():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    y = header(img, d, "Problema 4 de 4 · antes de pulsar grabar",
               "Seis preguntas, treinta segundos", dark=False, accent=TEAL)
    y = max(y, 320)
    checks = [
        ("¿La tarea que elegí es lo que voy a hacer?",
         "Si voy a fregar platos, no es «Cocinar». Si voy a doblar, no es «Recoger»."),
        ("¿El objeto de la tarea está en cuadro?",
         "Que se vea la superficie, la prenda, la caja o el perro. No el piso."),
        ("¿Empieza y termina en el mismo sitio?",
         "Si salgo del cuarto, corto y abro la tarea que toca."),
        ("¿Termino antes del tope?",
         "Alarma a los 25 minutos. El corte en 30:00 no es un final."),
        ("¿Hay luz suficiente?",
         "Enciende lo que haga falta. Grabar de noche triplica el rechazo."),
        ("¿La tarea dice 2+? ¿Está la otra persona?",
         "De frente, con la cámara a su cara. Solo, no se aprueba."),
    ]
    ytop = y
    ybot = H - 92 - 176 - 24
    fq, fw = F("B600", 29), F("B400", 23)
    tw = W - 2 * PAD - 110
    heights = []
    for q, why in checks:
        heights.append(int(para_h(d, q, tw, fq, 37)) + int(para_h(d, why, tw, fw, 29, maxlines=2)) + 26)
    gap = 22
    extra = max(0, (ybot - ytop - sum(heights) - gap * (len(checks) - 1)) // len(checks))
    heights = [hh + extra for hh in heights]

    for i, (q, why) in enumerate(checks):
        hh = heights[i]
        rounded(d, (PAD, y, W - PAD, y + hh), 16, WHITE)
        block = int(para_h(d, q, tw, fq, 37)) + int(para_h(d, why, tw, fw, 29, maxlines=2))
        qy = y + max(10, (hh - block) // 2)
        cy = qy + 1
        d.rounded_rectangle((PAD + 22, cy, PAD + 58, cy + 36), radius=8,
                            outline=TEAL, width=4, fill=(247, 250, 249))
        d.text((PAD + 84, qy), q, font=fq, fill=INK)
        para(d, why, PAD + 84, qy + 37, tw, fw, GRAY, 29, maxlines=2)
        y += hh + gap

    y = ybot + 12
    rounded(d, (PAD, y, W - PAD, y + 176), 18, INK)
    d.rectangle((PAD, y, PAD + 8, y + 176), fill=TEAL)
    d.text((PAD + 30, y + 20), "Un clip válido es una sola frase", font=F("D700", 32), fill=WHITE)
    para(d, "«Esta persona, en este sitio, hizo esto de principio a fin». Si sobra el sitio, "
            "la persona o el final, el clip se cae por donde falte.",
         PAD + 30, y + 62, W - 2 * PAD - 60, F("B400", 26), (198, 192, 184), 33, maxlines=3)

    footer(d, "Minute Data · guía rápida · 4 de 4", dark=False)
    img.save(os.path.join(FR, "infografia_4.png"))


if __name__ == "__main__":
    info_manos()
    info_tareas()
    info_otros()
    info_check()
    print("ok infografías")
