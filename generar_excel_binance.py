# -*- coding: utf-8 -*-
import re, json, urllib.request, urllib.parse, math
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

ENV_PATH = r"D:\crm byp solutions\.env"
with open(ENV_PATH, "r", encoding="utf-8") as f:
    env_text = f.read()

def get_env(name):
    m = re.search(r"^%s=(.*)$" % name, env_text, re.MULTILINE)
    return m.group(1).strip().strip('"') if m else None

SUPABASE_URL = get_env("VITE_SUPABASE_URL")
SERVICE_KEY  = get_env("SUPABASE_SERVICE_ROLE_KEY")

def supabase_request(path):
    url = SUPABASE_URL + "/rest/v1/" + path.lstrip("/")
    req = urllib.request.Request(url, headers={
        "apikey": SERVICE_KEY,
        "Authorization": "Bearer " + SERVICE_KEY,
        "Accept": "application/json",
    })
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))

# Traer equipo_empowerlink (nombre, binance_id) paginado
all_rows = []
offset = 0
limit = 1000
while True:
    params = urllib.parse.urlencode({
        "select": "nombre,binance_id",
        "order": "nombre.asc",
        "limit": str(limit),
        "offset": str(offset),
    })
    rows = supabase_request("/equipo_empowerlink?" + params)
    if not rows:
        break
    all_rows.extend(rows)
    if len(rows) < limit:
        break
    offset += limit
print("Filas equipo_empowerlink:", len(all_rows))

def norm(s):
    if not s:
        return ""
    s = s.lower()
    repl = {
        'á':'a','à':'a','ä':'a','â':'a','ã':'a','ā':'a',
        'é':'e','è':'e','ë':'e','ê':'e','ē':'e',
        'í':'i','ì':'i','ï':'i','î':'i','ī':'i',
        'ó':'o','ò':'o','ö':'o','ô':'o','õ':'o','ō':'o',
        'ú':'u','ù':'u','ü':'u','û':'u','ū':'u',
        'ñ':'n','ç':'c',
    }
    s = "".join(repl.get(ch, ch) for ch in s)
    s = re.sub(r"[^a-z0-9]", "", s)
    return s

# Lookup: exacto y por nombre normalizado
lookup_exact = {}
lookup_norm = {}
for r in all_rows:
    nombre = r.get("nombre")
    bin_id = r.get("binance_id")
    if nombre:
        lookup_exact[nombre] = bin_id
        lookup_norm[norm(nombre)] = bin_id

