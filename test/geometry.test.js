import test from 'node:test';
import assert from 'node:assert/strict';
import {presets,defaultOptions,makeField} from '../fractals.js';
import {sampleField,extractSurface} from '../mesher.js';
import {toOBJ,toSTL,toGLB,toPLY,toPrintSTL} from '../exporters.js';
function make(id,resolution=32,override={}){
  const options={...defaultOptions(id),iso:0,resolution,...override};
  return extractSurface(sampleField(makeField(options),options),{mesh:true,refine:options.refine});
}
function topology(m){
  const edges=new Map();let volume=0;
  for(let i=0;i<m.indices.length;i+=3){
    const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];assert.notEqual(a,b);assert.notEqual(b,c);assert.notEqual(c,a);
    for(const [x,y] of [[a,b],[b,c],[c,a]]){
      const key=x<y?x+':'+y:y+':'+x, dir=x<y?1:-1, v=edges.get(key)||[0,0];v[0]++;v[1]+=dir;edges.set(key,v);
    }
    const p=m.positions,A=a*3,B=b*3,C=c*3;
    volume+=(p[A]*(p[B+1]*p[C+2]-p[B+2]*p[C+1])+p[A+1]*(p[B+2]*p[C]-p[B]*p[C+2])+p[A+2]*(p[B]*p[C+1]-p[B+1]*p[C]))/6;
  }
  let boundary=0,nonmanifold=0,inconsistent=0;
  for(const [n,d] of edges.values()){if(n===1)boundary++;if(n>2)nonmanifold++;if(n===2&&d!==0)inconsistent++;}
  return {boundary,nonmanifold,inconsistent,volume};
}
test('closed sphere: shared vertices, consistent outward winding and good volume',()=>{
  const m=make('sphere',36),t=topology(m);
  assert.equal(t.boundary,0);assert.equal(t.nonmanifold,0);assert.equal(t.inconsistent,0);
  assert.ok(Math.abs(t.volume-4*Math.PI/3)<.05);
  for(let i=0;i<m.positions.length;i+=3){const dot=m.positions[i]*m.normals[i]+m.positions[i+1]*m.normals[i+1]+m.positions[i+2]*m.normals[i+2];assert.ok(dot>.95);}
});
test('each default fractal produces finite nonempty indexed geometry',()=>{
  for(const p of presets){
    const m=make(p.id,40);
    assert.ok(m.positions.length>0,p.id+' has no vertices');
    assert.ok(m.indices.length>0,p.id+' has no faces');
    assert.equal(m.normals.length,m.positions.length);
    assert.ok(m.positions.every(Number.isFinite),p.id);
    assert.ok(m.normals.every(Number.isFinite),p.id);
    assert.ok(m.indices.every(i=>i<m.positions.length/3),p.id);
    const t=topology(m);
    assert.equal(t.boundary,0,p.id+' boundary edges');
    assert.equal(t.nonmanifold,0,p.id+' nonmanifold edges');
    assert.equal(t.inconsistent,0,p.id+' inconsistent winding');
    assert.ok(t.volume>0,p.id+' signed volume');
  }
});
test('point-cloud vertices match the tessellated mesh exactly',()=>{
  const o={...defaultOptions('bulb'),iso:0,resolution:24};
  const grid=sampleField(makeField(o),o);
  const p=extractSurface(grid,{mesh:false,refine:o.refine}),m=extractSurface(grid,{mesh:true,refine:o.refine});
  assert.deepEqual(p.positions,m.positions);
  assert.equal(p.indices.length,0);
});
test('exporters have proper format headers, lengths and GLB accessors',()=>{
  const m=make('sphere',12),obj=toOBJ(m),stl=toSTL(m),glb=toGLB(m),ply=toPLY(m),points=toPLY(m,true);
  assert.equal(obj.split('\n').filter(s=>s.startsWith('v ')).length,m.positions.length/3);
  assert.equal(obj.split('\n').filter(s=>s.startsWith('f ')).length,m.indices.length/3);
  assert.equal(new DataView(stl).getUint32(80,true),m.indices.length/3);
  assert.equal(stl.byteLength,84+50*m.indices.length/3);
  const v=new DataView(glb);
  assert.equal(v.getUint32(0,true),0x46546c67);assert.equal(v.getUint32(4,true),2);assert.equal(v.getUint32(8,true),glb.byteLength);
  const jl=v.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,jl)));
  assert.equal(doc.accessors[0].count,m.positions.length/3);
  assert.equal(doc.accessors[2].count,m.indices.length);
  assert.equal(doc.buffers[0].byteLength,v.getUint32(20+jl,true));
  assert.ok(new TextDecoder().decode(ply.subarray(0,250)).includes('element face '+m.indices.length/3));
  assert.ok(!new TextDecoder().decode(points.subarray(0,200)).includes('element face'));
});
test('sampling bounds report potential clipped mesh',()=>{
  const m=make('sphere',20,{bounds:.7});
  assert.ok(m.boundaryInside>0);
});

