import {meshEdges} from './mesher.js?v=10';
import {colorize} from './colors.js?v=10';
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 vertexColor;
uniform mat4 projection,view;
uniform float pointSize;
out vec3 worldPos;
out vec3 worldNorm;
out vec3 vColor;
void main(){worldPos=position;worldNorm=normal;vColor=vertexColor;gl_Position=projection*view*vec4(position,1.);gl_PointSize=pointSize;}`;
const fragment=`#version 300 es
precision highp float;
in vec3 worldPos;
in vec3 worldNorm;
in vec3 vColor;
uniform vec3 eye,baseColor;
uniform int style;
uniform bool useColor;
uniform mat4 view;
uniform float bounds;
layout(location=0) out vec4 frag;
layout(location=1) out vec4 normalOut;
void main(){
  vec3 V=normalize(eye-worldPos);
  vec3 pigment=useColor?vColor:baseColor;normalOut=vec4(.5,.5,1.,1.);
  if(style==1){
    vec2 p=gl_PointCoord*2.-1.;if(dot(p,p)>1.)discard;
    float g=clamp(worldPos.y/bounds*.35+.65,0.,1.);
    frag=vec4(mix(pigment*.50,pigment*1.25,g),1.);return;
  }
  if(style==2){frag=vec4(pigment*.95+.06,1.);return;}
  vec3 N=normalize(worldNorm);
  if(!gl_FrontFacing)N=-N;
  normalOut=vec4(normalize(mat3(view)*N)*.5+.5,1.);
  vec3 up=vec3(0.,1.,0.);
  vec3 R=normalize(cross(V,up));vec3 U=normalize(cross(R,V));
  vec3 L=normalize(V*.85+U*.68-R*.65);
  vec3 F=normalize(V*.2+R*.6-U*.4);
  vec3 H=normalize(V+L);
  float d=max(dot(N,L),0.), f=max(dot(N,F),0.);
  float spec=pow(max(dot(N,H),0.),35.)*.19;
  float rim=pow(1.-max(dot(N,V),0.),2.5)*.16;
  vec3 hemi=mix(vec3(.11,.12,.17),vec3(.31,.33,.36),N.y*.5+.5);
  vec3 albedo=pigment;
  vec3 color=albedo*(hemi+d*.85+f*.22)+spec*vec3(1.,.91,.8)+rim*vec3(.23,.58,.72);
  frag=vec4(pow(max(color,vec3(0.)),vec3(.86)),1.);
}`;
function shader(gl,type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;
}

const postVertex=`#version 300 es
precision highp float;
out vec2 uv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const postFragment=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D colorTex,normalTex,depthTex;
uniform vec2 projectionScale;
uniform float nearClip,farClip,radius,strength;
out vec4 frag;
float linearDepth(float z){float ndc=z*2.-1.;return 2.*nearClip*farClip/(farClip+nearClip-ndc*(farClip-nearClip));}
vec3 positionAt(vec2 q,float depth){float z=linearDepth(depth);return vec3((q*2.-1.)*z/projectionScale,-z);}
void main(){
  vec4 base=texture(colorTex,uv);
  float depth=texture(depthTex,uv).r;
  if(depth>=.999999||base.a<.01){frag=base;return;}
  vec3 P=positionAt(uv,depth),N=normalize(texture(normalTex,uv).rgb*2.-1.);
  vec2 screenRadius=radius*projectionScale/(2.*max(.01,-P.z));
  float occlusion=0.;
  for(int i=0;i<16;i++){
    float a=float(i)*2.39996323, r=sqrt((float(i)+.5)/16.);
    vec2 q=uv+vec2(cos(a),sin(a))*screenRadius*r;
    if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))continue;
    float other=texture(depthTex,q).r;
    if(other>=.999999)continue;
    vec3 delta=positionAt(q,other)-P;float len=length(delta);
    float weight=(1.-smoothstep(radius*.25,radius*1.4,len));
    occlusion+=max(0.,dot(N,delta/max(len,1e-5))-.08)*weight;
  }
  float ao=clamp(occlusion/16.*3.0,0.,.78);
  frag=vec4(base.rgb*(1.-strength*ao),base.a);
}`;

function program(gl,vs=vertex,fs=fragment){
  const p=gl.createProgram();gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p;
}
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function lookAt(eye,target){
  const z=norm(eye.map((v,i)=>v-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
function perspective(aspect,near,far){
  const f=1/Math.tan(36*Math.PI/360),r=1/(near-far);
  return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*r,-1,0,0,2*far*near*r,0]);
}
export class Viewer {
  constructor(canvas){
    this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
    if(!gl)throw new Error('WebGL 2 is unavailable. Try a modern browser with hardware acceleration enabled.');
    this.p=program(gl);this.u={};for(const k of ['projection','view','eye','baseColor','style','pointSize','bounds','useColor'])this.u[k]=gl.getUniformLocation(this.p,k);
    this.vao=gl.createVertexArray();this.buffers=Array.from({length:7},()=>gl.createBuffer());
    this.color=[.24,.64,.58];this.mode='mesh';this.pointSize=2.2;this.auto=false;this.bounds=1.35;this.radius=1.3;this.yaw=.63;this.pitch=.25;this.distance=4.8;this.target=[0,0,0];this.count=0;this.numIndices=0;this.wireCount=0;this.result=null;this.colorMode='dimension';this.palette='aurora';this.ao=.9;this.pointCount=0;this.colorBuffers=false;this.framebuffer=null;this.post=program(gl,postVertex,postFragment);this.postVAO=gl.createVertexArray();this.postU={};for(const k of ['colorTex','normalTex','depthTex','projectionScale','nearClip','farClip','radius','strength'])this.postU[k]=gl.getUniformLocation(this.post,k);
    this.attachEvents();new ResizeObserver(()=>this.draw()).observe(canvas);
    this.last=0;const tick=t=>{if(this.auto){this.yaw+=Math.min(t-this.last,50)*.0003;this.draw();}this.last=t;requestAnimationFrame(tick);};requestAnimationFrame(tick);
  }
  attachEvents(){
    let active=null;
    this.canvas.addEventListener('pointerdown',e=>{active={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey};this.canvas.setPointerCapture(e.pointerId);});
    this.canvas.addEventListener('pointermove',e=>{
      if(!active)return;const dx=e.clientX-active.x,dy=e.clientY-active.y;
      if(active.pan){
        let right=[Math.cos(this.yaw),0,-Math.sin(this.yaw)];
        let up=[-Math.sin(this.yaw)*Math.sin(this.pitch),Math.cos(this.pitch),-Math.cos(this.yaw)*Math.sin(this.pitch)];
        this.target=this.target.map((v,i)=>v+(-right[i]*dx+up[i]*dy)*this.distance*.0015);
      }else{this.yaw-=dx*.008;this.pitch=Math.max(-1.5,Math.min(1.5,this.pitch+dy*.008));}
      active.x=e.clientX;active.y=e.clientY;this.draw();
    });
    const end=()=>{active=null;};this.canvas.addEventListener('pointerup',end);this.canvas.addEventListener('pointercancel',end);
    this.canvas.addEventListener('contextmenu',e=>e.preventDefault());
    this.canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom(Math.exp(e.deltaY*.001));},{passive:false});
    this.canvas.addEventListener('keydown',e=>{
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(e.key)){
        e.preventDefault();if(e.key==='ArrowLeft')this.yaw+=.13;if(e.key==='ArrowRight')this.yaw-=.13;
        if(e.key==='ArrowUp')this.pitch=Math.min(1.5,this.pitch+.13);if(e.key==='ArrowDown')this.pitch=Math.max(-1.5,this.pitch-.13);
        if(e.key==='+'||e.key==='=')this.zoom(.9);if(e.key==='-')this.zoom(1.1);this.draw();
      }
    });
  }
  zoom(f){this.distance=Math.max(this.radius*.08,Math.min(this.radius*30,this.distance*f));this.draw();}
  fit(){
    this.yaw=.63;this.pitch=.25;this.target=[0,0,0];
    this.distance=this.radius*3.6/Math.min(1,this.canvas.clientWidth/Math.max(1,this.canvas.clientHeight));this.draw();
  }
  setGeometry(result,bounds,fit=true){
    const gl=this.gl;this.result=result;this.bounds=bounds;let radius=0;
    for(let i=0;i<result.positions.length;i+=3)radius=Math.max(radius,Math.hypot(result.positions[i],result.positions[i+1],result.positions[i+2]));
    this.radius=radius||bounds;this.count=result.positions.length/3;this.pointCount=(result.pointPositions||result.positions).length/3;this.numIndices=result.indices.length;this.wireCount=0;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,result.positions,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    if(result.normals.length){gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[1]);gl.bufferData(gl.ARRAY_BUFFER,result.normals,gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);}
    else{gl.disableVertexAttribArray(1);gl.vertexAttrib3f(1,0,1,0);}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[2]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,result.indices,gl.STATIC_DRAW);
    if(result.pointPositions){gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[4]);gl.bufferData(gl.ARRAY_BUFFER,result.pointPositions,gl.STATIC_DRAW);}
    this.uploadColors();
    if(fit)this.fit();else this.draw();
  }
  uploadColors(){
    if(!this.result)return;
    const gl=this.gl,meshColors=colorize(this.result,this.colorMode,this.palette),pointColors=colorize(this.result,this.colorMode,this.palette,true);
    this.colorBuffers=!!meshColors;
    if(meshColors){
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[5]);gl.bufferData(gl.ARRAY_BUFFER,meshColors,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[6]);gl.bufferData(gl.ARRAY_BUFFER,pointColors,gl.STATIC_DRAW);
    }
  }
  setColorMode(mode,palette){this.colorMode=mode;this.palette=palette;this.uploadColors();this.draw();}
  prepareFBO(w,h){
    const gl=this.gl;
    if(this.framebuffer&&this.fboW===w&&this.fboH===h)return true;
    if(this.framebuffer){gl.deleteFramebuffer(this.framebuffer);for(const t of this.textures)gl.deleteTexture(t);}
    this.framebuffer=gl.createFramebuffer();this.fboW=w;this.fboH=h;gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
    this.textures=[];
    for(let i=0;i<3;i++){
      const tex=gl.createTexture();this.textures.push(tex);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      if(i<2){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,tex,0);}
      else{gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);}
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(!ok){gl.deleteFramebuffer(this.framebuffer);for(const t of this.textures)gl.deleteTexture(t);this.framebuffer=null;this.ao=0;}
    return ok;
  }
  composite(proj,near,far){
    const gl=this.gl,u=this.postU;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.post);gl.bindVertexArray(this.postVAO);
    for(let i=0;i<3;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[i]);}
    gl.uniform1i(u.colorTex,0);gl.uniform1i(u.normalTex,1);gl.uniform1i(u.depthTex,2);
    gl.uniform2f(u.projectionScale,proj[0],proj[5]);gl.uniform1f(u.nearClip,near);gl.uniform1f(u.farClip,far);
    gl.uniform1f(u.radius,Math.max((this.result?.step||.02)*3.5,this.bounds*.027));gl.uniform1f(u.strength,this.ao);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE0);
  }
  draw(){
    const {gl,canvas,u}=this,dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const post=this.mode==='mesh'&&this.numIndices&&this.ao>0&&this.prepareFBO(w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,post?this.framebuffer:null);
    gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!this.count){gl.bindFramebuffer(gl.FRAMEBUFFER,null);return;}
    gl.enable(gl.DEPTH_TEST);gl.useProgram(this.p);gl.bindVertexArray(this.vao);
    const eye=[Math.sin(this.yaw)*Math.cos(this.pitch)*this.distance,Math.sin(this.pitch)*this.distance,Math.cos(this.yaw)*Math.cos(this.pitch)*this.distance].map((v,i)=>v+this.target[i]);
    const near=Math.max(.0001,this.radius*.005),far=Math.max(this.radius*100,this.distance+this.radius*5),proj=perspective(w/h,near,far);
    gl.uniformMatrix4fv(u.projection,false,proj);
    gl.uniformMatrix4fv(u.view,false,lookAt(eye,this.target));gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.baseColor,this.color);gl.uniform1f(u.bounds,this.bounds);
    const points=this.mode==='points'||!this.numIndices;
    gl.bindBuffer(gl.ARRAY_BUFFER,points&&this.result.pointPositions?this.buffers[4]:this.buffers[0]);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.uniform1i(u.useColor,this.colorBuffers?1:0);
    if(this.colorBuffers){gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[points?6:5]);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.UNSIGNED_BYTE,true,0,0);}else{gl.disableVertexAttribArray(2);gl.vertexAttrib3f(2,1,1,1);}
    if(this.mode==='points'||!this.numIndices){gl.uniform1i(u.style,1);gl.uniform1f(u.pointSize,this.pointSize*dpr);gl.drawArrays(gl.POINTS,0,this.pointCount);}
    else if(this.mode==='wire'){
      if(!this.wireCount){
        const edges=meshEdges(this.result.indices);this.wireCount=edges.length;gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[3]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,edges,gl.STATIC_DRAW);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[3]);gl.uniform1i(u.style,2);gl.drawElements(gl.LINES,this.wireCount,gl.UNSIGNED_INT,0);
    }else{gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[2]);gl.uniform1i(u.style,0);gl.drawElements(gl.TRIANGLES,this.numIndices,gl.UNSIGNED_INT,0);}
    if(post)this.composite(proj,near,far);
  }
}
