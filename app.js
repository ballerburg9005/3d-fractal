import {makePrintOptions,meshBounds} from './print-tools.js?v=10';
import {boostedResolution} from './resolution.js?v=10';
import {presets,getPreset,defaultOptions} from './fractals.js?v=10';
import {Viewer} from './viewer.js?v=10';
import {colorize,paletteColor} from './colors.js?v=10';
import {toGLB,toOBJ,toPrintSTL,toPLY,download} from './exporters.js?v=10';
const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s)),fmt=new Intl.NumberFormat();
const keys=['iterations','power','detail','resolution','bounds','refine','iso','polish'];
let viewer,worker=null,request=0,busy=false,sequenceBusy=false,result=null,generated=null,generatedSeconds=0,mode='mesh',color=[.278,.62,.565];
let pending=null,pendingBaseResolution=null,generatedBaseResolution=null,pendingSource=null,generatedSource=null,lastOptions=null,requestedMode='mesh',frames=[],sequenceInfo=null,playTimer=null;
const colorFromHex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const initialId=new URLSearchParams(location.search).get('fractal')||'bulb';
let sharedGrid=128;
try{const saved=Number(localStorage.getItem('fractal-grid-resolution'));if(Number.isInteger(saved)&&saved>=32&&saved<=512&&saved%16===0)sharedGrid=saved;}catch{}
function setSharedGrid(value){const next=Math.max(32,Math.min(512,Math.round(Number(value)/16)*16));if(!Number.isFinite(next)||next===sharedGrid)return;sharedGrid=next;try{localStorage.setItem('fractal-grid-resolution',String(sharedGrid));}catch{}}
function sliceGrid(){return $('slice-resolution').value==='grid'?sharedGrid:Number($('slice-resolution').value);}
function cacheHint(){if(!sequenceInfo)$('cache-info').textContent=$('slice-count').value+' frames · '+sliceGrid()+'³ per frame';}