test('polishing retains raw samples and bounds movement',async()=>{
  const {polishSurface}=await import('../mesher.js');
  const m=make('bulb',24), raw=m.positions.slice(), step=2*1.35/24;
  const smooth=polishSurface(m.positions,m.indices,3,step,1.35);
  assert.deepEqual(m.positions,raw);
  assert.ok(smooth.some((v,i)=>v!==raw[i]));
  for(let i=0;i<raw.length;i+=3)assert.ok(Math.hypot(smooth[i]-raw[i],smooth[i+1]-raw[i+1],smooth[i+2]-raw[i+2])<=step*.8+1e-6);
  assert.ok(smooth.every(Number.isFinite));
});

import {makeDistanceField} from '../distance.js';
import {contourCubes} from '../cubes.js';
import {makeAttributes,colorize} from '../colors.js';
function cube(id,resolution=40,overrides={},mesh=true){
  const o={...defaultOptions(id),resolution,...overrides};
  const {field,orbit}=makeDistanceField(o);
  const c=contourCubes(field,o,{mesh});
  c.result.attributes=makeAttributes(c.result,c.counts,c.countsN,o,orbit);
  return c.result;
}
test('axis-edge samples have two grid-aligned coordinates; no diagonal crossings',()=>{
  const o={...defaultOptions('bulb'),resolution:40,adaptive:false};
  const m=cube('bulb',40,{adaptive:false});
  const h=2*o.bounds/o.resolution;
  for(let i=0;i<m.pointPositions.length;i+=3){
    const near=[0,1,2].filter(k=>{const t=(m.pointPositions[i+k]+o.bounds)/h;return Math.abs(t-Math.round(t))<2e-5;});
    assert.ok(near.length>=2);
  }
  const p=cube('bulb',40,{adaptive:false},false);
  assert.deepEqual(p.pointPositions,m.pointPositions);
  assert.equal(p.indices.length,0);
  assert.equal(m.pointMap.length,m.pointPositions.length/3);
});
test('new contourer: closed and consistently wound across all presets',()=>{
  for(const {id} of presets){
    const m=cube(id,36,{adaptive:false});
    assert.ok(m.positions.length,id);assert.ok(m.indices.length,id);
    assert.equal(m.attributes.length,m.positions.length);
    const t=topology(m);
    assert.equal(t.boundary,0,id+' boundary edges');assert.equal(t.nonmanifold,0,id+' nonmanifold edges');assert.equal(t.inconsistent,0,id+' winding');assert.ok(t.volume>0,id);
  }
});
test('analytic sphere has no preferred axis and accurately approximates volume',()=>{
  const m=cube('sphere',48,{adaptive:false});
  const t=topology(m);
  assert.ok(Math.abs(t.volume-4*Math.PI/3)<.03);
  let moments=[0,0,0];
  for(let i=0;i<m.pointPositions.length;i++)moments[i%3]+=m.pointPositions[i]**2;
  assert.ok(Math.max(...moments)-Math.min(...moments)<.001*moments[0]);
});
test('distance envelope and exact escape boundary both generate valid bulb geometry',()=>{
  const a=cube('bulb',40,{fieldMode:'distance',adaptive:false}),b=cube('bulb',40,{fieldMode:'escape',adaptive:false});
  assert.notEqual(a.positions.length,b.positions.length);
  for(const m of [a,b])assert.equal(topology(m).boundary,0);
});
test('conservative exterior skips match exhaustive bulb crossings in this regression',()=>{
  const a=cube('bulb',64,{adaptive:false}),b=cube('bulb',64,{adaptive:true});
  assert.deepEqual(a.pointPositions,b.pointPositions);
  assert.deepEqual(a.indices,b.indices);
  assert.ok(b.actualSamples<a.actualSamples);
});
test('dimension, orbit, and escape colors are distinct; GLB and PLY retain vertex colors',()=>{
  const m=cube('bulb',32,{adaptive:false});const colors=colorize(m,'dimension'),orbit=colorize(m,'orbit');
  assert.equal(colors.length,m.positions.length);assert.notDeepEqual(colors,orbit);
  assert.equal(colorize(m,'escape','ember',true).length,m.pointPositions.length);
  const glb=toGLB({...m,colors}),v=new DataView(glb),jl=v.getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,jl)));
  assert.equal(doc.meshes[0].primitives[0].attributes.COLOR_0,3);
  assert.equal(doc.accessors[3].count,m.positions.length/3);
  const ply=toPLY({...m,colors});assert.ok(new TextDecoder().decode(ply.subarray(0,400)).includes('property uchar red'));
});

