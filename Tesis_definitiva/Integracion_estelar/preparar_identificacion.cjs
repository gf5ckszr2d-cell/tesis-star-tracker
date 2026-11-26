const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const dir = path.join(root, 'Star_Tracker_FPGA/Star_Tracker_Oficial/Generadores/Generador_cielo_G5');
const G = require(path.join(dir, 'central_pattern.js'));
const P = require(path.join(dir, 'patron_concentrado.js'));
const rows = P.reference.stars.map(star => G.project(star, P.optics));
const center = rows.filter(r => r.inside);
const fov = 2 * Math.atan(Math.hypot(160/P.optics.focalX,120/P.optics.focalY)) * 180/Math.PI;
const header = 'library ieee;\nuse ieee.std_logic_1164.all;\nuse ieee.numeric_std.all;\n';
const output = path.join(root, 'Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.srcs/sources_1/new');
const save = (name, code) => fs.writeFileSync(path.join(output,name + '.vhd'), header + code + '\n');
const hex = (v,w) => v.toString(16).toUpperCase().padStart(w,'0');
const bits = (v,w) => v.toString(2).padStart(w,'0');
const radians = a => a*Math.PI/180;
const chord = a => 2*(1-Math.cos(radians(a)))*2**24;
const degrees = d => Math.acos(1-d/(2*2**24))*180/Math.PI;
const rays = rows.map(r => {
  const v = [r.XcameraMm,r.YcameraMm,r.ZcameraMm];
  return v.map(x=>Math.round(x/Math.hypot(...v)*32768));
});
const bounds = Array.from({length:128},(_,i)=>Math.round(chord((i+1)*fov/128)));
const pairs = [];
for(let a=0;a<rays.length;a++) for(let b=a+1;b<rays.length;b++){
  const d=Math.floor(rays[a].reduce((s,x,j)=>s+(x-rays[b][j])**2,0)/64);
  if(d>=chord(fov)) continue;
  const bin=bounds.findIndex(v=>d<v);
  if (bin>=0) pairs.push({a,b,d,bin});
}
pairs.sort((a,b)=>a.bin-b.bin||a.d-b.d||a.a-b.a||a.b-b.b);
if(center.length!==8 || rows.length!==48 || pairs.length===0) throw Error('Patron inesperado');
const words=values=>values.map((v,i)=>'  '+i+' => '+v).join(',\n');
save('catalogo_estelar_g5_pkg', [
  'package catalogo_estelar_g5_pkg is',
  'constant CONFIG_CENTRO_X_Q8 : integer := 40832;',
  'constant CONFIG_CENTRO_Y_Q8 : integer := 30592;',
  'constant CONFIG_ESCALA_X : integer := '+Math.round(2**23/P.optics.focalX)+';',
  'constant CONFIG_ESCALA_Y : integer := '+Math.round(2**23/P.optics.focalY)+';',
  'constant CONFIG_MIN_COINCIDENCIAS : positive := 5;',
  'constant TOTAL_ESTRELLAS_G5 : positive := '+rays.length+';',
  'type rom_rayos_t is array(0 to TOTAL_ESTRELLAS_G5-1) of std_logic_vector(47 downto 0);',
  'constant CATALOGO_ESTRELLAS_G5 : rom_rayos_t := (',
  words(rays.map(v=>'x"'+v.map(x=>hex(x&65535,4)).join('')+'"')),');',
  'type rom_xy_t is array(0 to 7) of std_logic_vector(33 downto 0);',
  'constant COORDENADAS_CENTRALES_G5 : rom_xy_t := (',
  words(center.map(r=>'"'+bits(r.xScaled256,17)+bits(r.yScaled256,17)+'"')),');',
  'end package;'
].join('\n'));
const tol=Array.from({length:129},(_,i)=> {
  const upper=(i+1)*fov/128;
  return Math.ceil(chord(upper+0.35)-chord(upper));
});
save('pares_estelares_g5_pkg', [
  'package pares_estelares_g5_pkg is',
  'constant TOTAL_PARES_G5 : positive := '+pairs.length+';',
  'type rom_pares_t is array(0 to TOTAL_PARES_G5-1) of std_logic_vector(47 downto 0);',
  'constant ROM_PARES_G5 : rom_pares_t := (',
  words(pairs.map(p=>'x"'+hex(p.a,3)+hex(p.b,3)+hex(p.d,6)+'"')),');',
  'type inicios_intervalos_t is array(0 to 129) of natural range 0 to TOTAL_PARES_G5;',
  'constant INICIO_INTERVALO_G5 : inicios_intervalos_t := (',
  words(Array.from({length:130},(_,i)=>pairs.filter(r=>r.bin<i).length)),');',
  'type limites_cuerda_t is array(0 to 127) of unsigned(23 downto 0);',
  'constant LIMITE_CUERDA_G5 : limites_cuerda_t := (',
  words(bounds.map(v=>'to_unsigned('+v+',24)')),');',
  'type tolerancias_cuerda_t is array(0 to 128) of unsigned(23 downto 0);',
  'constant TOLERANCIA_CUERDA_G5 : tolerancias_cuerda_t := (',
  words(tol.map(v=>'to_unsigned('+v+',24)')),');','end package;'
].join('\n'));
console.log(rows.length+' referencias, '+center.length+' centrales, '+pairs.length+' pares < '+fov+' grados; mayor par: '+degrees(pairs.at(-1).d).toFixed(2));
