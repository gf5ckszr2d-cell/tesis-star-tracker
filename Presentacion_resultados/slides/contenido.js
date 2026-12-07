(() => {
  const { f, flow, signals, bench, captureTimeline, angleComparison, acquisitionPeriods } = fig;
  const { pilot, example, fpga, reconstruction } = ensayos;
  const optics=example.escena.optics;
  const [cx,cy]=reconstruction.centerQ8.map(value=>value/256);
  const source = "https://github.com/gf5ckszr2d-cell/tesis-star-tracker/tree/6e461ea06bc5db9af36dce2a8ebf93a1458c5dca/Documentacion/Ensayos_G5";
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
  add("portada","Portada",group[0],"","","<span>Avance de tesis · Ingeniería Mecatrónica · Ensayos</span><button type='button' id='cover-details'>Más detalles</button>",
    "<p>El ensayo con el banco óptico G5 y la Arty Z7-10 evalúa la concordancia angular, la proporción de soluciones válidas y el tiempo de procesamiento en 216 solicitudes factoriales y 100 complementarias.</p>",
    `<div class="cover-grid"><div><div class="eye">Presentación de resultados</div><h1>${thesis}</h1>
      <p class="byline"><strong>Alexander Bolivar Huachaca</strong><br>Asesora · Magistrada Ángela Michelle Rendón García</p></div>
      <figure><div id="hero-figure"></div><figcaption>Patrón de 48 fuentes · huella óptica del entorno G5</figcaption></figure></div>`);

  add("arquitectura","De la imagen al cuaternión",group[0],"",
   `<figure id="architecture-circuit"></figure><div class="arch-summary proof-line"><div><h3 id="arch-title">Adquisición</h3><p id="arch-detail" aria-live="polite"></p></div>
   <div class="arch-actions"><button id="arch-motion" type="button">Pausar ciclo</button><button id="arch-more" type="button">Más detalles</button></div></div>`,
   "Fuente RTL · top_star_tracker, top_captura_centroide, captura y bloques de identificación y TRIAD",
   "<p>La reconstrucción y la identificación corresponden a estados sucesivos del mismo bloque VHDL. La BRAM separa la captura del procesamiento. El bloque de salida serializa los resultados.</p>");

  add("adquisicion","Captura íntegra en BRAM",group[0],"OV7670 · QVGA 320 × 240 · transferencia YUV 4:2:2 · 76 800 bytes de luminancia.",
    `<div class="split"><div><figure>${signals()}<figcaption>Cronograma ilustrativo de señales y posiciones de bytes.</figcaption></figure>
    ${kv([["Entrada","XCLK/SCCB configuran la cámara. PCLK, VSYNC y HREF delimitan los datos."],["Control","FSM valida longitud de línea y cuadro antes de publicar en BRAM."]])}</div>
    <figure class="surface"><img class="camera-image" width="320" height="240" src="assets/captura-piloto.png" alt="Luminancia registrada en la toma 01"><figcaption class="frame-label"><span>Imagen Y8 real</span><span>Toma 01</span></figcaption></figure></div>`,
    "Fuente · captura.vhd, bram_imagen.vhd y toma 01",
    "<p>Mostrar el bus YUV como alternancia entre luminancia y crominancia. El RTL muestrea el bus y detecta PCLK con señales registradas en el dominio de 125 MHz. La FSM puede esperar otro cuadro si descarta uno incompleto. La foto corresponde a una toma con medición individual disponible.</p>");

  add("centroides","De luminancia a coordenadas",group[0],"El detector recorre la BRAM, asocia píxeles vecinos y calcula un centro ponderado por luminancia.",
    `<div class="split"><div><div id="pixel-grid"></div><div class="slide-tools"><label for="threshold">Umbral Y</label><input id="threshold" type="range" min="10" max="190" value="45" step="1"><output id="threshold-value" for="threshold">45</output>
    ${button("Máscara",'id="mask" aria-pressed="true"')} ${button("Centroide",'id="centroid" aria-pressed="true"')}</div><figcaption>Recorte Y8 real · umbral 45 en RTL · cálculo demostrativo local</figcaption></div>
    <div class="stack">${math("x_c=\\frac{\\sum_i x_iY_i}{\\sum_i Y_i},\\quad y_c=\\frac{\\sum_i y_iY_i}{\\sum_i Y_i}")}
    ${flow("cent-flow",[["Umbral","Y y posición"],["Agrupar","s₀ · sₓ · sᵧ"],["Dividir","8 bits fracc."]])}
    ${kv([["Hardware","Etiquetas 8-conectadas, acumuladores y divisiones secuenciales."],["Salida","XY subpíxel, área e intensidad en lista indexada de hasta 64."]])}<p id="pixel-readout" class="readout" aria-live="polite"></p></div></div>`,
    "Fuente RTL · umbral_posicion, agrupar_pixeles, calcular_centroides y lista_estrellas",
    "<p>La cuadrícula reproduce niveles Y de un recorte de la toma 01. El detector de cuadro completo usa agrupación, filtros y aritmética entera con ocho bits fraccionales.</p>");

  add("geometria","Del centroide al rayo observado",group[0],"Reconstrucción geométrica · modelo pinhole y normalización por LUT en la FPGA.",
    `<div class="split"><figure><div id="pinhole-figure"></div><div class="slide-tools"><label for="geometry-centroid">Toma 01</label><select id="geometry-centroid" aria-label="Centroide de la toma 01"></select></div><figcaption>Proyección esquemática de un centroide registrado.</figcaption></figure>
    <div class="stack">${math("\\mathbf p=\\left[\\frac{u-c_x}{f_x},\\frac{v-c_y}{f_y},1\\right]^{\\mathsf T},\\quad \\hat{\\mathbf b}=\\frac{\\mathbf p}{\\lVert\\mathbf p\\rVert}")}
    ${kv([["Punto principal",`cₓ = ${f(cx,1)} px · cᵧ = ${f(cy,1)} px`],["Focales",`fₓ = ${f(optics.focalX,1)} px · fᵧ = ${f(optics.focalY,1)} px`],["LUT",`512 entradas · 1/√(1 + r²) · salida Q15`]])}
    <div class="readout" id="geometry-point"></div><div class="readout" id="geometry-ray" aria-live="polite"></div></div></div>
    <p class="minor annotated raster-note">Geometría del G5 → 48 rayos de referencia y ROM de pares · proyección del patrón para el ensayo.</p>`,
    "Fuentes · identificar_estrellas.vhd, normalizacion_rayos_g5_pkg.vhd, ROM G5 y captura 01",
    "<p>El generador proyecta las fuentes del panel curvo con la geometría de 190 mm y las focales calibradas. La ROM almacena direcciones de referencia. Para cada centroide seleccionado, el RTL centra y escala las coordenadas Q8, forma el índice radial y aplica el coeficiente de la LUT. El ejemplo reproduce el redondeo entero del RTL. Los rayos de ambas procedencias se comparan en identificación.</p>");

  add("identificacion","Identificación por geometría",group[0],"Los rayos observados se comparan con el catálogo de 48 direcciones de referencia.",
    `<div class="split"><div id="id-diagram"></div><div class="stack">${math("d^2_{ij}=\\lVert \\hat u_i-\\hat u_j\\rVert^2")}
    <p>Correspondencias de la toma 01 y cuerda entre rayos del catálogo.</p><div class="pair-list" id="pair-list"></div><div class="readout" id="pair-readout" aria-live="polite"></div>
    ${kv([["FSM","Forma rayos en punto fijo, busca por cuerda ancla, prueba hipótesis y elige por coincidencias y error."],["Salida","Índice observado ↔ ID de catálogo. Ocho asociaciones en la toma ilustrada."]])}</div></div>`,
    "Fuente RTL · identificar_estrellas y ROM de catálogo y pares G5 · asociaciones de la toma 01",
    "<p>El identificador calcula cuerdas cuadradas entre rayos. Usa la cuerda ancla y los intervalos de la ROM de pares para evaluar correspondencias. La interacción usa los resultados registrados y los vectores de referencia de la ROM.</p>");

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

  add("kpi","Indicadores del ensayo",group[1],"Tres criterios: RMSE ≤ 1°, disponibilidad ≥ 90 % y procesamiento ≤ 10 ms.",
    `<table class="kpi-table"><thead><tr><th>Indicador / exigencia</th><th>Qué mide</th><th>Criterio documentado</th></tr></thead><tbody>
    <tr><td>K1 · Exactitud<br><small>RF-06 · EF-06</small></td><td>Discrepancia frente a la pose nominal del G5; aceptación exige referencia comprobada.</td><td><span class="num">≤ 1,00°</span><br>RMSE · LAP-01</td></tr>
    <tr><td>K2 · Disponibilidad<br><small>RF-01 · RF-05 · RF-06</small></td><td>Bandera interna por solicitud; LAP-02 exige además contraste de asociaciones.</td><td><span class="num">≥ 90 %</span><br>Global · LAP-02</td></tr>
    <tr><td>K3 · Latencia<br><small>RF-07 · EF-05</small></td><td>Tiempo desde imagen completa en BRAM hasta resultado TRIAD.</td><td><span class="num">≤ 10,00 ms</span><br>Por toma evaluable · LAP-03</td></tr></tbody></table>
    <p class="minor annotated raster-note">Criterios aprobados de la tesis · distinguir valor observado y aceptación integral.</p>`,
    `Fuente · ${link("Tesis · criterios y DOE final",evidenceFile("DoE_02/Resultado_final/README.md"))}`,"<p>K1 usa la referencia angular del generador. K2 cuenta las actitudes válidas sobre el total de peticiones. K3 evalúa el intervalo posterior a la captura.</p>");

  function lapRows(fields) {
    return `<div class="lap-register"><h3>Registro por corrida</h3>
    <table class="compact-table"><thead><tr><th scope="col">Corrida</th><th scope="col">X (°)</th><th scope="col">Y (°)</th><th scope="col">Z (°)</th>${fields.map(name=>`<th scope="col">${name}</th>`).join("")}</tr></thead>
    <tbody>${ensayos.after.slice(0,3).map(r=>{const values=fields[0]==="Error (°)"?[`${f(r.error,3)}°`,`R${String(r.n).padStart(3,"0")}`]:fields[0]==="Validez"?[r.valida?"Marcada válida":"Inválida",r.coincidencias]:[...r.stages,f(r.ms,3)];return `<tr><th scope="row">R${String(r.n).padStart(3,"0")}</th><td>${r.pose.pitch}</td><td>${r.pose.yaw}</td><td>${r.pose.roll}</td>${values.map(value=>`<td>${value}</td>`).join("")}</tr>`;}).join("")}</tbody></table>
    <p class="minor">DoE-02 final · 36 poses × 6 réplicas = 216 solicitudes ejecutadas.</p></div>`;
  }

  add("lap-01","LAP-01 · Exactitud angular",group[2],"Comparar dos cuaterniones normalizados, expresados en el mismo marco.",
    `<div class="protocol-layout"><div class="stack">
    <figure>${angleComparison()}</figure>
    <div class="lap-formulas">${math("e_i=\\frac{360}{\\pi}\\arccos\\!\\bigl(\\min(1,|q_{ref,i}\\cdot q_{FPGA,i}|)\\bigr)")}
    ${math("\\mathrm{RMSE}=\\sqrt{\\frac{1}{n_v}\\sum_i e_i^2}")}</div>
    <span class="protocol-key">Criterio LAP · RMSE ≤ 1,00°</span></div>
    ${lapRows(["Error (°)","Evidencia"])}</div>`,
    `Fuente · ${link("Protocolo LAP-01 en Drive","https://drive.google.com/file/d/1DcBpGmBuXAbTsb8qmVQ69a30H3eOcCMQ/view?usp=drivesdk")}`,
    "<p>El valor absoluto hace equivalentes q y −q. Los dos cuaterniones se expresan en el mismo marco y se normalizan. El RMSE se calcula con los errores angulares registrados frente a la referencia del G5.</p>");

  add("lap-02","LAP-02 · Actitudes válidas",group[2],"La unidad de análisis es cada petición ejecutada, con su resultado y su estado.",
    `<div class="protocol-layout"><div class="stack">
    ${flow("lap2-flow",[["Petición","pose confirmada"],["Recepción","imagen y estado"],["Clasificación","válida o incidente","tdata"]])}
    ${math("K_2=100\\;\\frac{N_{\\text{actitudes válidas}}}{N_{\\text{peticiones ejecutadas}}}")}
    <div class="rail lap-validity"><span class="chip data">Válida</span><fieldset><legend>Inválida</legend><div class="rail"><span>Sin imagen</span><span>Sin respuesta</span><span>Actitud inválida</span></div></fieldset></div>
    <span class="protocol-key">Meta actual · ≥ 90 %</span></div>
    ${lapRows(["Validez","Coincidencias"])}</div>`,
    `Fuente · ${link("Protocolo LAP-02 en Drive","https://drive.google.com/file/d/1n05LaWBMHW_THwlT494cA1oCSLmhWisd/view?usp=drivesdk")}`,
    "<p>El indicador cuenta la bandera de validez de la PL. Las peticiones sin imagen o sin solución permanecen en el total. El DoE-02 registró 216 solicitudes en seis rondas. Se observaron 216 banderas válidas; el contraste externo exigido por LAP-02 sigue limitado.</p>");

  add("lap-03","LAP-03 · Latencia de procesamiento",group[2],"La ventana de K3 comienza al disponer del cuadro y termina al finalizar TRIAD.",
    `<div class="protocol-layout"><div class="stack"><figure>${captureTimeline()}</figure>
    ${math("t_{\\mathrm{PL}}\\,[\\mathrm{ms}]=10^3\\frac{C_{cent}+C_{id}+C_{triad}}{f_{\\mathrm{clk}}}")}
    <p class="minor">C · ciclos por etapa. Frecuencia de reloj · 125 MHz.</p>
    <span class="protocol-key">Criterio LAP · ≤ 10,00 ms por toma verificable</span>
    <p class="minor">10,00 ms equivalen a 1 250 000 ciclos. El límite diagnóstico del software fue 5 ms.</p></div>
    ${lapRows(["Ciclos cent.","Ciclos ID","Ciclos TRIAD","Tiempo (ms)"])}</div>`,
    `Fuente · ${link("Protocolo LAP-03 en Drive","https://drive.google.com/file/d/1eBFsxjji4jGGknAYGp-pKebK-L3texEP/view?usp=drivesdk")}`,
    "<p>Ocho nanosegundos por ciclo a 125 MHz. La ventana K3 comprende centroide, reconstrucción geométrica e identificación en su contador común, y TRIAD. Se reporta cuántas peticiones tuvieron una medición disponible.</p>");

  add("doe-02","Diseño experimental · DoE-02",group[2],"Matriz factorial confirmatoria ejecutada el 6 de diciembre de 2026.",
    `<div class="split"><table class="compact-table doe-levels"><thead><tr><th>Eje</th><th>Factor</th><th>Niveles de giro</th></tr></thead><tbody>
    <tr><th scope="row">X</th><td>Pitch</td><td>−15°, 0°, +15°</td></tr>
    <tr><th scope="row">Y</th><td>Yaw</td><td>−24°, 0°, +24°</td></tr>
    <tr><th scope="row">Z</th><td>Roll</td><td>0°, 90°, 180°, 270°</td></tr>
    </tbody></table><div class="stack"><div class="num">216</div><h3>Solicitudes ejecutadas</h3><p>36 poses × 6 réplicas, una por pose en cada ronda.</p><p class="minor">Orden aleatorio reproducible · una matriz común para los tres LAP.</p></div></div>
    <p class="minor annotated raster-note">La tasa de actitudes válidas dimensiona el lote. Se registran error angular, validez y tiempo de procesamiento.</p>`,
    "Fuente · Documentacion/Ensayos_G5/DoE_02/Resultado_final · matriz y registros",
    "<p>El DOE final comprende 36 orientaciones nominales y seis capturas nuevas por pose, en seis rondas aleatorizadas con semilla 261126. Las 216 solicitudes no son orientaciones independientes.</p>");

  add("doe","Orientaciones del ensayo físico",group[2],"La campaña complementaria registró 100 orientaciones pseudoaleatorias el 6 de diciembre de 2026.",
    `<div class="split"><div class="stack"><div class="num large">${ensayos.complementary.length}</div><h3>Orientaciones registradas</h3>
    ${flow("doe-flow",[["Pose XYZ","estímulo G5"],["Captura","luminancia QVGA"],["STQ3","actitud · ciclos","tdata"]])}
    <h3>Resultados de la campaña complementaria</h3>
    ${math("p_f=100\\,\\frac{99}{100}=99\\,\\%")}
    <p class="minor">99 respuestas marcadas válidas · RMSE nominal 0,840° en 99 estimaciones · máximo post-BRAM 4,559 ms. P052: rechazo sin coincidencias.</p></div>
    <figure><div class="chart" id="paired-poses"></div><figcaption>Pitch y yaw registrados · el color codifica roll</figcaption></figure></div>`,
    `Fuente · ${link("Campaña complementaria del 6 de diciembre",evidenceFile("Piloto_aleatorio_100/corridas.jsonl"))}`,
    "<p>El gráfico muestra las 100 poses de la campaña complementaria. P052 recibió imagen íntegra, detectó nueve centroides y terminó sin cuaternión por ausencia de coincidencias; permanece en el denominador y no recibe error angular cero.</p>");

  add("banco","Banco experimental G5",group[3],"Se rota el estímulo digital con monitor y cámara fijos.",
    `<div class="slide-tools" data-tabs="banco">${button("Vista superior",'data-show="planta" aria-pressed="true"')}${button("Vista frontal",'data-show="frente" aria-pressed="false"')}</div>
    <figure data-panel="planta" data-group="banco">${bench(optics)}</figure>
    <div data-panel="frente" data-group="banco" hidden><figure id="bench-front"></figure><div class="slide-tools">${button("Pausar giro",'id="bench-motion"')}<span class="readout" id="bench-angles"></span></div></div>`,
    "Fuente · geometría del generador G5 y metadatos de la toma 01",
    "<p>El modelo del banco usa 190 mm entre cámara y pantalla. Los ejes Xm y Zm corresponden al monitor y Xc/Zc al marco de cámara en planta. El monitor recibe el estímulo digital y la Arty procesa la captura de la OV7670.</p>");

  add("generador","Patrón del entorno G5",group[3],"48 fuentes fijas de referencia · semilla 530 · patrón concentrado v4.",
    `<div class="gen-grid"><div class="stack"><div class="screen-layout"><figure><div id="pattern-monitor"></div><figcaption>Monitor G5 · huella fija</figcaption></figure>
    <figure><canvas class="optic preview" id="pattern-preview" width="320" height="240" aria-label="Vista QVGA calculada"></canvas><figcaption>Proyección QVGA</figcaption></figure></div>
    <div class="slide-tools vertical" id="pose-controls">
    <label for="pitch">X · Pitch <input id="pitch" type="range" min="-17.69" max="17.38" step=".01" value="0"><output for="pitch"></output></label>
    <label for="yaw">Y · Yaw <input id="yaw" type="range" min="-24" max="24" step=".01" value="0"><output for="yaw"></output></label>
    <label for="roll">Z · Roll <input id="roll" type="range" min="0" max="360" step=".01" value="0"><output for="roll"></output></label></div>
    <div class="slide-tools">${button("Pose cero",'id="pose-zero"')}${button("Pose de la toma 01",'id="pose-real"')}${button("Animar giro",'id="pose-motion"')}<output id="visible-stars"></output></div></div>
    <div class="stack">
    <p>El patrón pseudoaleatorio distribuye 48 fuentes reproducibles. La escena gira en X, Y y Z. La cámara solo ve las estrellas que entran en su encuadre fijo.</p>
    <p class="minor">Modelo del banco · ${optics.distanceMm} mm · fₓ ${f(optics.focalX,1)} px · fᵧ ${f(optics.focalY,1)} px</p><div class="readout q" id="generator-q" aria-live="polite"></div>
    <p class="minor">q de referencia · giro activo (w, x, y, z)</p>
    <a class="chip" href="laboratorio/patron_sintetico.html?v=registro-g5" target="_blank" rel="noopener">Abrir plataforma</a>
    <div id="generator-video"></div></div></div>`,
    "Fuente · patron_concentrado.js, central_pattern.js, patron_rotacion.js y raster original del G5",
    "<p>Se reutilizan los algoritmos originales de generación, rotación, proyección y raster. La vista de cámara usa la huella fija y el muestreo bilineal del generador. El cuaternión usa la convención de giro activo del banco, conjugada cuando se requiere llevarlo al marco de comparación del RTL. La vista es un cálculo geométrico.</p>");

  const take=ensayos.demo;
  const axes=[["X","pitch","x"],["Y","yaw","y"],["Z","roll","z"]];
  const [w,x,y,z]=example.cuaternion.map((q,i)=>(i?-q:q)/Math.hypot(...example.cuaternion));
  const deg=180/Math.PI;
  const estimate={
    x:Math.asin(Math.max(-1,Math.min(1,2*(y*z+w*x))))*deg,
    y:Math.atan2(2*(x*z-w*y),1-2*(x*x+y*y))*deg,
    z:(Math.atan2(2*(x*y-w*z),1-2*(x*x+z*z))*deg+360)%360,
  };
  add("videos","Toma de prueba",group[4],`Toma ilustrativa del piloto · imagen Y8 registrada por la Arty Z7-10.`,
    `<div class="video-grid"><figure class="surface"><div class="clip-screen">
    <img src="assets/captura-piloto.png" width="320" height="240" alt="Imagen Y8 de la toma 01"><span class="media-mark">Captura registrada · toma ${take.foto}</span></div>
    <figcaption class="frame-label">Luminancia Y8 · 320 × 240 px</figcaption></figure>
    <div class="stack"><table class="compact-table"><thead><tr><th>Eje</th><th>Referencia G5</th><th>Medido por FPGA</th><th>Error</th></tr></thead><tbody>
    ${axes.map(([label,key,out])=>`<tr><td>${label}</td><td>${f(take.pose[key],2)}°</td><td>${f(estimate[out],3)}°</td><td>${f(example.comparacion.error_ejes[out],3)}°</td></tr>`).join("")}</tbody></table>
    ${kv([["Validez",take.valida?"Actitud válida":"Actitud inválida"],["Error angular",`${f(take.error,3)}°`],["Procesamiento",`${f(take.ms,3)} ms`]])}
    <p class="minor">Captura ${f(take.captura/125000,3)} ms · total hasta actitud ${f(take.captura/125000+take.ms,3)} ms.</p>
    <p class="minor">Centroides ${f(take.stages[0]/125000,3)} ms · identificación ${f(take.stages[1]/125000,3)} ms · TRIAD ${f(take.stages[2]/125000,3)} ms.</p>
    <div id="video-chapters" class="video-chapters" aria-label="Videos de demostración"></div></div></div>`,
    "Fuente · imagen Y8 y registro de la toma 01",
    "<p>Los ángulos medidos se obtienen del cuaternión registrado. El error global compara orientaciones. El tiempo K3 suma los ciclos de centroides, identificación y TRIAD.</p>");

  const { n,valid,rmse,proc } = pilot;
  add("resultados","Resultados del ensayo físico",group[5],`DOE final G5 · ${n} solicitudes registradas · 6 de diciembre de 2026.`,
    `<div class="metrics">
    <div><div class="metric-label">K1 · RMSE NOMINAL</div><div class="num">${f(rmse,3)}°</div><p class="minor">${valid} evaluables · criterio ≤ 1,00°</p></div>
    <div><div class="metric-label">K2 · BANDERA VÁLIDA</div><div class="num">${f(100*valid/n,0)} %</div><p class="minor">${valid}/${n} · meta ≥ 90 % · <strong>Bandera interna</strong></p></div>
    <div><div class="metric-label">K3 · MÁXIMO OBSERVADO</div><div class="num">${f(proc.max,3)} ms</div><p class="minor">Media ${f(proc.mean,3)} ms · criterio ≤ 10,00 ms</p></div></div>
    <div class="slide-tools" data-tabs="result">${button("Latencia",'data-show="latency" aria-pressed="true"')}${button("Error angular",'data-show="error" aria-pressed="false"')}${button("Validez",'data-show="validity" aria-pressed="false"')}</div>
    <div class="chart-layout"><figure><div class="chart" id="pilot-hist"></div><figcaption id="hist-caption"></figcaption></figure><figure><div class="chart" id="pilot-poses"></div><figcaption id="pose-caption">Poses del ensayo físico.</figcaption></figure></div>
    <p class="minor annotated raster-note">DOE final · 144/216 discrepancias ≤ 1° (66,67 %). K1 evalúa el RMSE global.</p>`,
    `Fuente · ${link("DOE final · corridas.jsonl",evidenceFile("DoE_02/Resultado_final/corridas.jsonl"))} · procesamiento calculado a partir de los ciclos`,
    "<p>RMSE nominal 0,838652° sobre las 216 discrepancias, sin excluir errores superiores a 1°. Máximo individual 1,308049°. Las 216 banderas válidas no acreditan por sí solas la validez externa de LAP-02. El procesamiento máximo observado fue 4,503 ms, bajo el presupuesto académico de 10 ms; se excluyen adquisición y comunicación externa.</p>");

  const stageNames=["Centroides","Geometría e identificación","TRIAD"];
  const resources=["LUT","FF","BRAM","DSP"];
  add("evolucion","Caracterización de la FPGA",group[5],"Implementación a 125 MHz y repetibilidad del procesamiento.",
    `<div class="slide-tools" data-tabs="evolution">${button("Recursos y timing",'data-show="hardware" aria-pressed="true"')}${button("Latencia y XSim",'data-show="repeat" aria-pressed="false"')}${button("Adquisición",'data-show="capture-time" aria-pressed="false"')}</div>
    <div data-panel="hardware" data-group="evolution" class="twocol"><div class="stack"><h3>Utilización · diseño colocado</h3><div class="bars">${fpga.resources.map(([used,total,pct],i)=>`<div class="bar-row"><span>${resources[i]}</span><span class="bar"><b style="width:${pct}%"></b></span><span>${f(pct,2)} %</span></div>`).join("")}</div>
      <p class="minor">${fpga.resources.map(([u,t],i)=>`${resources[i]} ${f(u,Number.isInteger(u)?0:1)}/${f(t,0)}`).join(" · ")}</p></div>
      <div class="stack"><h3>Timing posruteo</h3><div class="num">+${f(fpga.setup,3)} ns</div><p class="minor">WNS · margen de setup</p><div class="num q">+${f(fpga.hold,3)} ns</div><p class="minor">WHS · margen de hold</p></div></div>
    <div data-panel="repeat" data-group="evolution" class="twocol" hidden><div class="stack"><h3>Dispersión entre tomas físicas</h3><table class="compact-table"><thead><tr><th>Etapa</th><th>Media ms</th><th>s · DOE 216</th><th>s · Aleatoria 100</th></tr></thead><tbody>${pilot.stages.map((s,i)=>`<tr><td>${stageNames[i]}</td><td class="numcell">${f(s.mean,5)}</td><td class="numcell">${f(s.sd,5)}</td><td class="numcell">${f(ensayos.complementaryStats.stages[i].sd,5)}</td></tr>`).join("")}</tbody></table>
      <p class="minor">Total ${f(proc.min,3)}–${f(proc.max,3)} ms · s = ${f(proc.sd,3)} ms. Identificación concentra la variación.</p></div>
    <div class="stack"><h3>Simulación XSim</h3><p>Repeticiones múltiples con imágenes registradas.</p><p>Validación por simulación de la cadena completa.</p></div></div>
    <div data-panel="capture-time" data-group="evolution" class="split" hidden><figure><h3>Duración de adquisición</h3>${acquisitionPeriods(pilot.capturePeriods)}
    <figcaption>Tomas agrupadas por múltiplo aproximado de 133,28 ms.</figcaption></figure><div class="stack">
    <div class="num">${f(pilot.capture.mean,2)} ms</div><p class="minor">Promedio del contador de adquisición · ${pilot.images}/${pilot.n} imágenes completas.</p>
    <p>Máximo observado ${f(pilot.capture.max,2)} ms.</p>
    <p class="minor annotated">El contador mide la adquisición desde el inicio de lectura.</p>
    </div></div><div class="print-summary proof-line">
    <p class="minor">Media por etapa · ${pilot.stages.map((s,i)=>`${stageNames[i]} ${f(s.mean,5)} ms`).join(" · ")}</p>
    <p class="minor">XSim · repeticiones con imágenes registradas y validación de la cadena completa.</p>
    </div>`,
    `Fuentes · ${link("DOE final",evidenceFile("DoE_02/Resultado_final/corridas.jsonl"))} · reportes Vivado y resumen XSim`,
    "<p>Vivado informa WNS +0,022 ns y WHS +0,035 ns en los caminos analizados, con cero extremos fallidos. La cobertura parcial de E/S y la ausencia de evidencia CDC limitan la aceptación integral. La ocupación corresponde al bitstream ensayado; la latencia es experimental y no una cota garantizada.</p>");

  add("estado","Evidencia del entorno experimental",group[5],"Determinación de actitud en lógica programable dentro del banco G5.",
    `<div class="twocol"><div class="stack"><h3>Implementación y banco</h3>${kv([["Implementación","Cadena QVGA → cuaternión operativa a 125 MHz."],["Geometría",`Modelo del G5 a ${optics.distanceMm} mm, 48 rayos de referencia y normalización Q15.`],["Adquisición",`${pilot.images}/${pilot.n} imágenes completas · media ${f(pilot.capture.mean,2)} ms desde el inicio de lectura.`]])}</div>
    <div class="stack"><h3>Ensayo físico y simulación</h3>${kv([["Exactitud",`RMSE nominal ${f(rmse,3)}° sobre ${valid} estimaciones; referencia independiente pendiente.`],["Procesamiento",`Media ${f(proc.mean,3)} ms · máximo observado ${f(proc.max,3)} ms.`],["XSim","Repeticiones con imágenes registradas y validación de la cadena completa."]])}
    <span class="status-pill">Implementación demostrada en banco · aceptación integral indeterminada</span></div></div>`,
    `Fuentes · ${link("Registros del entorno G5 y LAP")} · reportes Vivado y XSim`,
    "<p>La cadena se ejecutó en PL en el banco controlado. El RMSE nominal y el tiempo post-BRAM están bajo sus límites numéricos; la aceptación integral permanece indeterminada por las limitaciones de referencia comprobada, contraste de asociaciones y fallas de adquisición.</p>");

  const methods=["banco","generador","doe-02","doe"].map(id=>deck.splice(deck.findIndex(entry=>entry.id===id),1)[0]);
  deck.splice(deck.findIndex(entry=>entry.id==="lap-01"),0,...methods);
  const [hardware]=deck.splice(deck.findIndex(entry=>entry.id==="evolucion"),1);
  deck.push(hardware);
  window.deck = deck;
})();