test('4D cache generates distinct transferable meshes and includes empty endpoint slices',async()=>{
  const frames=[];let done;
  globalThis.self={postMessage(d,transfer){
    if(d.type==='error')throw Error(d.message);
    if(d.type==='frame')frames.push(structuredClone(d,{transfer}));
    if(d.type==='sequenceDone')done=d;
  }};
  try{
    await import('../worker.js');
    await self.onmessage({data:{request:1,options:defaultOptions('quaternion'),mesh:true,
      sequence:{min:-1.6,max:1.6,frames:9,resolution:24}}});
    assert.equal(frames.length,9);assert.ok(done.bytes>0);
    assert.equal(frames[0].options.detail,-1.6);assert.equal(frames[8].options.detail,1.6);
    assert.equal(frames[0].result.indices.length,0);assert.equal(frames[8].result.indices.length,0);
    assert.ok(frames[4].result.indices.length>0);
    assert.notEqual(frames[4].result.indices.length,frames[5].result.indices.length);
  }finally{delete globalThis.self;}
});

test('external slab stream uses the exact same contour topology and samples as CPU planes',async()=>{
  const {contourGpu}=await import('../cubes.js');
  const o={...defaultOptions('bulb'),resolution:24,adaptive:false,refine:0};
  const {field}=makeDistanceField(o),n=o.resolution+1,h=2*o.bounds/o.resolution,iso=o.iso*h;
  let last=-1;
  const sampler={async plane(z){
    assert.equal(z,++last);
    const values=new Float32Array(n*n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)values[x+y*n]=field(x*h-o.bounds,y*h-o.bounds,z*h-o.bounds)-iso+h*1e-7;
    return {values};
  }};
  const a=contourCubes(field,o).result,b=(await contourGpu(field,o,{},sampler)).result;
  assert.equal(last,o.resolution);
  assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
  assert.equal(a.actualSamples,b.actualSamples);
});

