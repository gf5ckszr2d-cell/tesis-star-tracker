const assert = require("node:assert/strict");
const fs = require("node:fs");
const patron = require("./patron_concentrado.js");
const G = require("./central_pattern.js");
const rays = patron.raysFor(patron.reference.stars);
const histogram = {}, xyHistogram = {};
let samples = 0, safeMinimum = Infinity, separation = Infinity;
const { yaw, pitch } = patron.limits;
for (let y = -yaw; y <= yaw; y += 0.5) {
  for (let x = -pitch; x <= pitch; x += 0.5) {
    for (let roll = 0; roll < 360; roll += 5) {
      const points = patron.cameraPoints(rays, { yaw: y, pitch: x, roll }).filter(p => patron.inside(p));
      const n = points.length;
      if (roll === 0) {

        xyHistogram[n] = (xyHistogram[n] || 0) + 1;
      }
      histogram[n] = (histogram[n] || 0) + 1;
      safeMinimum = Math.min(safeMinimum, points.filter(p => patron.inside(p, patron.criteria.marginPx)).length);
      for (let i = 1; i < n; i++) {
        for (let j = 0; j < i; j++) {
          separation = Math.min(separation, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y));
        }
      }
      samples++;
    }
  }
}
const footprint = G.boundary((u, v) => G.toPanel(u, v, patron.optics));
for (const [axis, limit, side, coordinate, extreme] of [
  ["yaw", yaw, "right", "x", Math.max], ["yaw", -yaw, "left", "x", Math.min],
  ["pitch", pitch, "bottom", "y", Math.max], ["pitch", -pitch, "top", "y", Math.min],
]) {
  const dx = patron.shiftMm.x * patron.reference.width / G.configuration.widthMm;
  const dy = patron.shiftMm.y * patron.reference.height / G.configuration.heightMm;
  const edge = extreme(...footprint.map(p => p[coordinate])) + (coordinate === "x" ? dx : dy);
  assert.ok(Math.abs(edge - patron.outline({ [axis]: patron.travelBounds[axis][limit > 0 ? "max" : "min"] })[side]) < 0.01);
}
assert.ok(Math.min(...Object.keys(histogram).map(Number)) >= 5);
assert.equal(rays.length, 48);
assert.equal(patron.frame({}).visible.length, 8);
assert.ok(separation >= patron.criteria.minSeparationPx);
const report = { patron: patron.reference.patternId, limites: patron.limits, pasosGrados: { x: 0.5, y: 0.5, z: 5 },
  muestras: samples, enCentroTotal: 8, distribucionXY: xyHistogram, distribucion: histogram, minimoConMargen10Px: safeMinimum,
  separacionMinimaPx: separation };
const text = JSON.stringify(report, null, 2) + "\n";
if (process.argv[2]) fs.writeFileSync(process.argv[2], text);
process.stdout.write(text);
