import requests
import json
import csv
import os
from datetime import datetime

SUPABASE_URL = "https://hslkvkczkmewxzipyxdc.supabase.co"
RPC_ENDPOINT = f"{SUPABASE_URL}/rest/v1/rpc/partner_buzones_de_mi_gente"
ANON_KEY = "sb_publishable_fYyYqv0MJuUakZFOxhL6AA_mbg8wU64"


def login(email: str, password: str) -> str:
    resp = requests.post(
        f"{SUPABASE_URL}/auth/v1/token?grant_type=password",
        json={"email": email, "password": password},
        headers={"apikey": ANON_KEY, "Content-Type": "application/json"},
    )
    resp.raise_for_status()
    data = resp.json()
    return data["access_token"]


def fetch_team_buzones(access_token: str) -> list[dict]:
    headers = {
        "Authorization": f"Bearer {access_token}",
        "apikey": ANON_KEY,
        "Content-Type": "application/json",
    }
    resp = requests.post(RPC_ENDPOINT, headers=headers, json={})
    resp.raise_for_status()
    return resp.json()


def save_json(data: list[dict], path: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def save_csv(data: list[dict], path: str) -> None:
    fields = ["nombre", "correo_institucional", "que_falta", "head_mount", "credenciales_enviadas", "participante_id"]
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields, quoting=csv.QUOTE_ALL)
        writer.writeheader()
        for item in data:
            row = {
                "nombre": item.get("nombre", ""),
                "correo_institucional": item.get("correo_institucional", ""),
                "que_falta": item.get("que_falta", ""),
                "head_mount": item.get("head_mount", ""),
                "credenciales_enviadas": item.get("credenciales_enviadas", ""),
                "participante_id": item.get("participante_id", ""),
            }
            writer.writerow(row)


def main():
    email = os.getenv("EMPOWERLINK_EMAIL", "contacto@bypsolutionsbpo.com")
    password = os.getenv("EMPOWERLINK_PASSWORD", "ByP2026$")
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    print(f"Logging in as {email} ...")
    token = login(email, password)
    print("Login OK")

    print("Fetching team mailbox data ...")
    data = fetch_team_buzones(token)
    print(f"Records fetched: {len(data)}")

    json_path = f"team_buzones_{timestamp}.json"
    csv_path = f"team_emails_{timestamp}.csv"
    save_json(data, json_path)
    save_csv(data, csv_path)

    with_email = [r for r in data if r.get("correo_institucional")]
    without_email = [r for r in data if not r.get("correo_institucional")]
    print(f"Saved JSON -> {json_path}")
    print(f"Saved CSV  -> {csv_path}")
    print(f"With email: {len(with_email)} / Without email: {len(without_email)}")


if __name__ == "__main__":
    main()
