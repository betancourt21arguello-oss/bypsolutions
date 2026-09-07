import json, re, os, time
from mitmproxy import http

LOG = r"d:\crm byp solutions\mitm_traffic.log"
INTERESTING = re.compile(r"firestore|firebase|minute|googleapis|task|duration|minute", re.I)

def response(flow: http.HTTPFlow):
    try:
        url = flow.request.pretty_url
        if not INTERESTING.search(url):
            return
        entry = {
            "ts": time.strftime("%H:%M:%S"),
            "url": url,
            "status": flow.response.status_code,
            "req_len": len(flow.response.content or b""),
        }
        body = flow.response.get_text(strict=False) or ""
        # Keep only responses that look like JSON/proto containing task-ish keys
        keys_hint = re.findall(r"(duration|minutes|seconds|estimated|target|max_?[A-Za-z]*|min_?[A-Za-z]*|limit)", body[:200000], re.I)
        entry["matched_keys"] = sorted(set(keys_hint))[:30]
        if flow.response.headers.get("content-type", "").startswith(("application/json", "text/plain", "application/grpc")):
            entry["body_head"] = body[:4000]
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n\n")
    except Exception as e:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(f"[error] {e}\n")