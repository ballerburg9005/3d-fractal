import {surfaceObjectWGSL} from './surface-object-shaders.js?v=10';
import {sculptWGSL} from './sculptural-shaders.js?v=10';
import {surfaceIso} from './print-tools.js?v=10';
// WebGPU numerical backend. Sample slabs with a one-plane halo; refine
// only crossing axis edges in a second parallel compute pass. The CPU
// contourer still owns topology, winding, vertex welding and export.
import {fieldKinds as kinds} from './fractals.js?v=10';
export const shader = /* wgsl */ `
struct Params {
  n:u32, z0:u32, planes:u32, kind:u32,
  iterations:u32, refine:u32, escape:u32, pad:u32,
  extent:f32, h:f32, power:f32, detail:f32,
  iso:f32, printFloor:f32, pad2:f32, pad3:f32,
}
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var<storage, read_write> samples:array<f32>;
@group(0) @binding(2) var<storage, read_write> edges:array<f32>;
fn boxDist(v:vec3f, size:f32)->f32 {
  let q=abs(v)-vec3f(size);
  return length(max(q,vec3f(0)))+min(max(q.x,max(q.y,q.z)),0.0);
}
${sculptWGSL}
${surfaceObjectWGSL}
fn field(pos:vec3f)->f32 {
  if(p.kind>=22u){return surfaceObject(pos);}
  if(p.kind>=15u){return sculpture(pos);}
  if(p.kind==8u){return length(pos)-1.0;}
  if(p.kind==5u){
    var d=boxDist(pos,1.0); var s=1.0;
    if(d>0.0){return d;}
    for(var i=0u;i<p.iterations;i++){
      let u=pos*s*0.5;
      let a=abs(u-floor(u+vec3f(0.5)))*2.0;
      let middle=max(min(a.x,a.y),min(max(a.x,a.y),a.z));
      d=max(d,(1.0/3.0-middle)/s); s*=3.0;
    }
    return d;
  }
  if(p.kind==6u){
    let corners=array<vec3f,4>(vec3f(1,1,1),vec3f(-1,-1,1),vec3f(-1,1,-1),vec3f(1,-1,-1));
    var v=pos; var s=1.0;
    for(var i=0u;i<p.iterations;i++){
      var best=-1e30; var c=corners[0];
      for(var j=0u;j<4u;j++){let d=dot(v,corners[j]);if(d>best){best=d;c=corners[j];}}
      v=2.0*v-c;s*=2.0;
    }
    return max(max(-1.0-v.x-v.y-v.z,-1.0+v.x+v.y-v.z),max(-1.0+v.x-v.y+v.z,-1.0-v.x+v.y+v.z))/(sqrt(3.0)*s)-p.detail;
  }
  if(p.kind==7u){
    var v=pos;var s=1.0;
    for(var i=0u;i<p.iterations;i++){
      let a=abs(v);var shift=vec3f(0);
      if(max(a.x,max(a.y,a.z))>1.0/3.0){
        if(a.x>=a.y&&a.x>=a.z){shift.x=sign(v.x)*2.0/3.0;}
        else if(a.y>=a.z){shift.y=sign(v.y)*2.0/3.0;}
        else{shift.z=sign(v.z)*2.0/3.0;}
      }
      v=(v-shift)*3.0;s*=3.0;
    }
    return boxDist(v,1.0)/s-p.detail;
  }
  if(p.kind==9u){
    var v=pos;var s=1.0;var d=1e3;
    for(var i=0u;i<=p.iterations;i++){
      d=min(d,s*(length(v)-p.detail));
      let a=abs(v);
      if(a.x>=a.y&&a.x>=a.z){v.x-=sign(v.x)*0.59;}
      else if(a.y>=a.z){v.y-=sign(v.y)*0.59;}
      else{v.z-=sign(v.z)*0.59;}
      v/=0.43;s*=0.43;
    }
    let foot=max(length(pos.xz)-0.33,abs(pos.y+0.875)-0.065);
    return max(min(d,foot),-pos.y-0.94);
  }
  if(p.kind==10u){
    var v=pos+vec3f(0,0.86,0);var s=1.0;var d=1e3;
    for(var i=0u;i<=p.iterations;i++){
      let q=v.y-clamp(v.y,0.0,0.6);
      d=min(d,s*(length(vec3f(v.x,q,v.z))-p.detail));
      v.x=abs(v.x);v.y-=0.55;
      let u=0.8191520443*v.x-0.5735764364*v.y;
      let y=0.5735764364*v.x+0.8191520443*v.y;
      v=vec3f(v.z,y,-u)/0.65;s*=0.65;
    }
    let foot=max(length(pos.xz)-0.32,abs(pos.y+0.91)-0.075);
    return max(min(d,foot),-pos.y-0.985);
  }
  if(p.kind==11u){
    var g=0.0;var k=5.6;var amp=1.0;
    for(var i=0u;i<p.iterations;i++){
      let v=pos*k;
      g+=amp*(sin(v.x)*cos(v.y)+sin(v.y)*cos(v.z)+sin(v.z)*cos(v.x));
      k*=2.0;amp*=0.32;
    }
    let foot=max(max(abs(pos.x),abs(pos.z))-0.9,abs(pos.y+0.835)-0.065);
    return min(max(boxDist(pos,0.9),(g-p.detail)/5.6),foot);
  }
  if(p.kind==12u){
    var v=pos;var s=1.0;var d=1e3;
    for(var i=0u;i<=p.iterations;i++){
      let a=abs(v)-vec3f(0.8);
      let m=min(min(length(vec3f(max(a.x,0.0),a.y,a.z)),length(vec3f(a.x,max(a.y,0.0),a.z))),length(vec3f(a.x,a.y,max(a.z,0.0))));
      d=min(d,s*(m-p.detail));v=2.0*(abs(v)-vec3f(0.4));s*=0.5;
    }
    return max(d,-pos.y-(0.8+0.55*p.detail));
  }
  if(p.kind==13u){
    var a=0.0;if(pos.x!=0.0||pos.z!=0.0){a=atan2(pos.z,pos.x);}
    a+=p.detail*3.14159265359*(pos.y+0.9)/0.9;
    var r=0.64+0.12*cos(3.14159265359*pos.y/0.9);var amp=0.15;var f=6.0;
    for(var i=0u;i<p.iterations;i++){r+=amp*cos(f*a);amp*=0.42;f*=2.0;}
    return max(length(pos.xz)-r,abs(pos.y)-0.9);
  }
  if(p.kind==14u){
    var v=pos;var s=1.0;
    for(var i=0u;i<p.iterations;i++){
      let a=abs(v);var shift=vec3f(0.0);
      if(a.x>=a.y&&a.x>=a.z){shift.x=select(-1.0,1.0,v.x>=0.0);}
      else if(a.y>=a.z){shift.y=select(-1.0,1.0,v.y>=0.0);}
      else{shift.z=select(-1.0,1.0,v.z>=0.0);}
      v=2.0*v-shift;s*=2.0;
    }
    let a=abs(v);
    return max((a.x+a.y+a.z-1.0)/(sqrt(3.0)*s)-p.detail,-pos.y-0.94);
  }
  let julia=p.kind==1u;let box=p.kind==2u;let ship=p.kind==3u;let quat=p.kind==4u;
  let power=max(2.0,p.power);let bail=select(4.0,12.0,box);
  var v=pos;var w=p.detail;var dr=1.0;var r=0.0;var cut=-1e30;
  if(box){
    v=vec3f(0);dr=0.0;
    if(p.escape==1u){cut=boxDist(pos,max(0.4,p.detail));if(cut>0.2){return cut;}}
    else{let a=abs(pos);cut=max(a.x,max(a.y,a.z))-p.detail;}
  }
  if(p.escape==1u&&!julia&&!box&&!quat){v=vec3f(0);}
  var c=pos;if(julia){c=vec3f(p.detail,0.34,-0.22);}
  for(var i=0u;i<=p.iterations;i++){
    if(ship){v=abs(v);}
    r=sqrt(dot(v,v)+select(0.0,w*w,quat));
    if(r>bail||i==p.iterations){break;}
    if(quat){
      let rr=dot(v,v);let ww=w*w;
      dr=max(1e-12,2.0*r*dr);
      v=2.0*w*v+vec3f(0.55,0.16,-0.12);w=ww-rr-0.42;
    } else if(box){
      v=2.0*clamp(v,vec3f(-1),vec3f(1))-v;
      let rr=dot(v,v);var s=p.power;
      if(rr<0.25){s*=4.0;}else if(rr<1.0){s/=rr;}
      v=v*s+pos;dr=abs(s)*dr+1.0;
    } else {
      if(r<select(1e-15,1e-14,p.escape==1u)){v=c;dr=select(1.0,1e-12,julia);continue;}
      let rp=pow(r,power-1.0);
      dr=power*rp*dr+select(1.0,0.0,julia);
      let theta=acos(clamp(v.y/r,-1.0,1.0))*power;
      var phi=0.0;if(v.x!=0.0||v.z!=0.0){phi=atan2(v.z,v.x)*power;}
      var rn=rp*r;if(p.escape==1u){rn=pow(r,power);}
      let s=sin(theta)*rn;
      v=vec3f(s*cos(phi),rn*cos(theta),s*sin(phi))+c;
    }
  }
  if(p.escape==1u){return max(cut,log(max(r,1e-12)/bail));}
  var value=-p.h*0.5;
  if(r>bail){
    value=select(0.5*log(r)*r/max(dr,1e-12),r/max(1.0,dr),box);
    if(!(abs(value)<=3.4e38)){value=1e3;}
    value=max(1e-12,value);
  }
  return max(value,cut);
}
fn signed(pos:vec3f)->f32{
  var v=field(pos)-p.iso;
  if(!(abs(v)<=3.4e38)){v=1e3;}
  return max(v,p.printFloor-pos.y)+p.h*1e-7;
}
fn gridPos(idx:u32)->vec3f{
  let n=p.n;
  return vec3f(f32(idx%n),f32((idx/n)%n),f32(idx/(n*n)+p.z0))*p.h-vec3f(p.extent);
}
@compute @workgroup_size(128)
fn sample(@builtin(global_invocation_id) id:vec3u){
  let idx=id.x;
  let count=p.n*p.n*min(p.planes+1u,p.n-p.z0);
  if(idx<count){samples[idx]=signed(gridPos(idx));}
}
fn refineEdge(idx:u32, other:u32, delta:vec3f)->f32{
  let a=samples[idx];let b=samples[other];
  if((a<0.0)==(b<0.0)){return -1.0;}
  var t=a/(a-b);var lo=0.0;var hi=1.0;var best=t;var err=1e30;
  let pos=gridPos(idx);
  for(var k=0u;k<p.refine;k++){
    t=clamp(t,lo+0.1*(hi-lo),hi-0.1*(hi-lo));
    let v=signed(pos+t*delta);
    if(abs(v)<err){err=abs(v);best=t;}
    if((v<0.0)==(a<0.0)){lo=t;}else{hi=t;}
    t=(lo+hi)*0.5;
  }
  if(p.refine>0u&&p.escape==0u){t=best;}
  return clamp(t,0.00001,0.99999);
}
@compute @workgroup_size(128)
fn refine(@builtin(global_invocation_id) id:vec3u){
  let idx=id.x;let n=p.n;let nn=n*n;
  if(idx>=nn*p.planes){return;}
  let x=idx%n;let y=(idx/n)%n;let z=idx/nn+p.z0;
  if(x+1u<n){edges[3u*idx]=refineEdge(idx,idx+1u,vec3f(p.h,0,0));}
  if(y+1u<n){edges[3u*idx+1u]=refineEdge(idx,idx+n,vec3f(0,p.h,0));}
  if(z+1u<n){edges[3u*idx+2u]=refineEdge(idx,idx+nn,vec3f(0,0,p.h));}
}
`;

