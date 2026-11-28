(() => {
  const $ = id => document.getElementById(id);
  const slides = $("slides");
  const index=$("index-list");
  const options=new URLSearchParams(location.search);
  const printing=options.has("print-pdf");
  const detailIds=new Set(fig.architectureStages.map(([id])=>id));
  const architectureIndex=deck.findIndex(entry=>entry.id==="arquitectura");
  const mainIndices=deck.flatMap((entry,i)=>detailIds.has(entry.id)?[]:[i]);
  for(const [i,entry] of deck.entries()){
    const section=document.createElement("section");
    section.id=entry.id;
    if(detailIds.has(entry.id)) section.dataset.visibility="uncounted";
    if(i===0) section.className="cover";
    section.setAttribute("aria-label",entry.title);
    section.innerHTML=entry.html;
    slides.append(section);
    if(detailIds.has(entry.id)) continue;
    const item=document.createElement("li");
    const link=document.createElement("a");
    link.href="#/"+entry.id;
    link.textContent=entry.title;
    link.addEventListener("click",event=>{
      event.preventDefault();
      $("index-dialog").close();
      Reveal.slide(i);
    });
    item.append(link);index.append(item);
  }
  document.querySelectorAll("[data-math]").forEach(el=>katex.render(el.dataset.math,el,{
    throwOnError:true,displayMode:false,output:"htmlAndMathml",
  }));
  mountInteractions();

  // Sequential controls expose selected details while keeping all central evidence visible.
  for(const id of ["adquisicion","identificacion","actitud"]){
    if(printing) break;
    const panel=$(id).querySelector(".kv");
    panel.classList.add("fragment","fade-up");
    panel.dataset.fragmentIndex="0";
  }
  function showDialog(id){
    const dialog=$(id);
    if(dialog.open) dialog.close();
    else dialog.showModal();
  }
  function navigate(direction){
    if(!Reveal.isReady()||document.querySelector("dialog[open]")) return;
    const fragmentMoved=direction===1?Reveal.nextFragment():Reveal.prevFragment();
    if(fragmentMoved) return;
    const {h}=Reveal.getIndices();
    if(detailIds.has(deck[h].id)){
      Reveal.slide(architectureIndex);
      return;
    }
    const target=mainIndices[mainIndices.indexOf(h)+direction];
    if(target!==undefined) Reveal.slide(target,0,direction===1?-1:undefined);
  }
  function update(event){
    const i=event.indexh;
    const detail=detailIds.has(deck[i].id);
    const selected=mainIndices.indexOf(detail?architectureIndex:i);
    $("position").textContent=String(selected+1).padStart(2,"0")+" / "+String(mainIndices.length);
    $("section-name").textContent=detail?deck[i].title:deck[i].phase;
    $("previous").disabled=!detail&&selected===0;
    $("next").disabled=!detail&&selected===mainIndices.length-1;
    $("notes-content").innerHTML=`<h3>${deck[i].title}</h3>${event.currentSlide.querySelector(".notes").innerHTML}`;
    const player=$("player");
    if(event.currentSlide.id!=="videos"&&!player.paused) player.pause();
    for(const [j,a] of [...index.querySelectorAll("a")].entries()){
      if(j===selected) a.setAttribute("aria-current","page");
      else a.removeAttribute("aria-current");
    }
  }
  function fullscreenChanged() {
    const fullscreen=Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if(!fullscreen && !document.body.classList.contains("fullscreen-fallback")){
      document.body.classList.remove("presentation-full");
    }
    Reveal.layout();
  }
  async function fullscreen(){
    if(document.fullscreenElement || document.webkitFullscreenElement){
      await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
      return;
    }
    if(document.body.classList.contains("fullscreen-fallback")){
      document.body.classList.remove("presentation-full","fullscreen-fallback");
      Reveal.layout();
      return;
    }
    document.body.classList.add("presentation-full");
    try {
      if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else if(document.documentElement.webkitRequestFullscreen) await document.documentElement.webkitRequestFullscreen();
      else document.body.classList.add("fullscreen-fallback");
    } catch {
      document.body.classList.add("fullscreen-fallback");
    }
    Reveal.layout();
  }
  $("open-index").addEventListener("click",()=>showDialog("index-dialog"));
  $("open-notes").addEventListener("click",()=>showDialog("notes-dialog"));
  $("previous").addEventListener("click",()=>navigate(-1));
  $("next").addEventListener("click",()=>navigate(1));
  $("arch-more").addEventListener("click",event=>{
    const id=event.currentTarget.dataset.detailTarget;
    Reveal.slide(deck.findIndex(entry=>entry.id===id),0,-1);
  });
  $("fullscreen").addEventListener("click",fullscreen);
  $("exit-fullscreen").addEventListener("click",fullscreen);
  document.addEventListener("fullscreenchange",fullscreenChanged);
  document.addEventListener("webkitfullscreenchange",fullscreenChanged);
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&document.body.classList.contains("fullscreen-fallback")){
      e.preventDefault();
      document.body.classList.remove("presentation-full","fullscreen-fallback");
      Reveal.layout();
    }
  });
  const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)").matches;
  Reveal.on("ready",update);
  Reveal.on("slidechanged",update);
  Reveal.initialize({
    width:1280,height:720,margin:.008,minScale:.1,maxScale:1.35,center:false,
    view:"slide",scrollActivationWidth:0,
    hash:true,controls:false,progress:true,slideNumber:false,overview:false,touch:false,
    transition:reduceMotion?"none":"fade",transitionSpeed:"fast",pdfMaxPagesPerSlide:1,
    pdfSeparateFragments:false,keyboardCondition:event=>!document.querySelector("dialog[open]") &&
      !event.target.closest("input,select,video,textarea") &&
      (!event.target.closest("button,[role=button],a") || ![" ","Enter"].includes(event.key)),
    keyboard:{73:()=>showDialog("index-dialog"),83:()=>showDialog("notes-dialog"),70:fullscreen,
              32:event=>navigate(event.shiftKey?-1:1),
              33:()=>navigate(-1),37:()=>navigate(-1),38:()=>navigate(-1),
              72:()=>navigate(-1),75:()=>navigate(-1),80:()=>navigate(-1),
              34:()=>navigate(1),39:()=>navigate(1),40:()=>navigate(1),
              74:()=>navigate(1),76:()=>navigate(1),78:()=>navigate(1)},
  }).then(()=>{
    if(printing) document.title+=" · impresión";
  });

  const viewport=document.querySelector(".reveal");
  let touchStart;
  viewport.addEventListener("touchstart",event=>{
    touchStart=event.touches.length===1&&!event.target.closest("input,select,video,button,a,[role=button]")
      ? event.touches[0] : null;
  },{passive:true});
  viewport.addEventListener("touchcancel",()=>{touchStart=null;},{passive:true});
  viewport.addEventListener("touchend",event=>{
    if(!touchStart) return;
    const end=event.changedTouches[0];
    const dx=end.clientX-touchStart.clientX;
    const dy=end.clientY-touchStart.clientY;
    touchStart=null;
    if(Math.abs(dx)<55||Math.abs(dx)<1.4*Math.abs(dy)) return;
    if(event.cancelable) event.preventDefault();
    navigate(dx<0?1:-1);
  });
})();
