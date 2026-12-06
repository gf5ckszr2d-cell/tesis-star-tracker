(function () {
  "use strict";
  const el = id => document.getElementById(id);
  const generator = el("generator"), preview = el("preview"), imagen = el("lab-image");
  const vacio = el("lab-empty"), panel = el("lab-estimate-output");
  const angulos = document.querySelectorAll("[data-angle]");
  const componentes = el("lab-quaternion").querySelectorAll("dd");
  const formato = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 });
  const formatoQ = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  const fechas = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" });
  let captura, referencia, escena, orden = 0, publicacion;
  const filas = el("historial-filas"), estadoHistorial = el("historial-estado");
  let historialCargado = false;

  async function cargarHistorial() {
    try {
      const respuesta = await fetch("/api/muestras", { cache: "no-store" });
      if (!respuesta.ok) throw new Error();
      const muestras = await respuesta.json();
      const tabla = document.createDocumentFragment();
      for (const muestra of muestras) {
        const fila = document.createElement("tr");
        const etapas = ["captura", "centroides", "identificacion", "triad", "total"];
        const valores = [
          fechas.format(new Date(muestra.fecha)) + (muestra.foto == null ? "" : " · #" + muestra.foto),
          muestra.centroides ?? "—", muestra.coincidencias ?? "—",
          muestra.valida === true ? "Válida" : muestra.valida === false ? "Inválida" : "—",
          ...etapas.map(id => muestra.latencia?.[id]?.ms?.toFixed(3) ?? "—"),
        ];
        for (const valor of valores) {
          const celda = document.createElement("td");
          celda.textContent = valor;
          fila.append(celda);
        }
        const celda = document.createElement("td");
        const eliminar = document.createElement("button");
        eliminar.type = "button";
        eliminar.textContent = "Eliminar";
        eliminar.setAttribute("aria-label", "Eliminar captura " + valores[0]);
        eliminar.addEventListener("click", async () => {
          eliminar.disabled = true;
          try {
            const res = await fetch("/api/muestras/eliminar", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: muestra.id }),
            });
            if (!res.ok) throw new Error();
            await cargarHistorial();
          } catch {
            eliminar.disabled = false;
            estadoHistorial.textContent = "No se pudo eliminar la captura.";
          }
        });
        celda.append(eliminar);
        fila.append(celda);
        tabla.append(fila);
      }
      filas.replaceChildren(tabla);
      historialCargado = true;
      estadoHistorial.textContent = muestras.length ? "" : "Todavía no hay capturas.";
    } catch {
      estadoHistorial.textContent = "No se pudo leer el historial.";
    }
  }
  const grados = valor => formato.format(Math.abs(valor) < 0.005 ? 0 : valor) + "°";
  const diferencia = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  function errorGlobal(pose, quaternion) {
    const rad = Math.PI / 360;
    const [a, b, c] = [-pose.yaw * rad, pose.pitch * rad, -pose.roll * rad];
    const [ca, cb, cc] = [a, b, c].map(Math.cos);
    const [sa, sb, sc] = [a, b, c].map(Math.sin);
    const esperado = [cc * cb * ca - sc * sb * sa, cc * sb * ca - sc * cb * sa,
      cc * cb * sa + sc * sb * ca, cc * sb * sa + sc * cb * ca];
    const producto = esperado.reduce((suma, valor, indice) =>
      suma + valor * quaternion[indice] * (indice ? -1 : 1), 0);
    return 360 / Math.PI * Math.acos(Math.min(1, Math.abs(producto) / Math.hypot(...quaternion)));
  }

  function publicar() {
    if (!escena || publicacion) return;
    publicacion = setTimeout(async () => {
      publicacion = undefined;
      const png = canvas => canvas.toDataURL("image/png").split(",")[1];
      try {
        await fetch("/api/escena", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...escena, orden, guias: el("axis-guides").checked, vista_png: png(preview), patron_png: png(el("pattern")) }),
        });
      } catch {}
    }, 220);
  }

  generator.addEventListener("banco:escena", event => {
    escena = event.detail;
    publicar();
  });

  function direccion(valor, unidad, negativo, positivo) {
    return Math.abs(valor) < 0.05 ? `0 ${unidad}`
      : `${formato.format(Math.abs(valor))} ${unidad} ${valor < 0 ? negativo : positivo}`;
  }

  function calibracion() {
    const estado = el("calibracion-estado");
    const pose = referencia?.pose;
    const datos = captura?.encuadre;
    const actitud = captura?.actitud;
    const ejes = { yaw: "y", pitch: "x", roll: "z" };
    for (const fila of angulos) {
      const eje = fila.dataset.angle, medido = actitud?.[ejes[eje]];
      fila.cells[1].textContent = pose ? grados(pose[eje]) : "—";
      fila.cells[2].textContent = medido == null ? "—" : grados(medido);
      fila.cells[3].textContent = pose && medido != null ? grados(diferencia(medido, pose[eje])) : "—";
    }
    const error = pose && actitud ? errorGlobal(pose, actitud.cuaternion) : undefined;
    el("lab-error-total").textContent = error == null ? "—" : `${grados(error)} · ${formato.format(error / 180 * 100)} %`;
    estado.dataset.valid = "false";
    if (datos?.motivo) {
      estado.textContent = datos.motivo;
    } else if (!datos) {
      estado.textContent = "Esperando una foto con las guías.";
    } else if (datos.centrado) {
      estado.dataset.valid = "true";
      estado.textContent = "✓ Calibrado";
    } else {
      const correccion = datos.correccion_grados;
      const indicaciones = [];
      if (Math.abs(datos.x) > 2) {
        const lado = datos.x < 0 ? "a la izquierda" : "a la derecha";
        indicaciones.push(`La cruz está ${formato.format(Math.abs(datos.x))} px ${lado}. Apunta la cámara ${lado}` +
          (correccion ? ` unos ${grados(Math.abs(correccion.x))}.` : "."));
      }
      if (Math.abs(datos.y) > 2) {
        const lado = datos.y < 0 ? "hacia arriba" : "hacia abajo";
        const ajuste = datos.y < 0 ? "abajo" : "arriba";
        const mm = captura?.escena?.optics?.distanceMm / captura?.escena?.optics?.focalY * Math.abs(datos.y);
        indicaciones.push(`La cruz está ${formato.format(Math.abs(datos.y))} px ${lado}. Desplaza el patrón hacia ${ajuste}` +
          (Number.isFinite(mm) ? ` aproximadamente ${formato.format(mm)} mm en el monitor.` : "."));
      }
      if (Math.abs(datos.inclinacion_grados) > 1.5) {
        const sentido = datos.inclinacion_grados > 0 ? "horario" : "antihorario";
        indicaciones.push(`Vista desde atrás, gira la cámara ${grados(Math.abs(datos.inclinacion_grados))} en sentido ${sentido}.`);
      }
      if (!datos.bordes_completos) {
        indicaciones.push("Comprueba que se vean los cuatro bordes del recuadro.");
      } else if (Math.abs(datos.escala_pct) > 3 && datos.profundidad_mm != null) {
        indicaciones.push(`Mueve la cámara aprox. ${direccion(datos.profundidad_mm, "mm", "hacia la pantalla", "alejándose de la pantalla")}.`);
      }
      estado.textContent = indicaciones.join(" ") || "Revisa que el recuadro se vea recto y completo.";
    }
  }

  async function mostrar(nueva) {
    const foto = new Image();
    foto.src = "data:image/png;base64," + nueva.imagen;
    await foto.decode();
    imagen.src = foto.src;
    el("lab-photo-note").textContent = [
      nueva.foto == null ? "Captura guardada" : `Foto ${nueva.foto}`,
      fechas.format(new Date(nueva.fecha)),
    ].filter(Boolean).join(" · ");
    el("lab-result-message").textContent = nueva.actitud ? "Actitud válida"
      : nueva.desborde ? "Actitud inválida · Desborde de centroides" : "Actitud inválida";
    const latencia = el("lab-latencia");
    latencia.replaceChildren();
    const etapas = { captura: "Captura", centroides: "Centroides",
      identificacion: "Identificación", triad: "TRIAD", total: "Total hasta actitud" };
    for (const [id, nombre] of Object.entries(etapas)) {
      const valor = nueva.latencia?.[id];
      if (!valor) continue;
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = nombre;
      dd.textContent = valor.ms.toFixed(6) + " ms";
      dd.title = valor.ciclos + " ciclos";
      latencia.append(dt, dd);
    }
    if (!nueva.latencia) latencia.textContent = "Esta captura llegó sin tiempos. Carga la versión con tiempos con C y toma otra foto.";
    componentes.forEach((node, i) => {
      node.textContent = nueva.actitud ? formatoQ.format(nueva.actitud.cuaternion[i]) : "—";
    });

  }

  async function actualizar() {
    try {
      const respuesta = await fetch("/api/capturas-guardadas", { cache: "no-store" });
      if (!respuesta.ok) throw new Error("No se pudo leer la captura");
      const datos = await respuesta.json();
      if (!historialCargado || datos.captura?.id !== captura?.id) void cargarHistorial();
      const cambio = datos.orden_escena;
      if (escena && cambio && cambio.id !== orden) {
        orden = cambio.id;
        if (typeof cambio.guias === "boolean") {
          el("axis-guides").checked = cambio.guias;
          el("axis-guides").dispatchEvent(new Event("change"));
        }
        generator.dispatchEvent(new CustomEvent("banco:pose", { detail: cambio.pose }));
        publicar();
      }
      if (datos.captura) {
        if (datos.captura.id !== captura?.id) await mostrar(datos.captura);
        captura = datos.captura;
        referencia = datos.referencia;
        calibracion();
        panel.hidden = false;
        vacio.hidden = true;
      } else {
        captura = referencia = undefined;
        panel.hidden = true;
        vacio.hidden = false;
        vacio.textContent = "Esperando una captura guardada con su resultado.";
      }
    } catch {
      vacio.hidden = false;
      vacio.textContent = captura ? "No se pudo actualizar. Se muestra la última captura cargada."
        : "No se pudieron leer las capturas guardadas.";
    } finally {
      setTimeout(actualizar, 1800);
    }
  }
  if (location.protocol === "http:" && location.hostname === "127.0.0.1") actualizar();
  else vacio.textContent = "Abre el Banco Óptico G5 desde su servicio local para leer las capturas.";
})();