test('external refined crossings are shared and require no CPU field evaluations',async()=>{
  const {contourGpu}=await import('../cubes.js');
  const o={...defaultOptions('sphere'),resolution:24,refine:5,adaptive:false},n=o.resolution+1,h=2*o.bounds/o.resolution;
  const scalar=(x,y,z)=>Math.hypot(x*h-o.bounds,y*h-o.bounds,z*h-o.bounds)-1+h*1e-7;
  const sampler={async plane(z){
    const values=new Float32Array(n*n),edges=new Float32Array(3*n*n).fill(-1);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const index=x+y*n,a=scalar(x,y,z);values[index]=a;
      for(let axis=0;axis<3;axis++){
        const q=[x,y,z];if(q[axis]===n-1)continue;q[axis]++;
        const b=scalar(...q);if((a<0)!==(b<0))edges[index*3+axis]=Math.max(.00001,Math.min(.99999,a/(a-b)));
      }
    }
    return {values,edges};
  }};
  const m=(await contourGpu(()=>{throw Error('unexpected CPU field evaluation');},o,{},sampler)).result;
  const t=topology(m);
  assert.equal(t.boundary,0);assert.equal(t.inconsistent,0);assert.ok(Math.abs(t.volume-4*Math.PI/3)<.1);
});

test('packed WebGL planes preserve CPU mesh topology, share roots and match point samples',async()=>{
  const {contourGpu}=await import('../cubes.js');
  const o={...defaultOptions('sphere'),resolution:24,refine:0,adaptive:false},n=o.resolution+1,h=2*o.bounds/o.resolution;
  const {field}=makeDistanceField(o);
  const sampler={async plane(z){
    const packed=new Float32Array(n*n*4).fill(-1);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)packed[4*(x+y*n)]=field(x*h-o.bounds,y*h-o.bounds,z*h-o.bounds)+h*1e-7;
    return {packed,refined:false};
  }};
  const a=contourCubes(field,o).result,b=(await contourGpu(field,o,{},sampler)).result;
  assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
  assert.equal(a.boundaryInside,b.boundaryInside);assert.equal(a.actualSamples,b.actualSamples);
});

test('GPU orbit bytes are consumed without CPU orbit recalculation',()=>{
  const o={...defaultOptions('bulb'),resolution:16,adaptive:false};
  const {field}=makeDistanceField(o);
  const {result,counts,countsN}=contourCubes(field,o);
  const bytes=new Uint8Array(2*result.positions.length/3);
  for(let i=0;i<bytes.length;i++)bytes[i]=i%256;
  const attrs=makeAttributes(result,counts,countsN,o,()=>{throw Error('CPU orbit should not run');},()=>{},bytes);
  for(let i=0;i<result.positions.length/3;i++){assert.equal(attrs[3*i+1],bytes[2*i]);assert.equal(attrs[3*i+2],bytes[2*i+1]);}
});

function componentCount(result){
  const n=result.positions.length/3,parent=new Int32Array(n);
  for(let i=0;i<n;i++)parent[i]=i;
  function find(a){while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a];}return a;}
  function union(a,b){a=find(a);b=find(b);if(a!==b)parent[a]=b;}
  for(let i=0;i<result.indices.length;i+=3){union(result.indices[i],result.indices[i+1]);union(result.indices[i],result.indices[i+2]);}
  let count=0;for(let i=0;i<n;i++)if(find(i)===i)count++;
  return count;
}

test('print collection defaults produce one connected closed mesh at 64 and 128 cubed',()=>{
  for(const p of presets.filter(p=>p.print))for(const resolution of [64,128]){
    const o={...defaultOptions(p.id),resolution},m=contourCubes(makeField(o),o).result,t=topology(m);
    assert.ok(m.indices.length,p.id);
    assert.equal(m.boundaryInside,0,p.id+' clipped sampling bounds');
    assert.equal(componentCount(m),1,p.id+' connected mesh at '+resolution);
    assert.equal(t.boundary,0,p.id+' boundary');
    assert.equal(t.nonmanifold,0,p.id+' nonmanifold');
    assert.equal(t.inconsistent,0,p.id+' winding');
    assert.ok(t.volume>0,p.id+' volume');
  }
});

