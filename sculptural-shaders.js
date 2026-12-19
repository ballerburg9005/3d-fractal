// Keep the numeric IDs aligned with fieldKinds; equations mirror sculptural-fields.js.
export const sculptGLSL=`
const float GOLD=1.61803398875,GI=0.52573111212,TAU=6.28318530718;
float scWrap(float x){return x-floor(x+.5);}
float scAngle(float y,float x){return x!=0.0?atan(y,x):(y>0.0?1.57079632679:y<0.0?-1.57079632679:0.0);}
vec3 goldenDirection(vec3 v){
  vec3 a=abs(v),s=vec3(v.x>=0.0?1.0:-1.0,v.y>=0.0?1.0:-1.0,v.z>=0.0?1.0:-1.0);
  float A=a.y+GOLD*a.z,B=a.x+GOLD*a.y,C=GOLD*a.x+a.z;
  if(A>=B&&A>=C)return vec3(0,s.y*GI,s.z*GOLD*GI);
  if(B>=C)return vec3(s.x*GI,s.y*GOLD*GI,0);
  return vec3(s.x*GOLD*GI,0,s.z*GI);
}
float sculpture(vec3 pos){
  if(kind==15){vec3 v=pos;float s=1.0,d=1e3;for(int i=0;i<=iterations;i++){d=min(d,s*(length(v)-detail));v=(v-.60*goldenDirection(v))/.45;s*=.45;}return max(d,-pos.y-.92);}
  if(kind==16){vec3 v=pos;float s=1.0,holes=1e3;for(int i=0;i<iterations;i++){v-=.82*goldenDirection(v);holes=min(holes,s*(length(v)-detail));v/=.46;s*=.46;}return max(max(length(pos)-1.0,-holes),-pos.y-.86);}
  if(kind==17){float r=.98*(.95-pos.y)/1.9,d=max(max(abs(pos.x)-r,abs(pos.z)-r),abs(pos.y)-.95),s=1.0;for(int i=0;i<iterations;i++){vec3 a=abs(pos*s/2.0-floor(pos*s/2.0+.5))*2.0;float m=max(min(a.x,a.y),min(max(a.x,a.y),a.z));d=max(d,(detail-m)/s);s*=3.0;}float foot=max(max(abs(pos.x),abs(pos.z))-.98,abs(pos.y+.91)-.04);return min(d,foot);}
  if(kind==18){float f=0.0,k=5.1,a=1.0;for(int i=0;i<iterations;i++){vec3 v=cos(pos*k);f+=a*(v.x+v.y+v.z);a*=.30;k*=2.0;}float skin=(abs(f)-detail)/5.1,sphere=length(pos)-.99,foot=max(length(pos.xz)-.59,abs(pos.y+.78)-.075);return max(min(max(skin,sphere),foot),-pos.y-.855);}
  if(kind==19){float a=scAngle(pos.z,pos.x),rho=length(pos.xz),r=.63+.055*cos(8.0*a)+.07*cos(3.2*pos.y),wall=abs(rho-r)-detail;float holes=1e3,s=1.0;for(int i=0;i<iterations;i++){float u=abs(scWrap(a/TAU*8.0*s+float(i%2)*.5))*.48/s,yy=scWrap((pos.y+.10)*s/.76)*.76/s,v=abs(yy+.09/s);float arch=max(u-.154/s,v-(.24/s-u*.76));holes=min(holes,arch);s*=2.0;}holes=max(holes,(abs(scWrap(a/TAU*8.0))-.32)*.48);float band=min(abs(pos.y+.82)-.09,abs(pos.y-.82)-.09);return max(min(max(wall,-holes),max(abs(rho-r)-detail*1.35,band)),abs(pos.y)-.91);}
  if(kind==20){float a=mod(scAngle(pos.y,pos.x)+TAU,TAU),rho=length(pos.xy),d=1e3;for(int j=0;j<3;j++){float t=a+TAU*float(j),r=.94*exp(-.205*t),radius=detail*r+.035,amp=.22,f=9.0;for(int i=0;i<iterations;i++){radius+=detail*r*amp*cos(f*t);amp*=.43;f*=2.0;}d=min(d,length(vec2((rho-r)*.88,pos.z*.82))-radius);}d=min(min(d,length(pos-vec3(.94,0,0))-(.94*detail+.035)),length(pos)-.08);float foot=max(length(pos.xz+vec2(.12,0))-.36,abs(pos.y+.40)-.055);return max(min(d,foot),-pos.y-.455);}
  if(kind==21){float a=scAngle(pos.z,pos.x),rho=length(pos.xz),d=1e3;for(int j=0;j<2;j++){float t=a*.5+3.14159265359*float(j),r=.70+.23*cos(3.0*t),yy=.28*sin(3.0*t),rad=detail,amp=.029,f=12.0;for(int i=0;i<iterations;i++){rad+=amp*cos(f*t);amp*=.42;f*=2.0;}d=min(d,length(vec2(rho-r,pos.y-yy))-rad);}return max(d,-pos.y-.36);}
  return 1e3;
}
`;
export const sculptWGSL=`
const GOLD:f32=1.61803398875;const GI:f32=0.52573111212;const TAU:f32=6.28318530718;
fn scWrap(x:f32)->f32{return x-floor(x+.5);}
fn scAngle(y:f32,x:f32)->f32{if(x!=0.0||y!=0.0){return atan2(y,x);}return 0.0;}
fn goldenDirection(v:vec3f)->vec3f{
  let a=abs(v);let s=select(vec3f(-1.0),vec3f(1.0),v>=vec3f(0.0));
  let A=a.y+GOLD*a.z;let B=a.x+GOLD*a.y;let C=GOLD*a.x+a.z;
  if(A>=B&&A>=C){return vec3f(0,s.y*GI,s.z*GOLD*GI);}
  if(B>=C){return vec3f(s.x*GI,s.y*GOLD*GI,0);}
  return vec3f(s.x*GOLD*GI,0,s.z*GI);
}
fn sculpture(pos:vec3f)->f32{
  if(p.kind==15u){var v=pos;var s=1.0;var d=1e3;for(var i=0u;i<=p.iterations;i++){d=min(d,s*(length(v)-p.detail));v=(v-.60*goldenDirection(v))/.45;s*=.45;}return max(d,-pos.y-.92);}
  if(p.kind==16u){var v=pos;var s=1.0;var holes=1e3;for(var i=0u;i<p.iterations;i++){v-=.82*goldenDirection(v);holes=min(holes,s*(length(v)-p.detail));v/=.46;s*=.46;}return max(max(length(pos)-1.0,-holes),-pos.y-.86);}
  if(p.kind==17u){let r=.98*(.95-pos.y)/1.9;var d=max(max(abs(pos.x)-r,abs(pos.z)-r),abs(pos.y)-.95);var s=1.0;for(var i=0u;i<p.iterations;i++){let a=abs(pos*s/2.0-floor(pos*s/2.0+vec3f(.5)))*2.0;let m=max(min(a.x,a.y),min(max(a.x,a.y),a.z));d=max(d,(p.detail-m)/s);s*=3.0;}let foot=max(max(abs(pos.x),abs(pos.z))-.98,abs(pos.y+.91)-.04);return min(d,foot);}
  if(p.kind==18u){var f=0.0;var k=5.1;var a=1.0;for(var i=0u;i<p.iterations;i++){let v=cos(pos*k);f+=a*(v.x+v.y+v.z);a*=.30;k*=2.0;}let skin=(abs(f)-p.detail)/5.1;let sphere=length(pos)-.99;let foot=max(length(pos.xz)-.59,abs(pos.y+.78)-.075);return max(min(max(skin,sphere),foot),-pos.y-.855);}
  if(p.kind==19u){let a=scAngle(pos.z,pos.x);let rho=length(pos.xz);let r=.63+.055*cos(8.0*a)+.07*cos(3.2*pos.y);let wall=abs(rho-r)-p.detail;var holes=1e3;var s=1.0;for(var i=0u;i<p.iterations;i++){let u=abs(scWrap(a/TAU*8.0*s+f32(i%2u)*.5))*.48/s;let yy=scWrap((pos.y+.10)*s/.76)*.76/s;let v=abs(yy+.09/s);let arch=max(u-.154/s,v-(.24/s-u*.76));holes=min(holes,arch);s*=2.0;}holes=max(holes,(abs(scWrap(a/TAU*8.0))-.32)*.48);let band=min(abs(pos.y+.82)-.09,abs(pos.y-.82)-.09);return max(min(max(wall,-holes),max(abs(rho-r)-p.detail*1.35,band)),abs(pos.y)-.91);}
  if(p.kind==20u){let a0=scAngle(pos.y,pos.x)+TAU;let a=a0-TAU*floor(a0/TAU);let rho=length(pos.xy);var d=1e3;for(var j=0u;j<3u;j++){let t=a+TAU*f32(j);let r=.94*exp(-.205*t);var radius=p.detail*r+.035;var amp=.22;var f=9.0;for(var i=0u;i<p.iterations;i++){radius+=p.detail*r*amp*cos(f*t);amp*=.43;f*=2.0;}d=min(d,length(vec2f((rho-r)*.88,pos.z*.82))-radius);}d=min(min(d,length(pos-vec3f(.94,0,0))-(.94*p.detail+.035)),length(pos)-.08);let foot=max(length(pos.xz+vec2f(.12,0))-.36,abs(pos.y+.40)-.055);return max(min(d,foot),-pos.y-.455);}
  if(p.kind==21u){let a=scAngle(pos.z,pos.x);let rho=length(pos.xz);var d=1e3;for(var j=0u;j<2u;j++){let t=a*.5+3.14159265359*f32(j);let r=.70+.23*cos(3.0*t);let yy=.28*sin(3.0*t);var rad=p.detail;var amp=.029;var f=12.0;for(var i=0u;i<p.iterations;i++){rad+=amp*cos(f*t);amp*=.42;f*=2.0;}d=min(d,length(vec2f(rho-r,pos.y-yy))-rad);}return max(d,-pos.y-.36);}
  return 1e3;
}
`;
