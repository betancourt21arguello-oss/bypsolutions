// Utilidad temporal: cuantas oficinas ZOOM hay por estado. Se borra al terminar.
import fs from "node:fs";
import { ZOOM_OFFICES } from "../aitrainer/apply/zoomOffices.ts";

const porEstado = new Map();
for (const o of ZOOM_OFFICES) porEstado.set(o.estado, (porEstado.get(o.estado) || 0) + 1);

console.log("total de oficinas:", ZOOM_OFFICES.length);
console.log("estados con oficinas:");
for (const [estado, n] of porEstado) console.log("  " + estado + ": " + n);
console.log("primera oficina:", JSON.stringify(ZOOM_OFFICES[0], null, 1));
