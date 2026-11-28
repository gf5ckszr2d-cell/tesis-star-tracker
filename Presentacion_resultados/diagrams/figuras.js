(() => {
  const f = (v, n = 2) => Number(v).toLocaleString("es-ES", { minimumFractionDigits: n, maximumFractionDigits: n, useGrouping: "always" });
  const svg = (w, h, label, html, id = "diagram") => `<svg class="diagram" role="img" aria-label="${label}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg"><defs>
    <marker id="${id}-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" class="arrow-tip"/></marker>
    <pattern id="${id}-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" class="grid" opacity=".5"/></pattern>
    </defs>${html}</svg>`;
  const text = (x,y,label,cls="",anchor="start") => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${label}</text>`;
  const line = (x,y,a,b,cls="bl",extra="") => `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" class="line ${cls}" ${extra}/>`;
  const node = (x,y,w,h,title,sub,cls="") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="node"/>${text(x+w/2,y+h/2-2,title,"strong "+cls,"middle")}${text(x+w/2,y+h/2+22,sub,"label","middle")}`;
  const dot = (x,y,r=4,fill="var(--data)") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const boxes = (items, id) => {
    const width = 700 / items.length - 16;
    return items.map(([a,b,c],i) => {
      const x = 8 + i*(width+16);
      return node(x,24,width,86,a,b,c) + (i < items.length-1 ? line(x+width,67,x+width+14,67,"bl",`marker-end="url(#${id}-arrow)"`) : "");
    }).join("");
  };
  const flow = (id, items) => svg(700,125,"Secuencia "+items.map(x=>x[0]).join(", "),boxes(items,id),id);

  const architectureStages = [
    ["adquisicion","Adquisición","YUV → Y8"],
    ["centroides","Centroides","BRAM → XY"],
    ["geometria","Geometría","XY → rayos"],
    ["identificacion","Identificación","Rayos → IDs"],
    ["actitud","Actitud","TRIAD → q"],
    ["diagnostico","Salida","STY1 … STQ3"],
  ];
  function architecture() {
    const stages = architectureStages.map(([id,a,b],i) => {
      const x=24+i*184;
      return `<g role="button" tabindex="0" aria-label="${a}" aria-pressed="${i===0}" data-stage="${i}" data-detail-target="${id}">${node(x,138,165,98,a,b,i===4?"tq":i===2?"tdata":"tblue")}</g>` +
        (i<architectureStages.length-1?line(x+166,187,x+182,187,"bl",'marker-end="url(#arch-arrow)"'):"");
    }).join("");
    return svg(1140,344,"Arquitectura de la PL y sus enlaces auxiliares",
      `<rect x="7" y="94" width="1126" height="167" rx="8" fill="url(#arch-grid)" stroke="#60A5FA"/>`+
      text(24,122,"ARTY Z7-10 · LÓGICA PROGRAMABLE · 125 MHz","label tblue")+
      node(24,4,201,63,"OV7670","D[7:0] · PCLK")+
      line(124,67,124,93,"bl",'marker-end="url(#arch-arrow)"')+
      stages+
      node(916,277,201,63,"ARM / PC","puente · registro")+
      line(1016,256,1016,276,"bl",'marker-end="url(#arch-arrow)"')+
      line(916,307,240,307,"bl dash")+
      line(240,307,120,259,"bl dash",'marker-end="url(#arch-arrow)"')+
      text(504,331,"Disparo USB → GPIO · BTN1 como entrada manual","label","middle"),"arch").replace('role="img"','role="group"');
  }

  function signals() {
    const rows = [
      ["VSYNC","M115 68H161V41H210V68H642"],
      ["HREF","M115 123H234V96H596V123H642"],
      ["PCLK","M115 178H234"+Array.from({length:9},(_,i)=>`V151H${248+i*40}V178H${274+i*40}`).join("")+"H642"],
    ];
    return svg(680,333,"Cronograma lógico conceptual de captura OV7670",
      `<rect x="112" y="29" width="530" height="205" fill="url(#wave-grid)"/>`+
      rows.map(([label,d],i)=>text(8,64+i*55,label,"label")+ `<path d="${d}" class="line ${i===2?"da":"bl"}"/>`).join("")+
      text(8,231,"D[7:0]","label")+
      ["Y₀","C₀","Y₁","C₁","Y₂","C₀","Y₃","C₁"].map((v,i)=>`<rect x="${234+i*45}" y="200" width="44" height="43" class="node"/>${text(256+i*45,228,v,i%2?"label":"tdata","middle")}`).join("")+
      text(234,270,"Conservar Y · descartar crominancia","label tdata")+
      line(234,282,596,282,"da")+
      text(8,314,"Esperar VSYNC → leer cuadro → validar dimensiones → publicar","label"),"wave");
  }

  function bench({distanceMm, focalX, focalY}) {
    const angle = (pixels, focal) => f(2*Math.atan(pixels/(2*focal))*180/Math.PI,2);
    const stars=[[-118,222],[-87,236],[-62,248],[-19,244],[11,246],[46,245],[93,235],[128,218]];
    return svg(1140,384,"Vista de planta del monitor curvo, la cámara, la Arty y el computador",
      `<rect x="0" y="10" width="1140" height="353" fill="url(#bench-grid)" rx="8" stroke="#2B415B"/>
      <path d="M172 211Q316 312 461 211" class="line rf" style="stroke-width:8"/>
      <path d="M284 251L316 82L349 251Z" class="beam"/>
      <path d="M316 82V251" class="line da dash"/>`+
      stars.map(([x,y])=>dot(316+x,y,4,"var(--ref)")).join("")+
      node(253,14,126,64,"OV7670","Xc · Zc")+
      line(260,81,260,251,"bl dash",'marker-end="url(#bench-arrow)" marker-start="url(#bench-arrow)"')+
      text(162,139,`${distanceMm} mm`,"strong tref")+text(151,162,"cámara–pantalla","label")+
      text(347,140,"FOV del modelo","label tdata")+text(347,161,`${angle(320,focalX)}° H · ${angle(240,focalY)}° V`,"label")+
      text(316,291,"Samsung Odyssey G5","strong","middle")+text(316,318,"Curvatura horizontal 1000R · plano Xm / Zm","label","middle")+
      node(574,32,242,90,"Arty Z7-10","PL · captura y actitud","tblue")+
      node(875,32,237,90,"Computadora","patrón · supervisión")+
      line(379,56,572,56,"bl",'marker-end="url(#bench-arrow)"')+text(474,44,"DVP","label","middle")+
      line(817,77,873,77,"bl",'marker-end="url(#bench-arrow)"')+
      `<path d="M995 123V271H484" class="line rf dash" marker-end="url(#bench-arrow)"/>`+
      text(742,259,"vídeo al monitor · giro digital","label tref","middle")+
      text(575,182,"Geometría del entorno G5","strong")+
      text(575,210,`Calibración · fₓ ${f(focalX,1)} px · fᵧ ${f(focalY,1)} px`,"label tdata")+
      text(575,334,"Esquema en planta · geometría fuera de escala","label"),"bench");
  }

  function captureTimeline() {
    const blocks=[["Adquisición","OV7670",135,""],["Centroides","BRAM disponible",170,"tdata"],["Identificación","estimación de IDs",166,"tdata"],["TRIAD","q o inválida",150,"tq"],["UART","diagnóstico",120,""]];
    let x=7;
    const elements=blocks.map(([name,sub,w,c])=>{const part=node(x,66,w,84,name,sub,c); x+=w+7;return part;}).join("");
    return svg(790,233,"Ventana de LAP 03 desde BRAM hasta resultado TRIAD",
      elements+line(149,46,655,46,"da",'marker-start="url(#lap3-arrow)" marker-end="url(#lap3-arrow)"')+
      text(403,30,"K3 · procesamiento en PL","strong tdata","middle")+
      line(149,153,149,182,"da")+line(655,153,655,182,"da")+
      text(151,208,"D0 · iniciar detección","label tdata")+text(650,208,"D3 · fin de actitud","label tq","end"),"lap3");
  }

  function angleComparison() {
    return svg(700,199,"Dos rotaciones unitarias y su diferencia angular esquemática",
      `<circle cx="127" cy="99" r="72" class="grid"/>
      <ellipse cx="127" cy="99" rx="72" ry="29" class="grid dash"/>
      <path d="M175 70A56 56 0 0 0 152 49" class="line da"/>`+
      line(127,99,198,57,"rf")+line(127,99,167,19,"at")+
      text(203,60,"q ref","label tref")+text(176,24,"q FPGA","label tq")+
      text(184,44,"e","label tdata")+
      line(258,99,313,99,"bl",'marker-end="url(#angle-arrow)"')+
      node(324,51,160,95,"Error angular","por actitud válida","tdata")+
      line(486,99,519,99,"bl",'marker-end="url(#angle-arrow)"')+
      node(530,51,158,95,"RMSE","en el lote","tdata")+
      text(34,189,"Diferencia de orientación","label"),"angle");
  }

  function acquisitionPeriods(counts) {
    const x0=44,y0=168;
    const bars=Object.entries(counts).map(([period,n],i)=>{
      const x=x0+i*73,height=n*1.46;
      return `<rect x="${x}" y="${y0-height}" width="40" height="${height}" fill="${i<2?"var(--data)":"var(--blue)"}" rx="3"/>`+
        text(x+20,y0-height-7,n,"label","middle")+text(x+20,y0+24,period,"label","middle");
    }).join("");
    return svg(650,230,"Tomas agrupadas por múltiplos del período observado de adquisición",
      line(25,y0,630,y0,"grid")+bars+text(630,219,"Múltiplo de ≈133,28 ms","label","end"),"acquisition-periods");
  }
  window.fig = { f,svg,text,line,node,dot,flow,architecture,architectureStages,signals,bench,captureTimeline,angleComparison,acquisitionPeriods };
})();
