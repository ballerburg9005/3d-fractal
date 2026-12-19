import {geometryLimit} from './print-tools.js?v=10';
import {calculateNormals} from './mesher.js?v=10';
// Shared plane crossings are identified by the integer grid edge, not by
// floating-point position or a distance tolerance. No cracks/duplicate seams.
export function mergeSlabs(parts,o,mesh=true,progress=()=>{}){
  if(!parts.length||parts[0].startZ!==0||parts.at(-1).endZ!==o.resolution)throw Error('Incomplete slab geometry');
  const n=parts[0].countsN,counts=new Uint32Array(n**3);let vertices=0,rawVertices=0,indexCount=0,previous=0;
  for(const p of parts){
    if(p.startZ!==previous||p.countsN!==n)throw Error('Noncontiguous slab geometry');previous=p.endZ;
    const r=p.result,duplicates=p.startSeam.length/3;
    vertices+=r.positions.length/3-duplicates;rawVertices+=r.pointMap.length-duplicates;indexCount+=r.indices.length;
  }
  if(Math.max(vertices*3,rawVertices*3,indexCount)>geometryLimit(o))throw Error('Geometry exceeds the browser safety budget. Reduce grid resolution or fractal depth.');
  const positions=new Float32Array(vertices*3),pointPositions=new Float32Array(rawVertices*3),pointMap=new Uint32Array(rawVertices),indices=new Uint32Array(indexCount);
  let vp=0,rp=0,ip=0,prior=new Map(),active=0,actualSamples=0,interior=0,boundaryInside=0;
  for(let j=0;j<parts.length;j++){
    const p=parts[j],r=p.result,map=new Uint32Array(r.positions.length/3),rawMap=new Uint32Array(r.pointMap.length);
    map.fill(0xffffffff);rawMap.fill(0xffffffff);
    for(let i=0;i<p.startSeam.length;i+=3){
      const key=p.startSeam[i],v=p.startSeam[i+1],raw=p.startSeam[i+2],old=prior.get(key);
      if(!old)throw Error('Missing matching grid edge on adjacent slab');
      map[v]=old[0];rawMap[raw]=old[1];
    }
    if(prior.size!==p.startSeam.length/3)throw Error('Mismatched shared slab contours');
    for(let i=0;i<map.length;i++)if(map[i]===0xffffffff){map[i]=vp;positions[vp*3]=r.positions[i*3];positions[vp*3+1]=r.positions[i*3+1];positions[vp*3+2]=r.positions[i*3+2];vp++;}
    for(let i=0;i<rawMap.length;i++)if(rawMap[i]===0xffffffff){rawMap[i]=rp;pointPositions[rp*3]=r.pointPositions[i*3];pointPositions[rp*3+1]=r.pointPositions[i*3+1];pointPositions[rp*3+2]=r.pointPositions[i*3+2];pointMap[rp++]=map[r.pointMap[i]];}
    for(const k of r.indices)indices[ip++]=map[k];
    prior=new Map();for(let i=0;i<p.endSeam.length;i+=3)prior.set(p.endSeam[i],[map[p.endSeam[i+1]],rawMap[p.endSeam[i+2]]]);
    const off=p.countZ0*n*n;for(let i=0;i<p.counts.length;i++)counts[off+i]+=p.counts[i];
    active+=r.active;actualSamples+=r.actualSamples;interior+=r.interior;boundaryInside+=r.boundaryInside;
    progress('Welding parallel slabs',(j+1)/parts.length);
  }
  if(vp!==vertices||rp!==rawVertices||ip!==indexCount)throw Error('Parallel geometry size mismatch');
  return {result:{positions,pointPositions,pointMap,indices,normals:mesh?calculateNormals(positions,indices):new Float32Array(0),active,actualSamples,interior,boundaryInside,gridPoints:(o.resolution+1)**3,step:parts[0].result.step},counts,countsN:n};
}
// Browser CPU count is logical processors. Reserve two; reduce concurrency
// only for small jobs or large plane working sets to avoid exhausting RAM.
export function planParallel(resolution,logicalCores=1,gpu=false,deviceMemory=4){
  const n=resolution+1,points=n*n,budget=Math.min(1536,Math.max(384,deviceMemory*192))*1048576;
  const requested=Math.max(1,Math.floor(logicalCores)-2);
  const minBytes=points*(gpu?80:32)+2*1048576;
  const workers=Math.max(1,Math.min(requested,Math.floor(resolution/4),Math.floor(budget/minBytes)));
  const maxGpuPlanes=Math.max(1,Math.floor(Math.min(64*1048576,budget/workers/2)/(16*points))-1);
  const width=Math.max(1,Math.min(Math.ceil(resolution/(workers*2)),gpu?maxGpuPlanes:resolution));
  const ranges=[];for(let startZ=0;startZ<resolution;startZ+=width)ranges.push({startZ,endZ:Math.min(resolution,startZ+width)});
  return {requested,workers:Math.min(workers,ranges.length),ranges};
}
