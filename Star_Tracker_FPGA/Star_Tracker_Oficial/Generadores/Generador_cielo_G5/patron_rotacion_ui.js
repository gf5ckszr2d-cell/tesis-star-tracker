(function () {
  "use strict";
  const S = window.SyntheticPattern, G = window.CentralPattern;
  const hash = window.location?.hash;
  const concentrated = hash !== "#patron-rom" && hash !== "#sin-calibracion";
  const model = concentrated ? window.G5ConcentratedPattern : window.G5PatternRotation;
  const byId = id => document.getElementById(id);
  const generator = byId("generator"), canvas = byId("pattern"), preview = byId("preview");
  const monitorContext = canvas.getContext("2d"), guideContext = byId("guides").getContext("2d");
  const previewContext = preview.getContext("2d"), image = previewContext.createImageData(preview.width, preview.height);
  const monitorImage = monitorContext.createImageData(S.WIDTH, S.HEIGHT);
  const controls = ["yaw", "pitch", "roll"].map(byId);
  const version = 22;
  const centerCalibration = hash !== "#sin-calibracion";
  byId("generator-version").textContent = `Versión ${version} · ${concentrated ? "Patrón concentrado" : "Patrón del ROM actual"}`;
  byId("pattern-mode").textContent = concentrated
    ? `Recorrido hasta el borde del patrón` : "";
  byId("pattern-switch").textContent = concentrated ? "Usar patrón del ROM actual" : "Usar patrón concentrado";
  byId("pattern-switch").href = concentrated ? "patron_sintetico.html#patron-rom" : "patron_sintetico.html#concentrado";
  window.addEventListener("hashchange", () => window.location.reload());
  const calibrated = window.G5ConcentratedPattern;
  const shiftX = centerCalibration ? calibrated.shiftMm.x * S.WIDTH / G.configuration.widthMm : 0;
  const shiftY = centerCalibration ? calibrated.shiftMm.y * S.HEIGHT / G.configuration.heightMm : 0;
  const optics = centerCalibration ? calibrated.optics : undefined;
  byId("pattern-distance").textContent = `${optics?.distanceMm ?? G.configuration.distanceMm} mm`;
  const toCameraPanel = (u, v) => {
    const { x, y } = G.toPanel(u, v, optics);
    return { x: x + shiftX, y: y + shiftY };
  };
  const cameraBoundary = G.boundary(toCameraPanel);
  const formatter = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2, useGrouping: false });
  const degrees = angle => formatter.format(Number(angle)) + "°";
  const manualOffset = { x: 0, y: 0 };
  const translationStepMm = 0.25, translationLimitMm = 10;
  const directions = { up: ["y", -1], down: ["y", 1], left: ["x", -1], right: ["x", 1] };
  const translationButtons = [...document.querySelectorAll("[data-move]")];
  const translationReset = byId("translation-reset");
  byId("pattern-translation").hidden = !centerCalibration;

  function updateTranslation() {
    byId("translation-offset").textContent =
      `X ${formatter.format(manualOffset.x)} mm · Y ${formatter.format(manualOffset.y)} mm`;
    translationReset.disabled = manualOffset.x === 0 && manualOffset.y === 0;
    for (const button of translationButtons) {
      const [axis, direction] = directions[button.dataset.move];
      button.disabled = manualOffset[axis] * direction >= translationLimitMm;
    }
    scheduleRender();
  }

  for (const button of translationButtons) {
    button.addEventListener("click", () => {
      const [axis, direction] = directions[button.dataset.move];
      manualOffset[axis] += direction * translationStepMm;
      updateTranslation();
    });
  }
  translationReset.addEventListener("click", () => {
    Object.assign(manualOffset, { x: 0, y: 0 });
    updateTranslation();
  });
  byId("patternId").textContent = model.reference.patternId;

  for (const id of ["yaw", "pitch"]) {
    byId(id).min = concentrated ? model.travelBounds[id].min : -model.limits[id];
    byId(id).max = concentrated ? model.travelBounds[id].max : model.limits[id];
  }

  // The camera and its optical footprint stay fixed while the stars move.
  const cameraSamples = Array.from({ length: preview.width * preview.height }, (_, index) => {
    const { x, y } = toCameraPanel(index % preview.width, Math.floor(index / preview.width));
    const column = Math.floor(x), row = Math.floor(y);
    return { index: row * S.WIDTH + column, dx: x - column, dy: y - row };
  });
  for (let i = 3; i < monitorImage.data.length; i += 4) monitorImage.data[i] = 255;
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;

  function drawStars(scene, pose, presenting) {
    const settings = model.reference.settings;
    const pixels = S.raster({ ...scene, settings });
    const composition = presenting ? pixels : S.raster({ ...scene, settings: { ...settings, diameter: settings.diameter * 2 / 3 } });
    const rgba = monitorImage.data;
    for (let i = 0; i < composition.length; i++) {
      const j = i * 4;
      rgba[j] = rgba[j + 1] = rgba[j + 2] = composition[i];
    }
    monitorContext.putImageData(monitorImage, 0, 0);
    for (let i = 0; i < cameraSamples.length; i++) {
      const { index, dx, dy } = cameraSamples[i];
      const top = pixels[index] * (1 - dx) + pixels[index + 1] * dx;
      const bottom = pixels[index + S.WIDTH] * (1 - dx) + pixels[index + S.WIDTH + 1] * dx;
      const level = Math.round(top * (1 - dy) + bottom * dy);
      image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = level;
    }
    previewContext.putImageData(image, 0, 0);
    Object.assign(preview.dataset, pose);
  }

  function trace(points, closed = false) {
    if (!points.length) return;
    guideContext.moveTo(points[0].x, points[0].y);
    for (const { x, y } of points.slice(1)) guideContext.lineTo(x, y);
    if (closed) guideContext.closePath();
  }

  const crossButton = byId("rotation-cross");
  const crossSizeMm = 62.5, crossBackgroundMm = 92, crossMarginMm = 15;
  const startCrossRoll = byId("start-cross-roll");
  const crossRollStep = 30, crossRollSpeed = 60, crossRollPauseMs = 2000;
  let crossRoll;

  function stopCrossDemo() {
    crossRoll = undefined;
    startCrossRoll.disabled = false;
  }

  function drawRotationCross(pose) {
    const g = guideContext;
    const sx = S.WIDTH / G.configuration.widthMm, sy = S.HEIGHT / G.configuration.heightMm;
    const half = crossSizeMm / 2;
    const backgroundHalf = crossBackgroundMm / 2;
    const center = { x: S.WIDTH - (backgroundHalf + crossMarginMm) * sx,
      y: S.HEIGHT - (backgroundHalf + crossMarginMm) * sy };
    const depth = optics?.distanceMm ?? G.configuration.distanceMm;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / S.WIDTH, rect.height / S.HEIGHT);
    startCrossRoll.style.left = rect.left + (rect.width - S.WIDTH * scale) / 2 + center.x * scale + "px";
    startCrossRoll.style.top = rect.top + (rect.height - S.HEIGHT * scale) / 2 +
      (center.y - backgroundHalf * sy) * scale - 6 + "px";
    const rotate = window.G5PatternRotation.rotation(pose);
    const project = (x, y) => {
      const [rx, ry, rz] = rotate([x, -y, depth]);
      return { x: depth * rx / rz, y: -depth * ry / rz };
    };
    const origin = project(0, 0);
    const point = ([x, y]) => {
      const p = project(x, y);
      return { x: center.x + (p.x - origin.x) * sx, y: center.y + (p.y - origin.y) * sy };
    };
    g.save();
    g.fillStyle = "#fff";
    g.fillRect(center.x - backgroundHalf * sx, center.y - backgroundHalf * sy,
      crossBackgroundMm * sx, crossBackgroundMm * sy);
    g.lineWidth = 5;
    g.lineCap = "round";
    g.strokeStyle = "#bf1622";
    g.beginPath();
    trace([[-half, 0], [half, 0]].map(point));
    trace([[0, -half], [0, half]].map(point));
    g.stroke();
    const tip = point([half, 0]);
    g.fillStyle = "#bf1622";
    g.beginPath();
    g.arc(tip.x, tip.y, 7, 0, 2 * Math.PI);
    g.fill();
    g.restore();
  }

  function drawGuides(scene, pose, offsetX, offsetY) {
    const g = guideContext, { margin, lines } = model.guides(pose);
    const presenting = document.body.classList.contains("presenting"), axes = byId("axis-guides").checked;
    g.clearRect(0, 0, S.WIDTH, S.HEIGHT);
    if (presenting && crossButton.getAttribute("aria-pressed") === "true") drawRotationCross(pose);
    g.save();
    g.translate(offsetX, offsetY);
    g.lineWidth = 4;
    if (!presenting || axes) {
      g.beginPath();
      trace(cameraBoundary, true);
      g.strokeStyle = "#82c7b7";
      g.stroke();
      if (!centerCalibration) {
        g.strokeStyle = "#ff727c";
        g.strokeRect(margin.left, margin.top, margin.right - margin.left, margin.bottom - margin.top);
      }
    }
    if (axes) {
      if (concentrated && scene.stars.length) {
        const { left, top, right, bottom } = model.outline(pose);
        g.strokeStyle = "#ff727c";
        g.strokeRect(left, top, right - left, bottom - top);
      }
      g.save();
      g.beginPath();
      trace(cameraBoundary, true);
      g.clip();
      g.beginPath();
      for (const line of lines) trace(line.map(({ x, y }) => ({ x: x + shiftX, y: y + shiftY })));
      g.strokeStyle = "#e7c987";
      g.lineWidth = 5;
      g.setLineDash([18, 12]);
      g.stroke();
      g.restore();
    }
    g.restore();
    if (!presenting && byId("star-labels").checked) {
      g.font = "30px monospace";
      g.fillStyle = "#d6e4ef";
      g.strokeStyle = "#101317";
      g.lineWidth = 5;
      for (const { id, x, y } of scene.stars) {
        g.strokeText(id, x + 19, y - 14);
        g.fillText(id, x + 19, y - 14);
      }
    }
  }

  const roll = byId("roll"), quarterTurnMs = 900;
  let animation = 0, current, rollMotion, pendingQuarterTurns = 0;

  function stopRoll() {
    stopCrossDemo();
    pendingQuarterTurns = 0;
    rollMotion = undefined;
  }

  function advanceRoll(timestamp) {
    if (crossRoll) {
      crossRoll.start ??= timestamp;
      const travelMs = 1000 * crossRollStep / crossRollSpeed;
      const segmentMs = travelMs + crossRollPauseMs;
      const elapsed = timestamp - crossRoll.start;
      const segment = Math.floor(elapsed / segmentMs);
      const fraction = Math.min((elapsed % segmentMs) / travelMs, 1);
      const angle = Math.min(180, crossRollStep * (segment + fraction));
      roll.value = angle;
      if (angle === 180) stopCrossDemo();
      else scheduleRender();
      return;
    }
    if (!rollMotion && pendingQuarterTurns) {
      pendingQuarterTurns--;
      rollMotion = { start: timestamp, from: Number(roll.value) };
    }
    if (!rollMotion) return;
    const progress = Math.min((timestamp - rollMotion.start) / quarterTurnMs, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const angle = rollMotion.from + eased * 90, wrapped = angle % model.limits.roll;
    roll.value = wrapped === 0 && angle > 0 ? model.limits.roll : wrapped;
    if (progress === 1) rollMotion = undefined;
    if (rollMotion || pendingQuarterTurns) scheduleRender();
  }

  function render(timestamp) {
    animation = 0;
    advanceRoll(timestamp);
    const pose = Object.fromEntries(controls.map(input => [input.id, Number(Number(input.value).toFixed(2))]));
    for (const input of controls) {
      byId(input.id + "-value").textContent = degrees(input.value);
      input.setAttribute("aria-valuetext", degrees(input.value));
    }
    let scene = model.frame(pose);
    const offsetX = manualOffset.x * S.WIDTH / G.configuration.widthMm;
    const offsetY = manualOffset.y * S.HEIGHT / G.configuration.heightMm;
    if (centerCalibration) {
      const stars = scene.stars.map(star => ({ ...star, x: star.x + shiftX + offsetX, y: star.y + shiftY + offsetY }))
        .filter(({ x, y }) => x >= 0 && x < S.WIDTH && y >= 0 && y < S.HEIGHT);
      const visible = stars.filter(star => G.project(
        { ...star, x: star.x - shiftX, y: star.y - shiftY }, optics
      ).inside).map(star => star.id);
      const desplazamiento_mm = {
        x: Number((calibrated.shiftMm.x + manualOffset.x).toFixed(2)),
        y: Number((calibrated.shiftMm.y + manualOffset.y).toFixed(2)),
      };
      scene = { ...scene, stars, visible, optics, desplazamiento_mm };
    }
    const limitedAxes = [["yaw", "Y"], ["pitch", "X"]].filter(([id]) => pose[id] <= Number(byId(id).min) || pose[id] >= Number(byId(id).max));
    const presenting = document.body.classList.contains("presenting");
    const redraw = !current || presenting !== current.presenting || offsetX !== current.offsetX ||
      offsetY !== current.offsetY || controls.some(({ id }) => pose[id] !== current.pose[id]);
    current = { pose, scene, presenting, offsetX, offsetY };
    byId("count").textContent = scene.visible.length;
    byId("panel-count").textContent = scene.stars.length + " de " + model.reference.stars.length + " fuentes en el monitor";
    byId("status").textContent = limitedAxes.length ? "Límite de giro en " + limitedAxes.map(([, axis]) => axis).join(" y ") + "." : "";
    if (redraw) {
      drawStars(scene, pose, presenting);
      generator.dispatchEvent(new CustomEvent("banco:escena", {
        detail: { pose, ...scene, version, patternId: model.reference.patternId },
      }));
    }
    drawGuides(scene, pose, offsetX, offsetY);
  }

  function scheduleRender() {
    if (!animation) animation = requestAnimationFrame(render);
  }
  crossButton.addEventListener("click", () => {
    const enabled = crossButton.getAttribute("aria-pressed") !== "true";
    crossButton.setAttribute("aria-pressed", String(enabled));
    crossButton.textContent = enabled ? "Ocultar cruz" : "Mostrar cruz";
    document.body.classList.toggle("rotation-cross-visible", enabled);
    if (!enabled) stopCrossDemo();
    scheduleRender();
  });
  window.addEventListener("resize", scheduleRender);
  startCrossRoll.addEventListener("click", () => {
    if (crossRoll) return;
    if (document.body.classList.contains("controls-hidden")) byId("toggle-controls").click();
    setAngle(roll, 0);
    crossRoll = { start: undefined };
    startCrossRoll.disabled = true;
  });
  function setAngle(input, angle) {
    if (input === roll) stopRoll();
    input.value = Math.min(Number(input.max), Math.max(Number(input.min), angle));
    scheduleRender();
  }
  generator.addEventListener("banco:pose", event => {
    for (const input of controls) {
      if (Object.hasOwn(event.detail, input.id)) setAngle(input, event.detail[input.id]);
    }
  });
  generator.addEventListener("banco:retener", stopRoll);
  for (const input of controls) {
    input.addEventListener("input", () => {
      if (input === roll) stopRoll();
      scheduleRender();
    });
    const value = byId(input.id + "-value"), entry = byId(input.id + "-entry");
    value.addEventListener("click", () => {
      entry.value = formatter.format(Number(input.value));
      value.hidden = true;
      entry.hidden = false;
      entry.focus();
      entry.select();
    });
    function closeEntry(commit) {
      if (entry.hidden) return;
      const entered = entry.value.trim().replace(",", ".");
      if (commit && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(entered)) setAngle(input, Number(entered));
      entry.hidden = true;
      value.hidden = false;
    }
    entry.addEventListener("blur", () => closeEntry(true));
    entry.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeEntry(event.key === "Enter");
      value.focus();
    });
  }
  for (const button of document.querySelectorAll("[data-step]")) {
    button.addEventListener("click", () => {
      const input = byId(button.dataset.axis), increment = model.limits[input.id] / 10;
      setAngle(input, Number(input.value) + Number(button.dataset.step) * increment);
    });
  }
  const axisGuides = byId("axis-guides"), setupGuides = byId("setup-axis-guides");
  axisGuides.addEventListener("change", () => {
    setupGuides.checked = axisGuides.checked;
    if (!axisGuides.checked && crossButton.getAttribute("aria-pressed") === "true") crossButton.click();
    scheduleRender();
  });
  setupGuides.addEventListener("change", () => {
    axisGuides.checked = setupGuides.checked;
    scheduleRender();
  });
  byId("star-labels").addEventListener("change", scheduleRender);
  byId("reset").addEventListener("click", () => {
    stopRoll();
    for (const input of controls) input.value = 0;
    scheduleRender();
  });
  byId("roll-quarter").addEventListener("click", () => {
    pendingQuarterTurns++;
    scheduleRender();
  });

  function download(blob, extension, pose) {
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url;
    link.download = model.reference.patternId + `-y${pose.yaw}-p${pose.pitch}-r${pose.roll}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  byId("json").addEventListener("click", () => {
    const { pose, scene } = current;
    const reference = concentrated ? model.manifest() : G.manifest(model.reference);
    const data = { ...reference,
      stimulus: { rotationDeg: pose, projectedStars: scene.stars, visibleIds: scene.visible } };
    download(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }), "json", pose);
  });
  byId("csv").addEventListener("click", () => {
    const { pose, scene } = current;
    const positions = new Map(scene.stars.map(star => [star.id, star]));
    const header = "id,x_base_monitor_px,y_base_monitor_px,x_rotado_monitor_px,y_rotado_monitor_px,en_fov";
    const rows = model.reference.stars.map(({ id, x, y }) => {
      const point = positions.get(id);
      return [id, x, y, point?.x ?? "", point?.y ?? "", Number(scene.visible.includes(id))].join(",");
    });
    download(new Blob([[header, ...rows].join("\n") + "\n"], { type: "text/csv;charset=utf-8" }), "csv", pose);
  });

  async function present() {
    document.body.classList.add("presenting");
    scheduleRender();
    try { if (!document.fullscreenElement && generator.requestFullscreen) await generator.requestFullscreen(); }
    catch { /* The presentation layout also works without the browser fullscreen API. */ }
  }
  function leave() {
    stopCrossDemo();
    document.body.classList.remove("presenting");
    scheduleRender();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) stopCrossDemo();
    if (!document.fullscreenElement) document.body.classList.remove("presenting");
    scheduleRender();
  });
  byId("toggle-controls").addEventListener("click", event => {
    const visible = !document.body.classList.toggle("controls-hidden");
    event.currentTarget.setAttribute("aria-expanded", visible);
    event.currentTarget.textContent = visible ? "Ocultar controles" : "Mostrar controles";
  });
  byId("present").addEventListener("click", present);
  byId("exit-present").addEventListener("click", leave);
  byId("show-info").addEventListener("click", () => byId("lab-info").showModal());
  document.addEventListener("keydown", event => {
    if (byId("lab-info").open) return;
    if (event.key === "Escape") leave();
    if (event.key.toLowerCase() === "f" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat) {
      event.preventDefault();
      if (document.body.classList.contains("presenting")) leave();
      else present();
    }
  });
  updateTranslation();
})();
