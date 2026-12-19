// Finite print solids with fractal relief constrained to regular surfaces.
// Angles are periodic, so the cylindrical and toroidal patterns join at
// their seams. All dimensions are in the generator's Y-up model units.
const TAU=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fract=x=>x-Math.floor(x),wrap=x=>x-Math.floor(x+.5),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
// Hierarchical split bark ridges: frequencies double, while the amplitudes
// and waviness shrink. The low octave bends the phase of the finer grooves.
function bark(a,y,depth){
  let b=0,w=1,f=7,warp=.10*Math.sin(3*a+2.8*y)+.055*Math.sin(5*a-4*y+.6*Math.sin(3*y));
  // integer azimuthal periods keep the seam continuous
  for(let j=0;j<depth;j++){
    const p=f*(a+warp)+2.2*y+1.15*Math.sin((j+2)*y+2*a),v=.5+.5*Math.cos(p);
    b+=w*v*v;w*=.31;f*=2;warp*=.65;
  }
  return b*.60;
}
function koch(a,y,depth){let d=0,w=1,f=6;for(let i=0;i<depth;i++){d+=w*(1-2*Math.abs(wrap(f*(a/TAU+.17*y)+.12*Math.sin(3*y))));w*=.39;f*=2;}return d*.61;}
function disk(rho,y,r,center,h){return Math.max(rho-r,Math.abs(y-center)-h);}
export function hilbertIndex(x,y,n){let d=0;for(let s=n>>1;s>0;s>>=1){let rx=(x&s)?1:0,ry=(y&s)?1:0;d+=s*s*((3*rx)^ry);if(!ry){if(rx){x=s-1-x;y=s-1-y;}[x,y]=[y,x];}}return d;}
function hilbertDistance(px,pz,n){
  const h=1.54/(n-1),x=(px+.77)/h,z=(pz+.77)/h;
  const i=clamp(Math.floor(x),0,n-2),j=clamp(Math.floor(z),0,n-2),u=x-i,v=z-j;
  const a=hilbertIndex(i,j,n),b=hilbertIndex(i+1,j,n),c=hilbertIndex(i,j+1,n),d=hilbertIndex(i+1,j+1,n);
  const U=clamp(u,0,1),V=clamp(v,0,1);
  let D=Math.min(Math.hypot(u,v),Math.hypot(u-1,v),Math.hypot(u,v-1),Math.hypot(u-1,v-1));
  if(Math.abs(a-b)===1)D=Math.min(D,Math.hypot(u-U,v));
  if(Math.abs(c-d)===1)D=Math.min(D,Math.hypot(u-U,v-1));
  if(Math.abs(a-c)===1)D=Math.min(D,Math.hypot(u,v-V));
  if(Math.abs(b-d)===1)D=Math.min(D,Math.hypot(u-1,v-V));
  return D*h;
}
export function surfaceObjectField(id,depth,detail){
  if(id==='barkstand')return (x,y,z)=>{
    const rho=Math.hypot(x,z),a=Math.atan2(z,x),t=clamp((y+.94)/1.88,0,1);
    const r=.185+.33*Math.exp(-8*t)+.16*Math.exp(-10*(1-t))+(detail*bark(a,y,depth))+.095*Math.exp(-11*t)*(.5+.5*Math.cos(5*a));
    const trunk=Math.max(rho-r,Math.abs(y)-.94);
    return Math.min(trunk,disk(rho,y,.63,-.90,.04),disk(rho,y,.43,.88,.06));
  };
  if(id==='branchstand')return (x,y,z)=>{
    const rho=Math.hypot(x,z),a=Math.atan2(z,x),t=clamp((y+.9)/1.8,0,1);
    const rootRadius=.17+.32*Math.exp(-12*t)+detail*.22*bark(a,y,depth);
    let d=Math.max(rho-rootRadius,Math.abs(y+.39)-.51);
    const q=clamp((y+.43)/1.32,0,1),r=.09+.30*smooth(q),phase=a+.38*q,ang=wrap(phase/TAU*3)*TAU/3;
    // A trunk splits into three main limbs. At successively higher levels,
    // paired branches diverge from the parent limbs, leaving open windows.
    d=Math.min(d,Math.max(Math.hypot(rho*Math.cos(ang)-r,rho*Math.sin(ang))-(detail*(1-.25*q)+.045*(1-q)),Math.max(-.43-y,y-.91)));
    for(let level=1;level<Math.min(depth,3);level++){
      const start=.04+.23*(level-1),p=clamp((y-start)/(.91-start),0,1),offset=(.44+.29*(level-1))*smooth(p),rr=r+.018*Math.sin(Math.PI*p),thick=detail*(.66-.14*(level-1));
      for(const side of [-1,1]){const angle=wrap((phase+side*offset)/TAU*3)*TAU/3;d=Math.min(d,Math.max(Math.hypot(rho*Math.cos(angle)-rr,rho*Math.sin(angle))-thick,Math.max(start-y,y-.91)));}
    }
    return Math.min(d,disk(rho,y,.58,-.90,.045),disk(rho,y,.49,.875,.075));
  };
  if(id==='barkvase'||id==='kochvase')return (x,y,z)=>{
    const rho=Math.hypot(x,z),a=Math.atan2(z,x),t=clamp((y+.92)/1.84,0,1);
    const isBark=id==='barkvase',base=isBark?.54+.075*Math.sin(Math.PI*t)+.055*t:.43+.19*Math.sin(Math.PI*t)+.13*t;
    const r=base+(isBark?.105*bark(a,y,depth):.18*koch(a,y,depth));
    const outer=Math.max(rho-r,Math.abs(y)-.92);
    // The smooth, slightly tapered inner cavity opens above the lip. No
    // perforations or disconnected decorative leaves in the vessel wall.
    const cavity=Math.max(rho-(base-detail),-.92+detail-y);
    return Math.max(outer,-cavity);
  };
  if(id==='fractal_bowl')return (x,y,z)=>{
    const rho=Math.hypot(x,z),a=Math.atan2(z,x),t=clamp((y+.51)/1.02,0,1),base=.26+.58*Math.pow(t,.68);
    const pattern=.085*koch(a+.28*y,y,depth),rim=.51+.035*Math.cos(8*a);
    const outer=Math.max(rho-base-pattern,Math.max(-.51-y,y-rim));
    const cavity=Math.max(rho-(base-detail),-.51+detail-y);
    return Math.max(outer,-cavity);
  };
  if(id==='brainsphere')return (x,y,z)=>{
    const rho=Math.hypot(x,y,z),l=Math.max(rho,1e-8),X=x/l,Y=y/l,Z=z/l;let d=0,w=1,k=6;
    for(let i=0;i<depth;i++){
      const a=k*X,b=k*Y,c=k*Z,g=Math.sin(a)*Math.cos(b)+Math.sin(b)*Math.cos(c)+Math.sin(c)*Math.cos(a);
      d+=w/(1+g*g);w*=.34;k*=2;
    }
    return Math.max(rho-(.85+detail*.61*d),-y-.82);
  };
  if(id==='dragonegg')return (x,y,z)=>{
    const a=Math.atan2(z,x),rho=Math.hypot(x,z),t=clamp(y/.98,-1,1),base=.66*Math.sqrt(Math.max(0,1-t*t))*(1-.19*t);let d=0,w=1,f=6;
    for(let i=0;i<depth;i++){
      const v=(y+.98)*f/1.96,row=Math.floor(v),q=fract(v)-.5,u=wrap(a/TAU*2*f+.5*(row%2)+.10*Math.sin(TAU*q));
      const scale=Math.max(0,1-2*Math.abs(q))*Math.max(0,1-2*Math.abs(u));
      d+=w*scale;w*=.43;f*=2;
    }
    const r=base*(1+detail*d);
    return Math.max(rho-r,Math.max(y-.98,-y-.79));
  };
  if(id==='torusweave')return (x,y,z)=>{
    const rho=Math.hypot(x,z),u=Math.atan2(z,x),v=Math.atan2(y,rho-.67),r=Math.hypot(rho-.67,y);let d=0,w=1,f=1;
    for(let i=0;i<depth;i++){
      const a=.5+.5*Math.cos(f*(7*u+3*v)),b=.5+.5*Math.cos(f*(7*u-3*v));
      d+=w*Math.max(a,b);w*=.34;f*=2;
    }
    return Math.max(r-(.23+detail*.61*d),-y-.22);
  };
  if(id==='toruslace')return (x,y,z)=>{
    const rho=Math.hypot(x,z),u=Math.atan2(z,x)/TAU*10,v=Math.atan2(y,rho-.65)/TAU*4,r=Math.hypot(rho-.65,y);let scale=.39,holes=1e3,U=u,V=v;
    for(let i=0;i<depth;i++){
      // Hierarchical carpet holes in the doubly periodic toroidal coordinates.
      holes=Math.min(holes,scale*(Math.max(Math.abs(wrap(U)),Math.abs(wrap(V)))-detail));U*=3;V*=3;scale/=3;
    }
    const wall=Math.abs(r-.255)-.085;
    return Math.max(Math.max(wall,-holes),-y-.27);
  };
  if(id==='hilbertcoaster'){
    const n=1<<depth,h=1.54/(n-1),radius=detail*h;
    return (x,y,z)=>{
      const base=Math.max(Math.max(Math.abs(x),Math.abs(z))-.92,Math.abs(y+.06)-.06);
      // Rounded relief connected to a flat plate. Early out above/below the
      // shallow relief avoids Hilbert steps throughout the bounding volume.
      if(Math.abs(x)>1||Math.abs(z)>1||y<-.14||y>.10)return Math.max(Math.max(Math.abs(x),Math.abs(z))-.92,Math.max(-.12-y,y-.075));
      const raised=Math.max(hilbertDistance(x,z,n)-radius,Math.abs(y-.015)-.052);
      return Math.min(base,raised);
    };
  }
  return null;
}
