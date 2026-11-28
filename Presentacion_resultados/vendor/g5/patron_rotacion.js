(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const G = node ? require("./central_pattern.js") : root.CentralPattern;
  const { widthMm, heightMm, radiusMm, distanceMm, imageWidth, imageHeight } = G.configuration;
  const radians = Math.PI / 180;
  const halfArc = widthMm / (2 * radiusMm);
  const edgeDepth = distanceMm - radiusMm * (1 - Math.cos(halfArc));
  const monitorYaw = Math.atan2(radiusMm * Math.sin(halfArc), edgeDepth) / radians;
  const monitorPitch = Math.atan2(heightMm / 2, distanceMm) / radians;
  const halfFovYaw = G.configuration.horizontalFovDeg / 2, halfFovPitch = G.verticalFovDeg / 2;
  const inwardCentidegree = angle => Math.floor(angle * 100) / 100;
  const limits = Object.freeze({ yaw: inwardCentidegree(monitorYaw - halfFovYaw),
    pitch: inwardCentidegree(monitorPitch - halfFovPitch), roll: 360 });

  const reference = G.build();
  const projections = reference.stars.map(G.project);
  const rays = projections.map(({ id, XcameraMm, YcameraMm, ZcameraMm }) => ({ id, ray: [XcameraMm, YcameraMm, ZcameraMm] }));
  const nominalFrame = { stars: reference.stars, visible: projections.filter(point => point.inside).map(point => point.id) };

  function rotation({ yaw = 0, pitch = 0, roll = 0 }) {
    // Same active rotations and order as the G5 integration scenes: yaw, pitch, roll.
    const a = yaw * radians, b = pitch * radians, c = (roll % 360) * radians;
    const sinA = Math.sin(a), sinB = Math.sin(b), sinC = Math.sin(c);
    const cosA = Math.cos(a), cosB = Math.cos(b), cosC = Math.cos(c);
    return ([x, y, z]) => {
      const rotatedX = cosA * x - sinA * z, depth = sinA * x + cosA * z;
      const rotatedY = cosB * y - sinB * depth;
      return [cosC * rotatedX + sinC * rotatedY, -sinC * rotatedX + cosC * rotatedY, sinB * y + cosB * depth];
    };
  }

  function cameraPoint([x, y, z]) {
    return { x: G.cx + G.fx * x / z, y: G.cy + G.fx * y / z };
  }

  function frame({ yaw = 0, pitch = 0, roll = 0 } = {}) {
    if (yaw === 0 && pitch === 0 && roll % 360 === 0) return nominalFrame;
    const rotate = rotation({ yaw, pitch, roll }), points = [], visible = [];
    for (const { id, ray } of rays) {
      const rotated = rotate(ray);
      if (rotated[2] <= 0) continue;
      const camera = cameraPoint(rotated), panel = G.toPanel(camera.x, camera.y);
      if (panel.x < -0.5 || panel.x >= reference.width - 0.5 || panel.y < -0.5 || panel.y >= reference.height - 0.5) continue;
      points.push({ id, ...panel });
      if (camera.x >= -0.5 && camera.x < imageWidth - 0.5 && camera.y >= -0.5 && camera.y < imageHeight - 0.5) {
        visible.push(id);
      }
    }
    return { stars: points, visible };
  }

  function guides({ yaw = 0, pitch = 0, roll = 0 } = {}) {
    const clamp = (angle, max) => Math.max(-max, Math.min(max, angle));
    const imageOffset = angle => G.fx * Math.tan(angle * radians);
    const panelX = angle => G.toPanel(G.cx + imageOffset(clamp(angle, monitorYaw)), G.cy).x;
    const panelY = angle => G.toPanel(G.cx, G.cy + imageOffset(clamp(angle, monitorPitch))).y;
    // The rectangular margin is read against the FOV along the two principal meridians.
    const margin = { left: panelX(-monitorYaw - yaw), right: panelX(monitorYaw - yaw),
      top: panelY(-monitorPitch - pitch), bottom: panelY(monitorPitch - pitch) };

    // Indicate the travel along each axis within the FOV, in camera pixel coordinates.
    const x = G.cx + imageWidth / 2 * clamp(yaw / limits.yaw, 1);
    const y = G.cy + imageHeight / 2 * clamp(pitch / limits.pitch, 1);
    const angle = roll % 360 * radians, cosine = Math.cos(angle), sine = Math.sin(angle);
    const line = (dx, dy) => Array.from({ length: 65 }, (_, index) => {
      const offset = imageWidth * (index / 32 - 1);
      return G.toPanel(x + offset * dx, y + offset * dy);
    });
    return { margin, lines: [line(cosine, -sine), line(sine, cosine)] };
  }

  const api = { limits, frame, guides, reference, rotation };
  if (node) module.exports = api;
  root.G5PatternRotation = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
