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
  const iconStar = (x,y) => `<path transform="translate(${x} ${y})" class="icon-star" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z"/>`;
  const stageIcons = [
    `<path class="icon-muted" d="M67 36 90 27v52L67 69Z"/>
     <g class="icon-beam"><path d="M67 37 93 22v62L67 69Z"/><path d="M74 53h19" class="icon-accent"/></g>
     <rect x="90" y="24" width="33" height="56" rx="4" class="icon-plate"/>
     <g class="icon-result">${iconStar(100,37)}${iconStar(114,54)}${iconStar(101,68)}</g>
     <path class="icon-plate" d="M9 37h11l7-10h23l7 10h14v40H9Z"/>
     <circle cx="46" cy="56" r="14" class="icon-accent"/>
     <circle cx="46" cy="56" r="8" class="icon-muted"/>
     <path class="icon-accent" d="M15 44h7m13 33v10m-13 0h28"/>`,
    `<rect x="16" y="15" width="96" height="75" rx="5" class="icon-plate"/>
     <path class="icon-muted" d="M40 16v73m24-73v73m24-73v73M16 40h96M16 65h96"/>
     <g class="icon-centroid-star">${[[37,36],[78,30],[88,64],[50,71]].map(([x,y])=>iconStar(x,y)).join("")}</g>
     <g class="icon-result icon-accent">${[[37,36],[78,30],[88,64],[50,71]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8"/><path d="M${x-11} ${y}h22m-11-11v22"/>`).join("")}</g>`,
    `<path class="icon-plate" d="M94 15q-22 37 0 73l12-6q-19-31 0-62Z"/>
     <path class="icon-muted" d="M17 54h78M49 81V23M45 29l4-6 4 6"/>
     <g class="icon-result icon-accent"><path d="M34 54 98 29M34 54h62m-62 0 65 20"/></g>
     ${iconStar(98,29)}${iconStar(96,54)}${iconStar(99,74)}
     <rect x="10" y="44" width="22" height="20" rx="4" class="icon-plate"/>
     <path class="icon-accent" d="m28 48 8-4v20l-8-4"/>`,
    `<path class="icon-muted" d="M24 34 97 22 96 79 24 34 57 70 97 22M57 70l39 9"/>
     <path class="icon-result icon-accent" d="M24 34 96 79"/>
     ${iconStar(24,34)}${iconStar(97,22)}${iconStar(96,79)}${iconStar(57,70)}
     <rect x="61" y="37" width="24" height="16" rx="4" class="icon-plate"/>
     ${text(73,49,"d²","circuit-glyph tdata","middle")}`,
    `<path class="icon-muted" d="M62 83V16m0 42 40-13M62 58l-35 25"/>
     ${iconStar(17,24)}${iconStar(107,18)}${iconStar(106,73)}
     <g class="icon-satellite">
       <path class="icon-accent" d="M30 53h68m-34-9V28m0 0 10-7"/>
       <rect x="51" y="42" width="26" height="23" rx="4" class="icon-plate"/>
       <path class="icon-plate" d="M17 44h29v18H17Zm65 0h29v18H82Z"/>
       <path class="icon-accent" d="M27 44v18m9-18v18m56-18v18m9-18v18"/>
     </g>${text(79,87,"q","circuit-glyph tq","middle")}`,
    `<path class="icon-muted" d="M19 60v18h32"/>
     <rect x="7" y="38" width="26" height="23" rx="4" class="icon-plate"/>
     <path class="icon-accent" d="M14 45h12v9H14Z"/>
     <rect x="48" y="19" width="77" height="53" rx="5" class="icon-plate"/>
     <path class="icon-accent" d="M85 72v13m-15 0h30"/>
     <g class="icon-result"><path class="icon-accent" d="M56 55h9l7-13 8 20 8-14h8"/>
     ${text(108,48,"q","circuit-glyph tq","middle")}</g>`,
  ];

  function architecture(compact=false) {
    const w=compact?152:165, h=compact?144:204, closed=compact?55:73;
    const places=architectureStages.map((_,i)=>{
      if(!compact) return {x:24+i*184,y:62};
      const row=Math.floor(i/2), col=row%2?1-i%2:i%2;
      return {x:col?190:18,y:42+row*168};
    });
    const segments=places.map(({x,y},i)=>{
      const next=places[(i+1)%places.length], isLast=i===places.length-1;
      const fromY=y+closed/2, toY=next.y+closed/2;
      const right=next.x>x;
      if(isLast){
        return {d:`M${x+w} ${fromY}H${compact?352:1126}V${compact?547:317}H${compact?8:14}V${toY}H${next.x}`};
      }
      if(y===next.y){
        const start=right?x+w:x,end=right?next.x:next.x+w;
        return {d:`M${start} ${fromY}H${end}`,arrow:[(start+end)/2,fromY,right?0:180]};
      }
      const edge=x>180?352:8,side=x>180?x+w:x;
      return {d:`M${side} ${fromY}H${edge}V${toY}H${side}`,arrow:[edge,(fromY+toY)/2,90]};
    });
    const routes=segments.map(({d,arrow},i)=>
      `<path d="${d}" class="circuit-track ${i===5?"circuit-return":""}" data-flow-leg="${i}"/>`+
      (arrow?`<path class="circuit-chevron" transform="translate(${arrow[0]} ${arrow[1]}) rotate(${arrow[2]})" d="M-3-4 2 0l-5 4"/>`:"")).join("");
    const packets=[
      '<path d="M-6 3l3-4 3 3 2-5 4 6"/><circle cx="-3" cy="-3" r=".8"/>',
      '<circle cx="-4" cy="2" r="1"/><circle cx="0" cy="-3" r="1"/><circle cx="5" cy="2" r="1"/>',
      '<path d="M-5 4 5-4M1-4h4v4"/>',
      '<path d="M-4 3 4-3"/><circle cx="-4" cy="3" r="1.3"/><circle cx="4" cy="-3" r="1.3"/>',
      '<text x="0" y="3" text-anchor="middle">q</text>',
      '<path d="M-2-4 4 0l-6 4Z"/>',
    ].map((shape,i)=>`<g data-flow-packet="${i}" class="flow-packet"><rect x="-9" y="-7" width="18" height="14" rx="4"/>${shape}</g>`).join("");
    const stages=architectureStages.map(([id,title,sub],i)=>{
      const {x,y}=places[i], cx=x+w/2,cy=y+(compact?97:135),iconScale=compact?.82:1.12;
      return `<g role="button" tabindex="0" aria-label="${title}" aria-pressed="${i===0}" data-stage="${i}" data-detail-target="${id}">
        <rect class="circuit-card" x="${x}" y="${y}" width="${w}" height="${closed}" rx="11" data-expanded-height="${h}"/>
        ${text(cx,y+(compact?23:30),title,"strong circuit-title","middle")}
        ${text(cx,y+(compact?41:51),sub,"label circuit-subtitle","middle")}
        <g class="circuit-form" data-x="${cx}" data-y="${cy}" aria-hidden="true" display="none">
          <g class="circuit-icon" transform="scale(${iconScale}) translate(-64 -52)">${stageIcons[i]}</g>
        </g>
      </g>`;
    }).join("");
    return svg(compact?360:1140,compact?559:333,"Flujo de adquisición, procesamiento y salida hacia la computadora",
      `<rect x="5" y="5" width="${compact?350:1130}" height="${compact?549:323}" rx="14" fill="url(#arch-grid)" class="circuit-board"/>`+
      text(compact?180:24,compact?27:36,"ARTY Z7-10 · PL A 125 MHz","label tblue",compact?"middle":"start")+
      routes+stages+
      `<g class="circuit-energy" aria-hidden="true" visibility="hidden"><circle r="20"/><circle r="27"/><path d="M-36 0h10m52 0h10M0-36v10m0 52v10"/><circle class="energy-origin" r="4"/></g>
      <rect class="circuit-outline" aria-hidden="true" visibility="hidden"/>
      <g class="circuit-pulse" aria-hidden="true" visibility="hidden"><circle r="12" class="packet-glow"/>${packets}</g>`,"arch")
      .replace('role="img"','role="group"');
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
