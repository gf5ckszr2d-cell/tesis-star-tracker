(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const generator = byId("generator"), rotation = byId("rotation-panel");
  const connection = byId("lab-connection"), toggle = byId("lab-connection-toggle"), port = byId("lab-port");
  const estimate = byId("lab-estimate"), empty = byId("lab-empty"), output = byId("lab-estimate-output");
  const manual = byId("lab-manual"), diagnostico = byId("lab-arm-diagnostic");
  const preview = byId("preview"), image = byId("lab-image"), context = image.getContext("2d");
  const components = byId("lab-quaternion").querySelectorAll("dd");
  const angleRows = document.querySelectorAll("[data-angle]"), message = byId("lab-result-message");
  const local = location.protocol === "http:" && location.hostname === "127.0.0.1";
  const activeStates = ["preparando", "esperando_btn1", "disparando", "esperando_imagen", "recibiendo"];
  let current = { estado: "desconectada" }, reference, capture = 0, received = 0, working = false;
  let scene, order = 0, publishTimer;

  const componentFormat = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const angleFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
  const rad = Math.PI / 180;
  const degrees = value => angleFormat.format(Math.abs(value) < 1e-8 ? 0 : value) + "°";
  const wrap = value => ((value % 360) + 360) % 360;
  const angularDifference = (a, b) => Math.abs(wrap(a - b + 180) - 180);

  function multiply([a, b, c, d], [w, x, y, z]) {
    return [a * w - b * x - c * y - d * z, a * x + b * w + c * z - d * y,
      a * y - b * z + c * w + d * x, a * z + b * y - c * x + d * w];
  }

  function attitudeQuaternion({ yaw, pitch, roll }) {
    // Active rotations of the generator, applied in yaw, pitch, roll order.
    const y = -yaw * rad / 2, x = pitch * rad / 2, z = -roll * rad / 2;
    return multiply([Math.cos(z), 0, 0, Math.sin(z)], multiply(
      [Math.cos(x), Math.sin(x), 0, 0], [Math.cos(y), 0, Math.sin(y), 0]));
  }

  function attitudeAngles([w, x, y, z]) {
    const roll = Math.atan2(2 * (x * y - w * z), 1 - 2 * (x * x + z * z)) / rad;
    return {
      yaw: Math.atan2(2 * (x * z - w * y), 1 - 2 * (x * x + y * y)) / rad,
      pitch: Math.asin(Math.max(-1, Math.min(1, 2 * (y * z + w * x)))) / rad,
      roll: wrap(Math.abs(roll) < 1e-8 ? 0 : roll),
    };
  }


  async function api(path, data) {
    const options = data === undefined ? {} : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    };
    const response = await fetch("/api/" + path, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Error del banco local.");
    return result;
  }

  function note(text) {
    const item = byId("lab-link-note");
    item.textContent = text || "";
    item.hidden = !text;
  }

  function updatePorts(list) {
    const detected = list.map(entry => entry.port);
    if (Array.from(port.options).slice(1).map(option => option.value).join() === detected.join()) return;
    const selection = port.value;
    port.replaceChildren(new Option(detected.length ? "Puerto COM" : "Sin puertos", ""),
      ...detected.map(value => new Option(value, value)));
    port.value = detected.includes(selection) ? selection : detected.length === 1 ? detected[0] : "";
  }

  function setControls(locked) {
    if (locked) generator.dispatchEvent(new Event("banco:retener"));
    rotation.inert = locked;
  }

  function renderedPose() {
    return Object.fromEntries(["yaw", "pitch", "roll"].map(axis => [axis, Number(preview.dataset[axis] ?? 0)]));
  }

  function drawCapture(data) {
    const pixels = atob(data.imagen), frame = context.createImageData(image.width, image.height);
    for (let i = 0; i < pixels.length; i++) {
      const level = pixels.charCodeAt(i), index = i * 4;
      frame.data[index] = frame.data[index + 1] = frame.data[index + 2] = level;
      frame.data[index + 3] = 255;
    }
    context.putImageData(frame, 0, 0);
  }

  function showResult(data) {
    drawCapture(data);
    const quaternion = data.cuaternion;
    components.forEach((component, index) => { component.textContent = quaternion ? componentFormat.format(quaternion[index]) : "—"; });
    let normalized, angles, total = "—";
    if (quaternion) {
      // STQ2 entrega cámara a referencia. La pose del generador aplica la rotación inversa.
      const [w, x, y, z] = quaternion, norm = Math.hypot(w, x, y, z);
      normalized = [w, -x, -y, -z].map(value => value / norm);
      angles = attitudeAngles(normalized);
      if (reference) {
        const cosine = Math.abs(attitudeQuaternion(reference).reduce((sum, value, index) => sum + value * normalized[index], 0));
        const error = 2 * Math.acos(Math.min(1, cosine)) / rad;
        total = `${degrees(error)} · ${angleFormat.format(error / 180 * 100)} %`;
      }
    }
    for (const row of angleRows) {
      const axis = row.dataset.angle, expected = reference?.[axis], measured = angles?.[axis];
      const error = expected === undefined || measured === undefined ? undefined : angularDifference(measured, expected);
      [expected, measured, error].forEach((value, index) => {
        row.cells[index + 1].textContent = value === undefined ? "—" : degrees(value);
      });
    }
    byId("lab-error-total").textContent = total;
    const motivo = data.desborde ? "Desborde del detector"
      : data.centroides === 0 ? "Sin centroides" : data.valida ? "" : "Sin actitud válida";
    byId("lab-photo-note").textContent = [
      `Foto ${data.foto}`, data.modo === "usb" ? "Disparo USB confirmado" : "BTN1",
      `${data.centroides} centroides`, `${data.coincidencias} coincidencias`, motivo
    ].filter(Boolean).join(" · ");
    const ids = new Map((data.asociaciones || []).map(par => [par.indice_centroide, par.id_catalogo]));
    const tabla = byId("lab-centroides-lista");
    tabla.replaceChildren();
    for (const punto of data.lista_centroides || []) {
      const fila = tabla.insertRow();
      for (const valor of [punto.indice, angleFormat.format(punto.x), angleFormat.format(punto.y),
        punto.area, punto.intensidad, ids.get(punto.indice) ?? "—"]) {
        fila.insertCell().textContent = valor;
      }
    }
    byId("lab-centroides").hidden = !tabla.rows.length;
    empty.hidden = true;
    output.hidden = false;
    message.textContent = data.valida ? "Captura y cuaternión recibidos." : "Captura recibida sin solución de actitud.";
  }

  function queuePublication() {
    if (!local || !scene || publishTimer) return;
    publishTimer = setTimeout(() => {
      publishTimer = undefined;
      const png = canvas => canvas.toDataURL("image/png").split(",")[1];
      api("escena", { ...scene, orden: order, vista_png: png(preview), patron_png: png(byId("pattern")) }).catch(() => {});
    }, 220);
  }

  generator.addEventListener("banco:escena", event => {
    scene = event.detail;
    queuePublication();
  });

  function update(state) {
    current = state;
    const active = activeStates.includes(state.estado), connected = state.estado !== "desconectada";
    if (active && state.captura !== capture) {
      capture = state.captura;
      reference = renderedPose();
      setControls(true);
    } else if (!active) {
      setControls(false);
    }
    updatePorts(state.puertos || []);
    connection.dataset.state = working ? "connecting" : connected ? "connected" : "disconnected";
    byId("lab-state").textContent = working ? "Conectando…" : !connected ? "Desconectada"
      : state.arm?.confirmado || state.estado === "recibida" ? "Conectada" : "Puerto abierto";
    byId("lab-port-name").textContent = connected && state.puerto ? "FPGA · " + state.puerto : "FPGA · UART";
    toggle.textContent = connected ? "Desconectar" : "Conectar";
    toggle.disabled = working || active;
    estimate.disabled = working || !connected || active;
    const disparoUsb = connected && state.arm?.disparo_usb;
    estimate.textContent = disparoUsb ? "Capturar por USB" : "Esperar BTN1";
    manual.hidden = !disparoUsb;
    manual.disabled = working || active;
    diagnostico.hidden = !connected || !state.arm?.confirmado;
    diagnostico.textContent = state.arm?.confirmado
      ? `UART1 · ${state.arm.errores} errores · ${state.arm.descartados} bytes descartados` : "";
    const camara = state.arm?.adquisicion, diagnosticoCamara = byId("lab-camera-diagnostic");
    diagnosticoCamara.hidden = !connected || !camara;
    diagnosticoCamara.textContent = camara ? [
      camara.xclk_listo ? "XCLK listo" : "XCLK sin bloqueo",
      camara.start ? "Start recibido" : "Start aún sin detectar",
      camara.sccb_error ? "Error SCCB" : camara.sccb_ok ? "SCCB configurada"
        : camara.sccb_activo ? "SCCB iniciada"
          : camara.start ? "SCCB sin actividad en esta toma" : "SCCB pendiente"
    ].join(" · ") : "";
    port.hidden = connected;
    note(state.detalle);
    if (active || state.estado === "desconectada" || state.estado === "error") {
      output.hidden = true;
      empty.hidden = false;
    }
    empty.textContent = {
      desconectada: "Conecta la Arty para recibir una captura.",
      conectada: "Lista para preparar la recepción.",
      preparando: "Preparando recepción…",
      esperando_btn1: "Pulsa BTN1 una vez en la Arty.",
      disparando: "Enviando disparo por USB…",
      esperando_imagen: "Disparo confirmado. Esperando la imagen…",
      recibiendo: "Recibiendo " + state.trama + "…",
      error: state.detalle || "Error de recepción.",
    }[state.estado] || "";
    const command = state.orden_escena;
    if (!active && command && command.id !== order) {
      order = command.id;
      generator.dispatchEvent(new CustomEvent("banco:pose", { detail: command.pose }));
      queuePublication();
    }
  }

  async function poll() {
    try {
      const state = await api("estado");
      if (!working) update(state);
      if (!working && state.estado === "recibida" && state.captura !== received) {
        const result = await api("resultado");
        if (working || activeStates.includes(current.estado) || result.captura !== state.captura) return;
        reference = result.pose_referencia || undefined;
        received = result.captura;
        showResult(result);
      }
    } catch {
      output.hidden = true;
      empty.hidden = false;
      empty.textContent = "Esperando comunicación con la plataforma.";
      received = 0;
      note("El puente local no responde.");
    } finally {
      setTimeout(poll, 450);
    }
  }

  toggle.addEventListener("click", async () => {
    if (!local) {
      note("Abre el dashboard desde ABRIR_BANCO.ps1 para usar el puerto COM.");
      return;
    }
    const disconnect = current.estado !== "desconectada";
    if (!disconnect && !port.value) {
      note("Selecciona el puerto COM de la Arty.");
      return;
    }
    working = true;
    update(current);
    try {
      current = await api(disconnect ? "desconectar" : "conectar", disconnect ? {} : { puerto: port.value });
    } catch (error) {
      current = { ...current, detalle: error.message };
    } finally {
      working = false;
      update(current);
    }
  });

  async function capturar(modo) {
    if (working || activeStates.includes(current.estado)) return;
    reference = renderedPose();
    working = true;
    update(current);
    setControls(true);
    try {
      current = await api("estimar", { pose_referencia: reference, modo });
      capture = current.captura;
    } catch (error) {
      current = { ...current, detalle: error.message };
    } finally {
      working = false;
      update(current);
    }
  }
  estimate.addEventListener("click", () => capturar(current.arm?.disparo_usb ? "usb" : "manual"));
  manual.addEventListener("click", () => capturar("manual"));

  if (local) poll();
  else {
    port.hidden = true;
    note("Para conectar la Arty, abre ABRIR_BANCO.ps1.");
  }
})();
