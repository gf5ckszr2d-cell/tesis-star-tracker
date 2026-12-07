(() => {
  const { f,svg,text,line,dot } = fig;
  const { example,after,reconstruction } = ensayos;
  const $ = id => document.getElementById(id);
  const degrees = value => f(value, Number.isInteger(value) ? 0 : 2) + "°";
  const qText = values => "[" + values.map(v=>f(v,4)).join(" · ") + "]";
  const pressed = (nodes, active) => nodes.forEach(node=>node.setAttribute("aria-pressed",String(node===active)));
  const runButton = (node, effect) => {
    node.addEventListener("click", effect);
    if (node.tagName.toLowerCase() !== "button") node.addEventListener("keydown", event => {
      if (["Enter"," "].includes(event.key)) { event.preventDefault(); effect(event); }
    });
  };
  const camera = CentralPattern;
  const pattern = G5ConcentratedPattern;
  const raster = SyntheticPattern;
  const {width,height} = pattern.reference;
  const shiftX = pattern.shiftMm.x * width / camera.configuration.widthMm;
  const shiftY = pattern.shiftMm.y * height / camera.configuration.heightMm;
  const optics = pattern.optics;
  const projectIntoPanel = (u,v) => {
    const p = camera.toPanel(u,v,optics);
    return { x:p.x+shiftX, y:p.y+shiftY };
  };
  const footprint = camera.boundary(projectIntoPanel);
  function modelScene(pose) {
    const model = pattern.frame(pose);
    const stars = model.stars.map(({id,x,y}) => ({id,x:x+shiftX,y:y+shiftY}))
      .filter(p=>p.x>=0 && p.x<width && p.y>=0 && p.y<height);
    const visible = stars.filter(p=>camera.project({x:p.x-shiftX,y:p.y-shiftY},optics).inside).map(p=>p.id);
    return {stars,visible};
  }

  function patternFigure(id, pose, cover = false) {
    const scene = modelScene(pose);
    const sx = x=>32+496*x/width, sy=y=>40+279*y/height;
    const bounds = footprint.map(p=>sx(p.x).toFixed(2)+","+sy(p.y).toFixed(2)).join(" ");
    const sources = scene.stars.map(p => {
      const inFrame = scene.visible.includes(p.id);
      const x=sx(p.x), y=sy(p.y);
      return dot(x,y,inFrame?3.3:2.25,inFrame?"var(--data)":"var(--ref)")+
        (inFrame ? `<circle cx="${x}" cy="${y}" r="7" class="grid da" opacity=".55"/>` : "");
    }).join("");
    const base = `<rect x="32" y="40" width="496" height="279" rx="8" fill="#080F1B" stroke="#355372"/>
      <rect x="32" y="40" width="496" height="279" rx="8" fill="url(#${id}-grid)"/>
      <path d="M280 41V318M33 179.5H527" class="grid dash"/>
      <polygon points="${bounds}" class="beam"/>` + sources +
      text(32,26,cover?"BANCO ÓPTICO / MODELO G5":"PANEL QHD","label tblue")+
      text(32,345,"● REFERENCIA","label tref")+text(527,345,`● FOV · ${scene.visible.length} CENTROS`,"label tdata","end");
    $(id).innerHTML=svg(560,360,"Patrón proyectado y huella del campo de visión",base,id);
    return scene;
  }

  function setupArchitecture() {
    const titles=["Adquisición","Detección y centroides","Reconstrucción geométrica","Identificación estelar","Determinación de actitud","Salida y diagnóstico"];
    const details=[
      "Configuración SCCB, sincronización del cuadro y luminancia Y8 para la BRAM.",
      "Memoria de imagen → umbral y componentes → lista XY de punto fijo.",
      "Centroides con 8 bits fraccionales → centrado, escala y normalización por LUT → rayos Q15.",
      "Rayos observados → cuerdas cuadradas → asociaciones con la ROM de referencia G5.",
      "Correspondencias y dos bases TRIAD → cuaternión y bandera de validez.",
      "El top transmite la evidencia y el resultado. ARM y PC reciben y registran.",
    ];
    const host=$("architecture-circuit"), toggle=$("arch-motion");
    const narrow=matchMedia("(max-aspect-ratio:4/5) and (max-width:700px)");
    const reducedMotion=matchMedia("(prefers-reduced-motion:reduce)");
    const printing=new URLSearchParams(location.search).has("print-pdf");
    const stepMs=2950, returnMs=4100, cycleMs=5*stepMs+returnMs;
    const holdAt=1250, leaveAt=1740, travelAt=2230;
    let nodes, scenes, legs, pulse, packets, outline, energy, compact, selected=0, active=-1;
    let playing=!reducedMotion.matches&&!printing, frame=0, previousTime=null, elapsed=0;
    function select(i) {
      selected=i;
      pressed(nodes,nodes[i]);
      $("arch-title").textContent=titles[i];
      $("arch-detail").textContent=details[i];
      $("arch-more").dataset.detailTarget=nodes[i].dataset.detailTarget;
    }
    const mix=(a,b,t)=>a+(b-a)*t;
    function ease(t) {
      const x=Math.max(0,Math.min(1,t));
      return x*x*(3-2*x);
    }
    function drawOutline(x,y,w,h){
      outline.setAttribute("x",x-w/2);
      outline.setAttribute("y",y-h/2);
      outline.setAttribute("width",w);
      outline.setAttribute("height",h);
      outline.setAttribute("rx",Math.min(11,h*.35));
    }
    function paint(still=false) {
      const i=Math.min(5,Math.floor(elapsed/stepMs));
      if(active!==i){
        nodes[active]?.classList.remove("flow-active");
        packets[active]?.classList.remove("packet-active");
        if(active>=0){
          const old=scenes[active];
          old.card.setAttribute("height",old.closed);
          old.form.setAttribute("display","none");
          legs[active].path.classList.remove("route-active");
        }
        nodes[i].classList.add("flow-active");
        packets[i].classList.add("packet-active");
        active=i;
      }
      const {path,length,exit}=legs[i];
      const scene=scenes[i];
      const local=still?holdAt:elapsed-i*stepMs;
      const opening=ease(local/690), closing=ease((local-leaveAt)/(travelAt-leaveAt));
      const transferring=local>=travelAt;
      const height=mix(scene.closed,scene.open,opening*(1-closing));
      const fx=mix(mix(scene.cx,scene.x,opening),exit.x,closing);
      const fy=mix(mix(scene.cy+scene.closed/2+8,scene.y,opening),exit.y,closing);
      const scale=mix(.08+.92*opening,.06,closing);
      scene.card.setAttribute("height",height);
      scene.form.setAttribute("display",transferring?"none":"inline");
      scene.form.setAttribute("opacity",opening*(1-closing));
      scene.form.setAttribute("transform",`translate(${fx} ${fy}) scale(${scale})`);
      if(scene.flash){
        const flash=still?0:Math.max(0,1-Math.abs(local-790)/200);
        scene.flash.style.opacity=.25+.75*flash;
      }
      if(scene.response) scene.response.style.opacity=still?1:ease((local-440)/430);
      energy.setAttribute("visibility",!still&&local<690?"visible":"hidden");
      energy.setAttribute("opacity",Math.sin(Math.PI*opening));
      energy.setAttribute("transform",`translate(${fx} ${fy}) scale(${.18+opening*.93})`);
      const segmentMs=i===5?returnMs:stepMs;
      const fraction=ease((local-travelAt)/(segmentMs-travelAt));
      const point=path.getPointAtLength(length*fraction);
      pulse.setAttribute("visibility",transferring?"visible":"hidden");
      pulse.setAttribute("transform",`translate(${point.x} ${point.y})`);
      path.classList.toggle("route-active",transferring);
      outline.setAttribute("visibility","visible");
      if(transferring) drawOutline(point.x,point.y,22,18);
      else drawOutline(mix(scene.cx,exit.x,closing),mix(scene.cy+height/2,exit.y,closing),
        mix(scene.width,22,closing),mix(height,18,closing));
    }
    function tick(now) {
      if(previousTime!==null) elapsed=(elapsed+now-previousTime)%cycleMs;
      previousTime=now;
      paint();
      frame=requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      previousTime=null;
      const running=playing&&!document.hidden&&Reveal.getCurrentSlide?.()?.id==="arquitectura";
      toggle.textContent=playing?"Pausar ciclo":"Reanudar ciclo";
      if(!playing) paint(true);
      if(running) frame=requestAnimationFrame(tick);
    }
    function layout() {
      const useCompact=narrow.matches&&!printing&&!document.body.classList.contains("presentation-full");
      if(compact===useCompact) return;
      compact=useCompact;
      host.innerHTML=fig.architecture(compact);
      nodes=[...host.querySelectorAll("[data-stage]")];
      scenes=nodes.map(node=>{
        const card=node.querySelector(".circuit-card"), form=node.querySelector(".circuit-form");
        const width=Number(card.getAttribute("width"));
        return {card,form,width,closed:Number(card.getAttribute("height")),open:Number(card.dataset.expandedHeight),
          cx:Number(card.getAttribute("x"))+width/2,cy:Number(card.getAttribute("y")),
          x:Number(form.dataset.x),y:Number(form.dataset.y),flash:form.querySelector(".icon-beam"),
          response:form.querySelector(".icon-result")};
      });
      legs=[...host.querySelectorAll("[data-flow-leg]")].map(path=>({path,length:path.getTotalLength(),exit:path.getPointAtLength(0)}));
      pulse=host.querySelector(".circuit-pulse");
      outline=host.querySelector(".circuit-outline");
      energy=host.querySelector(".circuit-energy");
      packets=[...pulse.querySelectorAll("[data-flow-packet]")];
      nodes.forEach((node,i)=>runButton(node,()=>{
        select(i);
        elapsed=i*stepMs+(playing?0:holdAt);
        paint(!playing);
        sync();
      }));
      select(selected);
      active=-1;
      paint(!playing);
      sync();
    }
    toggle.hidden=printing;
    toggle.addEventListener("click",()=>{
      playing=!playing;
      if(!playing){
        elapsed=active*stepMs+holdAt;
        select(active);
      }
      sync();
    });
    document.addEventListener("visibilitychange",sync);
    reducedMotion.addEventListener("change",event=>{
      if(event.matches){playing=false;elapsed=active*stepMs+holdAt;sync();}
    });
    narrow.addEventListener("change",layout);
    Reveal.on("resize",layout);
    Reveal.on("ready",sync);
    Reveal.on("slidechanged",sync);
    layout();
  }

  function setupPixels() {
    const { crop } = example;
    const threshold=$("threshold"), mask=$("mask"), centroid=$("centroid");
    function render() {
      const cutoff=Number(threshold.value), masked=mask.getAttribute("aria-pressed")==="true";
      const marked=centroid.getAttribute("aria-pressed")==="true";
      let sum=0,sx=0,sy=0, count=0;
      const size=20, offset=61;
      const pixels = crop.luma.map((v,i)=>{
        const x=i%crop.side,y=Math.floor(i/crop.side),accepted=v>=cutoff;
        if (accepted) {sum+=v;sx+=x*v;sy+=y*v;count++;}
        const fill=masked ? (accepted ? `rgb(${Math.round(v*.27)},${Math.max(65,v)},${Math.round(v*.88)})` : "#0A1422") : `rgb(${v},${v},${v})`;
        return `<rect x="${offset+x*size}" y="${8+y*size}" width="19" height="19" fill="${fill}"/>`;
      }).join("");
      const x=offset+size*(sx/sum+.5), y=8+size*(sy/sum+.5);
      const cross=marked&&sum ? `<circle cx="${x}" cy="${y}" r="17" fill="none" class="crossline"/><path d="M${x-27} ${y}h54m-27 -27v54" class="crossline"/>` : "";
      $("pixel-grid").innerHTML=svg(455,358,"Recorte de 17 por 17 píxeles y centroide",pixels+cross+
        text(55,28,"Y","label","end")+text(416,345,"X","label"),"pixels");
      $("threshold-value").textContent=cutoff;
      $("pixel-readout").textContent=sum
        ? `${count} píxeles · XY ≈ (${f(crop.x+sx/sum,3)}, ${f(crop.y+sy/sum,3)}) px`
        : "Sin píxeles seleccionados en el recorte";
    }
    [mask,centroid].forEach(b=>b.addEventListener("click",()=>{b.setAttribute("aria-pressed",String(b.getAttribute("aria-pressed")!=="true"));render();}));
    threshold.addEventListener("input",render);
    render();
  }

  function setupGeometry() {
    const { centerQ8, scale, lut } = reconstruction;
    const [cx,cy]=centerQ8.map(value=>value/256);
    const points=example.lista_centroides;
    const select=$("geometry-centroid");
    for(const point of points) select.append(new Option("Centroide C"+point.indice,point.indice));
    select.value="8";
    function render() {
      const point=points.find(p=>p.indice===Number(select.value));
      const [a,b]=[point.x,point.y].map((value,i)=>Math.floor(((Math.round(value*256)-centerQ8[i])*scale[i]+32768)/65536));
      const address=Math.floor((a*a+b*b)/262144);
      const k=lut[address];
      const ray=[a,b].map(value=>Math.floor((value*k+16384)/32768)).concat(k);
      const x=u=>283+u*1.08,y=v=>35+v*1.08;
      const [px,py]=[x(point.x),y(point.y)], [mx,my]=[x(cx),y(cy)];
      $("pinhole-figure").innerHTML=svg(665,352,"Centro óptico, punto principal y rayo hacia un centroide de la captura",
        `<rect x="283" y="35" width="345.6" height="259.2" fill="url(#pinhole-grid)" stroke="#355372"/>`+
        line(mx,35,mx,294,"grid")+line(283,my,629,my,"grid")+
        line(69,230,mx,my,"bl dash")+line(mx,my,px,my,"rf dash")+line(px,my,px,py,"rf dash")+
        line(69,230,px,py,"da")+
        points.map(p=>dot(x(p.x),y(p.y),p.indice===point.indice?6:3,p.indice===point.indice?"var(--data)":"#65809D")).join("")+
        dot(69,230,6,"var(--blue)")+dot(mx,my,4,"var(--ref)")+
        text(22,261,"Centro óptico","label")+text(141,192,"Rayo observado","label tdata")+
        text(mx-12,my-10,"(cₓ, cᵧ)","label tref","end")+
        text(px>560?px-12:px+12,py<65?py+21:py-10,"C"+point.indice+" · (u, v)","label tdata",px>560?"end":"start")+
        text(455,324,"Plano de imagen · 320 × 240 px","label","middle"),"pinhole");
      $("geometry-point").textContent=`C${point.indice} · u = ${f(point.x,3)} px · v = ${f(point.y,3)} px`;
      $("geometry-ray").textContent=`LUT[${address}] · rayo Q15 [${ray.join(" · ")}]`;
      $("geometry-ray").dataset.ray=ray.join(",");
    }
    select.addEventListener("change",render);
    render();
  }

  function setupPairs() {
    const pairs=example.asociaciones;
    const points=example.lista_centroides;
    const id=i=>String(pairs[i].id_catalogo).padStart(2,"0");
    let selected=[0,1];
    $("pair-list").innerHTML=pairs.map((r,i)=>`<button type="button" data-pair="${i}" aria-label="Asociación ${r.indice_centroide} a catálogo ${id(i)}">C${r.indice_centroide}→${id(i)}</button>`).join("");
    const buttons=[...$("pair-list").querySelectorAll("button")];
    const pt=r=>[28+r.x*1.17,57+r.y*1.12];
    function render() {
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(selected.includes(i))));
      const [a,b]=selected.map(i=>pairs[i]);
      const [pa,pb]=[a,b].map(r=>pt(points.find(p=>p.indice===r.indice_centroide)));
      const [va,vb]=[a.id_catalogo,b.id_catalogo].map(i=>example.catalog[i]);
      const chord=va.reduce((s,v,i)=>s+(v-vb[i])**2,0);
      const ctr=points.map(p=> {
        const [x,y]=pt(p);
        return dot(x,y,p.indice===a.indice_centroide||p.indice===b.indice_centroide?6:3.8)+
          text(x+8,y-7,"C"+p.indice,"label");
      }).join("");
      const ra=[620+va[0]*72,134+va[1]*102];
      const rb=[620+vb[0]*72,134+vb[1]*102];
      const model = `<path d="M500 279Q618 90 696 113" class="grid dash"/>` +
        line(495,278,...ra,"da")+line(495,278,...rb,"da")+line(...ra,...rb,"rf")+
        dot(...ra,5,"var(--ref)")+dot(...rb,5,"var(--ref)")+
        text(490,304,"origen de rayos","label")+text(537,331,"cuerda catálogo","label tref");
      $("id-diagram").innerHTML=svg(710,355,"Centroides registrados y cuerda entre rayos del catálogo",
        `<rect x="27" y="57" width="375" height="269" fill="url(#id-rays-grid)" stroke="#2B415B"/>`+
        text(27,34,"PLANO DE IMAGEN · QVGA","label tblue")+text(481,34,"RAYOS · ROM","label tblue")+
        line(...pa,...pb,"rf")+ctr+model,"id-rays");
      $("pair-readout").textContent=`ROM ${id(selected[0])} ↔ ${id(selected[1])} · d² ≈ ${f(chord,5)}`;
    }
    buttons.forEach((btn,i)=>btn.addEventListener("click",()=>{
      if (selected.includes(i)) return;
      selected=[selected[1],i];
      render();
    }));
    render();
  }

  // The reference operation matches laboratorio_banco_ui.js: Hamilton product, active Z·X·Y.
  function multiply([a,b,c,d],[w,x,y,z]) {
    return [a*w-b*x-c*y-d*z,a*x+b*w+c*z-d*y,a*y-b*z+c*w+d*x,a*z+b*y-c*x+d*w];
  }
  const rad=Math.PI/180;
  function referenceQuaternion({yaw,pitch,roll}) {
    const y=-yaw*rad/2,x=pitch*rad/2,z=-roll*rad/2;
    return multiply([Math.cos(z),0,0,Math.sin(z)],multiply(
      [Math.cos(x),Math.sin(x),0,0],[Math.cos(y),0,Math.sin(y),0]));
  }
  function setupTriad() {
    const control=$("triad-view");
    const q=example.cuaternion.map(v=>v/Math.hypot(...example.cuaternion));
    const inv=[q[0],-q[1],-q[2],-q[3]];
    const basis=[[1,0,0],[0,1,0],[0,0,1]];
    const observed=basis.map(v=>multiply(multiply(q,[0,...v]),inv).slice(1));
    function render() {
      const angle=Number(control.value)*rad;
      const project=([x,y,z])=>{
        const a=Math.cos(angle)*x-Math.sin(angle)*z;
        const b=Math.sin(angle)*x+Math.cos(angle)*z;
        return [a*109,-y*97+b*50];
      };
      const draw=(x,y,vectors,color)=>{
        const axes=vectors.map((v,i)=>{
          const [a,b]=project(v);
          return line(x,y,x+a,y+b,color,'marker-end="url(#triad-arrow)"')+
            text(x+a+(a>=0?10:-10),y+b+(b>=0?15:-10),["x","y","z"][i],"label",a>=0?"start":"end");
        }).join("");
        return `<circle cx="${x}" cy="${y}" r="126" class="grid"/><ellipse cx="${x}" cy="${y}" rx="126" ry="44" class="grid dash"/>`+axes+dot(x,y,4);
      };
      $("triad-figure").innerHTML=svg(700,332,"Dos marcos tridimensionales con actitud medida",
        draw(157,158,basis,"rf")+draw(538,158,observed,"at")+
        line(296,158,394,158,"bl dash",'marker-end="url(#triad-arrow)"')+
        text(347,139,"q FPGA","label tq","middle")+
        text(157,315,"Marco de referencia","strong tref","middle")+
        text(538,315,"Marco observado","strong tq","middle"),"triad");
      $("triad-angle").textContent=degrees(Number(control.value));
    }
    control.addEventListener("input",render);
    render();
  }

  function setupPackets(){
    const formats=[
      ["STY1","Imagen Y8","Transmite 320 × 240 niveles de luminancia y la identificación del cuadro."],
      ["STC1","Lista de centroides","Incluye coordenadas, intensidad, área y estado del detector."],
      ["STM1","Correspondencias","Relaciona índices de centroides y catálogo. Sirve para revisar la geometría."],
      ["STQ3","Actitud y ciclos","Incluye bandera, q con 15 bits fraccionales y cuatro contadores de 32 bits: captura, centroides, identificación y TRIAD."],
    ];
    $("packets").innerHTML=formats.map(([id])=>`<button type="button" class="mono">${id}</button>`).join("");
    const nodes=[...$("packets").children];
    const select=i=>{
      pressed(nodes,nodes[i]);
      $("packet-title").textContent=formats[i][1];
      $("packet-detail").textContent=formats[i][2];
    };
    nodes.forEach((node,i)=>node.addEventListener("click",()=>select(i)));
    select(3);
  }

  function poseCycle(slideId,control,render,visible=()=>true,autoplay=false) {
    let enabled=autoplay&&!matchMedia("(prefers-reduced-motion:reduce)").matches;
    let timer, phase=0;
    function sync(){
      clearInterval(timer);
      control.textContent=enabled?"Pausar giro":"Animar giro";
      if(!enabled||document.hidden||!visible()||Reveal.getCurrentSlide?.()?.id!==slideId) return;
      timer=setInterval(()=>{
        phase+=.045;
        render({pitch:12*Math.sin(phase),yaw:20*Math.sin(phase*.8),roll:360*((phase*.18)%1)});
      },125);
    }
    control.addEventListener("click",()=>{enabled=!enabled;sync();});
    Reveal.on("slidechanged",sync);
    Reveal.on("ready",sync);
    document.addEventListener("visibilitychange",sync);
    sync();
    return {stop(){enabled=false;sync();},sync};
  }

  function setupBench(){
    const tabs=document.querySelector('[data-tabs="banco"]');
    const panel=$("bench-front");
    function render(pose){
      const scene=modelScene(pose);
      const stars=scene.stars.map(p=>dot(160+520*p.x/width,32+238*p.y/height,3.1,
        scene.visible.includes(p.id)?"var(--data)":"var(--ref)")).join("");
      panel.innerHTML=svg(840,326,"Vista frontal del monitor G5 detrás de la cámara OV7670",
        `<rect x="150" y="22" width="540" height="258" rx="16" fill="#111e30" stroke="#60a5fa"/>
         <rect x="160" y="32" width="520" height="238" rx="11" fill="url(#bench-front-svg-grid)"/>
         ${stars}<path d="M355 104h130v82H355z" class="grid da dash"/>
         <path d="M403 278V306H374m29 0h64m-30 0v-28" class="line bl"/>
         <rect x="378" y="228" width="84" height="55" rx="8" class="node"/>
         <circle cx="420" cy="255" r="18" fill="#0e1b2c" stroke="#60a5fa"/>`+
        dot(420,255,8)+text(479,260,"OV7670","label tblue")+text(680,305,"Samsung Odyssey G5","label","end"),
        "bench-front-svg");
      $("bench-angles").textContent=`X ${degrees(pose.pitch)} · Y ${degrees(pose.yaw)} · Z ${degrees(pose.roll)}`;
    }
    render({pitch:0,yaw:0,roll:0});
    const cycle=poseCycle("banco",$("bench-motion"),render,()=>!panel.parentElement.hidden,true);
    tabs.addEventListener("tabchange",cycle.sync);
  }

  function setupPattern() {
    const controls=["pitch","yaw","roll"].map($);
    const ctx=$("pattern-preview").getContext("2d");
    const image=ctx.createImageData(320,240);
    const map=Array.from({length:320*240},(_,i)=>{
      const { x,y }=projectIntoPanel(i%320,Math.floor(i/320));
      const column=Math.floor(x), row=Math.floor(y);
      return {i:row*width+column,dx:x-column,dy:y-row};
    });
    let scheduled=0;
    function render() {
      scheduled=0;
      const pose=Object.fromEntries(controls.map(input=>[input.id,Number(input.value)]));
      controls.forEach(input=>{
        const label=degrees(pose[input.id]);
        input.nextElementSibling.textContent=label;
        input.setAttribute("aria-valuetext",label);
      });
      const scene=patternFigure("pattern-monitor",pose);
      const pixels=raster.raster({...scene,settings:pattern.reference.settings});
      for (let j=0;j<map.length;j++) {
        const {i,dx,dy}=map[j];
        const t=pixels[i]*(1-dx)+pixels[i+1]*dx;
        const b=pixels[i+width]*(1-dx)+pixels[i+width+1]*dx;
        const k=j*4;
        image.data[k]=image.data[k+1]=image.data[k+2]=Math.round(t*(1-dy)+b*dy);
        image.data[k+3]=255;
      }
      ctx.putImageData(image,0,0);
      $("generator-q").textContent=qText(referenceQuaternion(pose));
      $("visible-stars").textContent=`${scene.visible.length}/48 centros en FOV`;
    }
    const schedule=()=>{if (!scheduled) scheduled=requestAnimationFrame(render);};
    function setPose(pose) {controls.forEach(el=>{el.value=pose[el.id];}); schedule();}
    const cycle=poseCycle("generador",$("pose-motion"),setPose);
    controls.forEach(input=>input.addEventListener("input",()=>{cycle.stop();schedule();}));
    $("pose-zero").addEventListener("click",()=>{cycle.stop();setPose({yaw:0,pitch:0,roll:0});});
    $("pose-real").addEventListener("click",()=>{cycle.stop();setPose(example.escena.pose);});
    patternFigure("hero-figure",{yaw:0,pitch:0,roll:0},true);
    render();
  }

  function setupVideo() {
    const player=$("player"), dialog=$("video-dialog"), status=$("clip-status");
    const detail=$("clip-detail"), annotation=$("clip-annotation");
    let current;
    window.clips.forEach((clip,i)=>{
      const button=document.createElement("button");
      button.type="button";
      button.className="chapter";
      const index=document.createElement("span");
      index.textContent=String(i+1).padStart(2,"0");
      button.append(index,document.createTextNode(" "+clip.title));
      $(clip.mount??"video-chapters").append(button);
      button.addEventListener("click",()=>{
        current=clip;
        $("clip-title").textContent=clip.title;
        detail.textContent=clip.detail;
        annotation.hidden=true;
        annotation.textContent="";
        player.hidden=!clip.src;
        status.hidden=Boolean(clip.src);
        status.textContent="Video por incorporar";
        if(clip.src) player.src=clip.src;
        dialog.showModal();
      });
    });
    dialog.addEventListener("close",()=>{
      if(dialog.open) return;
      player.pause();
      current=undefined;
      player.removeAttribute("src");
      player.load();
    });
    player.addEventListener("timeupdate",()=>{
      const note=current?.notes.filter(note=>note.at<=player.currentTime).at(-1);
      annotation.textContent=note?.text??"";
      annotation.hidden=!note;
    });
    player.addEventListener("error",()=>{
      if(!current?.src) return;
      player.hidden=true;
      status.hidden=false;
      status.textContent="No se pudo abrir el video.";
    });
  }

  function plot(target,label,opts={}) {
    const w=500,h=opts.h??240;
    const margin={left:46,right:17,top:15,bottom:43};
    d3.select("#"+target).selectAll("*").remove();
    const s=d3.select("#"+target).append("svg").attr("viewBox",`0 0 ${w} ${h}`)
      .attr("role","img").attr("aria-label",label);
    return {s,w,h,margin};
  }

  function axes({s,w,h,margin:m},x,y,xy,yy,xFormat){
    s.append("g").attr("transform",`translate(0,${h-m.bottom})`).call(d3.axisBottom(x).ticks(6).tickFormat(xFormat??(v=>v)));
    s.append("g").attr("transform",`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(v=>v));
    s.append("text").attr("x",w-m.right).attr("y",h-5).attr("text-anchor","end").text(xy);
    s.append("text").attr("x",m.left+4).attr("y",m.top+3).text(yy);
  }
  const modes={
    latency:{value:r=>r.ms, label:"Procesamiento (ms)", domain:[3.5,10.2], limit:10, caption:"216 mediciones post-BRAM · criterio académico de 10,00 ms."},
    error:{value:r=>r.error, label:"Error angular (°)", domain:[0,1.5], caption:"216 discrepancias nominales · K1 compara el RMSE global."},
    validity:{caption:"Bandera interna sobre 216 solicitudes; no equivale a validez externa."},
  };
  function histogram(mode) {
    const spec=modes[mode];
    const frame=plot("pilot-hist",spec.label??"Resultado válido o inválido");
    const {s,w,h,margin:m}=frame;
    if(mode==="validity"){
      const items=[{label:"Válida",n:ensayos.pilot.valid,color:"var(--data)"},{label:"Inválida",n:after.length-ensayos.pilot.valid,color:"var(--q)"}];
      const x=d3.scaleLinear([0,after.length],[97,w-m.right-13]);
      const y=d3.scaleBand(items.map(t=>t.label),[38,166]).padding(.32);
      s.selectAll("rect").data(items).join("rect").attr("x",x(0)).attr("y",d=>y(d.label))
        .attr("width",d=>x(d.n)-x(0)).attr("height",y.bandwidth()).attr("fill",d=>d.color).attr("rx",3);
      s.selectAll(".rate-label").data(items).join("text").attr("x",12).attr("y",d=>y(d.label)+y.bandwidth()/2+4)
        .text(d=>d.label);
      s.selectAll(".rate-value").data(items).join("text").attr("x",d=>x(d.n)+7).attr("y",d=>y(d.label)+y.bandwidth()/2+4).text(d=>d.n);
      s.append("line").attr("class","limit").attr("x1",x(.9*after.length)).attr("x2",x(.9*after.length)).attr("y1",26).attr("y2",173);
      s.append("text").attr("class","threshold-label").attr("x",x(.9*after.length)).attr("y",18).attr("text-anchor","middle").text("90 %");
      s.append("g").attr("transform","translate(0,182)").call(d3.axisBottom(x).ticks(5));
    } else {
      const x=d3.scaleLinear(spec.domain,[m.left,w-m.right]);
      const bins=d3.bin().domain(spec.domain).thresholds(x.ticks(12))(after.map(spec.value).filter(v=>v!==null));
      const y=d3.scaleLinear([0,d3.max(bins,d=>d.length)+3],[h-m.bottom,m.top+6]).nice();
      axes(frame,x,y,spec.label,"Tomas",v=>f(v,1));
      s.selectAll("rect").data(bins).join("rect").attr("x",d=>x(d.x0)+1).attr("y",d=>y(d.length))
        .attr("width",d=>Math.max(0,x(d.x1)-x(d.x0)-2)).attr("height",d=>y(0)-y(d.length)).attr("fill",mode==="error"?"var(--q)":"var(--data)")
        .append("title").text(d=>`${f(d.x0,2)}–${f(d.x1,2)}: ${d.length} tomas`);
      if(spec.limit){
        s.append("line").attr("class","limit").attr("x1",x(spec.limit)).attr("x2",x(spec.limit)).attr("y1",m.top).attr("y2",h-m.bottom);
      }
    }
    $("hist-caption").textContent=spec.caption;
  }
  function posePlot(target,mode) {
    const poseRows=target==="paired-poses"?ensayos.complementary:after;
    const frame=plot(target,"Mapa de poses en yaw y pitch, con roll en el detalle");
    const {s,w,h,margin:m}=frame;
    const x=d3.scaleLinear([-25,25],[m.left,w-m.right]);
    const y=d3.scaleLinear([-16,16],[h-m.bottom,m.top+9]);
    const rollColor=d3.scaleSequential(d3.interpolateViridis).domain([0,360]);
    const color = r=>mode==="roll" ? rollColor(r.pose.roll) : r.valida?"var(--data)":"var(--q)";
    const description = r=>`Toma ${r.foto} · X ${degrees(r.pose.pitch)} · Y ${degrees(r.pose.yaw)} · Z ${degrees(r.pose.roll)} · ${r.valida?"válida":"inválida"} · ${f(r.ms,3)} ms`;
    axes(frame,x,y,"Yaw (°)","Pitch (°)");
    const circles=s.selectAll(".point").data(poseRows).join("circle").attr("class","point")
      .attr("cx",r=>x(r.pose.yaw)).attr("cy",r=>y(r.pose.pitch)).attr("r",r=>r.valida?4:4.7)
      .attr("fill",color).attr("opacity",.88);
    if(mode!=="roll") circles.attr("tabindex",0).attr("role","button").attr("aria-label",description)
      .on("click focus",(_,r)=>{$("pose-caption").textContent=description(r);})
      .on("keydown",(e,r)=>{if(["Enter"," "].includes(e.key)){e.preventDefault();$("pose-caption").textContent=description(r);}});
    circles.append("title").text(description);
  }
  function setupCharts() {
    posePlot("paired-poses","roll");
    const label="Poses nominales · turquesa marcada válida · violeta inválida.";
    function render(mode){
      histogram(mode);
      $("pose-caption").textContent=label;
      posePlot("pilot-poses",mode);
    }
    document.querySelector("[data-tabs=result]").addEventListener("tabchange",event=>render(event.detail));
    render("latency");
  }

  function setupTabs() {
    document.querySelectorAll("[data-tabs]").forEach(container=>{
      const name=container.dataset.tabs;
      const keys=[...container.querySelectorAll("[data-show]")];
      const panels=[...document.querySelectorAll(`[data-group="${name}"]`)];
      keys.forEach(key=>key.addEventListener("click",()=>{
        pressed(keys,key);
        panels.forEach(panel=>panel.hidden=panel.dataset.panel!==key.dataset.show);
        container.dispatchEvent(new CustomEvent("tabchange",{detail:key.dataset.show}));
      }));
    });
  }
  function setupCoverDetails() {
    const dialog=$("cover-dialog");
    const svg=(w,h,body)=>'<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+body+'</svg>';
    const stars=Array.from({length:150},(_,i)=>{
      const x=(17+i*157.31)%400,y=(24+i*i*3.173+i*43.21)%340;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i%13===0?1.65:.48+i%4*.13}" fill="${i%4===0?"#91c9ff":"#f0f6ff"}" opacity="${.27+i%7*.104}"/>`;
    }).join("");
    $("cover-attitude").innerHTML=svg(400,340,`
      <defs><radialGradient id="orbit-bg"><stop stop-color="#17233a"/><stop offset="1" stop-color="#03060c"/></radialGradient></defs>
      <rect width="400" height="340" rx="8" fill="url(#orbit-bg)"/>${stars}
      <g fill="none" stroke="#3d5878" opacity=".72"><circle cx="202" cy="178" r="106"/><ellipse cx="202" cy="178" rx="48" ry="106"/><ellipse cx="202" cy="178" rx="106" ry="39" transform="rotate(-18 202 178)"/></g>
      <g id="cover-camera"></g>
      <g class="cover-axes" fill="#94a3b8"><text x="334" y="153" id="cover-axis-X">X</text><text x="180" y="62" id="cover-axis-Y">Y</text><text x="118" y="252" id="cover-axis-Z">Z</text></g>`);
    const faces=[];
    function box([x,y,z],[w,h,d],colors,edge="#7089a4") {
      const points=[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z],[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x,y+h,z+d]];
      [[0,1,2,3],[4,5,6,7],[0,1,5,4],[3,2,6,7],[0,3,7,4],[1,2,6,5]].forEach((indices,i)=>
        faces.push({points:indices.map(n=>points[n]),fill:colors[i%colors.length],edge}));
    }
    box([-32,-26,-22],[64,52,62],["#9e884e","#e0ca8e","#f4ddb0","#74603b","#a7915a","#c2a470"]);
    box([-115,-4,-6],[230,8,12],["#91a3b6","#bccbd8"]);
    for(const start of [-120,47]) {
      for(let col=0;col<4;col++){
        for(let row=0;row<3;row++){
          box([start+col*18,-18,row*13-19],[17,3,12],["#162b50","#244774","#4074a5"],"#5a83a7");
        }
      }
    }
    const ring=(z,r)=>Array.from({length:24},(_,i)=>{
      const a=i*Math.PI/12;
      return [Math.cos(a)*r,Math.sin(a)*r,z];
    });
    const barrel=ring(38,18),rim=ring(73,20),glass=ring(73.4,15.5);
    rim.forEach((point,i)=>{
      const next=(i+1)%rim.length;
      const light=Math.round(139+56*Math.cos(i*Math.PI/12+.5));
      faces.push({points:[barrel[i],barrel[next],rim[next],point],fill:`rgb(${light+25},${light+17},${light})`,edge:"none"});
    });
    faces.push({points:rim,fill:"#d3b779",edge:"#f1d68f"},{points:glass,fill:"#081522",edge:"#213c56"});
    const viewX=.28,viewY=-.62;
    const optics=ring(197,62);
    function rotate([x,y,z],axis,angle) {
      const c=Math.cos(angle),s=Math.sin(angle);
      return [[x,c*y-s*z,s*y+c*z],[c*x+s*z,y,-s*x+c*z],[c*x-s*y,s*x+c*y,z]][axis];
    }
    function drawSatellite(axis,angle) {
      const project=point=>{
        const [x,y,z]=rotate(rotate(rotate(point,axis,angle),1,viewY),0,viewX);
        const scale=490/(490-z);
        return [227+x*scale,193+y*scale,z];
      };
      const point=([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`;
      const aperture=project([0,0,74]), field=optics.map(project);
      const contour=field.map(point).join(" ");
      const panels=faces.map(({points,fill,edge})=>{
        const projected=points.map(project);
        return {depth:projected.reduce((sum,p)=>sum+p[2],0)/projected.length,svg:`<polygon points="${projected.map(point).join(" ")}" fill="${fill}" stroke="${edge}" stroke-width=".75"/>`};
      }).sort((a,b)=>a.depth-b.depth);
      $("cover-camera").innerHTML=`<g fill="none" stroke="#8ed6ff" opacity=".58">
        <polygon points="${contour}" fill="#60a5fa" fill-opacity=".09"/>
        ${[5,13,21].map(i=>`<polyline points="${point(aperture)} ${point(field[i])}"/>`).join("")}
        </g>${panels.map(panel=>panel.svg).join("")}`;
    }
    const cells=Array.from({length:25},(_,i)=>`<rect class="cover-cell" x="${33+i%5*17}" y="${28+Math.floor(i/5)*17}" width="12" height="12" rx="2"/>`).join("");
    $("cover-chips").innerHTML=svg(390,138,`
      <g fill="#14243a" stroke="#60a5fa"><rect x="20" y="15" width="108" height="108" rx="8"/><rect x="245" y="27" width="103" height="82" rx="8"/></g>
      <path d="M39 34H107M39 51H107M39 68H107M39 85H107M39 102H107M39 34V102M56 34V102M73 34V102M90 34V102M107 34V102" stroke="#527496"/>${cells}
      <path d="M255 84h19V49h22v35h19V49h24" fill="none" stroke="#94a3b8" stroke-width="3"/>
      <text x="141" y="73" fill="#60a5fa">FPGA</text><text x="354" y="73" fill="#94a3b8">MCU</text>`);
    $("cover-chain").innerHTML=svg(240,125,`
      <rect x="68" y="28" width="84" height="84" rx="8" fill="#142b45" stroke="#60a5fa" stroke-width="1.6"/>
      <rect x="77" y="37" width="66" height="66" rx="4" fill="none" stroke="#345677"/>
      <text x="110" y="75" text-anchor="middle" fill="#f8fafc">FPGA</text>
      <path d="M145 40l17-14" stroke="#60a5fa" stroke-width="8"/>
      <circle cx="172" cy="23" r="17" fill="#27415c" stroke="#91bdf4" stroke-width="2"/>
      <circle cx="172" cy="23" r="11" fill="#091425" stroke="#2dd4bf"/>
      <circle cx="169" cy="20" r="3" fill="#9cdfff"/>`);
    const axes=["X","Y","Z"];
    const patterns=[[0,5,10,15,20,21,22,23,24],[2,7,10,11,12,13,14,17,22]];
    const cellsNodes=[...dialog.querySelectorAll(".cover-cell")];
    const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame;
    function animate(elapsed) {
      const phase=Math.floor(elapsed/2600);
      const axis=phase%3;
      const progress=elapsed%2600/2600;
      drawSatellite(axis,.36*Math.sin(Math.PI*progress));
      axes.forEach((label,i)=>{
        const node=$("cover-axis-"+label);
        node.textContent=i===axis?label+(progress<.5?" +":" −"):label;
        node.classList.toggle("active",i===axis);
      });
      cellsNodes.forEach((cell,i)=>cell.classList.toggle("active",patterns[phase%2].includes(i)));
    }
    $("cover-details").addEventListener("click",()=>{
      dialog.showModal();
      const start=performance.now();
      let previous=-Infinity;
      const tick=now=>{
        if(now-previous>=30){
          animate(Math.max(0,now-start));
          previous=now;
        }
        if(dialog.open) frame=requestAnimationFrame(tick);
      };
      if(reduced) animate(0);
      else frame=requestAnimationFrame(tick);
    });
    dialog.addEventListener("close",()=>cancelAnimationFrame(frame));
  }

  window.mountInteractions=()=>{
    setupArchitecture();setupPixels();setupGeometry();setupPairs();setupTriad();setupPackets();
    setupPattern();setupVideo();setupTabs();setupBench();setupCharts();setupCoverDetails();
  };
})();
