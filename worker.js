import {makeDistanceField} from './distance.js?v=5';
import {contourCubes,contourGpu} from './cubes.js?v=5';
import {polishSurface,calculateNormals} from './mesher.js?v=5';
import {makeAttributes} from './colors.js?v=5';
import {createGpuSampler} from './gpu.js?v=5';
import {createWebGLSampler,measureWebGLOrbits} from './webgl-compute.js?v=5';
let webgpuFailure=null,webglFailure=null;
export async function generate(o,mesh,progress=()=>{},useGpu=true){
  const {field,orbit}=makeDistanceField(o);
  let generated,sampler,backend='CPU',device='',fallback='',notes=[],gpuSeconds=0,readBytes=0,initSeconds=0,contourSeconds=0,colorGpuSeconds=0;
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
      generated=await contourGpu(field,o,{mesh,orbit},sampler,progress);
      backend=choice+' + CPU';gpuSeconds=sampler.seconds;
      contourSeconds=Math.max(0,(performance.now()-start)/1000-gpuSeconds);
      generated.result.actualSamples+=sampler.extraSamples;
      readBytes=sampler.readBytes??0;
    }catch(e){
      error=String(e.message||e);
      if(error.includes('Geometry exceeds'))throw e;
      if(explicit)throw Error(choice+' '+phase+' failed: '+error+' — select Auto or CPU to use the fallback.');
      notes.push(choice+': '+error);
      // Only cache persistent initialization failures; a lost device during
      // a large build should be retried on a later request.
      if(phase==='initialization'){if(choice==='WebGPU')webgpuFailure=error;else webglFailure=error;}
      progress(choice+' unavailable · trying next backend',0);
    }finally{sampler?.destroy();sampler=null;}
    if(generated)break;
  }
  if(!generated){
    const start=performance.now();
    generated=contourCubes(field,o,{mesh,orbit},progress);contourSeconds=(performance.now()-start)/1000;
    if(notes.length)fallback=notes.join(' · ');
  }
  const {result,counts,countsN}=generated;
  result.backend=backend;result.adapter=device;result.gpuSeconds=gpuSeconds;result.fallback=fallback;result.backendNote=notes.join(' · ');result.readBytes=readBytes;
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
  result.timings={init:initSeconds,gpu:gpuSeconds,contour:contourSeconds,polish:polishSeconds,gpuColor:colorGpuSeconds,color:colorSeconds};
  return result;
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
      let bytes=0;
      const {min,max,frames,resolution,budgetMiB=1024}=sequence;
      if(options.id!=='quaternion'||!Number.isInteger(frames)||frames<2||frames>1025||!Number.isFinite(min)||!Number.isFinite(max)||min>=max||min< -2||max>2||!Number.isInteger(resolution)||resolution<16||resolution>512||!Number.isFinite(budgetMiB)||budgetMiB<256||budgetMiB>8192)throw Error('Invalid 4D slice settings');
      let useGpu=true, fallbackReason="";
      for(let i=0;i<frames;i++){
        const w=min+(max-min)*i/(frames-1),o={...options,detail:w,resolution};
        const result=await generate(o,true,(stage,v)=>report('4D slice '+(i+1)+'/'+frames+' · '+stage,(i+v)/frames),useGpu);
        if(result.fallback){fallbackReason=result.fallback;useGpu=false;}
        else if(fallbackReason)result.fallback=fallbackReason;
        const transfer=arrays(result),frameBytes=transfer.reduce((s,b)=>s+b.byteLength,0);
        bytes+=frameBytes;
        if(bytes>budgetMiB*1024*1024)throw Error('4D cache reached its '+budgetMiB+' MiB budget. Increase the budget or reduce slice resolution or frame count.');
        self.postMessage({request,type:'frame',index:i,options:o,result,bytes},transfer);
      }
      self.postMessage({request,type:'sequenceDone',elapsed:(performance.now()-start)/1000,bytes});
    }else{
      const result=await generate(options,mesh,report);
      self.postMessage({request,type:'result',result,elapsed:(performance.now()-start)/1000,mesh},arrays(result));
    }
  }catch(e){self.postMessage({request,type:'error',message:e.message});}
};
