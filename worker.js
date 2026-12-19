import {makeDistanceField} from './distance.js?v=4';
import {contourCubes,contourGpu} from './cubes.js?v=4';
import {polishSurface,calculateNormals} from './mesher.js?v=4';
import {makeAttributes} from './colors.js?v=4';
import {createGpuSampler} from './gpu.js?v=4';
export async function generate(o,mesh,progress=()=>{},useGpu=true){
  const {field,orbit}=makeDistanceField(o);
  let generated,sampler,backend='CPU',device='',fallback='',gpuSeconds=0;
  if(useGpu&&o.backend!=='cpu'){
    try{
      progress('Initializing WebGPU',0);
      sampler=await createGpuSampler(o);
      device=sampler.label;
      generated=await contourGpu(field,o,{mesh,orbit},sampler,progress);
      backend='WebGPU + CPU';gpuSeconds=sampler.seconds;
      generated.result.actualSamples+=sampler.extraSamples;
    }catch(e){
      fallback=String(e.message||e);if(fallback.includes('Geometry exceeds'))throw e;
      if(o.backend==='gpu')throw Error('WebGPU generation failed: '+fallback+' — select Auto or CPU to use the fallback.');
      progress('WebGPU unavailable · using CPU',0);
    }finally{sampler?.destroy();}
  }
  if(!generated)generated=contourCubes(field,o,{mesh,orbit},progress);
  const {result,counts,countsN}=generated;
  result.backend=backend;result.adapter=device;result.gpuSeconds=gpuSeconds;result.fallback=fallback;
  if(mesh&&o.polish>0&&result.indices.length){
    result.positions=polishSurface(result.positions,result.indices,o.polish,result.step,o.bounds,v=>progress('Polishing mesh',v));
    result.normals=calculateNormals(result.positions,result.indices);
  }
  result.attributes=makeAttributes(result,counts,countsN,o,orbit,progress);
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
