# -*- coding: utf-8 -*-
"""Feedback forense individual — tamboressoncaribedecagua@gmail.com

Base de evidencia
  · 194 registros de la plataforma (4–27 nov 2026): 154 aprobados, 26 pendientes,
    14 marcados, 38,1 h.
  · 9 de los 14 clips marcados descargados y revisados fotograma a fotograma
    (234×176, 10 fps).
  · 5 capturas de la app con el motivo escrito.
  · 4 clips sin archivo disponible en la carpeta de la cuenta: se declaran.
  · Ficha oficial de cada tarea: public/firebaseai/data/tasks.json
"""
import os
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
FR = os.path.join(HERE, "frames_tam")
SHOTS = os.path.join(HERE, "app_shots")
OUT = os.path.join(HERE, "FEEDBACK-TAMBO-RESSON-2026-11-27.pdf")

W, H = A4
M = 44.0
CW = W - 2 * M

INK = HexColor("#14181C")
PAPER = HexColor("#F7F5F2")
LINE = HexColor("#C9C1B8")
GRAY = HexColor("#3F464B")
GRAY_L = HexColor("#7C746C")
WHITE = HexColor("#FFFFFF")
TEAL = HexColor("#0F766E")
TEAL_L = HexColor("#EAF3F0")
AMBER = HexColor("#B45309")
AMBER_M = HexColor("#D97706")
DARK1 = HexColor("#241F1C")
DARK2 = HexColor("#1E1916")
DARK3 = HexColor("#242F2D")
CREAM = HexColor("#CDC6BD")
CREAM2 = HexColor("#C6BEB5")

for nm, f in [("D500", "D500.ttf"), ("D700", "D700.ttf"), ("D800", "D800.ttf"),
              ("B400", "B400.ttf"), ("B600", "B600.ttf")]:
    pdfmetrics.registerFont(TTFont(nm, os.path.join(FONTS, f)))

TOTAL = 17

CROPS = {
    "shot_zombi": (105, 105, 615, 660),
    "shot_conv": (70, 180, 605, 700),
    "shot_kitchen": (125, 230, 585, 880),
    "shot_sweep": (95, 60, 585, 600),
    "shot_ca": (95, 100, 615, 620),
}


def prep_crops():
    for k, box in CROPS.items():
        src = os.path.join(SHOTS, k + ".jpg")
        dst = os.path.join(SHOTS, k + "_crop.jpg")
        if os.path.exists(src) and not os.path.exists(dst):
            Image.open(src).crop(box).save(dst, quality=94)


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


def para(c, text, x, y, w, font="B400", size=9.2, lead=13.0, color=GRAY, maxlines=None):
    lines = wrap(text, font, size, w)
    if maxlines:
        lines = lines[:maxlines]
    for ln in lines:
        c.setFillColor(color)
        c.setFont(font, size)
        c.drawString(x, y, ln)
        y -= lead
    return y


def para_h(text, w, font="B400", size=9.2, lead=13.0, maxlines=None):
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
    c.drawString(M, 24, "Feedback de calidad de video · tamboressoncaribedecagua@gmail.com · documento personal")
    c.drawRightString(W - M, 24, "%02d / %02d" % (idx, TOTAL))


def frame(c, name, x, y, w, label=None):
    p = os.path.join(FR, name + ".jpg")
    if not os.path.exists(p):
        return 0
    h = w * 176.0 / 234.0
    c.setFillColor(HexColor("#E4DED6"))
    c.rect(x, y - h, w, h, stroke=0, fill=1)
    c.drawImage(ImageReader(p), x, y - h, w, h)
    if label:
        tw = pdfmetrics.stringWidth(label, "B600", 6.2) + 8
        c.setFillColor(INK)
        c.rect(x, y - 10.5, tw, 10.5, stroke=0, fill=1)
        c.setFillColor(WHITE)
        c.setFont("B600", 6.2)
        c.drawString(x + 4, y - 7.6, label)
    return h


def capture(c, key, x, y, hmax):
    p = os.path.join(SHOTS, key + "_crop.jpg")
    if not os.path.exists(p):
        return 0, 0
    iw, ih = Image.open(p).size
    hh = hmax
    ww = hh * iw / float(ih)
    c.setFillColor(HexColor("#E4DED6"))
    c.rect(x, y - hh, ww, hh, stroke=0, fill=1)
    c.drawImage(ImageReader(p), x, y - hh, ww, hh)
    c.setStrokeColor(HexColor("#B9B1A8"))
    c.setLineWidth(0.6)
    c.rect(x, y - hh, ww, hh, stroke=1, fill=0)
    return ww, hh


