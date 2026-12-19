import {edges as hyperEdges,rotateTesseract,sliceTesseract} from './tesseract-geometry.js?v=1';
const $=id=>document.getElementById(id);
const sectionCanvas=$('section'),projectionCanvas=$('projection');
const sectionCtx=sectionCanvas.getContext('2d'),projectionCtx=projectionCanvas.getContext('2d');
const deg=Math.PI/180,TAU=Math.PI*2;
const defaults=[20*deg,35*deg,12*deg,0];
let angles=defaults.slice(),w=0,phase=0,speed=1,rotation=!matchMedia('(prefers-reduced-motion: reduce)').matches,sweep=rotation,dirty=true;
let yaw=.64,pitch=.31,zoom=1,last=0,frameCount=0,mathSum=0,intervalStart=performance.now(),lastRotated=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const cellColors=[[112,155,241],[129,188,250],[91,199,174],[98,228,199],[190,134,227],[213,158,236],[244,176,100],[249,214,142]];
const light=[-.42,.76,.48];
function text(id,value){const el=$(id);if(el.textContent!==String(value))el.textContent=value;}
function prepare(canvas,ctx){
  const r=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),width=Math.max(1,Math.round(r.width*dpr)),height=Math.max(1,Math.round(r.height*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
  return {w:r.width,h:r.height};
}
function camera(size,modelScale){
  const dir=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(dir,right);
  const scale=Math.min(size.w,size.h)*modelScale*zoom;
  function project(p){
    const z=dot(p,dir),persp=7/(7-z);
    return [size.w*.5+dot(p,right)*scale*persp,size.h*.49-dot(p,up)*scale*persp,z];
  }
  return {dir,project};
}
function line(ctx,a,b,style,width=1,dash=null){
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.strokeStyle=style;ctx.lineWidth=width;
  if(dash)ctx.setLineDash(dash);ctx.stroke();if(dash)ctx.setLineDash([]);
}
function circle(ctx,p,r,color){
  ctx.beginPath();ctx.arc(p[0],p[1],r,0,TAU);ctx.fillStyle=color;ctx.fill();
}
function backdrop(ctx,size,camera,grid=true){
  const g=ctx.createRadialGradient(size.w*.55,size.h*.43,0,size.w*.55,size.h*.43,Math.max(size.w,size.h)*.64);
  g.addColorStop(0,'#213447');g.addColorStop(1,'#101923');ctx.fillStyle=g;ctx.fillRect(0,0,size.w,size.h);
  if(grid){
    const {project}=camera;
    for(let i=-3;i<=3;i++){
      line(ctx,project([i*.5,-1.6,-1.5]),project([i*.5,-1.6,1.5]),'#9cbfd31b');
      line(ctx,project([-1.5,-1.6,i*.5]),project([1.5,-1.6,i*.5]),'#9cbfd31b');
    }
    const o=project([0,-1.59,0]);
    line(ctx,o,project([1.15,-1.59,0]),'#b1919066',1.2);
    line(ctx,o,project([0,-1.59,1.15]),'#8aaee366',1.2);
  }
}
function drawSection(section){
  const ctx=sectionCtx,size=prepare(sectionCanvas,ctx),cam=camera(size,.225);
  backdrop(ctx,size,cam);
  const projected=section.points.map(cam.project),faces=section.faces.map(f=>({
    ...f,depth:f.indices.reduce((sum,i)=>sum+projected[i][2],0)/f.indices.length,front:dot(f.normal,cam.dir)>0
  })).sort((a,b)=>a.depth-b.depth);
  const wire=$('wire').checked,visible=new Set();
  if(wire)for(const [a,b] of section.edges)line(ctx,projected[a],projected[b],'#93c8da40',1,[3,4]);
  for(const f of faces){
    // Closed convex cross-section: only the outward-facing polygon sides
    // are visible. Drawing by depth resolves their common borders.
    if(!f.front)continue;
    const color=cellColors[f.facet],lit=clamp(.48+.55*dot(f.normal,light),.29,1.07);
    const points=f.indices.map(i=>projected[i]);
    ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.closePath();
    ctx.fillStyle='rgb('+color.map(v=>Math.min(255,Math.round(v*lit))).join(',')+')';ctx.fill();
    ctx.strokeStyle=wire?'#d6f2f0b0':ctx.fillStyle;ctx.lineWidth=wire?1.35:.75;ctx.stroke();
    for(const i of f.indices)visible.add(i);
  }
  if(wire)for(const i of visible)circle(ctx,projected[i],2.25,'#e3f8fa');
  $('empty').hidden=section.faces.length>0;
}
function perspective4(p){const f=3.7/(3.7-p[3]);return [p[0]*f,p[1]*f,p[2]*f];}
function fadeColor(w){
  const t=clamp((w+2)/4,0,1),cold=[125,127,185],warm=[117,232,226];
  return 'rgb('+cold.map((v,i)=>Math.round(v+(warm[i]-v)*t)).join(',')+')';
}
function drawProjection(rotated,section){
  const ctx=projectionCtx,size=prepare(projectionCanvas,ctx),cam=camera(size,.178);
  backdrop(ctx,size,cam,false);
  const p=rotated.points.map(v=>cam.project(perspective4(v))),ordered=hyperEdges.slice().sort((a,b)=>(p[a[0]][2]+p[a[1]][2])-(p[b[0]][2]+p[b[1]][2]));
  for(const [a,b] of ordered){
    const w=(rotated.points[a][3]+rotated.points[b][3])*.5;
    ctx.globalAlpha=.55+.35*(w+2)/4;line(ctx,p[a],p[b],fadeColor(w),1.35);
  }
  ctx.globalAlpha=1;
  for(let i=0;i<p.length;i++)circle(ctx,p[i],2.8,fadeColor(rotated.points[i][3]));
  const cut=section.points.map(p=>cam.project(perspective4([...p,section.w])));
  for(const [a,b] of section.edges)line(ctx,cut[a],cut[b],'#ffd390c9',2.2);
  for(const v of cut)circle(ctx,v,3,'#ffe4b5');
}
function updateUI(section){
  text('wvalue',(w>=0?'+':'')+w.toFixed(3));$('wslice').value=w;
  text('range','−'+section.span.toFixed(2)+' … +'+section.span.toFixed(2));
  $('wspan').style.left=(2-section.span)/4*100+'%';
  $('wspan').style.width=section.span/2*100+'%';
  $('wmark').style.left=(w+2)/4*100+'%';
  text('verts',section.points.length);text('edges',section.edges.length);text('faces',section.faces.length);text('volume',section.volume.toFixed(3));
  for(let i=0;i<3;i++){const value=(angles[i]/deg%360+360)%360,id=['xw','yw','zw'][i];$(id).value=value;text(id+'a',Math.round(value)+'°');}
  text('status',rotation||sweep?'LIVE':'PAUSED');
}
function draw(){
  const t=performance.now();
  const rotated=rotateTesseract(angles);lastRotated=rotated;
  if(sweep)w=Math.sin(phase)*rotated.span*.95;
  const section=sliceTesseract(rotated,w);
  mathSum+=performance.now()-t;frameCount++;
  drawSection(section);drawProjection(rotated,section);updateUI(section);
}
function tick(t){
  const dt=last?Math.min(.05,(t-last)/1000):0;last=t;
  if(rotation){
    angles[0]=(angles[0]+dt*.56*speed)%TAU;
    angles[1]=(angles[1]+dt*.37*speed)%TAU;
    angles[2]=(angles[2]+dt*.23*speed)%TAU;
  }
  if(sweep)phase+=dt*.9*speed;
  if(rotation||sweep||dirty){draw();dirty=false;}
  if(t-intervalStart>=500){
    if(frameCount){text('compute',(mathSum/frameCount).toFixed(3)+' ms');text('fps',Math.round(frameCount*1000/(t-intervalStart))+' fps');}
    else text('fps','Paused');
    intervalStart=t;frameCount=0;mathSum=0;
  }
  requestAnimationFrame(tick);
}
function setRotation(on){
  rotation=on;$('play').textContent=on?'Pause rotation':'Play rotation';$('play').setAttribute('aria-pressed',String(on));dirty=true;
}
function setSweep(on){
  sweep=on;$('sweep').checked=on;
  if(on)phase=Math.asin(clamp(w/((lastRotated?.span||1)*.95),-1,1));dirty=true;
}
$('play').onclick=()=>setRotation(!rotation);
$('sweep').onchange=()=>setSweep($('sweep').checked);
$('wslice').oninput=()=>{setSweep(false);w=Number($('wslice').value);dirty=true;};
for(let i=0;i<3;i++){
  const input=$(['xw','yw','zw'][i]);
  input.oninput=()=>{setRotation(false);angles[i]=Number(input.value)*deg;dirty=true;};
}
$('speed').oninput=()=>{speed=Number($('speed').value);text('speedval',speed.toFixed(2).replace(/0$/,'')+'×');};
$('wire').onchange=()=>{dirty=true;};
$('fit').onclick=()=>{yaw=.64;pitch=.31;zoom=1;dirty=true;};
$('reset').onclick=()=>{angles=defaults.slice();w=0;phase=0;speed=1;$('speed').value=1;text('speedval','1.0×');yaw=.64;pitch=.31;zoom=1;setRotation(true);setSweep(true);dirty=true;};
for(const canvas of [sectionCanvas,projectionCanvas]){
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.5,1.5);drag=[e.clientX,e.clientY];dirty=true;});
  canvas.addEventListener('pointerup',()=>{drag=null;});canvas.addEventListener('pointercancel',()=>{drag=null;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.45,2.5);dirty=true;},{passive:false});
  canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(e.key))return;e.preventDefault();if(e.key==='ArrowLeft')yaw+=.12;if(e.key==='ArrowRight')yaw-=.12;if(e.key==='ArrowUp')pitch=clamp(pitch+.12,-1.5,1.5);if(e.key==='ArrowDown')pitch=clamp(pitch-.12,-1.5,1.5);if(e.key==='+'||e.key==='=')zoom=clamp(zoom*1.12,.45,2.5);if(e.key==='-')zoom=clamp(zoom/1.12,.45,2.5);dirty=true;});
}
new ResizeObserver(()=>{dirty=true;}).observe(sectionCanvas);
new ResizeObserver(()=>{dirty=true;}).observe(projectionCanvas);
setRotation(rotation);setSweep(sweep);requestAnimationFrame(tick);
