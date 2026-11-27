import fs from "fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8").replace(/^\uFEFF/, "");
const readEnv = (key) =>
  envRaw
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${key}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const TOKEN = readEnv("SUPABASE_ACCESS_TOKEN");
const URL_ = readEnv("VITE_SUPABASE_URL");
const ref = (URL_.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];

const query = `
  select minute_email, podio_agent, telefono, supervisor_nombre
  from public.get_empresas_eod(current_date - 2, current_date)
  where telefono is not null
  order by telefono, minute_email;
`;

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query }),
});
console.log("HTTP", res.status);
console.log(await res.text());