# ============================================================ DATOS
CASOS = [
    dict(
        n=1, sid="ca41eb87", alterna=("SI QUIERES APROVECHAR ESE MISMO DÍA", "Divide en dos entregas: «Guardar la compra» con la otra persona enseñando, y otra tuya de cuerpo entero guardando el resto. Dos clips cortos y correctos valen más que uno largo a medias."), fecha="18 nov", dur="8 min 55 s", modo="clip",
        tarea="Enséñame primero, y luego repite: la compra y la comida",
        motivo="No siguiendo la tarea seleccionada", motivo_lit=True,
        titulo="Enseñó bien, pero la segunda mitad no existe",
        banda=[("t_0213", "2:13", "La otra persona, en la cocina: esta es la parte que se ve poco."),
               ("t_0750", "7:50", "Tu «repeat»: una nevera llenándose con una mano dentro. No se ve quién lo hace.")],
        que_pasa="El clip tiene las dos cosas, pero mezcladas y casi siempre desde la cámara en "
                 "mano. La otra persona aparece desde el minuto 0:25 junto a la nevera, y vuelve "
                 "a 2:05, 2:30 y 5:00 con bolsas en los brazos. Entre medio hay caminatas con el "
                 "teléfono: a 1:15 y 1:40 el cuadro es el piso. Y de 6:15 al final el clip es un "
                 "plano fijo del interior de la nevera donde solo se ve una mano colocando la "
                 "compra: nunca se ve a la persona que graba haciendo la tarea.",
        ficha="«2+ personas. La tarea tiene dos partes y deben durar lo mismo. 1. Teach: graba "
              "a la otra persona mientras te muestra cómo se hace. 2. Repeat: sigue grabando "
              "mientras TÚ haces la misma tarea, como te la enseñaron.»",
        por_que="La tarea pide dos bloques, uno de enseñanza y otro de repetición, y que duren "
                "lo mismo. Aquí no hay dos bloques: hay un solo clip de 8:55 en el que la otra "
                "persona aparece y desaparece, y en el que el «repeat» queda reducido a una mano "
                "dentro de la nevera. Sumado a los tramos caminando con el teléfono, el revisor "
                "no puede reconstruir la tarea.",
        correcto=["Grabar a la otra persona guardando la compra: unos 4 minutos.",
                  "Sin cortar, apoyar el teléfono y ponerte tú a guardar el resto: otros 4 minutos.",
                  "Que se te vea de la cintura para arriba, con las bolsas en la mano.",
                  "Cerrar el clip con la nevera cerrada y la compra guardada."],
    ),
    dict(
        n=2, sid="0b7b0cca", alterna=("UNA ALTERNATIVA QUE SE APRUEBA", "Sigue cocinando, pero deja el teléfono fijo mirando la estufa. Al emplatar, cierra el clip. Los 15 minutos de fogón de este mismo día habrían pasado sin marca."), fecha="18 nov", dur="21 min 27 s", modo="clip",
        tarea="Cocina · Cooking",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="Cocina 20 minutos y el clip sigue cuando ya no cocinas",
        banda=[("c1_2050", "20:50", "El plato servido sobre la estufa: la cocina ya terminó."),
               ("c1_2116", "21:16", "Y el clip sigue caminando: una mano en primer plano, todo fuera de foco.")],
        que_pasa="De los 21 minutos y medio, veinte son cocina real y continua: mesa de picar, "
                 "fogón, ollas, y a las 20:50 el plato servido con la comida. Ese es el final "
                 "natural de la tarea. El problema son los 36 segundos que vienen después: el "
                 "clip no se corta, el teléfono se va caminando y el cuadro se llena de una "
                 "mano en primer plano y de una superficie fuera de foco.",
        ficha="«Prepara o cocina comida: lavar, picar, mezclar o cocinar ingredientes en la "
              "estufa, el horno o la parrilla.» Y la regla general: «graba al menos 1 minuto y "
              "no más de 30». El tope no es la meta.",
        por_que="El motivo se ve en el minuto 21: después de emplatar, el teléfono sigue "
                "grabando mientras se desplaza, y en ese desplazamiento las manos quedan en "
                "primer plano y el cuadro se mueve. La tarea estaba terminada: lo que sobra es "
                "el traslado. El clip se cae por esos segundos, no por los veinte minutos "
                "anteriores.",
        correcto=["Cortar cuando el plato está servido. Ahí termina «Cocina».",
                  "Si vas a guardar la compra, ese es otro clip y otra tarea.",
                  "No caminar con el teléfono en la mano: apoyarlo y moverte sin él.",
                  "Con 15 minutos bien cerrados el clip se aprueba; 21 no suman nada."],
    ),
    dict(
        n=3, sid="29fd1d55", alterna=("UNA ALTERNATIVA QUE SE APRUEBA", "Empieza el clip con todos los ingredientes ya sobre el mesón: así no hay motivo para salir de la cocina y el clip se sostiene solo."), fecha="19 nov", dur="8 min 31 s", modo="clip",
        tarea="Cocina · Cooking",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="Empieza en el fogón y a los dos minutos se va a otro cuarto",
        banda=[("c2_0207", "2:07", "La nevera abierta y la mano buscando: la cámara va colgada del cuello."),
               ("c2_0327", "3:27", "De vuelta al fogón: aquí sí hay tarea.")],
        que_pasa="El clip termina bien: desde el minuto 3:27 el fogón, la olla y la comida "
                 "ocupan el cuadro hasta el final. El problema es el arranque: el primer minuto y "
                 "medio la cámara va suelta y mira al piso (0:51), y a 2:07 está dentro de la "
                 "nevera abierta, con la mano buscando. En ese tramo se ve más el suelo que la "
                 "comida, y las manos aparecen en primer plano al caminar.",
        ficha="«Prepara o cocina comida… en la estufa, el horno o la parrilla.» El escenario de "
              "la tarea es la cocina y el fogón.",
        por_que="El revisor solo puede aprobar lo que ve. Mientras el teléfono va colgado y la "
                "cámara apunta al piso, la tarea no está en pantalla; y al caminar con él, las "
                "manos suben al cuadro. Son dos marcas posibles en el mismo tramo: o «no "
                "siguiendo la tarea» o «manos zombi».",
        correcto=["Empezar a grabar con la comida ya preparada sobre el mesón.",
                  "Si hay que buscar algo, cortar y retomar al volver a la cocina.",
                  "Mantener el fogón o la tabla de picar en cuadro todo el tiempo.",
                  "Terminar con el plato servido: esa es la prueba de la tarea."],
    ),
    dict(
        n=4, sid="3e9c7846", alterna=("SI VUELVES A GRABAR ESTA COCINA", "Dos clips de 12–15 minutos: uno de preparación y uno de cocción y emplatado. Con el teléfono apoyado y las manos abajo al moverte."), fecha="19 nov", dur="30 min 00 s", modo="captura",
        tarea="Cocina · Cooking",
        motivo="Manos zombi", motivo_lit=True,
        titulo="Los 30 minutos exactos, con «manos zombi» de motivo",
        banda="shot_zombi",
        que_pasa="Este clip no está en la carpeta de la cuenta (pesa 131 MB y no se pudo "
                 "descargar), así que no lo describimos fotograma a fotograma: no sería "
                 "honesto. Lo que sí consta es su ficha técnica y el motivo escrito en la app: "
                 "«Manos zombi — las manos se levantan de forma antinatural al caminar».",
        ficha="«Graba al menos 1 minuto y no más de 30 minutos.» El máximo no es una meta: es "
              "el límite. Un clip que llega justo a 30:00 suele ser un clip que se dejó "
              "grabando hasta el tope.",
        por_que="«Manos zombi» no se refiere a la comida: se refiere a cómo se sostiene el "
                "teléfono. Cuando las manos suben rígidas mientras se camina, el revisor "
                "entiende que se está actuando para la cámara. El clip no se cae por cocinar "
                "mal, se cae por el modo de grabar.",
        correcto=["Cerrar el clip cuando el plato está listo: 15 o 20 minutos bien hechos valen más que 30.",
                  "Al caminar, manos a la cintura o cargando algo (la olla, el plato, el paño).",
                  "Apoyar el teléfono en un estante o trípode antes de moverte.",
                  "Si la cocina dura más, dividir en dos clips con la tarea bien delimitada."],
    ),
    dict(
        n=5, sid="eb0b2243", alterna=("UNA ALTERNATIVA QUE SE APRUEBA", "Saca de la alacena todo lo que necesitas antes de encender el fogón. Con el mesón listo, el clip se queda en la estufa de principio a fin."), fecha="19 nov", dur="9 min 46 s", modo="clip",
        tarea="Cocina · Cooking",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="Cocina, y a mitad de camino el fogón desaparece",
        banda=[("c3_0710", "7:10", "Olla, agua y manos: aquí sí está cocinando."),
               ("c3_0540", "5:40", "Un minuto antes el cuadro era el piso y el pasillo, sin fogón.")],
        que_pasa="Cocina de verdad, y bastante: el fogón con la olla (2:10), la comida "
                 "removiéndose (4:00) y otra vez la olla al final (7:10, 9:35). Pero entre el "
                 "minuto 4:30 y el 6:50 el fogón sale del cuadro: la cámara baja al piso y "
                 "recorre un pasillo oscuro. Y a 8:40, después de cocinar, el clip sigue "
                 "grabando mientras se lava la loza: otra tarea dentro del mismo clip.",
        ficha="«Prepara o cocina comida… en la estufa, el horno o la parrilla.»",
        por_que="El motivo es de contenido, no de forma: durante ese tramo no hay fogón ni "
                "comida en pantalla, y el revisor no puede aprobar un clip que deja de mostrar "
                "su tarea en el medio. Y además, al final, el clip sigue grabando mientras se "
                "lava la loza: otra tarea más dentro del mismo clip.",
        correcto=["Grabar solo el tramo del fogón; los desplazamientos se cortan.",
                  "Si necesitas abrir la alacena, que sea lo que se vea: la mano sacando el ingrediente.",
                  "Un encuadre fijo a la estufa durante toda la cocción."],
    ),
    dict(
        n=6, sid="f54c80a5", alterna=("SI ESTE DÍA TOCABA FREGAR", "Deja los platos ya fregados fuera de cámara y graba los 4 minutos de mesón, estufa y trapeado. Es la misma cocina limpia, pero con la tarea que sí corresponde."), fecha="19 nov", dur="4 min 41 s", modo="clip",
        tarea="Cocina limpia y ordenada · Kitchen Clean & Tidy",
        motivo="No siguiendo la tarea seleccionada", motivo_lit=True,
        titulo="«Cocina limpia» con los 4:41 en la pila",
        banda=[("k_0108", "1:08", "Plato y vaso bajo el chorro: eso es fregar."),
               ("k_0407", "4:07", "Al final del clip sigue igual, con la olla en la pila.")],
        que_pasa="De los 4 minutos y 41 segundos, el clip se queda casi entero en la pila: plato, "
                 "vaso, olla, agua y manos. El único momento distinto es un barrido de mesón de "
                 "unos segundos en el minuto 3:16. No se ve la estufa, ni los gabinetes, ni el "
                 "piso, ni organizar. El fregado ocupa prácticamente todo el clip.",
        ficha="«Limpia u ordena la cocina: limpiar encimeras, armarios, fregadero o "
              "electrodomésticos, dentro del horno, microondas o nevera, trapear y organizar. "
              "NO: más del 25 % fregando platos.»",
        por_que="Es el caso más claro de los catorce: la ficha prohíbe expresamente que más de "
                "una cuarta parte del clip sea fregar platos. Aquí es casi todo. La marca está "
                "bien puesta y ese clip no se puede recuperar: hay que grabarlo de nuevo.",
        correcto=["Para esta tarea: mesón, estufa, gabinetes, fregadero vacío y trapeado.",
                  "Si fregar es inevitable, que ocupe menos de 1 minuto de cada 4.",
                  "Terminar mostrando la cocina despejada y ordenada: esa es la prueba.",
                  "El fregado puro es otra tarea: no lo mezcles con esta."],
    ),
    dict(
        n=7, sid="80b16f2f", alterna=("SI NO HAY CON QUIÉN HABLAR", "Elige una tarea en solitario para ese día: lavandería, jardín, doblar ropa. La conversación se graba cuando haya otra persona, no antes."), fecha="20 nov", dur="1 min 00 s", modo="clip",
        tarea="Habla con alguien (se requieren 2+ personas)",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="Sesenta segundos sentada, sola y mirando el celular",
        banda=[("v1_0006", "0:06", "Una sola persona, sentada en una silla de plástico en el patio."),
               ("v1_0053", "0:53", "Cuarenta y siete segundos después: la misma persona, el celular en la mano.")],
        que_pasa="Duración exacta: 1 minuto y 2 segundos. En el clip hay una sola persona, "
                 "sentada en una silla, en el patio, con el celular en la mano: lo mira, se "
                 "acomoda, se ríe sola. No hay segunda persona en cuadro en ningún momento, y "
                 "la cámara está sentada a su altura, no de pie.",
        ficha="«Acércate y saluda a alguien, luego mantén una conversación natural estando de "
              "frente. Graba con al menos otra persona y mantén el teléfono apuntando a su "
              "cara, no al suelo. No se aprobarán grabaciones con una sola persona, o sin su "
              "rostro a la vista. DEBE: estar de pie y apuntar la cámara a la cara.»",
        por_que="Incumple tres condiciones a la vez: una sola persona, sentada y sin rostro de "
                "interlocutor. Además dura lo mínimo, así que no hay conversación posible: es "
                "una persona esperando.",
        correcto=["Ponerte de pie y tener a la otra persona delante antes de empezar.",
                  "Cámara a la cara de la otra persona, que se le vea hablar.",
                  "Grabar entre 3 y 10 minutos de conversación real."],
    ),
    dict(
        n=8, sid="95cf65a7", alterna=("SI ESTÁS EN EL PATIO, HAY TAREAS", "Ese mismo patio se presta para tareas en solitario: barrer, regar, tender ropa. Diez minutos de cualquiera de ellas sí se aprueban; diez minutos sentada, no."), fecha="20 nov", dur="10 min 00 s", modo="clip",
        tarea="Habla con alguien (se requieren 2+ personas)",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="Diez minutos de reloj sin que aparezca nadie más",
        banda=[("v2_0030", "0:30", "Sentada, sola, en la misma silla del patio."),
               ("v2_0830", "8:30", "Ocho minutos después, exactamente la misma escena.")],
        que_pasa="Diez minutos completos con una sola persona, sentada en la misma silla del "
                 "patio. Se acomoda, se toca el pelo, mira el celular, se ríe. En ningún "
                 "momento del clip hay una segunda persona, ni una cara, ni las dos personas de "
                 "pie que la tarea pediría.",
        ficha="(la misma de la tarea) «No se aprobarán grabaciones con una sola persona, o sin "
              "su rostro a la vista.»",
        por_que="La duración no arregla el contenido: es el clip de conversación más largo de "
                "la cuenta y el más claramente inválido, porque no hay con quién hablar. El "
                "revisor no tiene nada que evaluar como conversación.",
        correcto=["Si no hay otra persona disponible, elegir otra tarea: esta no se puede "
                  "grabar en solitario.",
                  "Con dos personas: de pie, cámara a la cara del otro, 3–5 minutos.",
                  "No dejar el teléfono grabando sentada: eso no es una conversación."],
    ),
    dict(
        n=9, sid="75421644", alterna=("CON UN CAMBIO MÍNIMO SE APRUEBA", "Este clip se salva: empieza a grabar en el minuto 2, cuando el otro hombre ya está delante, y sube el teléfono a la altura de las caras. La conversación que ya tienes es suficiente."), fecha="25 nov", dur="10 min 00 s", modo="clip",
        tarea="Habla con alguien (se requieren 2+ personas)",
        motivo="No siguiendo la tarea seleccionada", motivo_lit=True,
        titulo="Aquí sí hay dos personas, pero la segunda llega tarde",
        banda=[("v3_0320", "3:20", "El segundo hombre llega y conversa: aquí la tarea existe."),
               ("v3_0530", "5:30", "Y sigue: los dos de pie junto a la silla, hablando.")],
        que_pasa="Este clip es el más recuperable de los catorce, porque la conversación existe y "
                 "ocupa la mayor parte: hacia el minuto 2:30 llega un segundo hombre, se acerca "
                 "al que está sentado y habla con él; a 3:20 y a 5:30 se les ve juntos, y la "
                 "charla sigue hasta el final. El problema es el arranque: el primer minuto y "
                 "medio es una sola persona sentada, y la cámara está baja, a la altura de la "
                 "silla, sin acercarse a las caras.",
        ficha="«Mantén el teléfono apuntando a su cara, no al suelo… DEBE: estar de pie y "
              "apuntar la cámara hacia la cara del otro usuario.»",
        por_que="El clip empieza con una persona sola —el mismo patrón de los casos 7 y 8— y la "
                "conversación se filma desde abajo y a distancia, sin que los rostros queden "
                "cerca. Con un minuto y medio de espera al principio y sin caras en cuadro, el "
                "revisor tiene argumentos para marcar la tarea.",
        correcto=["Empezar a grabar cuando la otra persona ya está delante.",
                  "Sostener el teléfono a la altura de tu cara y encuadrar la cara del otro a un metro.",
                  "Ponte de pie: la ficha lo exige expresamente.",
                  "Si el otro llega tarde, ese rato no se graba."],
    ),
    dict(
        n=10, sid="8d49c0d3", guion=[('0:00–0:20', 'Un zapato sucio, apoyado, ocupando el centro del cuadro. Que se vea la tierra.'), ('0:20–2:30', 'Cepillar, aplicar betún y sacar brillo, con las dos manos y el zapato siempre visible.'), ('2:30–3:00', 'El par limpio junto al otro zapato sin limpiar: el antes y el después en el mismo plano.')], guion_total="3 minutos", alterna=("SI VUELVES A GRABAR EL CALZADO", "Un zapato, un trapo y tres minutos: cepillar, betún, brillo, y el par limpio al final. Es la tarea más corta de la lista y la que menos tiempo necesita."), fecha="23 nov", dur="10 min 00 s", modo="sin",
        tarea="Limpieza y cuidado del calzado · Shoe Cleaning & Care",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="Limpieza de calzado: el clip no está en la carpeta",
        banda=None,
        que_pasa="De este clip solo consta la ficha: 10 minutos, tarea de calzado, marcado el "
                 "23 de noviembre. El archivo no está en la carpeta de la cuenta, así que no "
                 "podemos mostrar el fotograma ni afirmar qué se ve. Lo que sí sabemos es el "
                 "patrón: ese mismo día enviaste dos clips de esta misma tarea y los dos se "
                 "cayeron, lo que sugiere el mismo problema en ambos.",
        ficha="«Cepilla la tierra de un par de zapatos, aplica betún y sácalos a brillo.» Son "
              "tres pasos y un resultado visible.",
        por_que="Cuando la tarea es limpiar un objeto, el revisor necesita ver el objeto antes "
                "y después. Si el zapato no ocupa el centro del cuadro durante los tres pasos, "
                "no hay forma de verificar la limpieza y el clip cae como «no siguiendo la "
                "tarea». Es la causa más frecuente en esta tarea.",
        correcto=["Un solo zapato, apoyado y quieto, ocupando el centro del cuadro.",
                  "Que se vean los tres pasos seguidos: cepillar, betún, brillo.",
                  "Terminar enseñando el par limpio, junto al sucio si es posible.",
                  "Con 3 minutos bien hechos basta: no hace falta estirar a 10."],
    ),
    dict(
        n=11, sid="54e52ffd", guion=[('0:00–0:20', 'El zapato sucio en primer plano, quieto y centrado.'), ('0:20–2:30', 'Los tres pasos seguidos, sin cortar: cepillo, betún, paño.'), ('2:30–3:00', 'El zapato limpio enseñado a la cámara, girándolo para que se vea el brillo.')], guion_total="3 minutos", alterna=("ANTES DE REENVIAR", "No reenvíes el mismo enfoque: cambia el encuadre. El zapato tiene que llenar el cuadro desde el primer segundo; si no, el veredicto será el mismo."), fecha="23 nov", dur="7 min 06 s", modo="sin",
        tarea="Limpieza y cuidado del calzado · Shoe Cleaning & Care",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="El segundo clip de calzado, mismo día y mismo resultado",
        banda=None,
        que_pasa="Siete minutos de la misma tarea, marcados el mismo 23 de noviembre. Tampoco "
                 "está el archivo en la carpeta. Al ser dos clips seguidos de lo mismo, lo más "
                 "probable es que el problema no sea un accidente: es cómo se está grabando "
                 "esa tarea en particular.",
        ficha="(la misma) «Cepilla la tierra… aplica betún… sácalos a brillo.»",
        por_que="Repetir el mismo enfoque dos veces el mismo día produce el mismo veredicto. "
                "Antes de grabar de nuevo conviene cambiar el encuadre, no solo el momento.",
        correcto=["Empezar con el zapato sucio a la vista y terminar con el limpio.",
                  "Un zapato por clip, cerca y quieto.",
                  "Si no hay betún, decirlo; no grabar sin el objeto de la tarea."],
    ),
    dict(
        n=12, sid="96a28871", guion=[('0:00–0:30', 'Plano abierto del patio o la acera: se ve el suelo sucio, la reja o la calle.'), ('0:30–8:00', 'El barrido, con el mismo encuadre y el entorno siempre visible.'), ('8:00–8:30', 'El montón de residuos y el piso limpio, desde el mismo punto del inicio.')], guion_total="8–10 minutos", alterna=("SI EL PORCHE NO ESTÁ DISPONIBLE", "Barre la acera o el patio, aunque sea más pequeño. Lo que se evalúa es el exterior, no los metros: 4 minutos de acera con el entorno en cuadro valen más que 18 de piso sin referencia."), fecha="25 nov", dur="18 min 30 s", modo="sin",
        tarea="Barre el porche · Sweep the Porch",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="El barrido de 18 minutos no está en la carpeta",
        banda=None,
        que_pasa="Clip de 18 minutos y medio, marcado el 25 de noviembre. El archivo no está "
                 "disponible, así que no lo describimos. Lo relevante es que ese mismo día "
                 "grabaste otro barrido, de 1:46, que sí pudimos revisar (caso 13) y que se cayó, "
                 "entre otras cosas, por la duración y por no verse el exterior en cuadro.",
        ficha="«Barre la tierra y los residuos de un porche, patio o deck. DEBE: al aire libre.» "
              "La ficha lo subraya: exterior.",
        por_que="Esta tarea tiene un requisito de entorno explícito. Si el barrido se graba "
                "dentro de la casa, el clip no cumple la tarea seleccionada aunque el trabajo "
                "sea impecable: falta el lugar.",
        correcto=["Barrer en el porche, el patio o la terraza, con el exterior visible.",
                  "Encuadrar al empezar el cielo, la reja o la calle, para que no haya duda.",
                  "Si solo hay piso interior, elegir otra tarea de limpieza."],
    ),
    dict(
        n=13, sid="3b6a26a0", guion=[('0:00–0:20', 'Plano abierto del exterior que se va a barrer: cielo, calle, reja.'), ('0:20–3:30', 'Barrido continuo, con el entorno visible y la escoba trabajando.'), ('3:30–4:00', 'El piso limpio y la basura recogida, desde el mismo punto.')], guion_total="4 minutos", alterna=("EL MISMO BARRIDO, AFUERA", "Lleva la escoba al patio o a la acera y repite la toma. Con la calle o el cielo en cuadro y 4 minutos de barrido, este clip se aprueba sin discusión."), fecha="25 nov", dur="1 min 46 s", modo="clip",
        tarea="Barre el porche · Sweep the Porch",
        motivo="No siguiendo la tarea seleccionada", motivo_lit=True,
        titulo="Barre de verdad, pero adentro de la casa",
        banda=[("s_0010", "0:10", "Solo piso y pies: la cámara mira al suelo desde el primer segundo."),
               ("s_0058", "0:58", "La escoba barre de verdad, pero el piso lleno el cuadro y no se ve el entorno.")],
        que_pasa="El barrido es real: hay escoba, residuos y movimiento durante todo el clip. Los "
                 "dos problemas son otros. Primero, el encuadre: la cámara apunta al piso desde "
                 "el primer segundo y en todo el clip no se ve techo, cielo, calle ni patio; es "
                 "imposible saber si es un porche o un cuarto. Segundo, la duración: 1:46 es poco "
                 "para mostrar el antes y el después del barrido.",
        ficha="«Barre la tierra y los residuos de un porche, patio o deck. DEBE: al aire libre.»",
        por_que="La tarea exige aire libre y el clip no lo demuestra: con la cámara al piso y "
                "sin entorno visible, el revisor no puede confirmar el requisito «Must: "
                "Outdoors». No es que barras mal; es que la evidencia del lugar no está.",
        correcto=["Barrer afuera: porche, patio o acera, con el exterior en cuadro.",
                  "Empezar mostrando el área sucia y terminar mostrándola limpia.",
                  "Grabar 4–5 minutos con el mismo encuadre: se ve el progreso.",
                  "Si el espacio exterior no existe, elegir otra tarea."],
    ),
    dict(
        n=14, sid="7e982f9b", guion=[('0:00–0:20', 'La otra persona de frente, de pie, a un metro del teléfono.'), ('0:20–4:00', 'La conversación, con su cara en cuadro y la tuya entrando y saliendo.'), ('4:00–4:30', 'Un cierre natural: despedirse y cortar.')], guion_total="4–5 minutos", alterna=("QUÉ HACER CON ESTA TAREA", "Déjala para cuando haya visita o familia en casa. Mientras tanto, tus tareas en solitario son las que sostienen la cuenta: 154 clips ya lo demuestran."), fecha="25 nov", dur="10 min 00 s", modo="sin",
        tarea="Habla con alguien (se requieren 2+ personas)",
        motivo="No consta en la plataforma", motivo_lit=False,
        titulo="La tercera conversación en solitario de la semana",
        banda=None,
        que_pasa="Diez minutos, tarea de conversación, marcado el 25 de noviembre. El archivo "
                 "tampoco está en la carpeta. Es el cuarto clip marcado de esta tarea, y en los "
                 "tres que sí pudimos revisar (casos 7, 8 y 9) el problema fue el mismo: el clip "
                 "empieza sin la segunda persona delante o sin las caras en cuadro.",
        ficha="«No se aprobarán grabaciones con una sola persona, o sin su rostro a la vista.»",
        por_que="El dato importante no es este clip: es la repetición. Se está eligiendo una "
                "tarea que no se puede cumplir sin otra persona, y el resultado es el mismo "
                "cada vez. Ese es el hábito que hay que cambiar, no el clip.",
        correcto=["Si no hay segunda persona, no elegir tareas «2+»: hay más de 130 tareas que se graban en solitario.",
                  "Con segunda persona: de pie, cámara a la cara, 3–5 minutos.",
                  "Antes de grabar, confirmar que la otra persona quiere y puede aparecer."],
    ),
]