test('print STL has requested longest side in millimeter coordinates, Z-up and on bed',async()=>{
  const {toPrintSTL}=await import('../exporters.js');
  const m=cube('coral',40,{adaptive:false});
  const before=m.positions.slice();
  const stl=toPrintSTL(m,137),v=new DataView(stl),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<m.indices.length/3;i++){
    const base=84+i*50+12;
    for(let j=0;j<3;j++)for(let axis=0;axis<3;axis++){
      const x=v.getFloat32(base+12*j+4*axis,true);lo[axis]=Math.min(lo[axis],x);hi[axis]=Math.max(hi[axis],x);
    }
  }
  assert.ok(Math.abs(Math.max(...hi.map((k,i)=>k-lo[i]))-137)<1e-4);
  assert.equal(lo[2],0);
  assert.ok(Math.abs(hi[0]+lo[0])<1e-4);assert.ok(Math.abs(hi[1]+lo[1])<1e-4);
  assert.deepEqual(m.positions,before);assert.equal(v.getUint32(80,true),m.indices.length/3);
});

import {boostedResolution,densityCellSize,MAX_MESH_GRID} from '../resolution.js';
test('grid shortcuts multiply each linear axis, preserve exact targets and bound color density',()=>{
  assert.deepEqual([2,4,10].map(m=>boostedResolution(128,m)),[256,512,1280]);
  assert.equal(boostedResolution(512,10),MAX_MESH_GRID);
  assert.throws(()=>boostedResolution(128,3));
  for(const n of [128,512,528,1024,1280,2048,5120]){
    assert.ok(Math.ceil(n/densityCellSize(n))+1<=129);
    assert.ok(densityCellSize(n)>=4);
  }
});
test('contourer accepts grids above the old 512 limit with bounded density storage',()=>{
  const resolution=528,o={...defaultOptions('sphere'),resolution,bounds:1,iso:0,adaptive:true,refine:0};
  const c=contourCubes((x,y,z)=>Math.hypot(x,y,z)-.025,o);
  assert.equal(c.result.gridPoints,(resolution+1)**3);
  assert.ok(c.result.indices.length>0);
  const t=topology(c.result);assert.equal(t.boundary,0);assert.equal(t.inconsistent,0);assert.equal(t.nonmanifold,0);
  assert.equal(c.counts.length,c.countsN**3);assert.ok(c.countsN<=129);
  const attrs=makeAttributes(c.result,c.counts,c.countsN,o,null);assert.equal(attrs.length,c.result.positions.length);
});

