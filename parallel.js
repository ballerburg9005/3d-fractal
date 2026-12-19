import {geometryLimit} from './print-tools.js?v=10';
import {mergeSlabs,planParallel} from './parallel-geometry.js?v=10';
import {contourCubes,contourGpu} from './cubes.js?v=10';
let pool=[],serial=0;
export function disposePool(){for(const w of pool)w.terminate();pool=[];}
function getPool(count){
  while(pool.length<count)pool.push(new Worker(new URL('./slab-worker.js?v=10',import.meta.url),{type:'module'}));
  while(pool.length>count)pool.pop().terminate();
  return pool;
}
function task(worker,options,settings,planes,onProgress){
  return new Promise((resolve,reject)=>{
    const id=++serial;
    worker.onmessage=({data})=>{if(data.id!==id)return;if(data.error)reject(Error(data.error));else if(data.part)resolve(data.part);else onProgress(data.progress);};
    worker.onerror=e=>reject(Error(e.message||'Parallel worker failed'));
    worker.onmessageerror=()=>reject(Error('Parallel worker could not deserialize a slab'));
    const transfer=planes?planes.flatMap(p=>Object.values(p).filter(ArrayBuffer.isView).map(a=>a.buffer)):[];
    worker.postMessage({id,options,settings,planes},transfer);
  });
}
function copyPlane(p){return p.packed?{packed:p.packed.slice(),refined:p.refined}:{values:p.values.slice(),edges:p.edges?.slice()};}
export async function contourParallel(field,o,{mesh=true,orbit=null}={},sampler=null,progress=()=>{}){
  const nav=globalThis.navigator,plan=planParallel(o.resolution,nav?.hardwareConcurrency??1,!!sampler,nav?.deviceMemory??4);
  const single=async()=>({...await (sampler?contourGpu(field,o,{mesh,orbit},sampler,progress):contourCubes(field,o,{mesh,orbit},progress)),threads:1,requestedThreads:plan.requested});
  if(plan.workers===1||typeof Worker==='undefined')return single();
  let workers;
  try{workers=getPool(plan.workers);}catch(e){disposePool();return single();}
  const idle=workers.slice(),running=new Set(),parts=new Array(plan.ranges.length),lengths=plan.ranges.map(r=>r.endZ-r.startZ),fractions=new Float64Array(parts.length);
  let completed=0,geometrySize=0,rawSize=0,indexSize=0,failed=null;
  function report(j,v){fractions[j]=v;let z=0;for(let i=0;i<fractions.length;i++)z+=fractions[i]*lengths[i];progress((sampler?'GPU field · ':'')+'CPU contour · '+workers.length+' workers',z/o.resolution*.94);}
  function launch(j,worker,planes){
    const settings={...plan.ranges[j],partial:true,mesh};
    let pending;pending=task(worker,o,settings,planes,v=>report(j,v)).then(part=>{
      parts[j]=part;completed++;
      const duplicates=part.startSeam.length;
      geometrySize+=part.result.positions.length-duplicates;rawSize+=part.result.pointPositions.length-duplicates;indexSize+=part.result.indices.length;
      if(Math.max(geometrySize,rawSize,indexSize)>geometryLimit(o))throw Error('Geometry exceeds the browser safety budget. Reduce grid resolution or fractal depth.');
      report(j,1);
    }).catch(e=>{failed??=e;}).finally(()=>{running.delete(pending);idle.push(worker);});
    running.add(pending);
  }
  try{
    for(let j=0;j<parts.length;j++){
      while(!idle.length)await Promise.race(running);if(failed)throw failed;
      const worker=idle.pop();let planes=null;
      if(sampler){
        planes=[];const {startZ,endZ}=plan.ranges[j];
        for(let z=startZ;z<=endZ;z++)planes.push(copyPlane(await sampler.plane(z)));
        // Allow completed contour jobs to publish while the single GPU producer runs.
        await new Promise(resolve=>setTimeout(resolve,0));if(failed)throw failed;
      }
      launch(j,worker,planes);
    }
    await Promise.all(running);if(failed)throw failed;
    if(completed!==parts.length)throw Error('Parallel contour jobs incomplete');
    const merged=mergeSlabs(parts,o,mesh,(stage,v)=>progress(stage,.94+v*.06));
    return {...merged,threads:workers.length,requestedThreads:plan.requested};
  }catch(e){disposePool();throw e;}
}
