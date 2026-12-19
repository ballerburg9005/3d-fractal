// Escape-time distance estimators and orbit measures. The distance is an
// approximation, particularly for the non-conformal spherical power map.
// Returned negative values classify bounded orbits; only exterior values
// approximate distance. This is not an exact signed distance function.
import {getPreset,makeField} from './fractals.js?v=10';
export function makeDistanceField(o){
  const p=getPreset(o.id), id=p.id, n=Math.max(2,o.power), I=o.iterations, d=o.detail;
  const step=2*o.bounds/o.resolution, inside=-step*.5, isJulia=id==='julia', ship=id==='ship';
  const legacy=makeField(o), fold=v=>2*Math.max(-1,Math.min(1,v))-v;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  if(!p.escape)return {field:legacy,orbit:null};
  const clip=(x,y,z)=>Math.max(Math.abs(x),Math.abs(y),Math.abs(z))-d;
  function evaluate(px,py,pz,measure=false){
    let x=px,y=py,z=pz,w=d,dr=1,r=0,i=0,trap=Infinity,cut=-Infinity;
    const bailout=id==='box'?12:4;
    if(id==='box'){x=0;y=0;z=0;dr=0;cut=clip(px,py,pz);}
    if(id==='bulb'||ship){x=px;y=py;z=pz;}
    const cx=isJulia?d:px,cy=isJulia?.34:py,cz=isJulia?-.22:pz;
    for(i=0;i<=I;i++){
      if(ship){x=Math.abs(x);y=Math.abs(y);z=Math.abs(z);}
      r=Math.sqrt(x*x+y*y+z*z+(id==='quaternion'?w*w:0));
      if(measure)trap=Math.min(trap,Math.abs(x),Math.abs(y),Math.abs(z),r*.5);
      if(r>bailout||i===I)break;
      if(id==='quaternion'){
        const rr=x*x+y*y+z*z, ww=w*w;
        dr=Math.max(1e-12,2*r*dr);
        const f=2*w;x=f*x+.55;y=f*y+.16;z=f*z-.12;w=ww-rr-.42;
      }else if(id==='box'){
        x=fold(x);y=fold(y);z=fold(z);
        const rr=x*x+y*y+z*z,s=o.power*(rr<.25?4:rr<1?1/rr:1);
        x=x*s+px;y=y*s+py;z=z*s+pz;dr=Math.abs(s)*dr+1;
      }else{
        if(r<1e-15){x=cx;y=cy;z=cz;dr=isJulia?1e-12:1;continue;}
        const rp=Math.pow(r,n-1);
        dr=n*rp*dr+(isJulia?0:1);
        const theta=Math.acos(clamp(y/r,-1,1))*n,phi=Math.atan2(z,x)*n, rn=rp*r,s=Math.sin(theta)*rn;
        x=s*Math.cos(phi)+cx;y=rn*Math.cos(theta)+cy;z=s*Math.sin(phi)+cz;
      }
    }
    if(measure){
      // Continuous escape bands, and proximity to coordinate-plane orbit traps.
      const smooth=r>bailout&&Number.isFinite(r)?i+1-Math.log(Math.max(1e-9,Math.log(r)))/Math.log(id==='box'?2:id==='quaternion'?2:n):I;
      return [clamp(smooth/Math.max(1,I),0,1),clamp(-Math.log10(Math.max(trap,1e-6))/4,0,1)];
    }
    let value=inside;
    if(r>bailout){
      value=id==='box'?r/Math.max(1,dr):.5*Math.log(r)*r/Math.max(dr,1e-12);
      if(!Number.isFinite(value))value=1e3;
      value=Math.max(1e-12,value);
    }
    return Math.max(value,cut);
  }
  return {field:o.fieldMode==='escape'?legacy:(x,y,z)=>evaluate(x,y,z),orbit:(x,y,z)=>evaluate(x,y,z,true)};
}