import {mergeSlabs,planParallel} from '../parallel-geometry.js';
import {contourPlanes,contourGpu as contourGpuSerial} from '../cubes.js';
test('parallel slab welding matches single-grid topology, point identities, colors and counts',()=>{
  for(const id of ['sphere','bulb','menger']){
    const o={...defaultOptions(id),resolution:48,adaptive:false,refine:2};
    const {field,orbit}=makeDistanceField(o);
    for(const mesh of [true,false]){
      const full=contourCubes(field,o,{mesh}),parts=[];
      for(let startZ=0;startZ<48;startZ+=7)parts.push(contourCubes(field,o,{mesh,partial:true,startZ,endZ:Math.min(48,startZ+7)}));
      const welded=mergeSlabs(parts,o,mesh);
      for(const k of ['positions','indices','pointPositions','pointMap','normals'])assert.deepEqual(welded.result[k],full.result[k],id+' '+k);
      for(const k of ['gridPoints','interior','boundaryInside','active'])assert.equal(welded.result[k],full.result[k],id+' '+k);
      assert.deepEqual(welded.counts,full.counts);
      if(mesh)assert.deepEqual(makeAttributes(welded.result,welded.counts,welded.countsN,o,orbit),makeAttributes(full.result,full.counts,full.countsN,o,orbit));
    }
  }
});
test('GPU sampled parallel slab seams match the same external serial contour',async()=>{
  const o={...defaultOptions('sphere'),resolution:36,iso:0,refine:0},field=makeField(o),n=o.resolution+1,h=2*o.bounds/o.resolution;
  function plane(z){const values=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)values[x+y*n]=field(x*h-o.bounds,y*h-o.bounds,z*h-o.bounds)+h*1e-7;return {values};}
  const full=await contourGpuSerial(field,o,{}, {plane});
  const parts=[];for(let startZ=0;startZ<o.resolution;startZ+=5){const endZ=Math.min(o.resolution,startZ+5);parts.push(contourPlanes(field,o,{partial:true,startZ,endZ},Array.from({length:endZ-startZ+1},(_,i)=>plane(startZ+i))));}
  const merged=mergeSlabs(parts,o);
  assert.deepEqual(merged.result.positions,full.result.positions);assert.deepEqual(merged.result.indices,full.result.indices);assert.deepEqual(merged.result.pointMap,full.result.pointMap);assert.deepEqual(merged.counts,full.counts);
});
test('worker planner reserves two logical processors and respects large-grid memory limits',()=>{
  assert.equal(planParallel(128,12,false,8).workers,10);
  assert.equal(planParallel(128,12,true,8).workers,10);
  assert.equal(planParallel(128,2).workers,1);
  const large=planParallel(5120,24,true,8);assert.ok(large.workers>=1&&large.workers<22);
  assert.equal(large.ranges[0].startZ,0);assert.equal(large.ranges.at(-1).endZ,5120);
});

import {makePrintOptions,meshBounds,cleanPrintMesh,nextBudgetGrid,auditPrintTopology} from '../print-tools.js';
test('compact contour cuts triangle count while preserving indexed closed topology',()=>{
  for(const id of ['sphere','bulb','geode','gothic']){
    const o={...defaultOptions(id),resolution:48}, {field}=makeDistanceField(o);
    const regular=contourCubes(field,o).result,compact=contourCubes(field,{...o,compact:true}).result,t=topology(compact);
    assert.ok(compact.indices.length<regular.indices.length,id);assert.deepEqual(compact.pointPositions,regular.pointPositions,id);
    assert.equal(t.boundary,0,id);assert.equal(t.inconsistent,0,id);assert.equal(t.nonmanifold,0,id);assert.ok(t.volume>0,id);
  }
});
test('print optimization offsets and flattens a mesh, preserves a closed surface',()=>{
  const original={...defaultOptions('sphere'),resolution:48},before=contourCubes(makeField(original),original).result,bounds=meshBounds(before.positions);
  const o={...makePrintOptions(original,30,.8,bounds),resolution:64};
  assert.ok(o.printOffset>0&&o.printFloor>bounds.lo[1]&&o.compact);assert.ok(o.geometryLimit<=6000000);
  const m=contourCubes(makeField(o),o).result,clean=cleanPrintMesh(m,o),t=topology(clean);
  assert.equal(t.boundary,0);assert.equal(t.nonmanifold,0);assert.equal(t.inconsistent,0);assert.equal(clean.printReport.components,1);
  assert.ok(Math.abs(meshBounds(clean.positions).lo[1]-o.printFloor)<clean.step*.01);
  assert.deepEqual(auditPrintTopology(clean),{boundary:0,nonmanifold:0,inconsistent:0,degenerate:0});
  const stl=toPrintSTL(clean,30);assert.equal(new DataView(stl).getUint32(80,true),clean.indices.length/3);
  assert.equal(nextBudgetGrid(1280),912);assert.equal(nextBudgetGrid(32),null);
});
test('print cleanup removes a complete sub-feature island without damaging the main shell',()=>{
  const o={...defaultOptions('sphere'),resolution:64,bounds:1.5,compact:true,printFeature:.21};
  const field=(x,y,z)=>Math.min(Math.hypot(x+.3,y,z)-.6,Math.hypot(x-1,y,z)-.07),m=contourCubes(field,o).result,clean=cleanPrintMesh(m,o);
  assert.equal(componentCount(m),2);assert.equal(clean.printReport.removed,1);assert.equal(clean.printReport.components,1);assert.equal(componentCount(clean),1);assert.equal(topology(clean).boundary,0);
});

