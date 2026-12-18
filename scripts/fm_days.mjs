const CLIENT_ID = "c8253129-b911-40ed-8078-80cab77e14a1";
const REFRESH = "HdPBOzIEitQ_ipx3RAqjKxWR-mRpzzFgne4BZ3iiVFs";

const r = await fetch("https://admin.fieldmotion.ai/mcp/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
  body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: REFRESH, client_id: CLIENT_ID }),
});
const t = await r.json();
if (!t.access_token) {
  console.error("FAILED", r.status, JSON.stringify(t).slice(0, 500));
  process.exit(1);
}
const TOKEN = t.access_token;
const VENDOR = "eb10f3d5-0971-4e34-9ef4-76f54547d65b";

async function read(query) {
  const r = await fetch("https://admin.fieldmotion.ai/mcp", {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      authorization: "Bearer " + TOKEN,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "read", arguments: { path: "/recordings", query } } }),
  });
  const j = await r.json();
  return j.result?.content?.[0]?.text;
}

const queries = [
  { vendor: VENDOR, day: "2026-11-20", limit: 100 },
  { vendor: VENDOR, day: "2026-12-10", limit: 100 },
  { vendor: VENDOR, period: "30", limit: 100 },
  { vendor: VENDOR, period: "7", limit: 100 },
];

for (const q of queries) {
  const txt = await read(q);
  let j;
  try {
    j = JSON.parse(txt);
  } catch {
    console.log("ERR", JSON.stringify(q), String(txt).slice(0, 300));
    continue;
  }
  console.log(JSON.stringify(q), "counts=", JSON.stringify(j.counts), "rows=", j.rows?.length, "hasMore=", j.hasMore);
  console.log("  emails:", [...new Set((j.rows || []).map((r) => r.email))].join(", "));
  console.log("  dates:", [...new Set((j.rows || []).map((r) => String(r.submitted_at).slice(0, 10)))].join(", "));
}
