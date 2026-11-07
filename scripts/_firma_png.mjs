/**
 * Genera un PNG con una firma "dibujada", sin depender de nada.
 *
 * Por que a mano en vez de traer una libreria de imagen: lo unico que hace
 * falta es un PNG valido que `pdf-lib` acepte en `embedPng`, y asi el script de
 * verificacion no depende de nada que no este ya en el repo.
 *
 * `deflateSync` viene de `node:zlib` (nativo) y el CRC-32 se implementa en las
 * 8 lineas de abajo, asi que el archivo completo son ~60 lineas y cero
 * dependencias.
 */
import { deflateSync } from "node:zlib";

export async function construirFirmaPng() {
  const W = 240;
  const H = 80;

  // Fondo blanco y una "firma" en negro: un trazo en diagonal y una curva.
  const px = Buffer.alloc(W * H * 3, 0xff);
  const punto = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    px[i] = 0x17;
    px[i + 1] = 0x20;
    px[i + 2] = 0x33;
  };
  for (let t = 0; t < W - 10; t += 1) punto(10 + t, 60 - Math.round(Math.sin(t / 12) * 18));
  for (let t = 0; t < 90; t += 1) {
    const a = (t / 90) * Math.PI * 2;
    punto(Math.round(180 + Math.cos(a) * 16), Math.round(42 + Math.sin(a) * 14));
  }

  const crcTabla = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })();
  const crc32 = (buf) => {
    let c = -1;
    for (const b of buf) c = crcTabla[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (tipo, datos) => {
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const cuerpo = Buffer.concat([Buffer.from(tipo, "latin1"), datos]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(cuerpo));
    return Buffer.concat([largo, cuerpo, crc]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Cada fila lleva delante su byte de filtro (0 = none).
  const raw = Buffer.alloc(H * (W * 3 + 1));
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
