// Scalar fields: negative = solid, positive = empty. All coordinates are Y-up.
export const presets = [
  { id:'bulb', name:'Mandelbulb', label:'Spherical power map', bounds:1.35, iterations:12, power:8, detail:0, escape:true, powerLabel:'Power', description:'The classic three-dimensional spherical power fractal.' },
  { id:'julia', name:'Bulb Julia', label:'Spherical Julia set', bounds:1.75, iterations:14, power:5, detail:0.32, escape:true, powerLabel:'Power', detailLabel:'Julia constant', description:'A fixed-constant spherical power set with branching lobes.' },
  { id:'box', name:'Mandelbox', label:'Box / sphere folds', bounds:3.1, iterations:12, power:-1.65, detail:2.6, escape:true, powerLabel:'Scale', detailLabel:'Clip half-size', description:'A folded-space Mandelbox, clipped to a finite cube for export.' },
  { id:'ship', name:'Burning Bulb', label:'Absolute-coordinate power', bounds:1.75, iterations:12, power:4, detail:0, escape:true, powerLabel:'Power', description:'A 3D Burning Ship-inspired absolute-coordinate spherical map.' },
  { id:'quaternion', name:'Quaternion Julia', label:'4D cross-section', bounds:1.7, iterations:16, power:0, detail:0, escape:true, detailLabel:'4D slice', description:'A three-dimensional slice through a four-dimensional quaternion Julia set.' },
  { id:'menger', name:'Menger sponge', label:'Recursive cubic subtraction', bounds:1.18, iterations:3, power:0, detail:0, description:'A finite-depth sponge of recursively carved square tunnels.' },
  { id:'tetra', name:'Sierpiński tetrahedron', label:'Tetrahedral IFS', bounds:1.22, iterations:4, power:0, detail:0.018, detailLabel:'Thickness', description:'A union of recursively shrunken tetrahedra with adjustable contact thickness.' },
  { id:'cross', name:'Vicsek cross', label:'Recursive cross IFS', bounds:1.18, iterations:3, power:0, detail:0.008, detailLabel:'Thickness', description:'A seven-copy axis-aligned three-dimensional Vicsek cross.' },
  { id:'sphere', name:'Sphere (reference)', label:'Analytic test surface', bounds:1.25, iterations:1, power:0, detail:0, description:'A non-fractal reference for checking surface extraction and normals.' },
];
export const getPreset = id => presets.find(p => p.id === id) || presets[0];
const boxDistance = (x,y,z,r) => {
  const a=Math.abs(x)-r,b=Math.abs(y)-r,c=Math.abs(z)-r;
  return Math.hypot(Math.max(a,0),Math.max(b,0),Math.max(c,0))+Math.min(Math.max(a,b,c),0);
};
const wrap = x => x - Math.floor(x+0.5);
const escapeValue = (r,bail) => Math.log(Math.max(r,1e-12)/bail);

