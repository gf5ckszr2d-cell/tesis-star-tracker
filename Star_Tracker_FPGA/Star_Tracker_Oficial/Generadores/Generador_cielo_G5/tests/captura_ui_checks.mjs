import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const html = await readFile(new URL("../patron_sintetico.html", import.meta.url), "utf8");
const script = await readFile(new URL("../capturas_guardadas_ui.js", import.meta.url), "utf8");
const timers = [];
const nodos = new Map();
class Nodo {
  dataset = {};
  listeners = {};
  addEventListener(evento, listener) { this.listeners[evento] = listener; }
  querySelectorAll() { return Array.from({length: 4}, () => new Nodo()); }
  replaceChildren() {}
  insertRow() { return {insertCell: () => new Nodo()}; }
}
function elemento(id) {
  assert.ok(html.includes(`id="${id}"`), id);
  if (!nodos.has(id)) nodos.set(id, new Nodo());
  return nodos.get(id);
}
for (const id of ["lab-port", "lab-connection", "lab-manual", "lab-estimate", "misma-pose", "lab-centroides", "lab-archivos"]) {
  assert.ok(!html.includes(`id="${id}"`), id);
}
const base = {
  id: "foto18", foto: 18, imagen: "AA==", fecha: "2026-11-26T03:26:22",
  ruta_foto: "foto.png", ruta_resultado: "resultado.json", centroides: 7, coincidencias: 6,
  actitud: {x: -4.84, y: 0, z: 0, cuaternion: [1,0,0,0]},
  encuadre: {centrado: true, x: -0.3, y: -0.6, escala_pct: -0.9, inclinacion_grados: 0.95, bordes_completos: true},
};
let resultado = { captura: base, referencia: {id: "pose1", pose: {yaw: 0, pitch: -4.89, roll: 0}} };
runInNewContext(script, {
  document: { getElementById: elemento, querySelectorAll: () => [] },
  location: { protocol: "http:", hostname: "127.0.0.1" },
  setTimeout: callback => timers.push(callback),
  Image: class { async decode() {} },
  fetch: async ruta => {
    assert.equal(ruta, "/api/capturas-guardadas");
    return { ok: true, json: async () => resultado };
  }
});
await new Promise(resolve => setImmediate(resolve));
assert.match(elemento("lab-photo-note").textContent, /Foto 18/);
assert.equal(elemento("lab-image").src, "data:image/png;base64,AA==");
assert.equal(elemento("lab-result-message").textContent, "Actitud válida");
assert.equal(elemento("calibracion-estado").textContent, "✓ Calibrado");
resultado = {...resultado, captura: {...base, id: "foto19", foto: 19, actitud: null, imagen: "AQ==",
  encuadre: {...base.encuadre, centrado: false, x: -5, correccion_grados: {x: -0.52, y: 0}}}};
await timers.shift()();
assert.match(elemento("lab-photo-note").textContent, /Foto 19/);
assert.equal(elemento("lab-image").src, "data:image/png;base64,AQ==");
assert.equal(elemento("lab-result-message").textContent, "Actitud inválida");
assert.match(elemento("calibracion-estado").textContent, /5 px a la izquierda.*0\.52°/);
resultado = {...resultado, referencia: null, captura: {...base, encuadre: {motivo: "Toma una foto con el patrón actual."}}};
await timers.shift()();
assert.equal(elemento("calibracion-estado").textContent, "Toma una foto con el patrón actual.");
console.log("PASS capturas guardadas, calibración automática y recomendación de movimiento");
