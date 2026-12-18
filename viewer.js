import {meshEdges} from './mesher.js?v=2';
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 projection,view;
uniform float pointSize;
out vec3 worldPos;
out vec3 worldNorm;
void main(){worldPos=position;worldNorm=normal;gl_Position=projection*view*vec4(position,1.);gl_PointSize=pointSize;}`;
const fragment=`#version 300 es
precision highp float;
in vec3 worldPos;
in vec3 worldNorm;
uniform vec3 eye,baseColor;
uniform int style;
uniform float bounds;
out vec4 frag;
void main(){
  vec3 V=normalize(eye-worldPos);
  if(style==1){
    vec2 p=gl_PointCoord*2.-1.;if(dot(p,p)>1.)discard;
    float g=clamp(worldPos.y/bounds*.35+.65,0.,1.);
    frag=vec4(mix(baseColor*.45,baseColor*1.4,g),1.);return;
  }
  if(style==2){frag=vec4(baseColor*.95+.06,1.);return;}
  vec3 N=normalize(worldNorm);
  if(!gl_FrontFacing)N=-N;
  vec3 up=vec3(0.,1.,0.);
  vec3 R=normalize(cross(V,up));vec3 U=normalize(cross(R,V));
  vec3 L=normalize(V*.85+U*.68-R*.65);
  vec3 F=normalize(V*.2+R*.6-U*.4);
  vec3 H=normalize(V+L);
  float d=max(dot(N,L),0.), f=max(dot(N,F),0.);
  float spec=pow(max(dot(N,H),0.),35.)*.19;
  float rim=pow(1.-max(dot(N,V),0.),2.5)*.16;
  vec3 hemi=mix(vec3(.11,.12,.17),vec3(.31,.33,.36),N.y*.5+.5);
  vec3 albedo=baseColor*(.86+.14*sin(worldPos.y*2.4/bounds));
  vec3 color=albedo*(hemi+d*.85+f*.22)+spec*vec3(1.,.91,.8)+rim*vec3(.23,.58,.72);
  frag=vec4(pow(color,vec3(.8)),1.);
}`;
function shader(gl,type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;
}
function program(gl){
  const p=gl.createProgram();gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,vertex));gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,fragment));gl.linkProgram(p);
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
    this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
    if(!gl)throw new Error('WebGL 2 is unavailable. Try a modern browser with hardware acceleration enabled.');
    this.p=program(gl);this.u={};for(const k of ['projection','view','eye','baseColor','style','pointSize','bounds'])this.u[k]=gl.getUniformLocation(this.p,k);
    this.vao=gl.createVertexArray();this.buffers=Array.from({length:5},()=>gl.createBuffer());
    this.color=[.24,.64,.58];this.mode='mesh';this.pointSize=2.2;this.auto=false;this.bounds=1.35;this.radius=1.3;this.yaw=.63;this.pitch=.25;this.distance=4.8;this.target=[0,0,0];this.count=0;this.numIndices=0;this.wireCount=0;this.result=null;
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
    this.radius=radius||bounds;this.count=result.positions.length/3;this.numIndices=result.indices.length;this.wireCount=0;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,result.positions,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    if(result.normals.length){gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[1]);gl.bufferData(gl.ARRAY_BUFFER,result.normals,gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);}
    else{gl.disableVertexAttribArray(1);gl.vertexAttrib3f(1,0,1,0);}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[2]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,result.indices,gl.STATIC_DRAW);
    if(result.pointPositions){gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[4]);gl.bufferData(gl.ARRAY_BUFFER,result.pointPositions,gl.STATIC_DRAW);}
    if(fit)this.fit();else this.draw();
  }
  draw(){
    const {gl,canvas,u}=this,dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!this.count)return;
    gl.enable(gl.DEPTH_TEST);gl.useProgram(this.p);gl.bindVertexArray(this.vao);
    const eye=[Math.sin(this.yaw)*Math.cos(this.pitch)*this.distance,Math.sin(this.pitch)*this.distance,Math.cos(this.yaw)*Math.cos(this.pitch)*this.distance].map((v,i)=>v+this.target[i]);
    gl.uniformMatrix4fv(u.projection,false,perspective(w/h,Math.max(.0001,this.radius*.005),Math.max(this.radius*100,this.distance+this.radius*5)));
    gl.uniformMatrix4fv(u.view,false,lookAt(eye,this.target));gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.baseColor,this.color);gl.uniform1f(u.bounds,this.bounds);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.mode==='points'&&this.result.pointPositions?this.buffers[4]:this.buffers[0]);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    if(this.mode==='points'||!this.numIndices){gl.uniform1i(u.style,1);gl.uniform1f(u.pointSize,this.pointSize*dpr);gl.drawArrays(gl.POINTS,0,this.count);}
    else if(this.mode==='wire'){
      if(!this.wireCount){
        const edges=meshEdges(this.result.indices);this.wireCount=edges.length;gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[3]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,edges,gl.STATIC_DRAW);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[3]);gl.uniform1i(u.style,2);gl.drawElements(gl.LINES,this.wireCount,gl.UNSIGNED_INT,0);
    }else{gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[2]);gl.uniform1i(u.style,0);gl.drawElements(gl.TRIANGLES,this.numIndices,gl.UNSIGNED_INT,0);}
  }
}