export function makeField(options) {
  const p=getPreset(options.id);
  const {id}=p;
  const iterations=options.iterations ?? p.iterations, power=options.power ?? p.power, detail=options.detail ?? p.detail;
  if(id==='sphere') return (x,y,z)=>Math.hypot(x,y,z)-1;
  if(id==='bulb'||id==='julia'||id==='ship') {
    const julia=id==='julia', ship=id==='ship', n=Math.max(2,power), bail=4;
    return (px,py,pz)=>{
      let x=julia?px:0,y=julia?py:0,z=julia?pz:0;
      const cx=julia?detail:px, cy=julia?0.34:py, cz=julia?-0.22:pz;
      let r=0;
      for(let i=0;i<=iterations;i++){
        if(ship){x=Math.abs(x);y=Math.abs(y);z=Math.abs(z);}
        r=Math.sqrt(x*x+y*y+z*z);
        if(r>bail || i===iterations) return escapeValue(r,bail);
        if(r<1e-14){x=cx;y=cy;z=cz;continue;}
        const theta=Math.acos(Math.max(-1,Math.min(1,y/r)))*n;
        const phi=Math.atan2(z,x)*n, rn=Math.pow(r,n), s=Math.sin(theta)*rn;
        x=s*Math.cos(phi)+cx;y=rn*Math.cos(theta)+cy;z=s*Math.sin(phi)+cz;
      }
      return -1;
    };
  }
  if(id==='quaternion'){
    return (x,y,z)=>{
      let w=detail,r=0;
      for(let i=0;i<=iterations;i++){
        const rr=x*x+y*y+z*z, ww=w*w;
        r=Math.sqrt(rr+ww);
        if(r>4||i===iterations)return escapeValue(r,4);
        const f=2*w;
        x=f*x+0.55;y=f*y+0.16;z=f*z-0.12;w=ww-rr-0.42;
      }
      return -1;
    };
  }
  if(id==='box'){
    const scale=power, clip=Math.max(0.4,detail);
    const fold=x=>2*Math.max(-1,Math.min(1,x))-x;
    return (px,py,pz)=>{
      const cut=boxDistance(px,py,pz,clip);
      if(cut>0.2)return cut;
      let x=0,y=0,z=0,r=0;
      for(let i=0;i<=iterations;i++){
        r=Math.sqrt(x*x+y*y+z*z);
        if(r>12||i===iterations) return Math.max(cut,escapeValue(r,12));
        x=fold(x);y=fold(y);z=fold(z);
        const rr=x*x+y*y+z*z, s=scale*(rr<0.25?4:rr<1?1/rr:1);
        x=x*s+px;y=y*s+py;z=z*s+pz;
      }
      return cut;
    };
  }
  if(id==='menger'){
    return (x,y,z)=>{
      let d=boxDistance(x,y,z,1), scale=1;
      if(d>0)return d;
      for(let i=0;i<iterations;i++){
        const a=Math.abs(wrap(x*scale/2))*2, b=Math.abs(wrap(y*scale/2))*2, c=Math.abs(wrap(z*scale/2))*2;
        // Remove the middle transverse cross (at least two middle coordinates).
        const middle=Math.max(Math.min(a,b),Math.min(Math.max(a,b),c));
        d=Math.max(d,(1/3-middle)/scale);
        scale*=3;
      }
      return d;
    };
  }
  if(id==='tetra'){
    const corners=[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]];
    return (x,y,z)=>{
      let s=1;
      for(let i=0;i<iterations;i++){
        let best=-Infinity, v=corners[0];
        for(const c of corners){const a=x*c[0]+y*c[1]+z*c[2];if(a>best){best=a;v=c;}}
        x=2*x-v[0];y=2*y-v[1];z=2*z-v[2];s*=2;
      }
      return Math.max(-1-x-y-z,-1+x+y-z,-1+x-y+z,-1-x+y+z)/(Math.sqrt(3)*s)-detail;
    };
  }
  if(id==='cross'){
    return (x,y,z)=>{
      let s=1;
      for(let i=0;i<iterations;i++){
        const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
        let vx=0,vy=0,vz=0;
        if(Math.max(a,b,c)>1/3){
          if(a>=b&&a>=c)vx=Math.sign(x)*2/3;
          else if(b>=c)vy=Math.sign(y)*2/3;
          else vz=Math.sign(z)*2/3;
        }
        x=(x-vx)*3;y=(y-vy)*3;z=(z-vz)*3;s*=3;
      }
      return boxDistance(x,y,z,1)/s-detail;
    };
  }
  throw new Error('Unknown fractal');
}

export function defaultOptions(id='bulb'){
  const p=getPreset(id);
  return {id:p.id,iterations:p.iterations,power:p.power,detail:p.detail,bounds:p.bounds,resolution:p.escape?128:96,refine:p.escape?5:0,iso:p.escape?.35:0,polish:p.escape?1:0,fieldMode:'distance',adaptive:p.escape,backend:'auto'};
}