let shared;
async function init(){
  if(!globalThis.navigator?.gpu)throw Error('WebGPU is not available in this browser');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter)throw Error('No WebGPU adapter was found');
  const info=adapter.info||{};
  const device=await adapter.requestDevice();
  try{
    const module=device.createShaderModule({code:shader});
    const compilation=await module.getCompilationInfo();
    const errors=compilation.messages.filter(m=>m.type==='error');
    if(errors.length)throw Error(errors.map(m=>'line '+m.lineNum+': '+m.message).join('; '));
    const sample=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'sample'}});
    const refine=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'refine'}});
    const result={device,sample,refine,software:!!info.isFallbackAdapter||/swiftshader|llvmpipe|software/i.test(info.description||''),label:info.description||[info.vendor,info.architecture].filter(Boolean).join(' ')||'high-performance adapter',lost:null};
    device.lost.then(v=>{result.lost=v.message||'GPU device lost';shared=null;});
    return result;
  }catch(e){device.destroy();throw e;}
}
function backend(){
  if(!shared)shared=init().catch(e=>{shared=null;throw e;});
  return shared;
}
export async function createGpuSampler(o){
  const gpu=await backend(),{device,sample,refine}=gpu;
  if(gpu.software&&o.backend!=='gpu')throw Error('Only a software GPU adapter was found');
  const n=o.resolution+1,nn=n*n,h=2*o.bounds/o.resolution;
  // At most ~8 MiB of scalar field per slab; edge readback bounded to ~24 MiB.
  const maxPoints=Math.min(Math.floor(device.limits.maxStorageBufferBindingSize/12),device.limits.maxComputeWorkgroupsPerDimension*128,2**21);
  const batch=Math.max(1,Math.min(n,16,Math.floor(maxPoints/nn)-1));
  const doRefine=o.refine>0, sampleSize=4*nn*Math.min(n,batch+1), edgeSize=12*nn*batch;
  const limit=Math.min(device.limits.maxBufferSize,device.limits.maxStorageBufferBindingSize);
  if(sampleSize>limit||(doRefine&&edgeSize>limit)||Math.ceil(nn*Math.min(n,batch+1)/128)>device.limits.maxComputeWorkgroupsPerDimension)throw Error('Grid exceeds WebGPU slab limits');
  const buf=(size,usage)=>device.createBuffer({size,usage});
  const U=GPUBufferUsage;
  const allocated=[];
  function alloc(size,usage){const b=buf(size,usage);allocated.push(b);return b;}
  let params,samples,edges,readSamples,readEdges,sampleGroup,refineGroup;
  try{
    params=alloc(64,U.UNIFORM|U.COPY_DST);
    samples=alloc(sampleSize,U.STORAGE|U.COPY_SRC);
    readSamples=alloc(sampleSize,U.MAP_READ|U.COPY_DST);
    sampleGroup=device.createBindGroup({layout:sample.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:params}},{binding:1,resource:{buffer:samples}}]});
    if(doRefine){
      edges=alloc(edgeSize,U.STORAGE|U.COPY_SRC);
      readEdges=alloc(edgeSize,U.MAP_READ|U.COPY_DST);
      refineGroup=device.createBindGroup({layout:refine.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:params}},{binding:1,resource:{buffer:samples}},{binding:2,resource:{buffer:edges}}]});
    }
  }catch(e){allocated.forEach(b=>b.destroy());throw e;}
  let start=-1,end=-1,data=null,edgeData=null,seconds=0,extraSamples=0;
  async function load(z){
    const t=performance.now();
    if(gpu.lost)throw Error(gpu.lost);
    const planes=Math.min(batch,n-z),halo=Math.min(planes+1,n-z),bytes=planes*nn*4,edgeBytes=planes*nn*12;
    const paramsData=new ArrayBuffer(64),u=new Uint32Array(paramsData),f=new Float32Array(paramsData);
    u.set([n,z,planes,kinds.indexOf(o.id),o.iterations,o.refine,o.fieldMode==='escape'?1:0]);
    f.set([o.bounds,h,o.power,o.detail,surfaceIso(o),o.printFloor??-1e6],8);
    device.pushErrorScope('validation');
    let failure=null;
    try{
      device.queue.writeBuffer(params,0,paramsData);
      const cmd=device.createCommandEncoder();
      let pass=cmd.beginComputePass();
      pass.setPipeline(sample);pass.setBindGroup(0,sampleGroup);pass.dispatchWorkgroups(Math.ceil(halo*nn/128));pass.end();
      if(doRefine){
        pass=cmd.beginComputePass();pass.setPipeline(refine);pass.setBindGroup(0,refineGroup);pass.dispatchWorkgroups(Math.ceil(planes*nn/128));pass.end();
        cmd.copyBufferToBuffer(edges,0,readEdges,0,edgeBytes);
      }
      cmd.copyBufferToBuffer(samples,0,readSamples,0,bytes);
      device.queue.submit([cmd.finish()]);
      // Mapping waits for the GPU. Copy just this slab and immediately
      // release the mapped buffers so they can be reused.
      const maps=[readSamples.mapAsync(GPUMapMode.READ,0,bytes)];
      if(doRefine)maps.push(readEdges.mapAsync(GPUMapMode.READ,0,edgeBytes));
      const mapped=await Promise.allSettled(maps);
      if(mapped.some(r=>r.status==='rejected'))throw Error('GPU sample readback failed');
      data=new Float32Array(readSamples.getMappedRange(0,bytes)).slice();
      edgeData=doRefine?new Float32Array(readEdges.getMappedRange(0,edgeBytes)).slice():null;
    }catch(e){failure=e;}
    finally{
      if(readSamples.mapState==='mapped')readSamples.unmap();
      if(readEdges?.mapState==='mapped')readEdges.unmap();
      const error=await device.popErrorScope();
      if(error&&!failure)failure=error;
    }
    if(failure)throw failure;
    if(gpu.lost)throw Error(gpu.lost);
    extraSamples+=(halo-planes)*nn;start=z;end=z+planes;seconds+=(performance.now()-t)/1000;
  }
  return {
    label:gpu.label+(gpu.software?' (software adapter)':''),get seconds(){return seconds;},get extraSamples(){return extraSamples;},
    async plane(z){
      if(z<start||z>=end)await load(z);
      const offset=(z-start)*nn;
      return {values:data.subarray(offset,offset+nn),edges:edgeData?.subarray(3*offset,3*(offset+nn))};
    },
    destroy(){allocated.forEach(b=>b.destroy());}
  };
}
