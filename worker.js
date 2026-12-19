import {cleanPrintMesh,nextBudgetGrid,auditPrintTopology,makePrintOptions,meshBounds} from './print-tools.js?v=10';
import {makeDistanceField} from './distance.js?v=10';
import {contourCubes} from './cubes.js?v=10';
import {contourParallel} from './parallel.js?v=10';
import {polishSurface,calculateNormals} from './mesher.js?v=10';
import {makeAttributes} from './colors.js?v=10';
import {createGpuSampler} from './gpu.js?v=10';
import {createWebGLSampler,measureWebGLOrbits} from './webgl-compute.js?v=10';
let webgpuFailure=null,webglFailure=null;
export async function generate(o,mesh,progress=()=>{},useGpu=true){
  o={...o,compact:o.compact??(mesh&&o.resolution>=512)};
  const {field,orbit}=makeDistanceField(o);
  let generated,sampler,backend='CPU',device='',fallback='',notes=[],gpuSeconds=0,readBytes=0,initSeconds=0,contourSeconds=0,colorGpuSeconds=0,pipelineSeconds=0;
  const choices=!useGpu||o.backend==='cpu'?[]:o.backend==='gpu'?['WebGPU']:o.backend==='webgl'?['WebGL 2']:['WebGPU','WebGL 2'];
  for(const choice of choices){
    const explicit=o.backend==='gpu'||o.backend==='webgl';
    const cached=choice==='WebGPU'?webgpuFailure:webglFailure;
    if(cached&&!explicit){notes.push(choice+': '+cached);continue;}
    let phase='initialization',error=null;
    try{
      progress('Initializing '+choice,0);
      const t=performance.now();
      sampler=choice==='WebGPU'?await createGpuSampler(o):createWebGLSampler(o);
      initSeconds+=(performance.now()-t)/1000;device=sampler.label;
      phase='generation';const start=performance.now();
      generated=await contourParallel(field,o,{mesh,orbit},sampler,progress);
      backend=choice+' + CPU';gpuSeconds=sampler.seconds;
      pipelineSeconds=(performance.now()-start)/1000;contourSeconds=Math.max(0,pipelineSeconds-gpuSeconds);
      generated.result.actualSamples+=sampler.extraSamples;
      readBytes=sampler.readBytes??0;
    }catch(e){
      error=String(e.message||e);
      if(error.includes('Geometry exceeds'))throw e;
      if(explicit)throw Error(choice+' '+phase+' failed: '+error+' — select Auto or CPU to use the fallback.');
      notes.push(choice+': '+error);
      // Only cache persistent initialization failures; a lost device during
      // a large build should be retried on a later request.
      if(phase==='initialization'&&!error.includes('slab limits')){if(choice==='WebGPU')webgpuFailure=error;else webglFailure=error;}
      progress(choice+' unavailable · trying next backend',0);
    }finally{sampler?.destroy();sampler=null;}
    if(generated)break;
  }
  if(!generated){
    const start=performance.now();
    generated=await contourParallel(field,o,{mesh,orbit},null,progress);contourSeconds=(performance.now()-start)/1000;pipelineSeconds=contourSeconds;
    if(notes.length)fallback=notes.join(' · ');
  }
  let {result,counts,countsN}=generated;
  if(mesh&&o.printOptimized){result=cleanPrintMesh(result,o,progress);Object.assign(result.printReport,auditPrintTopology(result,progress));}
  result.compact=!!o.compact;result.threads=generated.threads;result.requestedThreads=generated.requestedThreads;result.backend=backend;result.adapter=device;result.gpuSeconds=gpuSeconds;result.fallback=fallback;result.backendNote=notes.join(' · ');result.readBytes=readBytes;
  let polishSeconds=0;
  if(mesh&&o.polish>0&&result.indices.length){
    const t=performance.now();
    result.positions=polishSurface(result.positions,result.indices,o.polish,result.step,o.bounds,v=>progress('Polishing mesh',v));
    result.normals=calculateNormals(result.positions,result.indices);
    polishSeconds=(performance.now()-t)/1000;
  }
  let gpuOrbits=null;
  if(backend==='WebGL 2 + CPU'&&orbit&&result.positions.length){
    const t=performance.now();
    try{gpuOrbits=measureWebGLOrbits(o,result.positions,progress);}
    catch(e){result.backendNote+=(result.backendNote?' · ':'')+'GPU orbit fallback: '+String(e.message||e);}
    colorGpuSeconds=(performance.now()-t)/1000;
  }
  const t=performance.now();
  result.attributes=makeAttributes(result,counts,countsN,o,orbit,progress,gpuOrbits);
  const colorSeconds=(performance.now()-t)/1000;
  result.timings={init:initSeconds,gpu:gpuSeconds,contour:contourSeconds,pipeline:pipelineSeconds,polish:polishSeconds,gpuColor:colorGpuSeconds,color:colorSeconds};
  return result;
}
export async function generateWithinBudget(o,mesh,progress=()=>{},build=generate){
  let current={...o},attempts=0;
  if(current.printOptimized&&!Number.isFinite(current.printFloor)){
    progress('Estimating the printable base',0);
    const coarse={...current,resolution:48,iso:(current.iso??0)*48/current.resolution,printOffset:0,printFloor:undefined,refine:0,compact:false};
    const {field}=makeDistanceField(coarse),preview=contourCubes(field,coarse,{mesh:false}).result;
    if(preview.positions.length)current=makePrintOptions(current,current.printSizeMm,current.printFeatureMm,meshBounds(preview.positions));
  }
  const requestedResolution=current.resolution;
  for(;;){
    try{const result=await build(current,mesh,progress);return {result,options:current,requestedResolution,attempts};}
    catch(e){
      const next=nextBudgetGrid(current.resolution);
      if(!String(e.message||e).includes('Geometry exceeds')||next===null||attempts>=6)throw e;
      attempts++;current={...current,resolution:next,compact:true};
      progress('Geometry budget reached · retrying at '+next+'³ (requested '+requestedResolution+'³)',0);
    }
  }
}
function arrays(r){return [...new Set(Object.values(r).filter(ArrayBuffer.isView).map(a=>a.buffer))];}
let last=0;
self.onmessage=async ({data})=>{
  const {options,mesh,request,sequence}=data, start=performance.now();
  const report=(stage,value)=>{
    const now=performance.now();
    if(now-last>80||value===1){self.postMessage({request,type:'progress',stage,value});last=now;}
  };
  try{
    if(sequence){
      let bytes=0,truncated=false;
      const {min,max,frames,resolution,budgetMiB=8192}=sequence;
      if(options.id!=='quaternion'||!Number.isInteger(frames)||frames<2||frames>1025||!Number.isFinite(min)||!Number.isFinite(max)||min>=max||min< -2||max>2||!Number.isInteger(resolution)||resolution<16||resolution>512||!Number.isFinite(budgetMiB)||budgetMiB<256||budgetMiB>8192)throw Error('Invalid 4D slice settings');
      let useGpu=true, fallbackReason="";
      for(let i=0;i<frames;i++){
        const w=min+(max-min)*i/(frames-1),o={...options,detail:w,resolution};
        const result=await generate(o,true,(stage,v)=>report('4D slice '+(i+1)+'/'+frames+' · '+stage,(i+v)/frames),useGpu);
        if(result.fallback){fallbackReason=result.fallback;useGpu=false;}
        else if(fallbackReason)result.fallback=fallbackReason;
        const transfer=arrays(result),frameBytes=transfer.reduce((s,b)=>s+b.byteLength,0);
        if(bytes+frameBytes>budgetMiB*1024*1024){
          if(i===0)throw Error('The first slice exceeds the '+budgetMiB+' MiB cache budget. Reduce slice resolution.');
          truncated=true;break;
        }
        bytes+=frameBytes;
        self.postMessage({request,type:'frame',index:i,options:o,result,bytes},transfer);
      }
      self.postMessage({request,type:'sequenceDone',elapsed:(performance.now()-start)/1000,bytes,truncated});
    }else{
      const built=await generateWithinBudget(options,mesh,report);
      self.postMessage({request,type:'result',...built,elapsed:(performance.now()-start)/1000,mesh},arrays(built.result));
    }
  }catch(e){self.postMessage({request,type:'error',message:e.message});}
};