def marcador_motivo(c, k, y):
    c.setFillColor(WHITE); c.roundRect(M, y - 24, CW, 24, 3, stroke=0, fill=1)
    c.setFillColor(AMBER if k["motivo_lit"] else HexColor("#8A847E"))
    c.rect(M, y - 24, 2.4, 24, stroke=0, fill=1)
    c.setFillColor(AMBER if k["motivo_lit"] else HexColor("#8A847E"))
    c.setFont("B600", 6.2)
    c.drawString(M + 12, y - 15, "MOTIVO REGISTRADO:" if k["motivo_lit"] else "MOTIVO NO REGISTRADO:")
    c.setFillColor(INK); c.setFont("B600", 8.2)
    c.drawString(M + 118, y - 15, k["motivo"])
    c.setFillColor(GRAY_L); c.setFont("B400", 6.4)
    c.drawRightString(W - M - 12, y - 15, "%s · %s" % (k["sid"], k["dur"]))
    if not k["motivo_lit"]:
        c.setFillColor(HexColor("#8A847E")); c.setFont("B400", 6.0)
        c.drawString(M + 12, y - 31, "La plataforma no guardó el texto del motivo: lo reconstruimos "
                                     "abriendo el clip y comparándolo con la ficha de la tarea.")
        return y - 40
    return y - 34


