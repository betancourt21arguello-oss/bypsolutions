const fs = require('fs');
const path = 'D:/sincronizador/dedupe.js';
let c = fs.readFileSync(path, 'utf8');
const fn = `

function calcularAusentesProtegidos(existentesDB, actuales, opciones) {
  if (!existentesDB) existentesDB = [];
  if (!actuales) actuales = [];
  if (!opciones) opciones = {};
  const minimo = opciones.minimo !== undefined ? opciones.minimo : MIN_FILAS_PARA_PURGAR;
  const ratio = opciones.ratio !== undefined ? opciones.ratio : RATIO_MINIMO_PURGA;
  const presentes = new Set((actuales || []).map(function(n) { return limpiar(n).toLocaleLowerCase(); }));
  const protegidos = new Set(existentesDB.filter(function(r) { return r.origen === 'apply' || r.payment_token; }).map(function(r) { return limpiar(r.nombre).toLocaleLowerCase(); }));
  const ausentes = existentesDB.filter(function(r) { return !presentes.has(limpiar(r.nombre).toLocaleLowerCase()); })
    .filter(function(r) { return !protegidos.has(limpiar(r.nombre).toLocaleLowerCase()); })
    .map(function(r) { return r.nombre; });
  if (ausentes.length === 0) return { ausentes: [], bloqueado: false, motivo: '' };
  const existentesCount = existentesDB.length;
  if (presentes.size < minimo) return { ausentes: [], bloqueado: true, motivo: 'la corrida trajo ' + presentes.size + ' nombre(s) (minimo ' + minimo + ')' };
  if (presentes.size < existentesCount * ratio) return { ausentes: [], bloqueado: true, motivo: 'la corrida trajo ' + presentes.size + ' de ' + existentesCount + ' nombre(s) (menos del ' + Math.round(ratio * 100) + '%)' };
  return { ausentes: [], bloqueado: false, motivo: '' };
}
`;
c = c.replace('module.exports = {', fn + '\n\nmodule.exports = {');
c = c.replace('"calcularAusentes",', '"calcularAusentes",\n  "calcularAusentesProtegidos",');
fs.writeFileSync(path, c);
console.log('done');
