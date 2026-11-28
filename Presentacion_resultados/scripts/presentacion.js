(() => {
  const $ = id => document.getElementById(id);
  const slides = $("slides");
  const index=$("index-list");
  const options=new URLSearchParams(location.search);
  const printing=options.has("print-pdf");
  for(const [i,entry] of deck.entries()){
    const section=document.createElement("section");
    section.id=entry.id;
    if(i===0) section.className="cover";
    section.setAttribute("aria-label",entry.title);
    section.innerHTML=entry.html;
    slides.append(section);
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
  function update(event){
    const i=event.indexh;
    $("position").textContent=String(i+1).padStart(2,"0")+" / "+String(deck.length);
    $("section-name").textContent=deck[i].phase;
    $("previous").disabled=i===0;
    $("next").disabled=i===deck.length-1;
    $("notes-content").innerHTML=`<h3>${deck[i].title}</h3>${event.currentSlide.querySelector(".notes").innerHTML}`;
    const player=$("player");
    if(event.currentSlide.id!=="videos"&&!player.paused) player.pause();
    for(const [j,a] of [...index.querySelectorAll("a")].entries()){
      if(i===j) a.setAttribute("aria-current","page");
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
  $("previous").addEventListener("click",()=>Reveal.prev());
  $("next").addEventListener("click",()=>Reveal.next());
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
    hash:true,controls:false,progress:true,slideNumber:false,overview:true,
    transition:reduceMotion?"none":"fade",transitionSpeed:"fast",pdfMaxPagesPerSlide:1,
    pdfSeparateFragments:false,keyboardCondition:event=>!document.querySelector("dialog[open]") &&
      !event.target.closest("input,select,video,textarea") &&
      (!event.target.closest("button,[role=button],a") || ![" ","Enter"].includes(event.key)),
    keyboard:{73:()=>showDialog("index-dialog"),83:()=>showDialog("notes-dialog"),70:fullscreen,
              33:()=>Reveal.prev(),34:()=>Reveal.next()},
  }).then(()=>{
    if(printing) document.title+=" · impresión";
  });

  // Prevent touch gestures over sliders from also navigating the deck.
  for(const input of document.querySelectorAll("input[type=range],video")){
    for(const name of ["touchstart","touchmove","touchend"]) input.addEventListener(name,e=>e.stopPropagation(),{passive:true});
  }
})();
