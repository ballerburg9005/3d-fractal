// Original print-oriented finite solids. Recursive golden-ratio folds,
// fractal drilling, hierarchical periodic surfaces and logarithmic whorls.
const PHI=1.61803398875,INV=0.52573111212,TAU=2*Math.PI;
const wrap=x=>x-Math.floor(x+.5);
const sgn=x=>x>=0?1:-1;
function goldenDirection(x,y,z){
  const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
  const A=b+PHI*c,B=a+PHI*b,C=PHI*a+c;
  return A>=B&&A>=C?[0,sgn(y)*INV,sgn(z)*PHI*INV]:B>=C?[sgn(x)*INV,sgn(y)*PHI*INV,0]:[sgn(x)*PHI*INV,0,sgn(z)*INV];
}
export function sculpturalField(id,iterations,detail){
  if(id==='goldenbloom')return (px,py,pz)=>{
    let x=px,y=py,z=pz,s=1,d=1e3;
    for(let i=0;i<=iterations;i++){
      d=Math.min(d,s*(Math.hypot(x,y,z)-detail));
      const a=goldenDirection(x,y,z);x=(x-.60*a[0])/.45;y=(y-.60*a[1])/.45;z=(z-.60*a[2])/.45;s*=.45;
    }
    return Math.max(d,-py-.92);
  };
  if(id==='geode')return (px,py,pz)=>{
    let x=px,y=py,z=pz,s=1,holes=1e3;
    for(let i=0;i<iterations;i++){
      const a=goldenDirection(x,y,z);x-=.82*a[0];y-=.82*a[1];z-=.82*a[2];
      holes=Math.min(holes,s*(Math.hypot(x,y,z)-detail));x/=.46;y/=.46;z/=.46;s*=.46;
    }
    return Math.max(Math.hypot(px,py,pz)-1,-holes,-py-.86);
  };
  if(id==='mengerpyramid')return (x,y,z)=>{
    const r=.98*(.95-y)/1.9;
    let d=Math.max(Math.abs(x)-r,Math.abs(z)-r,Math.abs(y)-.95),s=1;
    for(let i=0;i<iterations;i++){
      const a=Math.abs(wrap(x*s/2))*2,b=Math.abs(wrap(y*s/2))*2,c=Math.abs(wrap(z*s/2))*2;
      const m=Math.max(Math.min(a,b),Math.min(Math.max(a,b),c));d=Math.max(d,(detail-m)/s);s*=3;
    }
    const foot=Math.max(Math.max(Math.abs(x),Math.abs(z))-.98,Math.abs(y+.91)-.04);
    return Math.min(d,foot);
  };
  if(id==='schwarzorb')return (x,y,z)=>{
    let f=0,k=5.1,a=1;
    for(let i=0;i<iterations;i++){f+=a*(Math.cos(x*k)+Math.cos(y*k)+Math.cos(z*k));a*=.30;k*=2;}
    const skin=(Math.abs(f)-detail)/5.1,sphere=Math.hypot(x,y,z)-.99;
    const foot=Math.max(Math.hypot(x,z)-.59,Math.abs(y+.78)-.075);
    return Math.max(Math.min(Math.max(skin,sphere),foot),-y-.855);
  };
  if(id==='gothic')return (x,y,z)=>{
    const a=Math.atan2(z,x),rho=Math.hypot(x,z),r=.63+.055*Math.cos(8*a)+.07*Math.cos(3.2*y),wall=Math.abs(rho-r)-detail;
    let holes=1e3,scale=1;
    // Alternating hierarchical pointed arches in concentric cylindrical bands.
    for(let i=0;i<iterations;i++){
      const u=Math.abs(wrap(a/TAU*8*scale+(i%2)*.5))*.48/scale;
      const yy=wrap((y+.10)*scale/.76)*.76/scale;
      const v=Math.abs(yy+.09/scale);
      const arch=Math.max(u-.154/scale,Math.abs(v)-(.24/scale-u*.76));
      holes=Math.min(holes,arch);scale*=2;
    }
    holes=Math.max(holes,(Math.abs(wrap(a/TAU*8))-.32)*.48);
    const band=Math.min(Math.abs(y+.82)-.09,Math.abs(y-.82)-.09);
    return Math.max(Math.min(Math.max(wall,-holes),Math.max(Math.abs(rho-r)-detail*1.35,band)),Math.abs(y)-.91);
  };
  if(id==='nautilus')return (x,y,z)=>{
    const a=(Math.atan2(y,x)+TAU)%TAU,rho=Math.hypot(x,y);let d=1e3;
    for(let j=0;j<3;j++){
      const t=a+TAU*j,r=.94*Math.exp(-.205*t);let radius=detail*r+.035,amp=.22,f=9;
      for(let i=0;i<iterations;i++){radius+=detail*r*amp*Math.cos(f*t);amp*=.43;f*=2;}
      d=Math.min(d,Math.hypot((rho-r)*.88,z*.82)-radius);
    }
    d=Math.min(d,Math.hypot(x-.94,y,z)-(.94*detail+.035),Math.hypot(x,y,z)-.08);
    const foot=Math.max(Math.hypot(x+.12,z)-.36,Math.abs(y+.40)-.055);
    return Math.max(Math.min(d,foot),-y-.455);
  };
  if(id==='fractal_knot')return (x,y,z)=>{
    const a=Math.atan2(z,x),rho=Math.hypot(x,z);let d=1e3;
    for(let j=0;j<2;j++){
      const t=a*.5+Math.PI*j,r=.70+.23*Math.cos(3*t),yy=.28*Math.sin(3*t);let rad=detail,amp=.029,f=12;
      for(let i=0;i<iterations;i++){rad+=amp*Math.cos(f*t);amp*=.42;f*=2;}
      d=Math.min(d,Math.hypot(rho-r,y-yy)-rad);
    }
    return Math.max(d,-y-.36);
  };
  return null;
}
