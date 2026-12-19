import test from 'node:test';
import assert from 'node:assert/strict';
import {vertices,edges,rotation4,rotateTesseract,sliceTesseract} from '../tesseract-geometry.js';

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
test('tesseract has 16 vertices and 32 unit-hypercube edges',()=>{
  assert.equal(vertices.length,16);assert.equal(edges.length,32);
  for(const [a,b] of edges)assert.equal(vertices[a].filter((v,i)=>v!==vertices[b][i]).length,1);
});
test('identity slices are exact side-two cubes, including a coincident facet',()=>{
  const r=rotateTesseract([0,0,0]);
  for(const w of [-1,-.3,0,.67,1]){
    const s=sliceTesseract(r,w);assert.equal(s.points.length,8);assert.equal(s.edges.length,12);assert.equal(s.faces.length,6);near(s.volume,8);
  }
  const s=sliceTesseract(r,1.001);assert.equal(s.points.length,0);assert.equal(s.faces.length,0);assert.equal(s.volume,0);
});
test('45-degree XW rotation at W=0 yields the expected rectangular section volume',()=>{
  const s=sliceTesseract(rotateTesseract([Math.PI/4,0,0]),0);
  near(s.volume,8*Math.SQRT2);
  assert.equal(s.points.length,8);assert.equal(s.edges.length,12);assert.equal(s.faces.length,6);
});
test('rotations are orthogonal and random interior sections are closed convex polyhedra',()=>{
  let seed=17;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for(let i=0;i<200;i++){
    const angles=Array.from({length:4},()=>rand()*Math.PI*2),r=rotateTesseract(angles),m=rotation4(angles);
    for(let a=0;a<4;a++)for(let b=0;b<4;b++)near(m[a].reduce((s,v,k)=>s+v*m[b][k],0),a===b?1:0);
    const w=(rand()*2-1)*r.span*.97,s=sliceTesseract(r,w);
    assert.ok(s.volume>0);
    assert.equal(s.points.length-s.edges.length+s.faces.length,2);
    const incidences=new Map();
    for(const face of s.faces){
      assert.ok(face.indices.length>=3);near(Math.hypot(...face.normal),1);
      for(let j=0;j<face.indices.length;j++){
        const a=face.indices[j],b=face.indices[(j+1)%face.indices.length],key=Math.min(a,b)+':'+Math.max(a,b);
        const val=incidences.get(key)||[0,0];val[0]++;val[1]+=a<b?1:-1;incidences.set(key,val);
      }
      const plane=face.indices.map(k=>face.normal.reduce((v,n,j)=>v+n*s.points[k][j],0));
      for(const v of plane)near(v,plane[0],1e-7);
      for(const point of s.points)assert.ok(face.normal.reduce((v,n,j)=>v+n*point[j],0)<=plane[0]+1e-7);
    }
    for(const [n,d] of incidences.values()){assert.equal(n,2);assert.equal(d,0);}
    for(const p of s.points){
      const q=[...p,w],original=m[0].map((_,j)=>m.reduce((v,row,k)=>v+row[j]*q[k],0));
      assert.ok(original.every(v=>Math.abs(v)<=1+1e-7));
      assert.ok(original.filter(v=>Math.abs(Math.abs(v)-1)<1e-7).length>=3);
    }
    near(s.volume,sliceTesseract(r,-w).volume,1e-7);
  }
});
