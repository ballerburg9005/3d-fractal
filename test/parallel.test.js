import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as NodeWorker} from 'node:worker_threads';
import {contourParallel,disposePool} from '../parallel.js';
import {contourCubes,contourGpu} from '../cubes.js';
import {defaultOptions} from '../fractals.js';
import {makeDistanceField} from '../distance.js';
// Execute the actual browser worker module in a real worker thread through
// a minimal Web Worker message adapter; no GPU/browser is needed for this test.
class BrowserWorker {
  constructor(url){
    this.worker=new NodeWorker(`const {parentPort,workerData}=require('node:worker_threads');global.self={postMessage:(v,t)=>parentPort.postMessage(v,t)};import(workerData.url).then(()=>parentPort.on('message',data=>self.onmessage({data})));`,{eval:true,workerData:{url:String(url)}});
    this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',e=>this.onerror?.(e));this.worker.on('messageerror',e=>this.onmessageerror?.(e));
  }
  postMessage(data,transfer){this.worker.postMessage(data,transfer);}
  terminate(){this.worker.terminate();}
}
test('real worker pool returns identical meshes for CPU and streamed GPU planes',async()=>{
  const priorWorker=globalThis.Worker,priorNav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  globalThis.Worker=BrowserWorker;Object.defineProperty(globalThis,'navigator',{value:{hardwareConcurrency:6,deviceMemory:8},configurable:true});
  try{
    const o={...defaultOptions('sphere'),resolution:48,iso:0,adaptive:true,refine:0}, {field}=makeDistanceField(o);
    const serial=contourCubes(field,o),parallel=await contourParallel(field,o);
    assert.equal(parallel.threads,4);assert.equal(parallel.requestedThreads,4);
    assert.deepEqual(parallel.result.positions,serial.result.positions);assert.deepEqual(parallel.result.indices,serial.result.indices);assert.deepEqual(parallel.counts,serial.counts);
    const n=o.resolution+1,h=2*o.bounds/o.resolution;let lastZ=-1;
    const sampler={plane(z){assert.ok(z===lastZ||z===lastZ+1);lastZ=z;const packed=new Float32Array(4*n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)packed[4*(x+y*n)]=field(x*h-o.bounds,y*h-o.bounds,z*h-o.bounds)+h*1e-7;return {packed,refined:false};}};
    const gpu=await contourParallel(field,o,{},sampler);assert.equal(gpu.threads,4);lastZ=-1;
    const reference=await contourGpu(field,o,{},sampler);
    assert.deepEqual(gpu.result.positions,reference.result.positions);assert.deepEqual(gpu.result.indices,reference.result.indices);assert.deepEqual(gpu.result.pointMap,reference.result.pointMap);assert.deepEqual(gpu.counts,reference.counts);
  }finally{disposePool();globalThis.Worker=priorWorker;if(priorNav)Object.defineProperty(globalThis,'navigator',priorNav);else delete globalThis.navigator;}
});
