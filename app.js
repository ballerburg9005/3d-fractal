import {presets,getPreset,defaultOptions} from './fractals.js?v=2';
import {Viewer} from './viewer.js?v=2';
import {toGLB,toOBJ,toSTL,toPLY,download} from './exporters.js?v=2';
const $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s));
const fmt=new Intl.NumberFormat();
const keys=['iterations','power','detail','resolution','bounds','refine','iso','polish'];
let viewer,worker=null,request=0,busy=false,result=null,generated=null,generatedSeconds=0,mode='mesh',color=[.278,.62,.565];
const colorFromHex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const initialId=new URLSearchParams(location.search).get('fractal')||'bulb';
for(const p of presets){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name;$('fractal').append(opt);}
function options(){const o={id:$('fractal').value};for(const k of keys)o[k]=Number($(k).value);return o;}
function range(k,min,max,step){const node=$(k);node.min=min;node.max=max;node.step=step;}
function configure(id,values=null){
  const p=getPreset(id),o={...defaultOptions(p.id),...values,id:p.id};
  $('fractal').value=p.id;$('description').textContent=p.description;
  $('iteration-row').hidden=p.id==='sphere';
  $('power-row').hidden=!p.powerLabel;$('power-label').textContent=p.powerLabel||'Power';
  $('detail-row').hidden=!p.detailLabel;$('detail-label').textContent=p.detailLabel||'Parameter';
  $('refine-row').hidden=!p.escape;
  if(p.escape)range('iterations',3,32,1);
  else range('iterations',1,p.id==='tetra'?7:p.id==='menger'||p.id==='cross'?5:1,1);
  if(p.id==='box'){range('power',-2.6,-1.1,.05);range('detail',.6,4.5,.05);}
  else{range('power',2,16,.1);
    if(p.id==='tetra'||p.id==='cross')range('detail',0,.06,.001);
    else range('detail',-.85,.85,.01);
  }
  // Hidden input defaults must remain valid in their HTML range.
  for(const k of keys)if(Number.isFinite(o[k]))$(k).value=o[k];
  updateLabels();
}
function updateLabels(){
  const o=options(),digits={iterations:0,power:2,detail:3,resolution:0,bounds:2,refine:0,iso:3,polish:0};
  for(const k of keys)$(k+'-val').textContent=k==='resolution'?o[k]+'³':String(Number(o[k].toFixed(digits[k])));
  $('gridhint').textContent=fmt.format((o.resolution+1)**3)+' lattice samples · '+(2*o.bounds/o.resolution).toFixed(4)+' unit spacing';
  all('[data-resolution]').forEach(b=>b.classList.toggle('active',Number(b.dataset.resolution)===o.resolution));
  $('dirty').textContent=generated&&JSON.stringify(o)!==JSON.stringify(generated)?'Settings changed — regenerate to apply.':'';
}
function updateButtons(){
  $('sample').disabled=busy||!viewer;$('generate').disabled=busy||!viewer;$('cancel').hidden=!busy;
  all('[data-mode]').forEach(b=>{
    b.classList.toggle('selected',b.dataset.mode===mode);
    b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    b.disabled=!viewer||(!result&&busy);
  });
  all('[data-export]').forEach(b=>{
    const kind=b.dataset.export;
    b.disabled=busy||!result||(kind==='points'?!result.positions.length:kind==='json'?false:!result.indices.length);
  });
}
function setMode(next){
  mode=next;if(viewer){viewer.mode=next;viewer.draw();}
  $('mode-tag').textContent=next==='points'?'Surface point cloud':next==='wire'?'Triangle edges':'Triangle mesh';
  updateButtons();
}
function createWorker(){
  worker=new Worker(new URL('./worker.js?v=2',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{
    if(data.request!==request)return;
    if(data.type==='progress'){
      $('progress-text').textContent=data.stage+' · '+Math.round(data.value*100)+'%';
      $('progress-bar').value=data.value;return;
    }
    if(data.type==='error'){fail(data.message);return;}
    if(data.type==='result'){
      busy=false;$('progress').hidden=true;result=data.result;generated=pending;generatedSeconds=data.elapsed;
      const fit=!viewer.result||!lastOptions||lastOptions.id!==generated.id||lastOptions.bounds!==generated.bounds;
      lastOptions=generated;
      viewer.setGeometry(result,generated.bounds,fit);
      setMode(data.mesh?requestedMode:'points');
      $('view-title').textContent=getPreset(generated.id).name;
      $('vertices').textContent=fmt.format(result.positions.length/3);
      $('triangles').textContent=fmt.format(result.indices.length/3);
      $('samples').textContent=fmt.format(result.gridPoints);
      $('time').textContent=generatedSeconds.toFixed(2)+' s';
      $('empty').hidden=!!result.positions.length;
      $('empty').textContent='No surface crossings found. Try a larger extent, different parameters, or higher resolution.';
      $('warning').hidden=!result.boundaryInside;
      $('warning').textContent=result.boundaryInside?'The solid touches the sampling bounds. The mesh may be open at the edge; increase Half extent before exporting.':'';
      updateLabels();updateButtons();
    }
  };
  worker.onerror=e=>fail(e.message||'The worker could not run. Serve these files using a web server.');
}
function fail(message){
  busy=false;$('progress').hidden=true;$('warning').hidden=false;$('warning').textContent=message;updateButtons();
}
let pending=null,lastOptions=null,requestedMode='mesh';
function run(mesh=true,useOptions=options(),next=mesh?'mesh':'points'){
  if(!viewer||busy)return;
  if(!worker)createWorker();
  busy=true;pending={...useOptions};requestedMode=next;request++;
  $('progress').hidden=false;$('progress-text').textContent=mesh?'Preparing tessellation…':'Preparing point samples…';$('progress-bar').value=0;
  $('export-status').textContent='';updateButtons();
  worker.postMessage({options:pending,mesh,request});
}
function cancel(){
  if(worker){worker.terminate();worker=null;}request++;busy=false;$('progress').hidden=true;$('dirty').textContent='Generation canceled.';updateButtons();
}
function changeColor(hex){
  color=colorFromHex(hex);$('custom-color').value=hex;
  all('[data-color]').forEach(b=>{const selected=b.dataset.color===hex;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  if(viewer){viewer.color=color;viewer.draw();}
}
function spin(on){
  $('autorotate').checked=on;$('spin').setAttribute('aria-pressed',String(on));if(viewer)viewer.auto=on;
}
$('fractal').addEventListener('change',()=>configure($('fractal').value));
$('reset').onclick=()=>configure($('fractal').value);
for(const k of keys)$(k).addEventListener('input',updateLabels);
all('[data-resolution]').forEach(b=>b.onclick=()=>{$('resolution').value=b.dataset.resolution;updateLabels();});
$('generate').onclick=()=>run(true);$('sample').onclick=()=>run(false);$('cancel').onclick=cancel;
all('[data-mode]').forEach(b=>b.onclick=()=>{
  const next=b.dataset.mode;
  if(busy)return;
  if(next!=='points'&&(!result||!result.indices.length)){run(true,generated||options(),next);return;}
  setMode(next);
});
$('fit').onclick=()=>viewer?.fit();$('zoom-in').onclick=()=>viewer?.zoom(.8);$('zoom-out').onclick=()=>viewer?.zoom(1.25);
$('spin').onclick=()=>spin(!$('autorotate').checked);$('autorotate').onchange=()=>spin($('autorotate').checked);
$('point-size').oninput=()=>{$('point-size-val').textContent=$('point-size').value;if(viewer){viewer.pointSize=Number($('point-size').value);viewer.draw();}};
all('[data-color]').forEach(b=>b.onclick=()=>changeColor(b.dataset.color));$('custom-color').oninput=()=>changeColor($('custom-color').value);
all('[data-export]').forEach(b=>b.onclick=async()=>{
  if(!result||busy)return;
  const type=b.dataset.export, name=generated.id+'-'+generated.resolution, status=$('export-status');
  status.textContent='Preparing '+type.toUpperCase()+'…';await new Promise(r=>setTimeout(r,20));
  try{
    if(type==='glb')download(name+'.glb',toGLB(result,color),'model/gltf-binary');
    else if(type==='obj')download(name+'.obj',toOBJ(result),'text/plain');
    else if(type==='stl')download(name+'.stl',toSTL(result));
    else if(type==='ply')download(name+'.ply',toPLY(result));
    else if(type==='points')download(name+'-points.ply',toPLY({...result,positions:result.pointPositions||result.positions},true));
    else download(name+'.json',JSON.stringify({version:1,...generated,color:$('custom-color').value},null,2),'application/json');
    status.textContent='Download requested.';
  }catch(e){status.textContent='Export failed: '+e.message;}
});
$('import-preset').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const o=JSON.parse(await file.text());
    if(o.version!==1||!presets.some(p=>p.id===o.id)||keys.filter(k=>k!=='polish').some(k=>typeof o[k]!=='number'||!Number.isFinite(o[k])))throw new Error('Invalid fractal preset.');
    configure(o.id,o);if(/^#[0-9a-f]{6}$/i.test(o.color))changeColor(o.color);
    $('dirty').textContent='Preset loaded — regenerate to apply.';
    $('export-status').textContent='Preset loaded.';
  }catch(err){$('export-status').textContent='Could not load preset: '+err.message;}
  e.target.value='';
};
configure(initialId);
try{
  viewer=new Viewer($('viewport'));changeColor('#479e90');run(true);
}catch(e){fail(e.message);$('empty').hidden=false;$('empty').textContent='Could not initialize the 3D viewer.';}
