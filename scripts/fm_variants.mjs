import fs from "node:fs";

const TOKEN = process.env.FM_TOKEN;
const MCP = "https://admin.fieldmotion.ai/mcp";
const VENDOR = "eb10f3d5-0971-4e34-9ef4-76f54547d65b";

async function mcp(id, method, params) {
  const r = await fetch(MCP, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      authorization: "Bearer " + TOKEN,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 500)}`);
  const j = JSON.parse(text);
  if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 800));
  return j.result;
}

const variants = [
  { vendor: VENDOR, period: 30, limit: 1 },
  { vendor: VENDOR, period: "30", limit: 1 },
  { vendor: VENDOR, days: 30, limit: 1 },
  { vendor: VENDOR, day: "2026-12-17", limit: 1 },
  { vendor: VENDOR, from: "2026-12-10", to: "2026-12-17", limit: 1 },
];

for (const [i, query] of variants.entries()) {
  try {
    const res = await mcp(i + 1, "tools/call", {
      name: "read",
      arguments: { path: "/recordings", query },
    });
    const text = res?.content?.[0]?.text;
    console.log("VARIANT", JSON.stringify(query), "OK type=", typeof text, "len=", String(text).length);
    console.log(String(text).slice(0, 800));
    console.log("---");
  } catch (e) {
    console.log("VARIANT", JSON.stringify(query), "ERR", e.message.slice(0, 300));
    console.log("---");
  }
}
