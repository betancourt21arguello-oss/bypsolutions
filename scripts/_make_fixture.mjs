/**
 * Arma un volcado de prueba con los valores REALES que quelsí豆审證
 * devolvió la RPC para dos personas, para poder ejercitar
 * _backfill_desde_rpc.mjs --simular sin escribir nada.
 *
 * Los números están escritos como [día, producción, aprobada] porque son
 * easier de revisar a ojo que 60 objetos JSON.
 */
import fs from "fs";

const MES = "2026-09";
const ULT = 30;

// [dia, horas, aprobadas]
const WENDY = [
  [1, 1.66, 1.57], [2, 0, 0], [3, 1.19, 1], [4, 0, 0], [5, 0.17, 0],
  [6, 0, 0.16], [7, 0, 0], [8, 0.74, 0.82], [9, 0, 0], [10, 0, 0],
  [11, 0.26, 0.24], [12, 1.39, 1.31], [13, 1.26, 1.19], [14, 2.35, 2.22],
  [15, 2.52, 2.38], [16, 2.23, 2.11], [17, 2, 1.89], [18, 2.34, 2.04],
  [19, 0, 0], [20, 3.93, 3.71], [21, 0.8, 0.76], [22, 0.83, 0.79],
  [23, 2.69, 2.53], [24, 0, 0], [25, 4.2, 0], [26, 2.99, 3.96],
  [27, 0, 0], [28, 0, 0], [29, 0, 0], [30, 0, 0],
];

const JONATHAN = [
  [1, 1.19, 1.19], [2, 0.87, 0], [3, 0.61, 1.48], [4, 0.62, 0.62],
  [5, 0.23, 0.23], [6, 0, 0], [7, 0, 0], [8, 0.44, 0.44], [9, 0.98, 0.98],
  [10, 1.17, 1.17], [11, 0.22, 0.22], [12, 1.24, 1.24], [13, 2, 2],
  [14, 0.72, 0.72], [15, 0.52, 0.46], [16, 0.97, 1.02], [17, 1.35, 1.35],
  [18, 1.22, 1.22], [19, 0, 0], [20, 3.24, 3.23], [21, 1.18, 1.18],
  [22, 0.3, 0.3], [23, 0.8, 0.79], [24, 0, 0], [25, 1.96, 0],
  [26, 0.38, 1.96], [27, 0, 0], [28, 0, 0], [29, 0, 0], [30, 0, 0],
];

const add2 = (n) => String(n).padStart(2, "0");
const filas = [];
for (const [nombre, datos] of [
  ["Wendy Samantha Lovera Hernandez", WENDY],
  ["Jonathan Jose Ruiz Perez", JONATHAN],
]) {
  const porDia = new Map(datos.map(([d, h, a]) => [d, { h, a }]));
  for (let d = 1; d <= ULT; d++) {
    const v = porDia.get(d) || { h: 0, a: 0 };
    filas.push({
      fecha: `${MES}-${add2(d)}`,
      nombre,
      horas: v.h,
      aprobadas: v.a,
    });
  }
}

fs.writeFileSync(
  "scripts/_fixture_dump.json",
  JSON.stringify(
    { mes: MES, _fixture: "SOLO PRUEBA: 2 de 142 personas. No usar para escribir.", filas },
    null,
    1
  )
);
console.log(`scripts/_fixture_dump.json: ${filas.length} filas`);
