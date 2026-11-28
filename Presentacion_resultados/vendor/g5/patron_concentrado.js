(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const G = node ? require("./central_pattern.js") : root.CentralPattern;
  const anterior = node ? require("./patron_rotacion.js") : root.G5PatternRotation;
  const optics = Object.freeze({ distanceMm: 190, focalX: 548.4, focalY: 555.5 });
  const shiftMm = Object.freeze({ x: -6.6, y: 8.5 });
  const rad = Math.PI / 180;
  const criteria = Object.freeze({ marginPx: 10, minVisible: 6, maxVisible: 10, minSeparationPx: 22 });
  const layout = Object.freeze({
    count: 48, horizontal: 39, vertical: 26, seed: 530,
    candidates: 18,
  });
  const limits = Object.freeze({ yaw: 24, pitch: 15, roll: 360 });

  function panelAtAngles(yaw, pitch) {
    const a = yaw * rad, b = pitch * rad;
    return G.toPanel(G.cx + optics.focalX * Math.tan(a),
      G.cy + optics.focalY * Math.tan(b) / Math.cos(a), optics);
  }

  function layoutStars({ count, horizontal, vertical, seed, candidates }) {
    let state = seed >>> 0;
    const sample = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const angles = [];
    while (angles.length < count) {
      let best, clearance = -1;
      for (let j = 0; j < candidates; j++) {
        const yaw = (2 * sample() - 1) * horizontal;
        const pitch = (2 * sample() - 1) * vertical;
        const nearest = Math.min(...angles.map(p => Math.hypot(yaw - p.yaw, pitch - p.pitch)));
        if (nearest > clearance) {
          best = { yaw, pitch };
          clearance = nearest;
        }
      }
      angles.push(best);
    }
    return angles.map(({ yaw, pitch }, i) => ({
      id: "C" + String(i + 1).padStart(2, "0"), ...panelAtAngles(yaw, pitch),
    }));
  }

  function raysFor(stars) {
    return stars.map(star => {
      const point = G.project(star, optics);
      return { id: star.id, ray: [point.XcameraMm, point.YcameraMm, point.ZcameraMm] };
    });
  }

  function cameraPoints(rays, pose) {
    const rotate = anterior.rotation(pose);
    const projected = [];
    for (const { id, ray } of rays) {
      const [x, y, z] = rotate(ray);
      if (z > 0) projected.push({ id, x: G.cx + optics.focalX * x / z, y: G.cy + optics.focalY * y / z });
    }
    return projected;
  }

  function inside({ x, y }, margin = 0) {
    return x >= margin - 0.5 && x < G.configuration.imageWidth - 0.5 - margin &&
           y >= margin - 0.5 && y < G.configuration.imageHeight - 0.5 - margin;
  }

  const stars = layoutStars(layout);
  const reference = {
    ...anterior.reference, format: "PATRON_ESTELAR_CONCENTRADO_V1",
    patternId: `g5-concentrado-${stars.length}-s${layout.seed}-d24-v4`,
    layout, optics, limits, criteria, stars,
  };
  const rays = raysFor(stars);

  const travelBounds = Object.freeze({
    yaw: Object.freeze({ min: -24, max: 24 }),
    pitch: Object.freeze({ min: -17.69, max: 17.38 }),
  });
  const dx = shiftMm.x * reference.width / G.configuration.widthMm;
  const dy = shiftMm.y * reference.height / G.configuration.heightMm;
  const footprint = G.boundary((u, v) => G.toPanel(u, v, optics));
  const fov = {
    left: Math.min(...footprint.map(p => p.x)) + dx,
    right: Math.max(...footprint.map(p => p.x)) + dx,
    top: Math.min(...footprint.map(p => p.y)) + dy,
    bottom: Math.max(...footprint.map(p => p.y)) + dy,
  };
  const padding = reference.settings.diameter / 2 + 4;
  const halfYaw = Math.atan(G.configuration.imageWidth / (2 * optics.focalX)) / rad;
  const halfPitch = Math.atan(G.configuration.imageHeight / (2 * optics.focalY)) / rad;
  const region = {
    left: dx + Math.min(panelAtAngles(-halfYaw - limits.yaw, 0).x, ...stars.map(p => p.x - padding)),
    right: dx + Math.max(panelAtAngles(halfYaw + limits.yaw, 0).x, ...stars.map(p => p.x + padding)),
    top: dy + Math.min(panelAtAngles(0, -halfPitch - limits.pitch).y, ...stars.map(p => p.y - padding)),
    bottom: dy + Math.max(panelAtAngles(0, halfPitch + limits.pitch).y, ...stars.map(p => p.y + padding)),
  };

  function outline({ yaw = 0, pitch = 0 }) {
    const x = yaw < 0 ? yaw / travelBounds.yaw.min * (fov.left - region.left)
      : yaw / travelBounds.yaw.max * (fov.right - region.right);
    const y = pitch < 0 ? pitch / travelBounds.pitch.min * (fov.top - region.top)
      : pitch / travelBounds.pitch.max * (fov.bottom - region.bottom);
    return { left: region.left + x, right: region.right + x, top: region.top + y, bottom: region.bottom + y };
  }

  function frame(pose) {
    const points = cameraPoints(rays, pose);
    return {
      stars: points.map(({ id, x, y }) => ({ id, ...G.toPanel(x, y, optics) })),
      visible: points.filter(point => inside(point)).map(point => point.id),
    };
  }

  function manifest() {
    return { ...reference, travelBounds, coordinateSystem: "Píxeles del monitor, origen superior izquierdo. Aplicar el desplazamiento de presentación al dibujar.",
      reference: stars.map(star => G.project(star, optics)) };
  }

  const api = { optics, shiftMm, limits, criteria, layoutStars, raysFor, cameraPoints, inside,
    reference, frame, outline, travelBounds, manifest, guides: anterior.guides };
  if (node) module.exports = api;
  root.G5ConcentratedPattern = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
