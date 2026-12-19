import {surfaceObjectGLSL} from './surface-object-shaders.js?v=10';
import {sculptGLSL} from './sculptural-shaders.js?v=10';
import {surfaceIso} from './print-tools.js?v=10';
// WebGL 2 numerical fallback. A float framebuffer is an array of numerical
// results, not a rendered fractal image. The worker executes the same field
// and edge root equations as the WebGPU backend using fragment shaders.
import {fieldKinds as kinds} from './fractals.js?v=10';
const vertex=`#version 300 es
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;
export const fieldGLSL=`
precision highp float;
precision highp int;
uniform int n,z0,iterations,refineSteps,kind,exactMode;
uniform float extent,h,power,detail,iso,printFloor;
float boxDist(vec3 v,float size){
  vec3 q=abs(v)-vec3(size);
  return length(max(q,vec3(0.0)))+min(max(q.x,max(q.y,q.z)),0.0);
}
float fold(float v){return 2.0*clamp(v,-1.0,1.0)-v;}
${sculptGLSL}
${surfaceObjectGLSL}
// Use the signed field for geometry and return orbit attributes on demand.
vec3 evaluate(vec3 pos,bool measure){
  if(kind>=22)return vec3(surfaceObject(pos),0.0,0.0);
  if(kind>=15)return vec3(sculpture(pos),0.0,0.0);
  if(kind==8)return vec3(length(pos)-1.0,0.0,0.0);
  if(kind==5){
    float d=boxDist(pos,1.0),s=1.0;
    if(d>0.0)return vec3(d,0.0,0.0);
    for(int i=0;i<iterations;i++){
      vec3 u=pos*s*0.5,a=abs(u-floor(u+0.5))*2.0;
      float mid=max(min(a.x,a.y),min(max(a.x,a.y),a.z));
      d=max(d,(1.0/3.0-mid)/s);s*=3.0;
    }
    return vec3(d,0.0,0.0);
  }
  if(kind==6){
    vec3 corners[4]=vec3[4](vec3(1,1,1),vec3(-1,-1,1),vec3(-1,1,-1),vec3(1,-1,-1));
    vec3 v=pos;float s=1.0;
    for(int i=0;i<iterations;i++){
      float best=-1e30;vec3 c=corners[0];
      for(int j=0;j<4;j++){float d=dot(v,corners[j]);if(d>best){best=d;c=corners[j];}}
      v=2.0*v-c;s*=2.0;
    }
    float d=max(max(-1.0-v.x-v.y-v.z,-1.0+v.x+v.y-v.z),max(-1.0+v.x-v.y+v.z,-1.0-v.x+v.y+v.z))/(sqrt(3.0)*s)-detail;
    return vec3(d,0.0,0.0);
  }
  if(kind==7){
    vec3 v=pos;float s=1.0;
    for(int i=0;i<iterations;i++){
      vec3 a=abs(v),shift=vec3(0.0);
      if(max(a.x,max(a.y,a.z))>1.0/3.0){
        if(a.x>=a.y&&a.x>=a.z)shift.x=sign(v.x)*2.0/3.0;
        else if(a.y>=a.z)shift.y=sign(v.y)*2.0/3.0;
        else shift.z=sign(v.z)*2.0/3.0;
      }
      v=(v-shift)*3.0;s*=3.0;
    }
    return vec3(boxDist(v,1.0)/s-detail,0.0,0.0);
  }
  if(kind==9){
    vec3 v=pos;float s=1.0,d=1e3;
    for(int i=0;i<=iterations;i++){
      d=min(d,s*(length(v)-detail));vec3 a=abs(v);
      if(a.x>=a.y&&a.x>=a.z)v.x-=sign(v.x)*0.59;
      else if(a.y>=a.z)v.y-=sign(v.y)*0.59;
      else v.z-=sign(v.z)*0.59;
      v/=0.43;s*=0.43;
    }
    float foot=max(length(pos.xz)-0.33,abs(pos.y+0.875)-0.065);
    return vec3(max(min(d,foot),-pos.y-0.94),0,0);
  }
  if(kind==10){
    vec3 v=pos+vec3(0,0.86,0);float s=1.0,d=1e3;
    for(int i=0;i<=iterations;i++){
      float q=v.y-clamp(v.y,0.0,0.6);
      d=min(d,s*(length(vec3(v.x,q,v.z))-detail));
      v.x=abs(v.x);v.y-=0.55;
      float u=0.8191520443*v.x-0.5735764364*v.y,y=0.5735764364*v.x+0.8191520443*v.y;
      v=vec3(v.z,y,-u)/0.65;s*=0.65;
    }
    float foot=max(length(pos.xz)-0.32,abs(pos.y+0.91)-0.075);
    return vec3(max(min(d,foot),-pos.y-0.985),0,0);
  }
  if(kind==11){
    float g=0.0,k=5.6,amp=1.0;
    for(int i=0;i<iterations;i++){
      vec3 v=pos*k;g+=amp*(sin(v.x)*cos(v.y)+sin(v.y)*cos(v.z)+sin(v.z)*cos(v.x));
      k*=2.0;amp*=0.32;
    }
    float foot=max(max(abs(pos.x),abs(pos.z))-0.9,abs(pos.y+0.835)-0.065);
    return vec3(min(max(boxDist(pos,0.9),(g-detail)/5.6),foot),0,0);
  }
  if(kind==12){
    vec3 v=pos;float s=1.0,d=1e3;
    for(int i=0;i<=iterations;i++){
      vec3 a=abs(v)-0.8;
      float m=min(min(length(vec3(max(a.x,0.0),a.y,a.z)),length(vec3(a.x,max(a.y,0.0),a.z))),length(vec3(a.x,a.y,max(a.z,0.0))));
      d=min(d,s*(m-detail));v=2.0*(abs(v)-0.4);s*=0.5;
    }
    return vec3(max(d,-pos.y-(0.8+0.55*detail)),0,0);
  }
  if(kind==13){
    float a=pos.x!=0.0?atan(pos.z,pos.x):(pos.z>0.0?1.57079632679:pos.z<0.0?-1.57079632679:0.0);
    a+=detail*3.14159265359*(pos.y+0.9)/0.9;
    float r=0.64+0.12*cos(3.14159265359*pos.y/0.9),amp=0.15,f=6.0;
    for(int i=0;i<iterations;i++){r+=amp*cos(f*a);amp*=0.42;f*=2.0;}
    return vec3(max(length(pos.xz)-r,abs(pos.y)-0.9),0,0);
  }
  if(kind==14){
    vec3 v=pos;float s=1.0;
    for(int i=0;i<iterations;i++){
      vec3 a=abs(v),shift=vec3(0.0);
      if(a.x>=a.y&&a.x>=a.z)shift.x=(v.x>=0.0?1.0:-1.0);
      else if(a.y>=a.z)shift.y=(v.y>=0.0?1.0:-1.0);
      else shift.z=(v.z>=0.0?1.0:-1.0);
      v=2.0*v-shift;s*=2.0;
    }
    vec3 a=abs(v);
    return vec3(max((a.x+a.y+a.z-1.0)/(sqrt(3.0)*s)-detail,-pos.y-0.94),0,0);
  }
  bool julia=kind==1,box=kind==2,ship=kind==3,quat=kind==4;
  bool exact=exactMode==1&&!measure;
  float p=max(2.0,power),bail=box?12.0:4.0;
  vec3 v=pos,c=julia?vec3(detail,0.34,-0.22):pos;
  float w=detail,dr=1.0,r=0.0,cut=-1e30,trap=1e30;
  if(box){
    v=vec3(0.0);dr=0.0;
    if(exact){cut=boxDist(pos,max(0.4,detail));if(cut>0.2)return vec3(cut,0.0,0.0);}
    else{vec3 a=abs(pos);cut=max(a.x,max(a.y,a.z))-detail;}
  }
  if(exact&&!julia&&!box&&!quat)v=vec3(0.0);
  int i=0;
  for(i=0;i<=iterations;i++){
    if(ship)v=abs(v);
    float rr=dot(v,v);
    r=sqrt(rr+(quat?w*w:0.0));
    if(measure)trap=min(trap,min(min(abs(v.x),abs(v.y)),min(abs(v.z),r*0.5)));
    if(r>bail||i==iterations)break;
    if(quat){
      float ww=w*w;
      dr=max(1e-12,2.0*r*dr);
      v=2.0*w*v+vec3(0.55,0.16,-0.12);w=ww-rr-0.42;
    }else if(box){
      v=vec3(fold(v.x),fold(v.y),fold(v.z));
      rr=dot(v,v);float s=power*(rr<0.25?4.0:rr<1.0?1.0/rr:1.0);
      v=v*s+pos;dr=abs(s)*dr+1.0;
    }else{
      if(r<(exact?1e-14:1e-15)){v=c;dr=julia?1e-12:1.0;continue;}
      float rp=pow(r,p-1.0);
      dr=p*rp*dr+(julia?0.0:1.0);
      float theta=acos(clamp(v.y/r,-1.0,1.0))*p;
      float phi=v.x!=0.0?atan(v.z,v.x)*p:(v.z>0.0?1.57079632679*p:v.z<0.0?-1.57079632679*p:0.0);
      float rn=exact?pow(r,p):rp*r,s=sin(theta)*rn;
      v=vec3(s*cos(phi),rn*cos(theta),s*sin(phi))+c;
    }
  }
  if(measure){
    float sm=r>bail&&!isnan(r)&&!isinf(r)?float(i)+1.0-log(max(1e-9,log(r)))/log(box||quat?2.0:p):float(iterations);
    return vec3(0.0,clamp(sm/max(1.0,float(iterations)),0.0,1.0),clamp(-log(max(trap,1e-6))/(4.0*log(10.0)),0.0,1.0));
  }
  if(exact)return vec3(max(cut,log(max(r,1e-12)/bail)),0.0,0.0);
  float value=-h*0.5;
  if(r>bail){
    value=box?r/max(1.0,dr):0.5*log(r)*r/max(dr,1e-12);
    if(isnan(value)||isinf(value))value=1000.0;
    value=max(1e-12,value);
  }
  return vec3(max(value,cut),0.0,0.0);
}
float signedField(vec3 pos){
  float v=evaluate(pos,false).x-iso;
  if(isnan(v)||isinf(v))v=1000.0;
  return max(v,printFloor-pos.y)+h*1e-7;
}
vec3 targetPos(ivec2 xy){
  return vec3(float(xy.x),float(xy.y%n),float(xy.y/n+z0))*h-vec3(extent);
}
`;
export const sampleGLSL=`#version 300 es
${fieldGLSL}
out vec4 frag;
void main(){
  ivec2 xy=ivec2(gl_FragCoord.xy);
  frag=vec4(signedField(targetPos(xy)),-1.0,-1.0,-1.0);
}`;
export const refineGLSL=`#version 300 es
${fieldGLSL}
uniform highp sampler2D fieldTex;
out vec4 frag;
float root(ivec2 xy,ivec2 other,vec3 delta,float a){
  float b=texelFetch(fieldTex,other,0).x;
  if((a<0.0)==(b<0.0))return -1.0;
  float t=a/(a-b),lo=0.0,hi=1.0,best=t,err=1e30;
  vec3 p=targetPos(xy);
  for(int k=0;k<refineSteps;k++){
    t=clamp(t,lo+0.1*(hi-lo),hi-0.1*(hi-lo));
    float v=signedField(p+t*delta);
    if(abs(v)<err){err=abs(v);best=t;}
    if((v<0.0)==(a<0.0))lo=t;else hi=t;
    t=(lo+hi)*0.5;
  }
  if(refineSteps>0&&exactMode==0)t=best;
  return clamp(t,0.00001,0.99999);
}
void main(){
  ivec2 xy=ivec2(gl_FragCoord.xy);
  int y=xy.y%n,z=xy.y/n+z0;
  float a=texelFetch(fieldTex,xy,0).x;
  vec3 r=vec3(-1.0);
  if(xy.x+1<n)r.x=root(xy,xy+ivec2(1,0),vec3(h,0,0),a);
  if(y+1<n)r.y=root(xy,xy+ivec2(0,1),vec3(0,h,0),a);
  if(z+1<n)r.z=root(xy,xy+ivec2(0,n),vec3(0,0,h),a);
  frag=vec4(a,r);
}`;
export const orbitGLSL=`#version 300 es
${fieldGLSL}
uniform highp sampler2D posTex;
out vec4 frag;
void main(){
  vec3 v=texelFetch(posTex,ivec2(gl_FragCoord.xy),0).xyz;
  vec3 r=evaluate(v,true);
  frag=vec4(r.yz,0.0,1.0);
}`;
let shared=null;
function getBackend(force=false){
  if(shared&&!shared.gl.isContextLost()){
    if(shared.software&&!force)throw Error('WebGL reports a software renderer: '+shared.label);
    return shared;
  }
  if(typeof OffscreenCanvas==='undefined')throw Error('OffscreenCanvas is unavailable');
  const canvas=new OffscreenCanvas(1,1);
  const gl=canvas.getContext('webgl2',{antialias:false,depth:false,stencil:false,alpha:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL 2 compute context unavailable in worker');
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('WebGL 2 lacks floating-point render targets (EXT_color_buffer_float)');
  const dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const label=(dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))||gl.getParameter(gl.RENDERER)||'renderer not disclosed';
  const software=/swiftshader|llvmpipe|software rasterizer|softpipe|microsoft basic render/i.test(label);
  if(software&&!force)throw Error('WebGL reports a software renderer: '+label);
  function program(source){
    const shaders=[];
    const compile=(type,code)=>{
      const shader=gl.createShader(type);shaders.push(shader);
      gl.shaderSource(shader,code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('WebGL shader: '+gl.getShaderInfoLog(shader));
      return shader;
    };
    const p=gl.createProgram();
    try{
      gl.attachShader(p,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,source));
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('WebGL program: '+gl.getProgramInfoLog(p));
      const uniforms={};
      for(const k of ['n','z0','iterations','refineSteps','kind','exactMode','extent','h','power','detail','iso','printFloor','fieldTex','posTex'])uniforms[k]=gl.getUniformLocation(p,k);
      return {p,uniforms};
    }catch(e){gl.deleteProgram(p);throw e;}
    finally{shaders.forEach(s=>gl.deleteShader(s));}
  }
  const sampler=program(sampleGLSL),refiner=program(refineGLSL),orbit=program(orbitGLSL);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  shared={gl,label,software,sampler,refiner,orbit,vao};
  return shared;
}
function bindProgram(gl,p,o,z=0){
  const u=p.uniforms;gl.useProgram(p.p);
  const h=2*o.bounds/o.resolution;
  for(const [k,v] of Object.entries({n:o.resolution+1,z0:z,iterations:o.iterations,refineSteps:o.refine,kind:kinds.indexOf(o.id),exactMode:o.fieldMode==='escape'?1:0}))gl.uniform1i(u[k],v);
  for(const [k,v] of Object.entries({extent:o.bounds,h,power:o.power,detail:o.detail,iso:surfaceIso(o),printFloor:o.printFloor??-1e6}))gl.uniform1f(u[k],v);
}
function texture(gl,width,height,internal,format,type,data=null){
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,internal,width,height,0,format,type,data);
  return t;
}
function framebuffer(gl,t){
  const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.deleteFramebuffer(fb);throw Error('WebGL float framebuffer is incomplete');}
  return fb;
}
function check(gl){
  if(gl.isContextLost())throw Error('WebGL compute context was lost');
  const error=gl.getError();
  if(error!==gl.NO_ERROR)throw Error('WebGL compute error 0x'+error.toString(16));
}
export function createWebGLSampler(o){
  const gpu=getBackend(o.backend==='webgl'),{gl,sampler,refiner}=gpu;
  const n=o.resolution+1,nn=n*n,refine=o.refine>0;
  const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_VIEWPORT_DIMS)[1]);
  if(n>Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0])||2*n>max)throw Error('Grid exceeds WebGL 2 slab limits');
  const batch=Math.max(1,Math.min(n,24,Math.floor(max/n)-1,Math.floor(2**21/nn)));
  const haloHeight=Math.min(n,batch+1)*n;
  let scalar=null,scalarFbo=null,output=null,outputFbo=null;
  function destroy(){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);
    if(scalarFbo)gl.deleteFramebuffer(scalarFbo);if(outputFbo)gl.deleteFramebuffer(outputFbo);
    if(scalar)gl.deleteTexture(scalar);if(output)gl.deleteTexture(output);
  }
  try{
    // R32F minimizes GPU memory for the scalar texture; RGBA packs the three
    // axis roots plus the scalar sample into a single readPixels transfer.
    scalar=texture(gl,n,haloHeight,refine?gl.R32F:gl.RGBA32F,refine?gl.RED:gl.RGBA,gl.FLOAT);
    scalarFbo=framebuffer(gl,scalar);
    if(refine){output=texture(gl,n,batch*n,gl.RGBA32F,gl.RGBA,gl.FLOAT);outputFbo=framebuffer(gl,output);}
    gl.bindTexture(gl.TEXTURE_2D,null);check(gl);
  }catch(e){destroy();throw e;}
  let start=-1,end=-1,packed=null,seconds=0,extraSamples=0,readBytes=0;
  function load(z){
    const t=performance.now(),planes=Math.min(batch,n-z),halo=Math.min(planes+1,n-z);
    gl.bindVertexArray(gpu.vao);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,scalarFbo);gl.viewport(0,0,n,halo*n);
    bindProgram(gl,sampler,o,z);gl.drawArrays(gl.TRIANGLES,0,3);
    if(refine){
      gl.bindFramebuffer(gl.FRAMEBUFFER,outputFbo);gl.viewport(0,0,n,planes*n);
      bindProgram(gl,refiner,o,z);gl.bindTexture(gl.TEXTURE_2D,scalar);
      gl.uniform1i(refiner.uniforms.fieldTex,0);gl.drawArrays(gl.TRIANGLES,0,3);
    }
    packed=new Float32Array(4*nn*planes);
    gl.readPixels(0,0,n,planes*n,gl.RGBA,gl.FLOAT,packed);
    check(gl);start=z;end=z+planes;extraSamples+=nn*(halo-planes);
    readBytes+=packed.byteLength;seconds+=(performance.now()-t)/1000;
  }
  return {name:'WebGL 2',label:gpu.label+(gpu.software?' (software renderer)':''),get seconds(){return seconds;},get extraSamples(){return extraSamples;},get readBytes(){return readBytes;},
    async plane(z){if(z<start||z>=end)load(z);const off=4*(z-start)*nn;return {packed:packed.subarray(off,off+4*nn),refined:refine};},
    destroy
  };
}

// Compute orbit and smooth-escape attributes at the final, polished vertices.
// Read back normalized 8-bit colors instead of expensive float results.
export function measureWebGLOrbits(o,positions,progress=()=>{}){
  const gpu=getBackend(o.backend==='webgl'),{gl,orbit}=gpu;
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const width=Math.min(max,1024),count=positions.length/3;
  const out=new Uint8Array(2*count);let input=null,target=null,fb=null;
  try{
    for(let first=0;first<count;first+=width*256){
      const size=Math.min(width*256,count-first),rows=Math.ceil(size/width);
      const padded=new Float32Array(3*width*rows);
      padded.set(positions.subarray(first*3,(first+size)*3));
      input=texture(gl,width,rows,gl.RGB32F,gl.RGB,gl.FLOAT,padded);
      target=texture(gl,width,rows,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE);
      fb=framebuffer(gl,target);gl.viewport(0,0,width,rows);
      gl.bindVertexArray(gpu.vao);bindProgram(gl,orbit,o);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,input);
      gl.uniform1i(orbit.uniforms.posTex,0);gl.drawArrays(gl.TRIANGLES,0,3);
      const bytes=new Uint8Array(4*width*rows);gl.readPixels(0,0,width,rows,gl.RGBA,gl.UNSIGNED_BYTE,bytes);check(gl);
      for(let i=0;i<size;i++){out[2*(first+i)]=bytes[i*4];out[2*(first+i)+1]=bytes[i*4+1];}
      gl.deleteFramebuffer(fb);fb=null;gl.deleteTexture(input);input=null;gl.deleteTexture(target);target=null;
      progress('GPU orbit colors',(first+size)/count);
    }
  }finally{if(fb)gl.deleteFramebuffer(fb);if(input)gl.deleteTexture(input);if(target)gl.deleteTexture(target);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);}
  return out;
}