data = [
    ("Florimelda Sánchez Sanchez",118.0), ("Jossue Gregoua Molina Contreras",13.4), ("Brandy Yuleixy Cudris Álvarez",99.7),
    ("Richard Rafael Andrade Pinto",81.2), ("Liliana Vanessa Castro Pereira",87.8), ("Fihama Dailys Villarroel Marin",80.2),
    ("Carlene Miclos",51.7), ("Luis Diaz",72.6), ("Francis Esther Leo Rodríguez",19.6), ("María Susana Oropeza Tovar",14.9),
    ("Anastasia De La Rosa",57.7), ("Nicole Rodríguez",29.7), ("Maria Del Valle Villegas De Torin",52.4),
    ("Grace Karen Millan Hernandez",32.0), ("Wendy Samantha Lovera Hernandez",46.0), ("Yannelys Yamali Montilla",45.4),
    ("Tayron Gabriel Alvarez Mata",41.0), ("Oliver Javier Rojas Pérez",39.0), ("Ysabella Ysaura Montero Acevedo",25.2),
    ("Lina Cabral",33.8), ("Jonathan Jose Ruiz Perez",33.8), ("Venecia Natali Reyes Reyes",15.3),
    ("Maite Lorena Chacon Macias",31.6), ("Lonthemary Valentina Plaza Pierluissi",22.4), ("Cinthya Gianyna Medina Velez",5.4),
    ("Elio Ira Del Carmen Juárez Leon",26.7), ("Anifre Andelis Camacho Camacho",27.1), ("Claret Dubraska Lima Velasquez",8.7),
    ("Dayerling Nazareth Morales Núñez",26.0), ("Manuel Hernandez Martinez",23.2), ("Yamel Desiree Rovaina Blanco",22.9),
    ("Dennych Jose Pino Griman",22.8), ("Maria Paulina Porras Rios",20.6), ("Daniella Guadalupe Moure Pirronello",11.5),
    ("José Daniel Méndez Vivas",16.2), ("Oscar David Flores Henriquez",17.1), ("Andres Eduardo Hutchings Hernandez",1.2),
    ("Yivis Rodríguez",3.4), ("Valeria Nathaly Muñoz Requena",17.6), ("Dugleny Valentina Verenzuela Navas",16.9),
    ("Omahylerson Andres Urbina Maestre",9.2), ("María Guadalupe Ledezma Rodríguez",12.7), ("Kristal Zuyuet Mock Dirinot",3.9),
    ("Carly Planchez",8.1), ("Maylex Albani Gil Marchene",11.6), ("William Gregory Toro Meza",12.8),
    ("Mariela Jose Patiño Ugas",12.2), ("Marianny Gabriela Bejarano Moreno",11.3), ("Luis Escobar",10.9),
    ("José Gamez Gamez",10.4), ("Yalimar Hernandez",9.5), ("Maria Davila",8.1), ("Daymir Gabriela Rojas Ceballos",6.2),
    ("Katheryn Sabrina Linares Camargo",4.2), ("Leorianny Colina Morales",5.2), ("Michelle Carolina Hurtado Flores",5.2),
    ("Maria Alejandra Ramirez Marquez",4.8), ("Ronny Jose Bravo Ramos",3.4), ("Diosmary Leorianny Saraiva Torres",4.2),
    ("Mariangel Urbaes",1.1), ("Jackeline Elizabeth Segovia Pico",3.9), ("Alejandra Valentina Rojas Cumana",3.6),
    ("Antonio Manuel Rojas",3.5), ("Moira Nazari Realza Pinto",3.4), ("Asesor Comercial 12",2.6),
    ("Arianna Jose Suarez Silva",2.5), ("Maria Victoria Chirinos Rivas",1.7), ("Emilia Ramona Rodríguez Robles",1.9),
    ("Serverlyn Herrera Reveron",1.8), ("Yadilmar Peñaloza Moncada",1.6), ("Mariangela Navarro Pecorelli",1.0),
    ("Ruben Enrique Molina Lanz",1.1), ("Estefania De Angelica Henriquez Hernandez",0.7), ("Jesús Guillen",0.7),
    ("Danielly Sarai Torrealba González",0.7), ("David Alejandro Flores Córdoba",0.6), ("Willian Daniel Bejarano Linarez",0.3),
    ("Marianny Goyo",0.5), ("Odalys Victoria Nava Reverol",0.4), ("José Alcalá",0.3), ("Wilter Jose Martinez Manaure",0.3),
    ("Siulangel D'alto",0.3), ("Claudia Martí Bouteau",0.2), ("Luisana Gabriela Delgado Perez",0.2), ("Francisco Campos",0.1),
    ("Rosmary Ramírez",0.1), ("Diliangel Andrea Sivira Vendola",0.0), ("Albany Acosta",0.0), ("Ana Izquierdo",0.0),
    ("Angelys Noemi Prieto Cegarra",0.0), ("Carla Borges",0.0), ("Claro Enrique Melendez Garcia",0.0),
    ("Cristian Amador Carpio Torrealba",0.0), ("Eduvigis Isabel Guareguan Decena",0.0), ("Eliana Moreno",0.0),
    ("Emily Herrera Mejias",0.0), ("Fidelizze Yanara Del Valle Gutierrez Escalona",0.0), ("Giovana Nazareth Machado Franco",0.0),
    ("Iliannys Álvarez",0.0), ("Jackelin Elizabeth Jerez Chacon",0.0), ("Jorge Luis Nuñez Padrón",0.0),
    ("José Alejandro Romero Da Silva",0.0), ("Juan Manuel Perez Marcano",0.0), ("Juan Pablo Martínez Depablos",0.0),
    ("Karisma Andreina Mijares Graterol",0.0), ("Keila Del Valle Montilla Chacon",0.0), ("Laura Virginia Melendez Castillo",0.0),
    ("Lermit Useche Chacon",0.0), ("Luis Adrián Barboza Gaviria",0.0), ("María Eloísa Medina Hernández",0.0),
    ("Maria Fernanda Ramirez",0.0), ("María José Márquez Rea",0.0), ("Marianny Nayielin Bolivar Prieto",0.0),
    ("Mariely Romero Romero",0.0), ("Miguel Angel Correa Rebolledo",0.0), ("Richard Ali Araque Martinez",0.0),
    ("Richard Moises Gonzalez Lobaton",0.0), ("Roger Mendez",0.0), ("Roxi Yuneidy Salas De Aranguren",0.0),
    ("Sara Rebeca Peña Gonzalez",0.0), ("Stephanie Felix",0.0), ("Thomas Emilio Parra Bejas",0.0),
    ("Valeria Carolina López Barcelo",0.0), ("Veronica Alexandra Gomez Flores",0.0), ("Waleska Carolina Arguelles Cárdenas",0.0),
    ("Yonaiker Antonio Acuña Gimenez",0.0),
]