def p_caso(c, idx, k):
    page_bg(c)
    kicker(c, "Caso %02d de 14 · %s · %s · %s" % (k["n"], k["fecha"], k["dur"], k["tarea"][:44]), M, H - 56)
    c.setFillColor(INK)
    para(c, k["titulo"], M, H - 82, CW, "D800", 15.0, 18.4, INK, maxlines=2)

    y = H - 132
    y = marcador_motivo(c, k, y)
    y -= 10

    # ---------- banda de evidencia
    if k["modo"] == "clip":
        fw = 196.0
        hh = 0
        for i, (fn, lab, _) in enumerate(k["banda"][:2]):
            h2 = frame(c, fn, M + i * (fw + 10), y, fw, lab)
            hh = max(hh, h2)
        y -= hh + 20
        for i, (fn, lab, cap) in enumerate(k["banda"][:2]):
            para(c, cap, M + i * (fw + 10), y, fw, "B400", 6.7, 8.8, GRAY_L, maxlines=3)
        y -= 32
    elif k["modo"] == "captura":
        cw_, ch_ = capture(c, k["banda"], M, y, 176)
        xr = M + cw_ + 16
        c.setFillColor(AMBER); c.setFont("B600", 6.2)
        c.drawString(xr, y - 12, "CAPTURA DE LA APP")
        c.setFillColor(INK); c.setFont("D700", 10.6)
        c.drawString(xr, y - 28, "Manos zombi")
        para(c, "«Las manos se levantan de forma antinatural al caminar.»",
             xr, y - 42, CW - cw_ - 20, "B400", 8.0, 10.6, GRAY, maxlines=2)
        para(c, "Es el único motivo que la plataforma escribió con todas sus letras en esta "
                "cuenta, y por eso lo usamos como referencia de cómo se ve una marca.",
             xr, y - 70, CW - cw_ - 20, "B400", 7.2, 9.6, GRAY_L, maxlines=4)
        para(c, "Clip no disponible: 131 MB, por encima del límite de descarga de la carpeta.",
             xr, y - 112, CW - cw_ - 20, "B400", 7.2, 9.6, GRAY_L, maxlines=2)
        y -= max(ch_, 120) + 18
    else:
        c.setFillColor(HexColor("#EFEAE3"))
        c.roundRect(M, y - 62, CW, 62, 3, stroke=0, fill=1)
        c.setStrokeColor(HexColor("#C9C1B8")); c.setLineWidth(0.6)
        c.setDash(2, 2); c.roundRect(M, y - 62, CW, 62, 3, stroke=1, fill=0); c.setDash()
        c.setFillColor(GRAY_L); c.setFont("B600", 6.4)
        c.drawString(M + 14, y - 18, "SIN ARCHIVO EN LA CARPETA DE LA CUENTA")
        para(c, "Declaramos este caso con lo que consta en la plataforma (tarea, fecha, "
                "duración y marca) y no inventamos capturas. Lo que sigue es la lectura más "
                "probable del motivo, apoyada en el resto de la cuenta.",
             M + 14, y - 32, CW - 30, "B400", 7.4, 9.8, GRAY_L, maxlines=3)
        y -= 78

    # ---------- qué se ve
    c.setFillColor(INK); c.setFont("B600", 7.8)
    c.drawString(M, y, "Qué se ve en el clip")
    rule(c, M, y - 6, CW, LINE, 0.8)
    y -= 20
    y = para(c, k["que_pasa"], M, y, CW * 0.97, "B400", 9.0, 12.9, GRAY)

    # ---------- ficha
    y -= 12
    fh2 = para_h(k["ficha"], CW - 30, "B400", 7.9, 11.0) + 26
    c.setFillColor(WHITE); c.roundRect(M, y - fh2, CW, fh2, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - fh2, 2.4, fh2, stroke=0, fill=1)
    c.setFillColor(TEAL); c.setFont("B600", 6.3)
    c.drawString(M + 14, y - 14, "LO QUE PIDE LA FICHA OFICIAL DE ESTA TAREA")
    para(c, k["ficha"], M + 14, y - 27, CW - 28, "B400", 7.9, 11.0, HexColor("#2C4A46"))
    y -= fh2 + 18

    # ---------- por qué
    c.setFillColor(INK); c.setFont("B600", 7.8)
    c.drawString(M, y, "Por qué se marcó")
    rule(c, M, y - 6, CW, LINE, 0.8)
    y -= 20
    y = para(c, k["por_que"], M, y, CW * 0.97, "B400", 9.0, 12.9, GRAY)

    # ---------- cierre: qué aprobar en su lugar
    y -= 10
    if k["alterna"]:
        hh3 = para_h(k["alterna"][1], CW - 24, "B400", 8.3, 11.0) + 28
        c.setFillColor(WHITE); c.roundRect(M, y - hh3, CW, hh3, 3, stroke=0, fill=1)
        c.setStrokeColor(HexColor("#DCD4CA")); c.setLineWidth(0.6)
        c.setDash(2, 2); c.roundRect(M, y - hh3, CW, hh3, 3, stroke=1, fill=0); c.setDash()
        c.setFillColor(AMBER); c.setFont("B600", 6.3)
        c.drawString(M + 14, y - 14, k["alterna"][0])
        para(c, k["alterna"][1], M + 16, y - 28, CW - 30, "B400", 8.3, 11.0, GRAY, maxlines=3)
        y -= hh3 + 14

    # ---------- cómo hacerlo bien
    y -= 4
    lines = 0
    for it in k["correcto"]:
        lines += len(wrap(it, "B400", 8.4, CW - 46)) or 1
    boxh = 28 + lines * 11.8 + 10
    ybot = y - boxh
    c.setFillColor(TEAL_L); c.roundRect(M, ybot, CW, boxh, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, ybot, 2.4, boxh, stroke=0, fill=1)
    c.setFillColor(TEAL); c.setFont("B600", 6.5)
    c.drawString(M + 14, y - 15, "CÓMO HACERLO BIEN LA PRÓXIMA VEZ")
    yy = y - 31
    for it in k["correcto"]:
        c.setFillColor(TEAL); c.circle(M + 18, yy + 2.4, 1.7, stroke=0, fill=1)
        nls = len(wrap(it, "B400", 8.4, CW - 46)) or 1
        para(c, it, M + 27, yy, CW - 46, "B400", 8.4, 11.2, HexColor("#1F3B38"))
        yy -= nls * 11.8

    if k.get("guion") and yy - 40 > 110:
        yg = yy - 26
        rule(c, M, yg + 12, CW, LINE, 0.8)
        c.setFillColor(INK); c.setFont("B600", 7.6)
        c.drawString(M, yg - 2, "Guion de tres tomas para esta tarea")
        c.setFillColor(GRAY_L); c.setFont("B400", 6.4)
        c.drawRightString(W - M, yg - 2, "duración total: %s" % k.get("guion_total", "4–5 min"))
        yg -= 22
        for i, (seg, txt) in enumerate(k["guion"]):
            c.setFillColor(AMBER); c.setFont("B600", 6.4)
            c.drawString(M, yg, "TOMA %d" % (i + 1))
            c.setFillColor(INK); c.setFont("B600", 7.6)
            c.drawString(M + 44, yg, seg)
            para(c, txt, M + 118, yg, CW - 128, "B400", 7.6, 10.0, GRAY, maxlines=2)
            yg -= 22

    footer(c, idx)


