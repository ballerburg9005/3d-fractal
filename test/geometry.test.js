import test from 'node:test';
import assert from 'node:assert/strict';
import {presets,defaultOptions,makeField} from '../fractals.js';
import {sampleField,extractSurface} from '../mesher.js';
import {toOBJ,toSTL,toGLB,toPLY} from '../exporters.js';
function make(id,resolution=32,override={}){
  const options={...defaultOptions(id),resolution,...override};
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
  const o={...defaultOptions('bulb'),resolution:24};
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