def calc(hours):
    if hours > 100:
        pay = round(100 * 2.5 + (hours - 100) * 3.33, 2)
        rate = "$2.50 (1-100h) / $3.33 (>100h)"
    elif hours >= 1:
        pay = round(hours * 2.0, 2)
        rate = "$2.00/hr"
    else:
        pay = 0.0
        rate = "$2.00/hr"
    return rate, pay

matched_bin = 0
matched_no_bin = 0
not_found = []
out_rows = []
for name, hours in data:
    bin_id = lookup_exact.get(name)
    if bin_id is None:
        bin_id = lookup_norm.get(norm(name))
    if bin_id:
        matched_bin += 1
        bin_display = bin_id
    else:
        # nombre existe pero sin binance, o no existe
        if name in lookup_exact or norm(name) in lookup_norm:
            matched_no_bin += 1
            bin_display = "Sin binance ID"
        else:
            not_found.append(name)
            bin_display = "No disponible"
    rate, pay = calc(hours)
    out_rows.append((name, bin_display, hours, rate, pay))

print("Con binance ID:", matched_bin)
print("Nombre existe pero sin binance ID:", matched_no_bin)
print("No encontrado en equipo_empowerlink:", len(not_found))
for nf in not_found:
    print("  NO ENCONTRADO:", nf)

# Generar Excel
wb = Workbook()
ws = wb.active
ws.title = "Pago Binance"
headers = ["nombre de la persona", "binance ID", "cantidad de horas", "rate", "monto a pagar en $"]
ws.append(headers)

header_fill = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
header_font = Font(bold=True, color="FFFFFF", size=11)
thin = Side(style="thin", color="B0B0B0")
border = Border(left=thin, right=thin, top=thin, bottom=thin)

for c in range(1, len(headers) + 1):
    cell = ws.cell(row=1, column=c)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border = border

for i, (name, bin_id, hours, rate, pay) in enumerate(out_rows, start=2):
    ws.append([name, bin_id, hours, rate, pay])
    for c in range(1, len(headers) + 1):
        cell = ws.cell(row=i, column=c)
        cell.border = border
        if c == 3:
            cell.number_format = '#,##0.0'
            cell.alignment = Alignment(horizontal="center")
        elif c == 5:
            cell.number_format = '"$"#,##0.00'
            cell.alignment = Alignment(horizontal="right")
        elif c == 4:
            cell.alignment = Alignment(horizontal="center")
        else:
            cell.alignment = Alignment(horizontal="left", vertical="center")

widths = [46, 24, 20, 32, 24]
for c, w in enumerate(widths, start=1):
    ws.column_dimensions[get_column_letter(c)].width = w
ws.freeze_panes = "A2"

out_path = r"D:\crm byp solutions\Pago_Binance_Ranking_Octubre.xlsx"
wb.save(out_path)
print("Guardado:", out_path)
print("Filas:", len(out_rows))
print("Total a pagar: $", round(sum(r[4] for r in out_rows), 2))