# ============================================================ 01 · PORTADA
def p01(c):
    page_bg(c, True)
    c.setFillColor(DARK1); c.rect(0, H - 104, W, 104, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(0, H - 104, W, 2.6, stroke=0, fill=1)
    c.setFillColor(HexColor("#B9B1A8")); c.setFont("B600", 6.6)
    c.drawString(M, H - 40, "FEEDBACK DE CALIDAD DE VIDEO · DOCUMENTO PERSONAL")
    c.drawRightString(W - M, H - 40, "27 DE NOVIEMBRE DE 2026")
    c.setFillColor(WHITE); c.setFont("D800", 24)
    c.drawString(M, H - 70, "Tus 14 videos marcados, uno por uno")
    c.setFillColor(HexColor("#B9B1A8")); c.setFont("B400", 8.4)
    c.drawString(M, H - 88, "tamboressoncaribedecagua@gmail.com · 194 videos · 38,1 horas · 23 días de actividad")

    y = H - 148
    c.setFillColor(WHITE); c.setFont("D700", 17)
    for ln in ["Tres de cada cuatro clips que envías",
               "se aprueban a la primera."]:
        c.drawString(M, y, ln); y -= 23
    y -= 10
    para(c, "154 aprobados, 26 pendientes y 14 marcados sobre 194 videos. La tasa de rechazo "
            "es 7,2 %, por debajo de la media de la operación (9,0 %). Este documento no es un "
            "regaño: es la lista de los 14 clips que se cayeron, con el fotograma exacto donde "
            "se cae cada uno y qué hacer distinto la próxima vez.",
         M, y, CW * 0.92, "B400", 9.4, 13.8, CREAM, maxlines=3)

    cy = 500
    rule(c, M, cy + 86, CW, HexColor("#3A3330"), 0.8)
    for i, (big, lab, col) in enumerate([("154", "aprobados", WHITE),
                                        ("14", "marcados (7,2 %)", HexColor("#F0A97C")),
                                        ("38,1 h", "de trabajo entregado", WHITE),
                                        ("23", "días activa", WHITE)]):
        x = M + i * (CW / 4)
        c.setFillColor(col); c.setFont("D800", 19)
        c.drawString(x, cy + 52, big)
        para(c, lab, x, cy + 38, CW / 4 - 8, "B400", 7.0, 9.0, HexColor("#A79F97"), maxlines=2)

    c.setFillColor(DARK2); c.roundRect(M, 296, CW, 174, 4, stroke=0, fill=1)
    c.setFillColor(AMBER_M); c.rect(M, 296, 2.8, 174, stroke=0, fill=1)
    c.setFillColor(HexColor("#F0A97C")); c.setFont("B600", 6.4)
    c.drawString(M + 18, 452, "LO QUE ESTOS 14 CLIPS TIENEN EN COMÚN")
    y2 = 434
    for t in ["Cuatro son tareas que piden dos personas y se grabaron sin nadie delante.",
              "Tres dejan de mostrar la tarea en medio del clip: se camina, se cambia de cuarto.",
              "Dos se grabaron en un sitio que la tarea no admite: un porche, adentro.",
              "Dos son de calzado, la única tarea de la cuenta que se marcó dos veces el mismo día.",
              "Los demás son de forma: manos en alto al caminar, o fregar donde no toca."]:
        para(c, t, M + 30, y2, CW - 60, "B400", 8.4, 11.2, CREAM2, maxlines=1)
        c.setFillColor(AMBER_M); c.circle(M + 20, y2 + 2.6, 1.6, stroke=0, fill=1)
        y2 -= 22

    c.setFillColor(HexColor("#8F877E")); c.setFont("B600", 6.4)
    c.drawString(M, 272, "CONTENIDO")
    rule(c, M, 264, CW, HexColor("#3A3330"), 0.7)
    idx = [("01", "Cómo leer este documento", "02"),
           ("02", "Conversación: casos 7, 8, 9 y 14", "09–11 y 16"),
           ("03", "Cocina: casos 2, 3, 4 y 5", "04–07"),
           ("04", "Cocina limpia y calzado: 6, 10 y 11", "08 y 12–13"),
           ("05", "Enseñar y barrer: casos 1, 12 y 13", "03 y 14–15"),
           ("06", "Plan de la próxima semana", "17")]
    for i, (n_, t, pg) in enumerate(idx):
        col, row = i % 2, i // 2
        x = M + col * (CW / 2 + 6)
        yy = 246 - row * 20
        c.setFillColor(AMBER_M); c.setFont("B600", 6.4)
        c.drawString(x, yy, n_)
        c.setFillColor(CREAM2); c.setFont("B400", 8.0)
        c.drawString(x + 18, yy, t)
        c.setFillColor(HexColor("#7C756E")); c.setFont("B400", 6.6)
        c.drawRightString(x + CW / 2 - 34, yy, "pág. " + pg)

    c.setFillColor(DARK3); c.roundRect(M, 74, CW, 76, 4, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, 74, 2.8, 76, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10.2)
    c.drawString(M + 18, 130, "Lo que ya estás haciendo bien")
    para(c, "Lavandería (29 clips, cero marcas), cambio de sábanas (14, cero), jardín (9, "
            "cero), bebidas (9, cero) y alimentar a las mascotas (7, cero). Sobre 154 "
            "aprobados, el problema no es tu trabajo: son cinco formas concretas de grabar.",
         M + 18, 115, CW - 40, "B400", 8.2, 11.0, CREAM2, maxlines=3)

    c.setFillColor(HexColor("#6E6862")); c.setFont("B400", 6.2)
    c.drawString(M, 56, "Fuente: 194 registros de la plataforma entre el 4 y el 27 de noviembre de 2026 · "
                        "9 de los 14 clips revisados fotograma a fotograma · 5 capturas de la app")
    c.drawString(M, 44, "Las citas de la ficha de cada tarea son textuales, copiadas de la app tal como las ve el revisor.")


# ============================================================ 02 · CÓMO LEER
def p02(c, idx):
    page_bg(c)
    kicker(c, "00 · Cómo leer este documento", M, H - 60)
    c.setFillColor(INK)
    para(c, "Cada caso: qué se ve, qué pide la ficha, qué falló.",
         M, H - 88, CW, "D800", 18.0, 21.0, INK, maxlines=2)
    para(c, "Los 14 clips están agrupados por el tipo de error, no por fecha, para que puedas "
            "corregir el hábito en lugar del clip. Cada caso ocupa una página y sigue el mismo "
            "orden: la captura del momento exacto, la cita textual de la ficha oficial, la "
            "explicación de por qué el revisor marcó y la lista de cómo hacerlo bien.",
         M, H - 112, CW * 0.93, "B400", 9.0, 12.8, GRAY)

    y = H - 162
    c.setFillColor(INK); c.setFont("B600", 8.0)
    c.drawString(M, y, "Los cinco patrones, con su peso")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 26
    patrones = [
        ("Tareas «2+» sin segunda persona en cuadro", "4 clips", "7, 8, 9 y 14",
         "La más frecuente y la más fácil de evitar: sin segunda persona no hay tarea. Hay más "
         "de 130 tareas que se graban en solitario."),
        ("El clip sigue cuando la tarea ya terminó", "3 clips", "2, 3 y 5",
         "Cocinar y luego caminar por la casa, abrir alacenas o llenar la nevera. Un clip = una "
         "tarea, con principio y final."),
        ("El sitio equivocado", "2 clips", "12 y 13",
         "«Barre el porche» exige exterior. Un piso interior no se aprueba aunque el barrido sea "
         "perfecto."),
        ("El objeto fuera de cuadro", "2 clips", "10 y 11",
         "Limpiar zapatos sin que el zapato sea el protagonista. El revisor no puede verificar "
         "lo que no ve."),
        ("La forma: manos en alto, fregar de más", "2 clips", "4 y 6",
         "Manos zombi al caminar y un clip de «cocina limpia» que es 100 % fregar platos."),
    ]
    for t, n_, casos, d in patrones:
        dh = para_h(d, CW - 168, "B400", 7.6, 10.2, maxlines=3)
        hh = max(44, dh + 24)
        c.setFillColor(WHITE); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(AMBER_M); c.rect(M, y - hh, 2.4, hh, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 8.2)
        c.drawString(M + 14, y - 15, t)
        c.setFillColor(AMBER); c.setFont("B600", 6.8)
        c.drawRightString(W - M - 14, y - 15, n_)
        c.setFillColor(GRAY_L); c.setFont("B400", 6.5)
        c.drawString(M + 14, y - 27, "Casos " + casos)
        para(c, d, M + 152, y - 27, CW - 182, "B400", 7.6, 10.2, GRAY, maxlines=3)
        y -= hh + 8

    y -= 4
    c.setFillColor(TEAL_L); c.roundRect(M, y - 96, CW, 96, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 96, 2.4, 96, stroke=0, fill=1)
    c.setFillColor(INK); c.setFont("B600", 7.9)
    c.drawString(M + 14, y - 16, "Cómo está hecha esta revisión (y qué no afirmamos)")
    para(c, "La plataforma no guarda el texto del motivo en todos los casos: solo en 5 de los "
            "14 clips. En esos 5 lo citamos tal cual y lo marcamos como «motivo registrado». "
            "En los otros 8 reconstruimos el motivo abriendo el clip y comparándolo con la "
            "ficha de la tarea; ahí lo decimos expresamente. Y de 4 clips no hay archivo en la "
            "carpeta: esos casos se declaran con lo que consta y no se inventan capturas.",
         M + 14, y - 30, CW - 30, "B400", 7.7, 10.6, HexColor("#2C4A46"), maxlines=5)
    y -= 112

    c.setFillColor(INK); c.setFont("B600", 7.7)
    c.drawString(M, y, "Así se ve una marca en la app")
    rule(c, M, y - 7, CW, LINE, 0.8)
    y -= 14
    cw_, ch_ = capture(c, "shot_zombi", M, y, 118)
    xr = M + cw_ + 18
    c.setFillColor(AMBER); c.setFont("B600", 7.0)
    c.drawString(xr, y - 14, "MARCADO DURANTE LA REVISIÓN")
    c.setFillColor(INK); c.setFont("D700", 12)
    c.drawString(xr, y - 31, "Manos zombi")
    para(c, "«Las manos se levantan de forma antinatural al caminar.»",
         xr, y - 47, CW - cw_ - 22, "B400", 8.4, 11.2, GRAY, maxlines=2)
    para(c, "Esa frase, la que viste en tu app, es la que guía el caso 4 de este documento. "
            "Cuando el motivo no aparece escrito, comparar el clip con la ficha de la tarea "
            "es la única forma honesta de saber qué pasó.",
         xr, y - 74, CW - cw_ - 22, "B400", 7.4, 10.0, GRAY_L, maxlines=4)

    y2 = y - ch_ - 34
    rule(c, M, y2 + 12, CW, LINE, 0.8)
    c.setFillColor(INK); c.setFont("B600", 7.7)
    c.drawString(M, y2 - 2, "Los tres segundos que deciden un clip")
    y2 -= 22
    pares = [("El primer segundo", "que se vea el objeto de la tarea: el zapato, la olla, la cara del otro."),
             ("El minuto del medio", "que no aparezca otra cosa: ni un pasillo, ni una pila de platos, ni una pared."),
             ("El último segundo", "que se vea el resultado: el plato servido, el zapato limpio, el piso barrido.")]
    for a, b in pares:
        c.setFillColor(AMBER_M); c.circle(M + 4, y2 + 2.6, 1.7, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("B600", 7.8)
        c.drawString(M + 14, y2, a)
        para(c, b, M + 108, y2, CW - 118, "B400", 7.8, 10.4, GRAY, maxlines=2)
        y2 -= 20

    footer(c, idx)


# ============================================================ PLAN
def p_plan(c, idx):
    page_bg(c, True)
    c.setFillColor(HexColor("#B9B1A8")); c.setFont("B600", 6.4)
    c.drawString(M, H - 60, "06 · PLAN")
    c.setFillColor(WHITE); c.setFont("D800", 20)
    c.drawString(M, H - 88, "La próxima semana, cinco reglas.")
    para(c, "No hace falta cambiar cómo trabajas: 154 clips ya se aprueban. Solo hay que "
            "cerrar las cinco puertas por donde se caen los otros 14.",
         M, H - 110, CW * 0.86, "B400", 9.0, 12.6, CREAM)

    y = H - 168
    reglas = [
        ("Antes de elegir tarea, mira si dice «2+».",
         "Si no tienes a otra persona delante, elige otra. Es el motivo de 4 de tus 14 marcas."),
        ("Un clip, una tarea, con final.",
         "Corta cuando el plato está servido. Si vas a caminar, a otra habitación o a la "
         "nevera, eso ya no es el clip."),
        ("La tarea tiene un sitio y hay que enseñarlo.",
         "«Barre el porche» es afuera. Si la cámara solo mira al piso, nadie puede saber dónde "
         "estás: abre el plano y muestra el entorno."),
        ("El objeto de la tarea, grande y quieto.",
         "El zapato, la olla, la cara del otro. Si el objeto no se ve, la tarea no se puede "
         "aprobar."),
        ("Manos abajo o con algo en la mano.",
         "Al caminar, manos a la cintura o cargando algo. Nunca en alto y rígidas, y nunca "
         "grabando mientras te mueves."),
    ]
    for i, (t, d) in enumerate(reglas):
        hh = 56
        c.setFillColor(HexColor("#241E1B")); c.roundRect(M, y - hh, CW, hh, 3, stroke=0, fill=1)
        c.setFillColor(AMBER_M if i < 3 else TEAL); c.rect(M, y - hh, 2.6, hh, stroke=0, fill=1)
        c.setFillColor(AMBER_M); c.setFont("B600", 6.2)
        c.drawString(M + 14, y - 15, "REGLA %02d" % (i + 1))
        c.setFillColor(WHITE); c.setFont("B600", 8.8)
        c.drawString(M + 66, y - 15, t)
        para(c, d, M + 66, y - 28, CW - 84, "B400", 7.8, 10.4, HexColor("#B3ABA2"), maxlines=2)
        y -= hh + 8

    y -= 6
    c.setFillColor(DARK3); c.roundRect(M, y - 74, CW, 74, 3, stroke=0, fill=1)
    c.setFillColor(TEAL); c.rect(M, y - 74, 2.6, 74, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("D700", 10.4)
    c.drawString(M + 16, y - 20, "Si un clip sale marcado, no lo repitas igual")
    para(c, "Abre el clip en la app, mira el minuto exacto y compara con la página de este "
            "documento que corresponde a esa tarea. Cambia solo eso. Reenviar el mismo clip "
            "con otro nombre no cambia el veredicto: lo que se revisa es lo que se ve.",
         M + 16, y - 36, CW - 34, "B400", 8.2, 11.4, CREAM2, maxlines=3)

    y -= 92
    c.setFillColor(HexColor("#F0A97C")); c.setFont("B600", 6.4)
    c.drawString(M, y, "Y LO QUE NO HAY QUE CAMBIAR")
    rule(c, M, y - 7, CW, HexColor("#3A3330"), 0.8)
    y -= 20
    para(c, "Tu lavandería (29 clips), el cambio de sábanas (14), el jardín (9), las bebidas "
            "(9) y las mascotas (7) están en cero marcas. Ahí no hay nada que arreglar: es el "
            "mismo esfuerzo que ya funciona. Y de las 194 entregas, 180 no tienen ninguna "
            "marca: el 92,8 % de tu trabajo ya está validado.",
         M, y, CW * 0.9, "B400", 8.4, 11.8, CREAM)

    y -= 92
    rule(c, M, y + 54, CW, HexColor("#3A3330"), 0.8)
    c.setFillColor(HexColor("#F0A97C")); c.setFont("B600", 6.4)
    c.drawString(M, y + 38, "EN UNA FRASE")
    c.setFillColor(WHITE); c.setFont("D800", 20)
    para(c, "Graba como si el revisor tuviera que adivinar lo que haces: si tiene que "
            "adivinarlo, no se aprueba.", M, y + 8, CW * 0.92, "D800", 17.0, 22.0, WHITE, maxlines=2)

    footer(c, idx, dark=True)


def build():
    prep_crops()
    c = canvas.Canvas(OUT, pagesize=A4)
    c.setTitle("Feedback de calidad de video · tamboressoncaribedecagua")
    c.setAuthor("Equipo de Calidad")
    c.setSubject("Análisis de 14 videos marcados, con evidencia, motivo y corrección")

    p01(c); c.showPage()
    p02(c, 2); c.showPage()
    n = 3
    for k in CASOS:
        p_caso(c, n, k); c.showPage(); n += 1
    p_plan(c, n); c.showPage()
    c.save()
    print("ok", OUT)


if __name__ == "__main__":
    build()
