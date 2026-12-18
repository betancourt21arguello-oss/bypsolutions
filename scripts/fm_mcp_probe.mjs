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

const mode = process.argv[2];

if (mode === "recordings") {
  const period = process.argv[3] || "2";
  const res = await mcp(1, "tools/call", {
    name: "read",
    arguments: { path: "/recordings", query: { vendor: VENDOR, period, limit: 2 } },
  });
  const text = res?.content?.[0]?.text;
  console.log("RAW TYPE:", typeof text);
  console.log(String(text).slice(0, 6000));
} else if (mode === "day") {
  const day = process.argv[3];
  const res = await mcp(1, "tools/call", {
    name: "read",
    arguments: { path: "/recordings", query: { vendor: VENDOR, day, limit: 2 } },
  });
  console.log("DAY", day, "RAW TYPE:", typeof res?.content?.[0]?.text);
  console.log(String(res?.content?.[0]?.text).slice(0, 6000));
}