test('oversized builds automatically retry a smaller exact grid and report the requested resolution',async()=>{
  globalThis.self={postMessage(){}};
  try{
    const {generateWithinBudget}=await import('../worker.js');const attempted=[];
    const o={...defaultOptions('sphere'),resolution:64,geometryLimit:25000,compact:true,backend:'cpu'};
    const built=await generateWithinBudget(o,true,()=>{},async(current,mesh)=>{attempted.push(current.resolution);return contourCubes(makeField(current),current,{mesh}).result;});
    assert.equal(built.requestedResolution,64);assert.ok(built.attempts>0);assert.equal(attempted[0],64);assert.ok(built.options.resolution<64);assert.equal(built.result.gridPoints,(built.options.resolution+1)**3);assert.equal(topology(built.result).boundary,0);
  }finally{delete globalThis.self;}
});

import {hilbertIndex} from '../surface-objects.js';
test('Hilbert relief uses a continuous bijective space-filling path at every exposed order',()=>{
  for(let depth=1;depth<=5;depth++){
    const n=1<<depth,ordered=new Array(n*n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=hilbertIndex(x,y,n);assert.ok(i>=0&&i<n*n);assert.equal(ordered[i],undefined);ordered[i]=[x,y];
    }
    for(let i=1;i<ordered.length;i++)assert.equal(Math.abs(ordered[i][0]-ordered[i-1][0])+Math.abs(ordered[i][1]-ordered[i-1][1]),1);
  }
});
test('surface-constrained print objects have real hollow cavities and solid platforms',()=>{
  for(const id of ['barkvase','kochvase','fractal_bowl']){
    const o=defaultOptions(id),f=makeField(o);
    assert.ok(f(0,.36,0)>0,id+' cavity');assert.ok(f(0,id==='fractal_bowl'?-.48:-.89,0)<0,id+' solid floor');
  }
  for(const id of ['barkstand','branchstand']){
    const f=makeField(defaultOptions(id));assert.ok(f(0,-.90,0)<0,id+' foot');assert.ok(f(.25,.88,0)<0,id+' platform');assert.ok(f(0,.99,0)>0,id+' flat top ends');
  }
  const woven=makeField(defaultOptions('torusweave')),lace=makeField(defaultOptions('toruslace'));
  assert.ok(woven(0,0,0)>0);assert.ok(woven(.67,0,0)<0);assert.ok(lace(0,0,0)>0);assert.ok(lace(.65,0,0)>0,'hollow tube interior');
  const a=.5*2*Math.PI/10,v=.5*2*Math.PI/4,R=.65+.255*Math.cos(v);assert.ok(lace(R*Math.cos(a),.255*Math.sin(v),R*Math.sin(a))<0,'intact lace ligament');
  assert.ok(lace(.65+.255,0,0)>0,'actual through-wall aperture');
});

test('compact print tessellation retains connected closed meshes for new surface objects',()=>{
  for(const p of presets.filter(p=>p.object)){
    const o={...defaultOptions(p.id),resolution:64,compact:true},m=contourCubes(makeField(o),o).result,t=topology(m);
    assert.ok(m.indices.length,p.id);assert.equal(m.boundaryInside,0,p.id);
    assert.equal(componentCount(m),1,p.id+' connected');assert.equal(t.boundary,0,p.id+' boundary');assert.equal(t.nonmanifold,0,p.id+' nonmanifold');assert.equal(t.inconsistent,0,p.id+' winding');assert.ok(t.volume>0,p.id+' volume');
  }
});
