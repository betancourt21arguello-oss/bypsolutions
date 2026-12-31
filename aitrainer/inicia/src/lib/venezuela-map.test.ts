import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { CIUDADES_VENEZUELA } from "./survey-questions.ts";
import {
  CIUDADES_LON_LAT,
  coordenadasCiudad3D,
  coordenadasCiudadSvg,
  ESEQUIBO_3D_ANILLO,
  ESEQUIBO_3D_HATCH,
  ESEQUIBO_ETIQUETA_POS,
  ESEQUIBO_EXTERIOR_SVG_PATH,
  ESEQUIBO_SVG_PATH,
  FRONTERA_RECLAMACION_3D,
  FRONTERA_RECLAMACION_SVG_PATH,
  MAPA_VIEWBOX,
  proyectarVenezuela,
  VENEZUELA_3D_ANILLOS,
  VENEZUELA_EXTERIOR_SVG_PATH,
  VENEZUELA_SVG_PATH,
} from "./venezuela-map.ts";

describe("Mapa real de Venezuela + Guayana Esequiba (GeoJSON + Mercator)", () => {
  test("todas las ciudades del flujo tienen coordenadas reales y caen dentro del SVG", () => {
    for (const ciudad of CIUDADES_VENEZUELA) {
      const lonLat = CIUDADES_LON_LAT[ciudad];
      assert.ok(lonLat, `falta coordenada para ${ciudad}`);
      const [lon, lat] = lonLat;
      assert.ok(lon >= -73.5 && lon <= -59.5, `longitud fuera de rango: ${ciudad}`);
      assert.ok(lat >= 0.6 && lat <= 12.3, `latitud fuera de rango: ${ciudad}`);

      const svg = coordenadasCiudadSvg(ciudad);
      assert.equal(svg.conocida, true);
      assert.ok(svg.x > 20 && svg.x < MAPA_VIEWBOX.width - 80);
      assert.ok(svg.y > 15 && svg.y < MAPA_VIEWBOX.height - 25);

      const p3d = coordenadasCiudad3D(ciudad);
      assert.equal(p3d.conocida, true);
      assert.ok(Math.abs(p3d.x) < 2 && Math.abs(p3d.y) < 2);
    }
  });

  test("las posiciones relativas entre ciudades coinciden con la geografía real", () => {
    const puntoFijo = proyectarVenezuela(CIUDADES_LON_LAT["Punto Fijo"]);
    const maracaibo = proyectarVenezuela(CIUDADES_LON_LAT.Maracaibo);
    const barquisimeto = proyectarVenezuela(CIUDADES_LON_LAT.Barquisimeto);
    const caracas = proyectarVenezuela(CIUDADES_LON_LAT.Caracas);
    const puertoLaCruz = proyectarVenezuela(CIUDADES_LON_LAT["Puerto La Cruz"]);
    const merida = proyectarVenezuela(CIUDADES_LON_LAT["Mérida"]);
    const sanCristobal = proyectarVenezuela(CIUDADES_LON_LAT["San Cristóbal"]);

    assert.ok(puntoFijo.y < caracas.y && puntoFijo.x < caracas.x);
    assert.ok(maracaibo.x < barquisimeto.x);
    assert.ok(sanCristobal.x < merida.x && sanCristobal.y > merida.y);
    assert.ok(puertoLaCruz.x > caracas.x);
  });

  test("incluye la Guayana Esequiba al este de Venezuela y el rayado 3D sin cortar el marco", () => {
    assert.ok(VENEZUELA_SVG_PATH.length > 2000 && VENEZUELA_SVG_PATH.includes("Q"));
    assert.ok(VENEZUELA_EXTERIOR_SVG_PATH.length > 1500);
    assert.ok(ESEQUIBO_SVG_PATH.length > 500 && ESEQUIBO_SVG_PATH.includes("Q"));
    assert.ok(ESEQUIBO_EXTERIOR_SVG_PATH.length > 400);
    assert.ok(FRONTERA_RECLAMACION_SVG_PATH.length > 100);
    assert.ok(VENEZUELA_3D_ANILLOS.length >= 2);
    assert.ok(ESEQUIBO_3D_ANILLO.length > 100);
    assert.ok(FRONTERA_RECLAMACION_3D.length > 15);
    assert.ok(ESEQUIBO_3D_HATCH.length >= 15);

    // Guayana Esequiba queda al este del centro de Venezuela y dentro del viewBox con aire para la etiqueta
    const maxXEsq = Math.max(...ESEQUIBO_3D_ANILLO.map((p) => p[0]));
    const maxXVe = Math.max(...VENEZUELA_3D_ANILLOS.flat().map((p) => p[0]));
    assert.ok(maxXEsq > maxXVe, "Guayana Esequiba debe extenderse al este de Venezuela");
    assert.ok(ESEQUIBO_ETIQUETA_POS.x > ESEQUIBO_ETIQUETA_POS.anclaX);
    assert.ok(ESEQUIBO_ETIQUETA_POS.x + 80 <= MAPA_VIEWBOX.width);
  });
});
