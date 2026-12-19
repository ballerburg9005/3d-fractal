// Printer-scale options and compact shell cleanup. Offsets are approximate
// because escape-time distance estimators are not exact signed distances.
import {calculateNormals} from './mesher.js?v=10';
export const DEFAULT_GEOMETRY_LIMIT=50_000_000;
export function geometryLimit(o){return Math.max(300,Math.min(150_000_000,Math.floor(o.geometryLimit??DEFAULT_GEOMETRY_LIMIT)));}
export function surfaceIso(o){return (o.fieldMode==='escape'?0:(o.iso??0)*2*o.bounds/o.resolution)+(o.printOffset??0);}
export function meshBounds(positions){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<positions.length;i++){let a=i%3;lo[a]=Math.min(lo[a],positions[i]);hi[a]=Math.max(hi[a],positions[i]);}
  return {lo,hi,span:Math.max(...hi.map((v,i)=>v-lo[i]))};
}
export function makePrintOptions(source,sizeMm,featureMm,bounds=null){
  if(!Number.isFinite(sizeMm)||sizeMm<1||sizeMm>2000||!Number.isFinite(featureMm)||featureMm<.1||featureMm>5)throw Error('Choose a print size from 1–2000 mm and feature width from 0.1–5 mm.');
  const haveBounds=bounds&&Number.isFinite(bounds.span)&&bounds.span>0,span=haveBounds?bounds.span:source.bounds*1.7;
  // Aim for ~1.5 cells across the requested feature width; limit interactive
  // print remeshing to 512^3 and use a tighter triangle budget for slicers.
  const resolution=Math.max(64,Math.min(512,Math.ceil((sizeMm/featureMm)*1.5*(2*source.bounds/span)/16)*16));
  const step=2*source.bounds/resolution,feature=featureMm*span/sizeMm;
  const floor=haveBounds?bounds.lo[1]+Math.min((bounds.hi[1]-bounds.lo[1])*.025,Math.max(step*1.1,feature)) :undefined;
  return {...source,resolution,fieldMode:'distance',iso:Math.max(0,source.fieldMode==='escape'?.35:source.iso??0),printOffset:feature*.35,printFloor:Number.isFinite(floor)?floor:undefined,printFeature:feature,printSizeMm:sizeMm,printFeatureMm:featureMm,printSourceBounds:haveBounds?bounds:null,printOptimized:true,compact:true,polish:0,geometryLimit:Math.min(geometryLimit(source),6_000_000)};
}
// Union only indexed neighbors. Remove entire tiny shells so no open holes
// are created by face filtering; keep larger disconnected shells (including
// enclosed cavities) and report them rather than guessing what to discard.
export function cleanPrintMesh(result,o,progress=()=>{}){
  const {indices,positions,pointPositions,pointMap}=result,n=positions.length/3;
  if(!n||!indices.length)return {...result,printReport:{removed:0,components:0,triangles:0}};
  const parent=new Int32Array(n);parent.fill(-1);
  const root=i=>{let j=i;while(parent[j]>=0)j=parent[j];while(i!==j){const k=parent[i];parent[i]=j;i=k;}return j;};
  function join(a,b){a=root(a);b=root(b);if(a===b)return;if(parent[a]>parent[b])[a,b]=[b,a];parent[a]+=parent[b];parent[b]=a;}
  for(let i=0;i<indices.length;i+=3){join(indices[i],indices[i+1]);join(indices[i],indices[i+2]);}
  const components=new Map();let largest=null;
  for(let i=0;i<n;i++){
    const r=root(i);let c=components.get(r);if(!c){c={r,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],count:-parent[r]};components.set(r,c);if(!largest||c.count>largest.count)largest=c;}
    for(let a=0;a<3;a++){const v=positions[3*i+a];c.lo[a]=Math.min(c.lo[a],v);c.hi[a]=Math.max(c.hi[a],v);}
  }
  const threshold=Math.max(o.printFeature??0,result.step*.9),keep=new Uint8Array(n);let removed=0,kept=0;
  for(const c of components.values()){
    const span=Math.max(...c.hi.map((v,i)=>v-c.lo[i]));
    if(c===largest||span>=threshold){keep[c.r]=1;kept++;}else removed++;
  }
  progress('Cleaning disconnected print shells',.5);
  if(!removed){progress('Cleaning disconnected print shells',1);return {...result,printReport:{removed,components:kept,triangles:indices.length/3}};}
  const map=new Int32Array(n);map.fill(-1);let nv=0,nr=0,ni=0;
  for(let i=0;i<n;i++)if(keep[root(i)])map[i]=nv++;
  for(let i=0;i<pointMap.length;i++)if(map[pointMap[i]]>=0)nr++;
  for(let i=0;i<indices.length;i+=3)if(map[indices[i]]>=0)ni+=3;
  const p=new Float32Array(nv*3),ix=new Uint32Array(ni),raw=new Float32Array(nr*3),pm=new Uint32Array(nr);let q=0;
  for(let i=0;i<n;i++)if(map[i]>=0){const j=3*map[i];p[j]=positions[3*i];p[j+1]=positions[3*i+1];p[j+2]=positions[3*i+2];}
  for(let i=0;i<indices.length;i+=3)if(map[indices[i]]>=0){ix[q++]=map[indices[i]];ix[q++]=map[indices[i+1]];ix[q++]=map[indices[i+2]];}
  q=0;for(let i=0;i<pointMap.length;i++)if(map[pointMap[i]]>=0){pm[q]=map[pointMap[i]];raw[q*3]=pointPositions[i*3];raw[q*3+1]=pointPositions[i*3+1];raw[q*3+2]=pointPositions[i*3+2];q++;}
  progress('Cleaning disconnected print shells',1);
  return {...result,positions:p,indices:ix,normals:calculateNormals(p,ix),pointPositions:raw,pointMap:pm,printReport:{removed,components:kept,triangles:ix.length/3}};
}
// Select a smaller explicit grid only after a geometry budget failure.
export function nextBudgetGrid(resolution){if(resolution<=32)return null;return Math.max(32,Math.floor(resolution*.72/16)*16);}

// Compact sorted edge incidence audit; no multi-million-entry JS hash map.
// Detect edges with one/more than two incident faces and winding mismatch.
// It does not prove absence of self-intersections or adequate wall thickness.
export function auditPrintTopology(result,progress=()=>{}){
  const {indices,positions}=result,n=positions.length/3,keys=new Float64Array(indices.length);let p=0,degenerate=0;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];if(a===b||b===c||c===a)degenerate++;
    for(let j=0;j<3;j++){const u=indices[i+j],v=indices[i+(j+1)%3];keys[p++]=2*(Math.min(u,v)*n+Math.max(u,v))+(u>v?1:0);}
  }
  progress('Checking print mesh edge incidence',.6);keys.sort();
  let boundary=0,nonmanifold=0,inconsistent=0;
  for(let i=0;i<keys.length;){let j=i+1,key=Math.floor(keys[i]/2);while(j<keys.length&&Math.floor(keys[j]/2)===key)j++;const count=j-i;if(count===1)boundary++;else if(count!==2)nonmanifold++;else if(keys[i]===keys[i+1])inconsistent++;i=j;}
  progress('Checking print mesh edge incidence',1);
  return {boundary,nonmanifold,inconsistent,degenerate};
}