const equivalent=(a,b)=>Object.keys(a).every(k=>typeof a[k]==='number'?Math.abs(a[k]-b[k])<.00051:a[k]===b[k]);
for(const [label,items] of [
  ['Escape-time fractals',presets.filter(p=>p.escape)],
  ['Surface fractals & functional prints',presets.filter(p=>p.object)],
  ['Sculptural fractals',presets.filter(p=>p.sculpture)],
  ['3D-printing collection',presets.filter(p=>p.print&&!p.sculpture&&!p.object)],
  ['Classic geometric fractals',presets.filter(p=>!p.escape&&!p.print)]]){
  const group=document.createElement('optgroup');group.label=label;
  for(const p of items){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name;group.append(opt);}
  $('fractal').append(group);
}
function options(){
  const o={id:$('fractal').value};for(const k of keys)o[k]=Number($(k).value);
  o.fieldMode=$('field-mode').value;o.adaptive=$('adaptive').checked;o.backend=$('backend').value;o.geometryLimit=Number($('geometry-limit').value);return o;
}
function range(k,min,max,step){const node=$(k);node.min=min;node.max=max;node.step=step;}
function configure(id,values=null){
  const p=getPreset(id),o={...defaultOptions(p.id),resolution:sharedGrid,...values,id:p.id};
  if(values&&Number.isFinite(values.resolution))setSharedGrid(values.resolution);o.resolution=sharedGrid;
  $('fractal').value=p.id;$('description').textContent=p.description;
  $('print-hint').hidden=!p.printHint;$('print-hint').textContent=p.printHint||'';
  $('iteration-row').hidden=p.id==='sphere';
  $('power-row').hidden=!p.powerLabel;$('power-label').textContent=p.powerLabel||'Power';
  $('detail-row').hidden=!p.detailLabel;$('detail-label').textContent=p.detailLabel||'Parameter';
  $('refine-row').hidden=!p.escape&&!p.print;
  $('field-mode-row').hidden=!p.escape;
  $('slice-settings').hidden=p.id!=='quaternion';$('precompute').hidden=p.id!=='quaternion';
  $('slice-player').hidden=p.id!=='quaternion'||!sequenceInfo;
  if(p.escape)range('iterations',3,48,1);
  else range('iterations',1,p.maxDepth??(p.id==='tetra'?7:p.id==='menger'||p.id==='cross'?5:1),1);
  if(p.id==='box'){range('power',-2.6,-1.1,.05);range('detail',.6,4.5,.05);}
  else{range('power',2,16,.1);
    if(p.detailRange)range('detail',...p.detailRange);
    else if(p.id==='tetra'||p.id==='cross')range('detail',0,.06,.001);
    else if(p.id==='quaternion')range('detail',-2,2,.001);
    else range('detail',-.85,.85,.01);
  }
  range('iso',p.escape?0:-1.5,1.5,.05);
  $('iso-label').textContent=p.escape?'Envelope (cells)':'Surface offset (cells)';
  for(const k of keys)if(Number.isFinite(o[k]))$(k).value=o[k];
  if(values&&['auto','gpu','webgl','cpu'].includes(values.backend))$('backend').value=values.backend;
  if(values&&[50000000,100000000,150000000].includes(values.geometryLimit))$('geometry-limit').value=values.geometryLimit;
  $('field-mode').value=p.escape&&o.fieldMode==='escape'?'escape':'distance';$('adaptive').checked=!!o.adaptive&&p.escape;
  updateLabels();updateButtons();
}
function updateLabels(){
  setSharedGrid($('resolution').value);cacheHint();
  const o=options(),p=getPreset(o.id),digits={iterations:0,power:2,detail:3,resolution:0,bounds:2,refine:0,iso:2,polish:0};
  for(const k of keys)$(k+'-val').textContent=k==='resolution'?o[k]+'³':String(Number(o[k].toFixed(digits[k])));
  $('iso-row').hidden=p.escape&&o.fieldMode==='escape';
  $('adaptive-row').hidden=!p.escape||o.fieldMode==='escape';
  $('compute-hint').textContent=o.backend==='cpu'?'CPU field sampling with optional exterior skips.':o.backend==='gpu'?'Require WebGPU; samples all grid locations.':o.backend==='webgl'?'Require WebGL 2 float-texture compute.':'Auto tries WebGPU, WebGL 2 compute, then CPU.';
  $('gridhint').textContent=fmt.format((o.resolution+1)**3)+' grid locations · '+(2*o.bounds/o.resolution).toFixed(4)+' unit spacing'+(o.resolution>=384?' · may take minutes':'');
  all('[data-resolution]').forEach(b=>b.classList.toggle('active',Number(b.dataset.resolution)===o.resolution));
  all('[data-grid-multiplier]').forEach(b=>{
    const m=Number(b.dataset.gridMultiplier),n=boostedResolution(sharedGrid,m);
    b.title='Tessellate '+fmt.format(n)+'³ cells ('+m+'× per axis; '+m**3+'× cells)';b.setAttribute('aria-label',b.title);
  });
  const shown=generated&&generated.resolution!==generatedBaseResolution&&generatedBaseResolution!==null;
  const status=generated?.printOptimized?'Print optimized · '+fmt.format(generated.resolution)+'³ · '+generated.printFeatureMm+' mm detail target.':shown?'Showing '+fmt.format(generated.resolution)+'³ mesh.':'';
  const changed=generated&&!equivalent(o,generatedSource??{...generated,resolution:generatedBaseResolution??generated.resolution});
  const printChanged=generated?.printOptimized&&(Number($('print-size').value)!==generated.printSizeMm||Number($('print-feature').value)!==generated.printFeatureMm);
  $('dirty').textContent=[status,changed?'Settings changed — regenerate to apply.':'',printChanged?'Print size/detail changed — optimize again.':''].filter(Boolean).join(' ');
}
function updateButtons(){
  all('[data-grid-multiplier]').forEach(b=>b.disabled=busy||!viewer);
  $('optimize-print').disabled=busy||!viewer;
  $('sample').disabled=busy||!viewer;$('generate').disabled=busy||!viewer;$('cancel').hidden=!busy;
  $('precompute').disabled=busy||!viewer||$('fractal').value!=='quaternion';$('fractal').disabled=sequenceBusy;
  $('play-slices').disabled=busy||!sequenceInfo;$('slice-scrub').disabled=busy||!sequenceInfo;
  $('clear-cache').disabled=busy;
  all('[data-mode]').forEach(b=>{
    b.classList.toggle('selected',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode));b.disabled=!viewer||busy;
  });
  all('[data-export]').forEach(b=>{
    const kind=b.dataset.export;b.disabled=busy||!result||(kind==='points'?!(result.pointPositions||result.positions).length:kind==='json'?false:!result.indices.length);
  });
}
function setMode(next){
  mode=next;if(viewer){viewer.mode=next;viewer.draw();}
  $('mode-tag').textContent=next==='points'?'Raw axis-edge point cloud':next==='wire'?'Triangle edges':'Triangle mesh';
  updateButtons();
}
function present(r,o,elapsed,next='mesh',forceFit=false,baseResolution=o.resolution,source=null){
  result=r;generated=o;generatedSource=source;generatedBaseResolution=baseResolution;generatedSeconds=elapsed;
  const fit=forceFit||!viewer.result||!lastOptions||lastOptions.id!==o.id||lastOptions.bounds!==o.bounds;
  lastOptions=o;mode=next;viewer.mode=next;viewer.setGeometry(r,o.bounds,fit);
  setMode(next);
  $('view-title').textContent=getPreset(o.id).name+(o.id==='quaternion'?' · W '+o.detail.toFixed(3):'')+(o.printOptimized?' · Print optimized':'')+(o.resolution!==baseResolution?' · '+fmt.format(o.resolution)+'³':'');
  $('vertices').textContent=fmt.format((r.pointPositions||r.positions).length/3);
  $('triangles').textContent=fmt.format(r.indices.length/3);
  $('samples').textContent=fmt.format(r.actualSamples??r.gridPoints);$('time').textContent=Number.isFinite(elapsed)?elapsed.toFixed(2)+' s':'Cached';
  const actual=r.backend||'CPU',gpu=actual!=='CPU',t=r.timings;
  $('backend-badge').textContent=gpu?'GPU compute · '+actual.replace(' + CPU',''):r.fallback?'CPU fallback':'CPU compute';
  $('backend-badge').dataset.compute=gpu?'gpu':r.fallback?'fallback':'cpu';
  $('compute-status').textContent=gpu?actual+' · '+r.adapter:r.fallback?'CPU fallback (GPU unavailable)':'CPU · sampling & tessellation';
  $('compute-timings').textContent=t?[
    t.init>0.02?'Setup '+t.init.toFixed(2)+' s':'',
    gpu?'GPU field/readback '+t.gpu.toFixed(2)+' s':'',
    (gpu&&r.threads>1?'GPU + parallel contour wall '+t.pipeline.toFixed(2)+' s':(gpu?'CPU contour':'CPU field & contour')+' '+t.contour.toFixed(2)+' s')+(r.threads?' · '+r.threads+' CPU worker'+(r.threads===1?'':'s')+(r.requestedThreads>r.threads?' (target '+r.requestedThreads+')':''):''),
    t.polish>0?'Polish '+t.polish.toFixed(2)+' s':'',
    t.gpuColor>0?'GPU orbit '+t.gpuColor.toFixed(2)+' s':'',
    'CPU colors '+t.color.toFixed(2)+' s'
  ].filter(Boolean).join(' · '):'';
  const gl=viewer.gl,dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=(dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))||gl.getParameter(gl.RENDERER)||'not disclosed';
  $('compute-note').textContent=[r.fallback||r.backendNote||'', 'Viewport renderer: '+renderer].filter(Boolean).join(' · ');
  $('empty').hidden=!!r.positions.length;$('empty').textContent='No surface here. Choose another slice or adjust the fractal settings.';
  const messages=[];
  if(r.boundaryInside)messages.push('Solid touches sampling bounds. Increase Half extent before exporting a closed mesh.');
  if(r.budgetRequested&&r.budgetRequested!==o.resolution)messages.push('Geometry budget: requested '+fmt.format(r.budgetRequested)+'³, completed '+fmt.format(o.resolution)+'³. Increase the geometry budget under Advanced settings if your system has enough RAM.');
  if(r.printReport){messages.push('Print optimization: '+fmt.format(r.printReport.triangles)+' triangles · '+r.printReport.removed+' tiny disconnected shells removed · '+r.printReport.components+' remaining shell'+(r.printReport.components===1?'':'s')+'. Check minimum walls and supports in your slicer.');if(r.printReport.boundary||r.printReport.nonmanifold||r.printReport.inconsistent||r.printReport.degenerate)messages.push('Mesh audit: '+r.printReport.boundary+' open, '+r.printReport.nonmanifold+' nonmanifold, '+r.printReport.inconsistent+' inconsistent edges; '+r.printReport.degenerate+' degenerate faces. Repair before printing.');else if(r.indices.length)messages.push('Edge audit: closed, consistently wound.');if(o.printFloor==null)messages.push('A flat base could not be estimated; STL will still be placed on the bed.');}
  $('warning').hidden=!messages.length;$('warning').textContent=messages.join(' ');
  updateColorAvailability();updateLabels();updateButtons();
}
function createWorker(){
  worker=new Worker(new URL('./worker.js?v=10',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{
    if(data.request!==request)return;
    if(data.type==='progress'){
      $('progress-text').textContent=data.stage+' · '+Math.round(data.value*100)+'%';$('progress-bar').value=data.value;return;
    }
    if(data.type==='error'){fail(data.message);return;}
    if(data.type==='frame'){
      frames[data.index]={result:data.result,options:data.options};
      $('cache-info').textContent=frames.length+' / '+sequenceInfo.frames+' slices · '+(data.bytes/1048576).toFixed(1)+' MiB cached';
      return;
    }
    if(data.type==='sequenceDone'){
      busy=false;sequenceBusy=false;$('progress').hidden=true;
      let nearest=0;for(let i=1;i<frames.length;i++)if(Math.abs(frames[i].options.detail-pending.detail)<Math.abs(frames[nearest].options.detail-pending.detail))nearest=i;
      $('slice-player').hidden=false;$('slice-scrub').max=frames.length-1;
      $('cache-info').textContent=frames.length+(data.truncated?' / '+sequenceInfo.frames:'')+' slices · '+(data.bytes/1048576).toFixed(1)+' MiB · '+data.elapsed.toFixed(1)+' s'+(data.truncated?' · Cache limit reached; completed slices retained.':'');
      showFrame(nearest,true);updateButtons();return;
    }
    if(data.type==='result'){
      busy=false;$('progress').hidden=true;if(data.requestedResolution!==data.options?.resolution)data.result.budgetRequested=data.requestedResolution;present(data.result,data.options??pending,data.elapsed,data.mesh?requestedMode:'points',false,pendingBaseResolution,pendingSource);
    }
  };
  worker.onerror=e=>fail(e.message||'Worker could not run. Serve the files over HTTP.');
}
function stopPlayback(){if(playTimer!==null){clearInterval(playTimer);playTimer=null;}$('play-slices').textContent='▶';$('play-slices').setAttribute('aria-label','Play 4D slices');}
function clearCache(){
  stopPlayback();frames=[];sequenceInfo=null;$('slice-player').hidden=true;
  cacheHint();updateButtons();
}
function fail(message){
  if(sequenceBusy)clearCache();busy=false;sequenceBusy=false;$('progress').hidden=true;$('warning').hidden=false;$('warning').textContent=message;updateButtons();
}
function run(mesh=true,useOptions=options(),next=mesh?'mesh':'points',baseResolution=useOptions.resolution,source=options()){
  if(!viewer||busy)return;stopPlayback();
  if(!worker)createWorker();
  busy=true;pending={...useOptions};pendingBaseResolution=baseResolution;pendingSource=source;requestedMode=next;request++;
  $('backend-badge').textContent='Computing…';delete $('backend-badge').dataset.compute;
  $('progress').hidden=false;$('progress-text').textContent=mesh?'Preparing '+fmt.format(pending.resolution)+'³ tessellation…':'Preparing point samples…';$('progress-bar').value=0;
  $('export-status').textContent='';updateButtons();worker.postMessage({options:pending,mesh,request});
}
function cancel(){
  if(worker){worker.terminate();worker=null;}request++;if(sequenceBusy)clearCache();busy=false;sequenceBusy=false;$('progress').hidden=true;$('dirty').textContent='Generation canceled.';updateButtons();
}
function runSequence(){
  if(busy||!viewer||$('fractal').value!=='quaternion')return;
  const min=Number($('slice-min').value),max=Number($('slice-max').value),count=Number($('slice-count').value),resolution=sliceGrid();
  if(!(min<max&&min>=-2&&max<=2)){$('cache-info').textContent='Choose an increasing W interval inside −2 to 2.';return;}
  clearCache();if(!worker)createWorker();
  sequenceInfo={min,max,frames:count,resolution,budgetMiB:Number($('slice-budget').value)};pending=options();
  busy=true;sequenceBusy=true;request++;$('progress').hidden=false;$('progress-bar').value=0;$('progress-text').textContent='Preparing 4D cache…';updateButtons();
  worker.postMessage({options:pending,sequence:sequenceInfo,mesh:true,request});
}
function showFrame(i,fit=false){
  const f=frames[i];if(!f)return;
  const w=f.options.detail;
  $('slice-scrub').value=i;$('slice-position').textContent=w.toFixed(3);$('slice-frame').textContent=(i+1)+' / '+frames.length;
  $('detail').value=w;present(f.result,f.options,NaN,mode,fit);
}
function changeColor(hex,solid=true){
  color=colorFromHex(hex);$('custom-color').value=hex;
  all('[data-color]').forEach(b=>{const selected=b.dataset.color===hex;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  if(viewer)viewer.color=color;if(solid)$('color-mode').value='solid';changeColorMode();
}
function updateColorAvailability(){
  if(!generated)return;
  const escape=getPreset(generated.id).escape;
  for(const k of ['orbit','escape'])$('color-mode').querySelector('[value="'+k+'"]').disabled=!escape;
  if(!escape&&['orbit','escape'].includes($('color-mode').value)){$('color-mode').value='dimension';changeColorMode();}
}
function changeColorMode(){
  const mode=$('color-mode').value,palette=$('palette').value;
  $('palette-row').hidden=mode==='solid';
  $('palette-low').textContent=mode==='dimension'?'D ≈ 1.5':mode==='orbit'?'Far from trap':'Early escape';
  $('palette-high').textContent=mode==='dimension'?'D ≈ 3.0':mode==='orbit'?'Near trap':'Later escape';
  $('color-explain').textContent=mode==='dimension'?'Finite-scale estimate of local surface complexity.':mode==='orbit'?'Closest approach to coordinate-plane orbit traps.':mode==='escape'?'Continuous iteration bands near the escape surface.':'';
  const stops=Array.from({length:9},(_,i)=>'rgb('+Array.from(paletteColor(i/8,palette),v=>Math.round(v*255)).join(',')+')');
  $('palette-gradient').style.background='linear-gradient(90deg,'+stops.join(',')+')';
  viewer?.setColorMode(mode,palette);
}
function spin(on){$('autorotate').checked=on;$('spin').setAttribute('aria-pressed',String(on));if(viewer)viewer.auto=on;}
$('fractal').addEventListener('change',()=>{stopPlayback();configure($('fractal').value);});
$('reset').onclick=()=>configure($('fractal').value);
for(const k of keys)$(k).addEventListener('input',updateLabels);
$('print-size').oninput=updateLabels;$('print-feature').oninput=updateLabels;$('geometry-limit').onchange=updateLabels;$('field-mode').onchange=updateLabels;$('backend').onchange=updateLabels;$('adaptive').onchange=updateLabels;
all('[data-resolution]').forEach(b=>b.onclick=()=>{$('resolution').value=b.dataset.resolution;updateLabels();});
$('generate').onclick=()=>run(true);
$('optimize-print').onclick=()=>{
  if(!viewer||busy)return;
  try{
    const source=options(),size=Number($('print-size').value),feature=Number($('print-feature').value);
    const shapeKeys=['id','iterations','power','detail','bounds','fieldMode','iso'];
    const reference=generatedSource??generated;
    const bounds=result?.positions.length&&reference&&shapeKeys.every(k=>source[k]===reference[k])?(generated?.printOptimized?generated.printSourceBounds:meshBounds(result.positions)):null;
    run(true,makePrintOptions(source,size,feature,bounds),'mesh',source.resolution,source);
  }catch(e){fail(e.message);}
};
all('[data-grid-multiplier]').forEach(b=>b.onclick=()=>{
  if(busy||!viewer)return;
  const o=options(),m=Number(b.dataset.gridMultiplier),n=boostedResolution(o.resolution,m);
  if(n>=1024&&!confirm('Tessellate a '+fmt.format(n)+'³ grid ('+fmt.format(n**3)+' cells)?\nThis is '+m**3+'× the base cell count. It may take a long time and substantial RAM; the browser may hit its geometry or GPU limits.'))return;
  run(true,{...o,resolution:n},'mesh',o.resolution);
});$('sample').onclick=()=>run(false);$('cancel').onclick=cancel;
$('precompute').onclick=runSequence;$('clear-cache').onclick=clearCache;
for(const k of ['slice-count','slice-resolution','slice-budget'])$(k).onchange=cacheHint;
$('slice-scrub').oninput=()=>{stopPlayback();showFrame(Number($('slice-scrub').value));};
$('play-slices').onclick=()=>{
  if(playTimer!==null){stopPlayback();return;}
  if(!sequenceInfo||busy)return;$('play-slices').textContent='⏸';$('play-slices').setAttribute('aria-label','Pause 4D slices');
  playTimer=setInterval(()=>showFrame((Number($('slice-scrub').value)+1)%frames.length),125);
};
all('[data-mode]').forEach(b=>b.onclick=()=>{
  const next=b.dataset.mode;if(busy)return;
  if(next!=='points'&&(!result||!result.indices.length)&&result?.positions.length){run(true,generated||options(),next,generatedBaseResolution??options().resolution);return;}setMode(next);
});
$('fit').onclick=()=>viewer?.fit();$('zoom-in').onclick=()=>viewer?.zoom(.8);$('zoom-out').onclick=()=>viewer?.zoom(1.25);
$('spin').onclick=()=>spin(!$('autorotate').checked);$('autorotate').onchange=()=>spin($('autorotate').checked);
$('point-size').oninput=()=>{$('point-size-val').textContent=$('point-size').value;if(viewer){viewer.pointSize=Number($('point-size').value);viewer.draw();}};
$('ao').oninput=()=>{$('ao-val').textContent=Math.round(Number($('ao').value)*100)+'%';if(viewer){viewer.ao=Number($('ao').value);viewer.draw();}};
all('[data-color]').forEach(b=>b.onclick=()=>changeColor(b.dataset.color));$('custom-color').oninput=()=>changeColor($('custom-color').value);
$('color-mode').onchange=changeColorMode;$('palette').onchange=changeColorMode;
all('[data-export]').forEach(b=>b.onclick=async()=>{
  if(!result||busy)return;stopPlayback();
  const type=b.dataset.export,name=generated.id+'-'+generated.resolution+(generated.id==='quaternion'?'-w'+generated.detail.toFixed(3):''),status=$('export-status');
  status.textContent='Preparing '+type.toUpperCase()+'…';await new Promise(r=>setTimeout(r,20));
  try{
    const cm=$('color-mode').value,pal=$('palette').value,colors=colorize(result,cm,pal);
    if(type==='glb')download(name+'.glb',toGLB({...result,colors},colors?[1,1,1]:color),'model/gltf-binary');
    else if(type==='obj')download(name+'.obj',toOBJ(result),'text/plain');
    else if(type==='stl'){const mm=Number($('print-size').value);if(!Number.isFinite(mm)||mm<1||mm>2000)throw Error('Choose an STL size between 1 and 2000 mm.');download(name+'-'+mm+'mm.stl',toPrintSTL(result,mm));}
    else if(type==='ply')download(name+'.ply',toPLY({...result,colors}));
    else if(type==='points')download(name+'-points.ply',toPLY({...result,positions:result.pointPositions||result.positions,colors:colorize(result,cm,pal,true)},true));
    else download(name+'.json',JSON.stringify({version:2,...generated,baseResolution:generatedBaseResolution,source:generatedSource,color:$('custom-color').value,colorMode:cm,palette:pal},null,2),'application/json');
    status.textContent='Download requested.';
  }catch(e){status.textContent='Export failed: '+e.message;}
});
$('import-preset').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const o=JSON.parse(await file.text());
    if(![1,2].includes(o.version)||!presets.some(p=>p.id===o.id)||keys.filter(k=>k!=='polish').some(k=>typeof o[k]!=='number'||!Number.isFinite(o[k])))throw Error('Invalid fractal preset.');
    if(o.version===1){o.iso=getPreset(o.id).escape?.35:o.iso/(2*o.bounds/o.resolution);o.fieldMode='distance';o.adaptive=getPreset(o.id).escape;}
    configure(o.id,{...o,...(o.source??{}),resolution:o.baseResolution??o.resolution});if(o.printOptimized){if(o.printSizeMm)$('print-size').value=o.printSizeMm;if(o.printFeatureMm)$('print-feature').value=o.printFeatureMm;}if(/^#[0-9a-f]{6}$/i.test(o.color))changeColor(o.color,false);
    if(['dimension','orbit','escape','solid'].includes(o.colorMode))$('color-mode').value=o.colorMode;
    if(['aurora','ember','spectrum','ice'].includes(o.palette))$('palette').value=o.palette;changeColorMode();
    $('dirty').textContent='Preset loaded — regenerate to apply.'+(o.printOptimized?' Use Optimize for 3D print.':o.baseResolution&&[2,4,10].includes(o.resolution/o.baseResolution)?' Use '+(o.resolution/o.baseResolution)+'× for the saved mesh resolution.':'');$('export-status').textContent='Preset loaded.';
  }catch(err){$('export-status').textContent='Could not load preset: '+err.message;}
  e.target.value='';
};
configure(initialId);$('view-title').textContent=getPreset(initialId).name;
try{viewer=new Viewer($('viewport'));changeColor('#479e90',false);run(true);}
catch(e){fail(e.message);$('empty').hidden=false;$('empty').textContent='Could not initialize the 3D viewer.';}
