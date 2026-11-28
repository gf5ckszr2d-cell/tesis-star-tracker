(() => {
  const {latest,history}=window.labSnapshot;
  const byId=id=>document.getElementById(id);
  const format=new Intl.NumberFormat("es-PE",{maximumFractionDigits:3});
  const angle=x=>x==null?"—":format.format(x)+"°";
  const number=x=>x==null?"—":format.format(x);
  const date=new Intl.DateTimeFormat("es-PE",{dateStyle:"medium",timeStyle:"short"});
  const stages={captura:"Captura",centroides:"Centroides",identificacion:"Identificación",triad:"TRIAD",total:"Total hasta actitud"};
  const rows=document.createDocumentFragment();
  for(const sample of history){
    const row=document.createElement("tr");
    for(const value of [date.format(new Date(sample.fecha))+" · #"+sample.foto,number(sample.centroides),
      number(sample.coincidencias),sample.valida?"Válida":"Inválida",
      ...Object.keys(stages).map(id=>number(sample.latencia?.[id]?.ms))]){
      const cell=document.createElement("td");
      cell.textContent=value;
      row.append(cell);
    }
    rows.append(row);
  }
  byId("historial-filas").append(rows);
  byId("historial-estado").textContent=`${history.length} capturas guardadas`;
  byId("lab-image").src="ultima.png";
  byId("lab-photo-note").textContent=`Foto ${latest.foto} · ${date.format(new Date(latest.fecha))}`;
  byId("lab-result-message").textContent=latest.valida?"Actitud válida":"Actitud inválida";
  byId("calibracion-estado").textContent=latest.encuadre?.centrado?"✓ Calibrado":"";
  document.querySelectorAll("#lab-quaternion dd").forEach((cell,i)=>{
    cell.textContent=latest.actitud?.cuaternion?.[i]?.toFixed(5)??"—";
  });
  const axes={pitch:"x",yaw:"y",roll:"z"};
  document.querySelectorAll("[data-angle]").forEach(row=>{
    const axis=row.dataset.angle;
    row.cells[1].textContent=angle(latest.escena?.pose?.[axis]);
    row.cells[2].textContent=angle(latest.actitud?.[axes[axis]]);
    row.cells[3].textContent=angle(latest.comparacion?.error_ejes?.[axes[axis]]);
  });
  byId("lab-error-total").textContent=angle(latest.comparacion?.error_angular);
  for(const [id,label] of Object.entries(stages)){
    const timing=latest.latencia?.[id];
    if(!timing) continue;
    const term=document.createElement("dt"), value=document.createElement("dd");
    term.textContent=label;
    value.textContent=timing.ms.toFixed(6)+" ms";
    value.title=timing.ciclos+" ciclos";
    byId("lab-latencia").append(term,value);
  }
  byId("lab-empty").hidden=true;
  byId("lab-estimate-output").hidden=false;
  const cross=byId("rotation-cross-view"), original=byId("rotation-cross");
  cross.addEventListener("click",()=>original.click());
  new MutationObserver(()=>{
    cross.textContent=original.textContent;
    cross.setAttribute("aria-pressed",original.getAttribute("aria-pressed"));
  }).observe(original,{attributes:true,attributeFilter:["aria-pressed"],childList:true});
})();
