#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Envia las disputas del formulario "Project Pretzel: Recording Review Request"
(una por grabacion) leyendo disputas_oscarfloreshenriquez_2026-12-28.csv.

Pensado para ejecutarse en el PC del usuario (Windows/Linux con internet),
donde docs.google.com SI es alcanzable. Desde el sandbox de Arena la salida
a Google esta bloqueada por TLS (reset), por eso las disputas quedaron
preparadas y este script hace el envio en un solo paso.

Uso:
  python enviar_disputas.py --dry-run      # solo muestra entry ids y 1 ejemplo
  python enviar_disputas.py --uno          # envia SOLO la primera disputa y verifica
  python enviar_disputas.py                # envia todas las PREPARADA_* y registra log

Seguridad:
- Por defecto NO envia nada sin --uno o sin confirmacion explicita del lote.
- Se detiene si la primera respuesta no contiene el texto de confirmacion
  de Google ("Your response has been recorded" / version en espanol).
- Escribe registro_envios.csv con estado por fila.
- Pausa configurable entre envios (--pausa 4 por defecto, segundos).
"""
import argparse, csv, re, sys, time, urllib.parse, urllib.request, os

FORM_ID = "1FAIpQLSf2MA0fDm-ujov8gmMJhDyt4QaYgwfWrYwJ7w50B2mmYgtE-w"
VIEW_URL = f"https://docs.google.com/forms/d/e/{FORM_ID}/viewform"
POST_URL = f"https://docs.google.com/forms/d/e/{FORM_ID}/formResponse"
CONFIRM_MARK = "I confirm this recording is my own real work and I have read the guidelines"
# Orden de preguntas segun la pagina publica del formulario:
# 1 Email | 2 Residential/Commercial | 3 Full name | 4 Email en la app Minute
# 5 Region | 6 Task name | 7 Date | 8 Length | 9 Why | 10 Confirmation
N_QUESTIONS = 10

def http_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "ignore")

def http_post(url, data):
    body = urllib.parse.urlencode(data, doseq=True).encode()
    req = urllib.request.Request(url, data=body, headers={
        "User-Agent": "Mozilla/5.0",
        "Content-Type": "application/x-www-form-urlencoded",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")

def entry_ids(html):
    ids = []
    for m in re.finditer(r"entry\.(\d+)", html):
        if m.group(1) not in ids:
            ids.append(m.group(1))
    return ids

def fbzx_token(html):
    m = re.search(r'"fbzx"\s*:\s*"(\d+)"', html) or re.search(r'fbzx=(\d+)', html)
    return m.group(1) if m else None

def build_payload(eids, fbzx, row):
    # eids: lista ordenada de entry ids (sin prefijo), len >= 10
    e = [f"entry.{x}" for x in eids[:N_QUESTIONS]]
    y, mo, d = row["fecha_iso_local"].split("-")
    payload = [
        (e[0], row["email_app_minute"]),          # 1 Email
        (e[1], row["tipo"]),                       # 2 Residential
        (e[2], row["full_name"]),                  # 3 Full name
        (e[3], row["email_app_minute"]),           # 4 Email en Minute
        (e[4], row["region"]),                     # 5 LATAM
        (e[5], row["task_name"]),                  # 6 Task
        (e[6] + "_year", y),                       # 7 Date (Google usa triple)
        (e[6] + "_month", str(int(mo))),
        (e[6] + "_day", str(int(d))),
        (e[7], row["duracion_app"]),               # 8 Length
        (e[8], row["why_text"]),                   # 9 Why
        (e[9], CONFIRM_MARK),                      # 10 Confirmation (checkbox)
    ]
    if fbzx:
        payload.append(("fbzx", fbzx))
    return payload

def confirmed(html):
    t = html.lower()
    return ("your response has been recorded" in t
            or "tu respuesta ha sido registrada" in t
            or "response has been recorded" in t)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                    "disputas_oscarfloreshenriquez_2026-12-28.csv"))
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--uno", action="store_true", help="envia solo la primera disputa")
    ap.add_argument("--pausa", type=float, default=4.0)
    ap.add_argument("--si", action="store_true", help="confirmar envio del lote completo")
    args = ap.parse_args()

    rows = [r for r in csv.DictReader(open(args.csv, encoding="utf-8"))
            if r["estado"].startswith("PREPARADA")]
    print(f"Disputas preparadas en CSV: {len(rows)}")
    html = http_get(VIEW_URL)
    eids = entry_ids(html)
    fbzx = fbzx_token(html)
    print(f"entry ids detectados ({len(eids)}): {eids}")
    print(f"fbzx: {fbzx}")
    if len(eids) < N_QUESTIONS:
        print("ERROR: no se detectaron los 10 campos. Revisa el HTML guardado.")
        open("form_debug.html", "w", encoding="utf-8").write(html)
        sys.exit(2)
    if args.dry_run:
        print("\nEjemplo payload (primera fila):")
        for k, v in build_payload(eids, fbzx, rows[0]):
            print(f"  {k} = {v[:90]}")
        print("\nDry-run OK. Verifica que el orden de entry ids corresponde al orden")
        print("de preguntas del formulario antes de enviar (ver PDF, paso 2).")
        return

    targets = rows[:1] if args.uno else rows
    if not args.uno and not args.si:
        print("Sin --si no se envia el lote. Usa --uno primero, revisa la confirmacion")
        print("en tu correo/formulario y luego:  python enviar_disputas.py --si")
        sys.exit(3)

    log_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "registro_envios.csv")
    new = not os.path.exists(log_path)
    logf = open(log_path, "a", newline="", encoding="utf-8")
    logw = csv.writer(logf)
    if new:
        logw.writerow(["upload_id_corto", "fecha", "task", "http_status", "confirmado", "nota"])
    for i, row in enumerate(targets, 1):
        payload = build_payload(eids, fbzx, row)
        status, resp = http_post(POST_URL, payload)
        ok = confirmed(resp)
        nota = "" if ok else resp[:200].replace("\n", " ")
        print(f"[{i}/{len(targets)}] {row['upload_id_corto']} {row['task_name']} "
              f"{row['fecha_formulario']} -> HTTP {status} confirmado={ok}")
        logw.writerow([row["upload_id_corto"], row["fecha_formulario"], row["task_name"], status, ok, nota])
        logf.flush()
        if not ok:
            open("respuesta_error.html", "w", encoding="utf-8").write(resp)
            print("La respuesta NO confirma el registro. Detenido. Revisa respuesta_error.html")
            print("y verifica en el navegador una submission manual antes de reintentar.")
            break
        if i < len(targets):
            time.sleep(args.pausa)
    logf.close()

if __name__ == "__main__":
    main()
