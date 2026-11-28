(() => {
  const { f, flow, architecture, signals, bench, captureTimeline, angleComparison, acquisitionPeriods } = fig;
  const { pilot, base, example, fpga, repeat } = ensayos;
  const source = "https://github.com/gf5ckszr2d-cell/tesis-star-tracker/tree/b8a361d/Documentacion/Ensayos_G5";
  const link = (name, href = source) => `<a href="${href}" target="_blank" rel="noopener">${name}</a>`;
  const evidenceFile = path => source.replace("/tree/","/blob/")+"/"+path;
  const math = tex => `<div class="formula" data-math="${tex}"></div>`;
  const kv = entries => `<dl class="kv">${entries.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
  const button = (text, attr) => `<button type="button" ${attr}>${text}</button>`;
  const src = text => `<div class="footnote">${text}</div>`;
  const group = ["Funcionamiento","Criterios de viabilidad","Metodología","Plataforma","Demostración","Resultados"];
  const deck = [];
  function add(id, title, phase, lead, content, evidence, notes, custom = "") {
    deck.push({ id,title,phase,html:`${custom || `<div class="slide-head"><div class="eye">${phase}</div><h2>${title}</h2>${lead ? `<p class="lede">${lead}</p>` : ""}</div>${content}`}${src(evidence)}<aside class="notes">${notes}</aside>` });
  }

  const thesis = "Evaluación de la viabilidad técnica de una arquitectura íntegramente implementada en FPGA para la determinación de actitud mediante identificación estelar en un entorno experimental controlado.";
  add("portada","Portada",group[0],"","","Avance de tesis · Ingeniería Mecatrónica · Ensayo físico del 26 de noviembre de 2026",
    "<p>La pregunta se refiere al banco óptico G5 y a un prototipo Arty Z7-10. Se evalúan la concordancia angular, la proporción de soluciones válidas y el procesamiento en PL. El ensayo ejecutado compara dos versiones en las mismas 100 orientaciones.</p>",
    `<div class="cover-grid"><div><div class="eye">Presentación de resultados</div><h1>${thesis}</h1>
      <p class="byline"><strong>Alexander Bolivar Huachaca</strong><br>Arty Z7-10 · OV7670 · Banco óptico G5</p></div>
      <figure><div id="hero-figure"></div><figcaption>Patrón de 48 fuentes · huella óptica del piloto</figcaption></figure></div>`);

  add("arquitectura","De la imagen al cuaternión",group[0],"Cinco secciones funcionales en una arquitectura de procesamiento integrada.",
   `<figure>${architecture()}</figure><div class="twocol proof-line"><div><h3 id="arch-title">Adquisición</h3><p id="arch-detail" aria-live="polite"></p></div>
   <p class="minor">Selecciona una sección para seguir sus datos. La PC genera el estímulo. El ARM facilita disparo y transporte.</p></div>`,
   "Fuente RTL · top_star_tracker, top_captura_centroide, captura y bloques de identificación y TRIAD",
   "<p>Seguir las cinco secciones de izquierda a derecha. El hilo de control del top espera detección, ejecuta identificación y TRIAD y después serializa. La BRAM separa la captura del procesamiento. La sección de salida pertenece a la supervisión de la arquitectura.</p>");

  add("adquisicion","Captura íntegra en BRAM",group[0],"OV7670 · QVGA 320 × 240 · transferencia YUV 4:2:2 · 76 800 bytes de luminancia.",
    `<div class="split"><div><figure>${signals()}<figcaption>Cronograma ilustrativo de señales y posiciones de bytes.</figcaption></figure>
    ${kv([["Entrada","XCLK/SCCB configuran la cámara. PCLK, VSYNC y HREF delimitan los datos."],["Control","FSM valida longitud de línea y cuadro antes de publicar en BRAM."]])}</div>
    <figure class="surface"><img class="camera-image" width="320" height="240" src="assets/captura-piloto.png" alt="Luminancia real de la captura piloto 1"><figcaption class="frame-label"><span>Imagen Y8 real</span><span>Piloto · toma 01</span></figcaption></figure></div>`,
    "Fuente · captura.vhd, bram_imagen.vhd y foto 1 del lote mejorado",
    "<p>Mostrar el bus YUV como alternancia entre luminancia y crominancia. El RTL muestrea el bus y detecta PCLK con señales registradas en el dominio de 125 MHz. La FSM puede esperar otro cuadro si descarta uno incompleto. La foto corresponde a una toma con medición individual disponible.</p>");

  add("centroides","De luminancia a coordenadas",group[0],"El detector recorre la BRAM, asocia píxeles vecinos y calcula un centro ponderado por luminancia.",
    `<div class="split"><div><div id="pixel-grid"></div><div class="slide-tools"><label for="threshold">Umbral Y</label><input id="threshold" type="range" min="10" max="190" value="45" step="1"><output id="threshold-value" for="threshold">45</output>
    ${button("Máscara",'id="mask" aria-pressed="true"')} ${button("Centroide",'id="centroid" aria-pressed="true"')}</div><figcaption>Recorte Y8 real · umbral 45 en RTL · cálculo demostrativo local</figcaption></div>
    <div class="stack">${math("x_c=\\frac{\\sum_i x_iY_i}{\\sum_i Y_i},\\quad y_c=\\frac{\\sum_i y_iY_i}{\\sum_i Y_i}")}
    ${flow("cent-flow",[["Umbral","Y y posición"],["Agrupar","s₀ · sₓ · sᵧ"],["Dividir","8 bits fracc."]])}
    ${kv([["Hardware","Etiquetas 8-conectadas, acumuladores y divisiones secuenciales."],["Salida","XY subpíxel, área e intensidad en lista indexada de hasta 64."]])}<p id="pixel-readout" class="readout" aria-live="polite"></p></div></div>`,
    "Fuente RTL · umbral_posicion, agrupar_pixeles, calcular_centroides y lista_estrellas",
    "<p>La cuadrícula reproduce niveles Y de un recorte de la foto piloto. La demostración pondera los píxeles del recorte que superan el umbral y deja visible la cruz. El detector de cuadro completo usa agrupación, filtros y aritmética entera con ocho bits fraccionales. El cálculo local explica la ecuación.</p>");

  add("identificacion","Identificación por geometría",group[0],"Los centroides se convierten en rayos unitarios y se comparan con el catálogo de 48 direcciones.",
    `<div class="split"><div id="id-diagram"></div><div class="stack">${math("d^2_{ij}=\\lVert \\hat u_i-\\hat u_j\\rVert^2")}
    <p>Selecciona dos asociaciones para ver sus centroides y la cuerda calculada en el catálogo.</p><div class="pair-list" id="pair-list"></div><div class="readout" id="pair-readout" aria-live="polite"></div>
    ${kv([["FSM","Forma rayos en punto fijo, busca por cuerda ancla, prueba hipótesis y elige por coincidencias y error."],["Salida","Índice observado ↔ ID de catálogo. Ocho asociaciones en la toma ilustrada."]])}</div></div>`,
    "Fuente RTL · identificar_estrellas y ROM de catálogo y pares G5 · asociaciones de la toma 01",
    "<p>El identificador centra y escala XY, normaliza con tabla, examina cuerdas cuadradas y busca en intervalos. Usa la cuerda ancla para probar hipótesis y verifica candidatos contra las asociaciones. La interacción usa la salida registrada y los vectores de la ROM. La tolerancia del candidato fue ampliada 25 % antes de generar la tabla.</p>");

  add("actitud","Dos bases, una actitud",group[0],"TRIAD construye triedros con el par de mayor separación según la norma del producto cruzado.",
    `<div class="split"><div><div id="triad-figure"></div><div class="slide-tools"><label for="triad-view">Girar la vista</label><input id="triad-view" type="range" min="-180" max="180" value="20"><output id="triad-angle">20°</output></div></div>
    <div class="stack">${math("\\mathbf t_1=\\hat u_a,\\quad \\mathbf t_2=\\frac{\\hat u_a\\times\\hat u_b}{\\lVert\\hat u_a\\times\\hat u_b\\rVert},\\quad \\mathbf t_3=\\mathbf t_1\\times\\mathbf t_2")}
    ${math("R=T_{obs}T_{ref}^{\\mathsf T}\\;\\longrightarrow\\;q")}
    ${kv([["Entrada","Al menos cinco coincidencias válidas. Hasta ocho rayos por marco."],["Control","Normalización, matriz, conversión a cuaternión y verificación de residuo."],["Salida","Cuaternión (w, x, y, z), 15 bits fraccionales, y bandera de validez."]])}
    <div class="readout q">[${example.cuaternion.map(q=>f(q,4)).join(" · ")}]</div></div></div>`,
    "Fuente RTL · calcular_actitud_triad, normalizar_vector4 y matematica_actitud_pkg · q de la toma 01",
    "<p>El gráfico muestra bases ortogonales rotadas con el cuaternión real de la toma. Los ejes dibujados son una representación de marcos, no un reporte del par interno seleccionado. El RTL comprueba geometría y residuo antes de marcar el resultado válido. El umbral cuadrático del candidato es 95 000 en unidades enteras internas.</p>");

  add("diagnostico","Salida y diagnóstico",group[0],"La PL termina la actitud y luego serializa las evidencias de la toma.",
    `<div class="surface" id="uart-path">${flow("uart-flow",[["PL","resultado"],["UART1","921 600 baud"],["ARM","puente USB"],["PC","registro"]])}</div>
    <div class="split proof-line"><div class="stack"><div class="slide-tools" id="packets"></div><h3 id="packet-title"></h3><p id="packet-detail" aria-live="polite"></p></div>
    <div class="stack"><div class="rail"><span class="chip">N.º de foto</span><span class="arrow">→</span><span class="chip">Carga útil</span><span class="arrow">→</span><span class="chip">Checksum</span></div>
    <p class="minor">Diagnóstico de disparo, cuadro completo, desborde, asociaciones y estado de actitud.</p></div></div>`,
    "Fuente · emisores UART, receptor G5 y documentación de STQ3",
    "<p>La PC también puede solicitar una toma vía ARM y GPIO. BTN1 conserva el disparo manual. Los cuatro contadores STQ3 van como enteros de 32 bits, little-endian. El receptor comprueba integridad y número de foto. La UART queda fuera de K3.</p>");

  add("kpi","Criterios propuestos de viabilidad",group[1],"Tres indicadores complementarios para exactitud, disponibilidad de solución y procesamiento.",
    `<table class="kpi-table"><thead><tr><th>Indicador / exigencia</th><th>Qué mide</th><th>Criterio propuesto</th></tr></thead><tbody>
    <tr><td>K1 · Exactitud<br><small>RF-06 · EF-06</small></td><td>Concordancia del cuaternión válido con la referencia angular del G5.</td><td><span class="num">≤ 1,00°</span><br>RMSE · LAP-01</td></tr>
    <tr><td>K2 · Disponibilidad<br><small>RF-01 · RF-05 · RF-06</small></td><td>Proporción de peticiones que entregan una actitud marcada válida.</td><td><span class="num">≥ 80 %</span><br>Global · LAP-02</td></tr>
    <tr><td>K3 · Latencia<br><small>RF-07 · EF-05</small></td><td>Tiempo desde imagen completa en BRAM hasta resultado TRIAD.</td><td><span class="num">≤ 5,00 ms</span><br>Por toma evaluable · LAP-03</td></tr></tbody></table>
    <p class="minor annotated raster-note">Criterios sujetos a confirmación antes de un ensayo formal de aceptación.</p>`,
    `Fuente · ${link("DoE-01 y tabla KPI",evidenceFile("Informes/DoE_01_y_tabla_KPI.md"))}`,"<p>K1 corresponde a la referencia nominal controlada. K2 conserva en el denominador las peticiones fallidas. K3 evalúa la ventana posterior a la captura. Los límites son los propuestos en la documentación del 27 de noviembre.</p>");

  add("lap-01","LAP-01 · Exactitud angular",group[2],"Comparar dos cuaterniones normalizados, expresados en el mismo marco.",
    `<div class="protocol-layout"><div class="stack">
    <figure>${angleComparison()}</figure>
    ${math("e_i=\\frac{360}{\\pi}\\arccos\\!\\bigl(\\min(1,|q_{ref,i}\\cdot q_{FPGA,i}|)\\bigr)")}
    ${math("\\mathrm{RMSE}=\\sqrt{\\frac{1}{n_v}\\sum_i e_i^2}")}
    <span class="protocol-key">Aceptación propuesta · RMSE ≤ 1,00°</span></div>
    <div class="protocol-steps"><h3>Condiciones y registro</h3><p>Verificar cero, alineación, convención de ejes y versión del patrón.</p><p>Confirmar pose, capturar y guardar la salida válida.</p><p>Informar tamaño de muestra y poses sin solución junto con LAP-02.</p></div></div>`,
    `Fuente · ${link("Protocolo LAP-01",evidenceFile("Informes/LAP_01_Exactitud.docx"))} · estructura del ejemplo FAT`,
    "<p>El valor absoluto hace equivalente la representación q y −q. Los dos cuaterniones deben estar en el mismo marco y normalizados. Los registros agregados del piloto contienen error_angular. El RMSE mostrado se recalcula a partir de esos errores. Este LAP mide concordancia con la referencia nominal del G5.</p>");

  add("lap-02","LAP-02 · Actitudes válidas",group[2],"La unidad de análisis es cada petición ejecutada, con su resultado y su estado.",
    `<div class="protocol-layout"><div class="stack">
    ${flow("lap2-flow",[["Petición","pose confirmada"],["Recepción","imagen y estado"],["Clasificación","válida o incidente","tdata"]])}
    ${math("K_2=100\\;\\frac{N_{\\text{actitudes válidas}}}{N_{\\text{peticiones ejecutadas}}}")}
    <div class="rail"><span class="chip data">Válida</span><span class="chip">Sin imagen</span><span class="chip">Sin respuesta</span><span class="chip">Actitud inválida</span></div>
    <span class="protocol-key">Aceptación propuesta · ≥ 80 % · 144/180 si se ejecuta el factorial</span></div>
    <div class="protocol-steps"><h3>Condiciones y registro</h3><p>Fijar un plazo para clasificar una petición sin respuesta.</p><p>Registrar imagen, centroides, coincidencias y bandera.</p><p>Informar éxitos por pose y desglosar fallos según evidencia.</p></div></div>`,
    `Fuente · ${link("Protocolo LAP-02",evidenceFile("Informes/LAP_02_Actitud_valida.docx"))} · estructura del ejemplo FAT`,
    "<p>El indicador cuenta la bandera de validez de la PL. Las peticiones sin imagen o sin solución permanecen en el total. Para el factorial se informarían también conteos de 0 a 5 por pose. El comparativo físico tiene denominador 100 por versión.</p>");

  add("lap-03","LAP-03 · Latencia de procesamiento",group[2],"La ventana de K3 comienza al disponer del cuadro y termina al finalizar TRIAD.",
    `<div class="protocol-layout"><div class="stack"><figure>${captureTimeline()}</figure>
    ${math("t_{\\mathrm{PL}}\\,[\\mathrm{ms}]=\\frac{C_{cent}+C_{id}+C_{triad}}{125\\,000}")}
    <span class="protocol-key">Aceptación propuesta · ≤ 5,00 ms por toma verificable</span></div>
    <div class="protocol-steps"><h3>Condiciones y registro</h3><p>Verificar bitstream, STQ3, 125 MHz y reporte temporal.</p><p>Registrar ciclos y cobertura para salidas válidas e inválidas.</p><p>Informar promedio, dispersión, mínimo, máximo y excedencias.</p></div></div>`,
    `Fuente · ${link("Protocolo LAP-03",evidenceFile("Informes/LAP_03_Latencia.docx"))} · ${link("Medición FPGA",evidenceFile("Informes/latencia_fpga.md"))}`,
    "<p>Ocho nanosegundos por ciclo. Adquisición y UART se muestran como etapas externas a la ventana de K3. La referencia histórica de aproximadamente 100 ms correspondía a un intervalo más amplio desde la solicitud con cámara configurada hasta la salida estable. Su aprobación quedó pendiente.</p>");

  add("doe","Diseño del ensayo",group[2],"El avance documenta un comparativo pareado y conserva el factorial para una eventual corrida confirmatoria.",
    `<div class="slide-tools" data-tabs="design">${button("Comparativo ejecutado",'data-show="paired" aria-pressed="true"')}${button("Factorial propuesto",'data-show="factorial" aria-pressed="false"')}</div>
    <div data-panel="paired" data-group="design" class="split"><div class="stack"><div class="num large">100 × 2</div><h3>Orientaciones emparejadas</h3><p>Mismos giros X/Y/Z y mismo orden. Cada versión capturó imágenes nuevas.</p>
    ${flow("doe-flow",[["Lote base","100 peticiones"],["Cambio RTL","tolerancias"],["Lote mejorado","100 peticiones","tdata"]])}</div><figure><div class="chart" id="paired-poses"></div><figcaption>100 giros reales · el color codifica roll</figcaption></figure></div>
    <p class="minor print-summary proof-line">Factorial propuesto · pitch (−15°, 0°, +15°), yaw (−24°, 0°, +24°) y roll (0°, 90°, 180°, 270°). 36 combinaciones × 5 réplicas = 180 peticiones previstas.</p>
    <div data-panel="factorial" data-group="design" hidden><div class="doe-matrices" id="doe-grid"></div><p id="doe-readout" class="readout raster-note" aria-live="polite"></p>
    <p class="minor raster-note">Pitch −15°, 0°, +15° · yaw −24°, 0°, +24° · cinco rondas aleatorizadas · 36 × 5 = 180 peticiones previstas.</p></div>`,
    `Fuente · ${link("DoE-01 y dos lotes físicos del 26 de noviembre")}`,
    "<p>El comparativo ejecutado usa dos versiones sobre el mismo conjunto ordenado de orientaciones. Permite comparar el resultado por pose, con capturas nuevas. El diseño factorial de 180 peticiones permanece propuesto. Si se ejecuta, se congelan condiciones y se guarda la semilla de aleatorización antes de capturar.</p>");

  add("banco","Banco experimental G5",group[3],"Se rota el estímulo digital con monitor y cámara fijos.",
    `<figure>${bench()}</figure><p class="minor annotated">Los 250 mm describen el diseño nominal. El archivo individual del piloto registra la geometría de 190 mm usada por el generador.</p>`,
    "Fuente · geometría del generador G5 y metadatos de la toma piloto 01",
    "<p>Mostrar primero el trayecto óptico y luego DVP y UART/USB. Los ejes Xm y Zm corresponden al esquema del monitor, y Xc/Zc al marco de cámara en planta. El eje vertical queda fuera del plano. Las focales del piloto son parámetros del modelo registrado, no una certificación metrológica de la distancia.</p>");

  add("generador","El patrón del piloto, en vivo",group[3],"48 fuentes fijas de referencia · semilla 530 · patrón concentrado v4.",
    `<div class="gen-grid"><div class="stack"><div class="screen-layout"><figure><div id="pattern-monitor"></div><figcaption>Monitor G5 · huella fija</figcaption></figure>
    <figure><canvas class="optic preview" id="pattern-preview" width="320" height="240" aria-label="Vista QVGA calculada"></canvas><figcaption>Proyección QVGA</figcaption></figure></div>
    <div class="slide-tools vertical" id="pose-controls">
    <label for="pitch">X · Pitch <input id="pitch" type="range" min="-17.69" max="17.38" step=".01" value="0"><output for="pitch"></output></label>
    <label for="yaw">Y · Yaw <input id="yaw" type="range" min="-24" max="24" step=".01" value="0"><output for="yaw"></output></label>
    <label for="roll">Z · Roll <input id="roll" type="range" min="0" max="360" step=".01" value="0"><output for="roll"></output></label></div>
    <div class="slide-tools">${button("Pose cero",'id="pose-zero"')}${button("Pose de la toma 01",'id="pose-real"')}<output id="visible-stars"></output></div></div>
    <div class="stack">${math("u=c_x+f_x X/Z,\\quad v=c_y+f_y Y/Z")}
    <p>El generador reparte fuentes, gira sus rayos en orden Y → X → Z y los proyecta sobre el panel curvo.</p>
    <p class="minor">Modelo del piloto · 190 mm · fₓ 548,4 px · fᵧ 555,5 px</p><div class="readout q" id="generator-q" aria-live="polite"></div>
    <p class="minor">q de referencia · giro activo (w, x, y, z)</p></div></div>`,
    "Fuente · patron_concentrado.js, central_pattern.js, patron_rotacion.js y raster original del G5",
    "<p>Se reutilizan los algoritmos originales de generación, rotación, proyección y raster. La vista de cámara usa la huella fija y el muestreo bilineal del generador. El cuaternión usa la convención de giro activo del banco, conjugada cuando se requiere llevarlo al marco de comparación del RTL. La vista es un cálculo geométrico.</p>");

  add("videos","Demostración del ensayo físico",group[4],"Cuatro capítulos para recorrer el banco, la toma y el resultado.",
    `<div class="video-grid"><figure class="surface"><div class="clip-screen">
    <img id="video-still" src="assets/captura-piloto.png" width="320" height="240" alt="Imagen Y8 real de la toma piloto 01"><video id="player" controls playsinline preload="metadata" hidden></video><span class="media-mark" id="media-mark">Captura registrada · toma 01</span></div>
    <figcaption class="frame-label" id="clip-status" aria-live="polite">Clip pendiente de incorporar</figcaption></figure>
    <div class="stack"><div class="stack" id="video-chapters"></div><p class="minor" id="clip-detail"></p><p class="minor q" id="clip-annotation"></p></div></div>`,
    "Fuente · luminancia real del piloto · módulos de video disponibles en videos/clips.js",
    "<p>El fotograma disponible procede de la FPGA. Los cuatro espacios están preparados para clips aprobados. El reproductor habilita reproducción, pausa y pantalla completa cuando el capítulo tiene archivo local.</p>");

  const { n,valid,rmse,proc } = pilot;
  add("resultados","Resultados físicos del piloto",group[5],"Candidato mejorado · 100 peticiones · comparación con los criterios propuestos.",
    `<div class="metrics">
    <div><div class="metric-label">K1 · RMSE ANGULAR</div><div class="num">${f(rmse,3)}°</div><p class="minor">${valid} evaluables · criterio ≤ 1,00°</p></div>
    <div><div class="metric-label">K2 · ACTITUD VÁLIDA</div><div class="num">${valid} %</div><p class="minor">${valid}/${n} · criterio ≥ 80 %</p></div>
    <div><div class="metric-label">K3 · MÁXIMO OBSERVADO</div><div class="num">${f(proc.max,3)} ms</div><p class="minor">Media ${f(proc.mean,3)} ms · criterio ≤ 5,00 ms</p></div></div>
    <div class="slide-tools" data-tabs="result">${button("Latencia",'data-show="latency" aria-pressed="true"')}${button("Error angular",'data-show="error" aria-pressed="false"')}${button("Validez",'data-show="validity" aria-pressed="false"')}</div>
    <div class="chart-layout"><figure><div class="chart" id="pilot-hist"></div><figcaption id="hist-caption"></figcaption></figure><figure><div class="chart" id="pilot-poses"></div><figcaption id="pose-caption">Poses reales · selecciona un punto para inspeccionarlo.</figcaption></figure></div>
    <p class="minor annotated raster-note">Los tres indicadores alcanzan los valores propuestos en este piloto. El dictamen formal queda pendiente.</p>`,
    `Fuente · ${link("Lote_G5_100_20261126_183816_142016.jsonl",evidenceFile("Datos/Lote_G5_100_20261126_183816_142016.jsonl"))} · procesamiento calculado a partir de los ciclos`,
    "<p>Se recalculó RMSE de los errores angulares registrados, el porcentaje sobre todas las peticiones y los milisegundos desde los ciclos por etapa. El RMSE global se compara con el umbral K1. El error máximo individual es 1,341°. En K3 se contrastan los 100 tiempos con el umbral por toma.</p>");

  const changed = ensayos.after.map((r,i)=>r.valida && !ensayos.before[i].valida ? ensayos.before[i].foto : null).filter(Boolean);
  const stageNames=["Centroides","Identificación","TRIAD"];
  const resources=["LUT","FF","BRAM","DSP"];
  add("evolucion","Evolución y caracterización FPGA",group[5],"Comparación pareada, implementación a 125 MHz y repetibilidad del procesamiento.",
    `<div class="slide-tools" data-tabs="evolution">${button("Optimización",'data-show="optimization" aria-pressed="true"')}${button("Recursos y timing",'data-show="hardware" aria-pressed="false"')}${button("Latencia y XSim",'data-show="repeat" aria-pressed="false"')}${button("Adquisición",'data-show="capture-time" aria-pressed="false"')}</div>
    <div data-panel="optimization" data-group="evolution" class="twocol"><div><div class="num large">${base.valid} → ${pilot.valid}</div><h3>Actitudes válidas por 100 poses</h3><div id="pair-outcome"></div></div><div class="stack">
      ${kv([["Identificación","Tolerancia de cuerda +25 %, precalculada en la ROM."],["TRIAD","Límite de residuo cuadrático: 65 536 → 95 000."],["Piloto físico",`Cinco recuperaciones, cero regresiones. Fotos base ${changed.join(", ")}.`]])}
      <p class="minor">XSim recuperó 6 de 21 fallos previos con los centroides guardados. La repetición física recuperó cinco poses con imágenes nuevas.</p></div></div>
    <div data-panel="hardware" data-group="evolution" class="twocol" hidden><div class="stack"><h3>Utilización · diseño colocado</h3><div class="bars">${fpga.resources.map(([used,total,pct],i)=>`<div class="bar-row"><span>${resources[i]}</span><span class="bar"><b style="width:${pct}%"></b></span><span>${f(pct,2)} %</span></div>`).join("")}</div>
      <p class="minor">${fpga.resources.map(([u,t],i)=>`${resources[i]} ${f(u,Number.isInteger(u)?0:1)}/${f(t,0)}`).join(" · ")}</p></div>
      <div class="stack"><h3>Timing posruteo optimizado</h3><div class="num">+${f(fpga.setup,3)} ns</div><p class="minor">WNS · desde ${f(fpga.routedSetup,3)} ns antes de optimización física</p><div class="num q">+${f(fpga.hold,3)} ns</div><p class="minor">WHS · 0 endpoints en fallo de setup y hold</p></div></div>
    <div data-panel="repeat" data-group="evolution" class="twocol" hidden><div class="stack"><h3>Dispersión entre tomas físicas</h3><table class="compact-table"><thead><tr><th>Etapa</th><th>Media ms</th><th>s · 100</th><th>s · 84</th></tr></thead><tbody>${pilot.stages.map((s,i)=>`<tr><td>${stageNames[i]}</td><td class="numcell">${f(s.mean,5)}</td><td class="numcell">${f(s.sd,5)}</td><td class="numcell">${f(pilot.validStages[i].sd,5)}</td></tr>`).join("")}</tbody></table>
      <p class="minor">Total ${f(proc.min,3)}–${f(proc.max,3)} ms · s = ${f(proc.sd,3)} ms. Identificación concentra la variación.</p></div>
    <div class="stack"><h3>5 imágenes × 5 repeticiones XSim</h3><table class="compact-table"><thead><tr><th>Foto</th><th>Tiempo ms</th><th>Desv. ciclos</th></tr></thead><tbody>${repeat.map(r=>`<tr><td>${r.foto}</td><td class="numcell">${f(r.total_ms,6)}</td><td class="numcell">${r.desviacion_muestral_ciclos}</td></tr>`).join("")}</tbody></table>
    <p class="minor">Ciclos y cuaternión iguales a la Arty para esas cinco imágenes.</p></div></div>
    <div data-panel="capture-time" data-group="evolution" class="split" hidden><figure><h3>Duración de adquisición</h3>${acquisitionPeriods(pilot.capturePeriods)}
    <figcaption>Tomas agrupadas por múltiplo aproximado de 133,28 ms.</figcaption></figure><div class="stack">
    <div class="num">${f(pilot.capture.mean,2)} ms</div><p class="minor">Promedio del contador de adquisición · ${pilot.images}/${pilot.n} imágenes completas.</p>
    <p>Máximo observado ${f(pilot.capture.max,2)} ms. Los saltos son consistentes con el avance a cuadros posteriores.</p>
    <p class="minor annotated">La espera inicial hasta VSYNC se mide aparte. Queda pendiente registrar la causa de cada descarte.</p>
    </div></div><div class="print-summary proof-line">
    <p class="minor">Recursos colocados · ${fpga.resources.map(([, ,pct],i)=>`${resources[i]} ${f(pct,2)} %`).join(" · ")}</p>
    <p class="minor">Timing a 125 MHz · WNS +${f(fpga.setup,3)} ns · WHS +${f(fpga.hold,3)} ns.</p>
    <p class="minor">Media por etapa · ${pilot.stages.map((s,i)=>`${stageNames[i]} ${f(s.mean,5)} ms`).join(" · ")}</p>
    <p class="minor">XSim · 5 imágenes, 5 repeticiones por imagen. La salida y los ciclos coinciden con la Arty en los cinco casos.</p>
    </div>`,
    `Fuentes · ${link("lotes y nota de optimización")} · Vivado y resumen XSim local`,
    "<p>Las cinco poses recuperadas se identifican con la numeración de las fotos base. Las mediciones de hardware, la caracterización posruteo y la simulación son evidencias diferentes. El experimento XSim reproduce mismos píxeles desde el mismo estado. Demuestra repetibilidad en esos casos. Una cota de peor caso sigue pendiente.</p>");

  add("estado","Estado de la investigación",group[5],"El piloto sustenta la viabilidad preliminar del procesamiento en PL dentro del banco ensayado.",
    `<div class="twocol"><div class="stack"><h3>Evidencia disponible</h3>${kv([["Implementación","Cadena QVGA → cuaternión operativa y timing cerrado a 125 MHz."],["Resultados","Dos lotes emparejados, tres LAP documentados y repetición XSim ciclo a ciclo."],["Adquisición",`Media ${f(pilot.capture.mean,2)} ms. ${pilot.capturePeriods[1]}/100 cerca de un período, ${pilot.capturePeriods[1]+pilot.capturePeriods[2]}/100 cerca de dos o menos.`]])}
    <p class="minor">Adquisición medida desde el inicio de lectura. La espera inicial de VSYNC y UART quedan fuera de ese contador.</p></div>
    <div class="stack"><h3>Trabajo pendiente</h3>${kv([["Criterios","Confirmar alcance de aceptación con el asesor. Ejecutar el factorial si se requiere."],["Temporización","Justificar cota de peor caso del RTL. Caracterizar descartes y plazo de adquisición."],["Trazabilidad","Completar actas y añadir videos autorizados."]])}
    <span class="status-pill">Alcance experimental controlado · Arty Z7-10</span></div></div>`,
    `Fuentes · ${link("Avance experimental y LAP en el repositorio")} · resultados del piloto y XSim`,
    "<p>Las 100 peticiones del candidato entregaron imagen. Entre las 16 actitudes inválidas, 15 quedaron sin coincidencias y una registró ocho coincidencias con rechazo de actitud. La adquisición llegó a 1 066,24 ms en el contador observado. El proyecto puede documentar el desempeño constatado. La formalización de aceptación y la cota temporal del RTL son trabajos con evidencias distintas.</p>");

  window.deck = deck;
})();
