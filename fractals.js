import {surfaceObjectField} from './surface-objects.js?v=10';
import {sculpturalField} from './sculptural-fields.js?v=10';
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
  { id:'sphereflake', name:'Sphereflake sculpture', label:'Recursive sphere clusters', bounds:1.24, iterations:3, power:0, detail:0.52, detailLabel:'Lobe radius', detailRange:[.47,.59,.01], maxDepth:5, resolution:128, refine:2, print:true, description:'Overlapping spherical lobes repeat at smaller scales, with a compact flat pedestal.', printHint:'Round ornamental form. Use supports underneath overhanging lobes.' },
  { id:'coral', name:'Fractal coral tree', label:'3D branching capsules', bounds:1.25, iterations:4, power:0, detail:0.145, detailLabel:'Branch thickness', detailRange:[.10,.23,.005], maxDepth:7, resolution:128, refine:2, print:true, description:'A recursive branching tree with alternating branch planes, rounded joints and a flat circular base.', printHint:'Keep branches thick enough at your final scale; supports may be needed under the outer tips.' },
  { id:'gyroid', name:'Fractal gyroid block', label:'Multiscale periodic labyrinth', bounds:1.15, iterations:3, power:0, detail:0.48, detailLabel:'Solid fraction', detailRange:[.12,.65,.01], maxDepth:5, resolution:128, refine:3, print:true, description:'A three-dimensional gyroid labyrinth modulated by increasingly fine octaves, on a solid flat base.', printHint:'A porous open structure. Choose higher solid fraction for sturdier connections and inspect the slicer preview.' },
  { id:'cage', name:'Recursive cube cage', label:'Nested rounded struts', bounds:1.18, iterations:2, power:0, detail:0.13, detailLabel:'Strut radius', detailRange:[.08,.2,.005], maxDepth:4, resolution:128, refine:2, print:true, description:'A hierarchy of corner cubes joined by overlapping rounded frame members.', printHint:'Flat-bottomed frame; lower depths and thicker struts work best for FDM. Horizontal spans may need supports.' },
  { id:'rosette', name:'Twisted fractal rosette', label:'Multiscale harmonic relief', bounds:1.24, iterations:3, power:0, detail:0.40, detailLabel:'Twist (turns)', detailRange:[-1,1,.025], maxDepth:7, resolution:128, refine:3, print:true, description:'A solid ornamental tower with increasingly fine, self-similar radial flutes winding around its height.', printHint:'One solid body with a wide flat foot; a good starting choice for FDM, including low-support prints.' },
  { id:'crystal', name:'Octahedral fractal crystal', label:'Six-copy octahedral IFS', bounds:1.20, iterations:3, power:0, detail:0.044, detailLabel:'Contact thickness', detailRange:[.018,.09,.002], maxDepth:5, resolution:128, refine:2, print:true, description:'Six recursively shrunken octahedra form an angular crystal cluster with deliberately thickened contacts.', printHint:'Faceted ornament. Increase contact thickness and use supports if printing the pointy overhangs.' },
  {id:'goldenbloom',name:'Icosahedral fractal bloom',label:'Golden-ratio recursive IFS',bounds:1.48,iterations:3,power:0,detail:.57,detailLabel:'Lobe radius',detailRange:[.52,.64,.005],maxDepth:5,refine:2,print:true,sculpture:true,description:'Twelve golden-ratio directions repeat into a densely faceted cluster of nested globes.',printHint:'A radial sculpture with a flattened bottom. Fine lobes may need supports.'},
  {id:'geode',name:'Recursive perforated geode',label:'Golden-ratio spherical drilling',bounds:1.13,iterations:3,power:0,detail:.36,detailLabel:'Hole radius',detailRange:[.25,.42,.005],maxDepth:5,refine:3,print:true,sculpture:true,description:'An intricate sphere opened by successively smaller icosahedral cavities.',printHint:'Larger hole radii thin the walls. Inspect openings and interior overhangs.'},
  {id:'mengerpyramid',name:'Menger temple pyramid',label:'Recursive square tunnels',bounds:1.16,iterations:3,power:0,detail:.30,detailLabel:'Tunnel width',detailRange:[.20,.36,.005],maxDepth:5,refine:2,print:true,sculpture:true,description:'A stepped pyramid intersected with recursively smaller cubic tunnels and a solid plinth.',printHint:'A broad flat base; the smallest tunnels may need to be enlarged for FDM.'},
  {id:'schwarzorb',name:'Fractal Schwarz labyrinth orb',label:'Multiscale minimal-surface sheet',bounds:1.14,iterations:3,power:0,detail:.63,detailLabel:'Wall thickness',detailRange:[.45,.95,.01],maxDepth:5,refine:3,print:true,sculpture:true,description:'Curving, interconnected periodic sheets fold through a spherical form at several scales.',printHint:'Increase wall thickness for sturdier webs. Internal supports may be difficult to remove.'},
  {id:'gothic',name:'Recursive Gothic lantern',label:'Hierarchical pointed arches',bounds:1.12,iterations:3,power:0,detail:.105,detailLabel:'Shell thickness',detailRange:[.07,.16,.005],maxDepth:5,refine:3,print:true,sculpture:true,description:'An eightfold fluted lantern punctured by tiers of shrinking pointed arches.',printHint:'Open through the center with solid end rings. Fine tracery may need a larger print.'},
  {id:'nautilus',name:'Logarithmic fractal nautilus',label:'Self-similar spiral whorls',bounds:1.32,iterations:4,power:0,detail:.22,detailLabel:'Whorl thickness',detailRange:[.15,.30,.005],maxDepth:7,refine:3,print:true,sculpture:true,description:'A logarithmic sculptural spiral wrapped in successively finer radial ribs.',printHint:'An upright shell sculpture; inspect the thin inner curl and supports.'},
  {id:'fractal_knot',name:'Fractal trefoil sculpture',label:'Multiscale ribbed torus knot',bounds:1.18,iterations:4,power:0,detail:.135,detailLabel:'Tube radius',detailRange:[.105,.19,.005],maxDepth:7,refine:3,print:true,sculpture:true,description:'Three interwoven loops with recursive harmonic ribs and a shallow flat cut at the base.',printHint:'A continuous knot. Supports may be required beneath the overhanging loops.'},
  {id:'barkstand',name:'Fractal tree-bark pedestal',label:'Root-flared cylindrical relief',bounds:1.08,iterations:3,power:0,detail:.105,detailLabel:'Bark relief',detailRange:[.04,.18,.005],maxDepth:7,refine:3,print:true,object:true,description:'A tall root-flared trunk with split bark ridges, a broad foot and a flat top platform.',printHint:'Decorative stand only; verify strength and stability at the intended size and load.'},
  {id:'branchstand',name:'Forked tree platform',label:'Recursive branching support sculpture',bounds:1.08,iterations:2,power:0,detail:.115,detailLabel:'Branch radius',detailRange:[.08,.17,.005],maxDepth:3,refine:3,print:true,object:true,description:'Three sweeping root-like branches split into finer limbs beneath a common flat platform.',printHint:'Decorative pedestal; supports may be required beneath the platform. Not load-rated.'},
  {id:'barkvase',name:'Fractal bark vessel',label:'Cylindrical bark relief',bounds:1.06,iterations:4,power:0,detail:.115,detailLabel:'Wall thickness',detailRange:[.075,.18,.005],maxDepth:7,refine:3,print:true,object:true,description:'An open vessel whose vertical split bark ridges reproduce at smaller scales over the outer wall.',printHint:'Closed bottom and open top; check wall thickness and sealing if used as a decorative container.'},
  {id:'kochvase',name:'Koch-fold spiral vase',label:'Fractal triangular cylinder relief',bounds:1.10,iterations:4,power:0,detail:.105,detailLabel:'Wall thickness',detailRange:[.075,.18,.005],maxDepth:7,refine:3,print:true,object:true,description:'Nested angular pleats twist around an open, flared vase, with a smooth inner cavity.',printHint:'Broad continuous walls. Fine pleats may need a larger print.'},
  {id:'fractal_bowl',name:'Fractal shell bowl',label:'Scalloped fractal radial relief',bounds:1.08,iterations:3,power:0,detail:.105,detailLabel:'Wall thickness',detailRange:[.075,.18,.005],maxDepth:7,refine:3,print:true,object:true,description:'A rising scalloped bowl with nested shell ridges, an undulating lip and a solid bottom.',printHint:'The wide flared sides may require support depending on material and scale.'},
  {id:'brainsphere',name:'Brain coral fractal sphere',label:'Seamless spherical multiscale labyrinth',bounds:1.12,iterations:3,power:0,detail:.18,detailLabel:'Relief depth',detailRange:[.065,.24,.005],maxDepth:7,refine:3,print:true,object:true,description:'A seamless maze of smaller and smaller coral-like ridges constrained to a sphere.',printHint:'Solid sphere with a shallow flat cut; inspect overhangs near the lower hemisphere.'},
  {id:'dragonegg',name:'Recursive dragon egg',label:'Spherical scale relief',bounds:1.10,iterations:4,power:0,detail:.19,detailLabel:'Scale relief',detailRange:[.08,.28,.005],maxDepth:7,refine:3,print:true,object:true,description:'A tapered egg embossed with staggered, successively smaller overlapping scales.',printHint:'A solid egg with a flat cut; the smaller scales may soften on FDM.'},
  {id:'torusweave',name:'Fractal woven toroid',label:'Doubly periodic recursive braid',bounds:1.13,iterations:3,power:0,detail:.13,detailLabel:'Relief depth',detailRange:[.055,.19,.005],maxDepth:7,refine:3,print:true,object:true,description:'Two crossing families of recursively finer braid ridges wrap all the way around a torus.',printHint:'Solid ring with a flat cut; check lower surface supports.'},
  {id:'toruslace',name:'Sierpiński lace torus',label:'Toroidal recursive carpet perforations',bounds:1.09,iterations:2,power:0,detail:.22,detailLabel:'Aperture width',detailRange:[.15,.29,.005],maxDepth:4,refine:3,print:true,object:true,description:'A hollow toroidal shell pierced by a doubly periodic hierarchy of square apertures.',printHint:'Open lattice; increase scale or reduce depth for stronger ligaments and easier supports.'},
  {id:'hilbertcoaster',name:'Hilbert labyrinth coaster',label:'True recursive space-filling relief',bounds:1.04,iterations:3,power:0,detail:.22,detailLabel:'Ridge width',detailRange:[.15,.33,.005],maxDepth:5,refine:2,print:true,object:true,description:'A genuine Hilbert curve raised above a flat square plate, with a continuous relief path.',printHint:'Flat base, no hanging features. At higher orders use a larger plate or wider ridges.'},
  { id:'sphere', name:'Sphere (reference)', label:'Analytic test surface', bounds:1.25, iterations:1, power:0, detail:0, description:'A non-fractal reference for checking surface extraction and normals.' },
];
// Shader numeric IDs are stable, independent of the menu ordering.
export const fieldKinds=['bulb','julia','box','ship','quaternion','menger','tetra','cross','sphere','sphereflake','coral','gyroid','cage','rosette','crystal','goldenbloom','geode','mengerpyramid','schwarzorb','gothic','nautilus','fractal_knot','barkstand','branchstand','barkvase','kochvase','fractal_bowl','brainsphere','dragonegg','torusweave','toruslace','hilbertcoaster'];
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
  const object=surfaceObjectField(id,iterations,detail);if(object)return object;
  const sculpture=sculpturalField(id,iterations,detail);if(sculpture)return sculpture;
  // Print-oriented fields are finite, closed solids, with thickness controls.
  // Folding only into a canonical child avoids evaluating exponentially many
  // copies. Reflections are symmetric at the fold planes.
  if(id==='sphereflake')return (px,py,pz)=>{
    let x=px,y=py,z=pz,s=1,d=1e3;
    for(let i=0;i<=iterations;i++){
      d=Math.min(d,s*(Math.hypot(x,y,z)-detail));
      const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
      if(a>=b&&a>=c)x-=Math.sign(x)*.59;
      else if(b>=c)y-=Math.sign(y)*.59;
      else z-=Math.sign(z)*.59;
      x/=.43;y/=.43;z/=.43;s*=.43;
    }
    const base=Math.max(Math.hypot(px,pz)-.33,Math.abs(py+.875)-.065);
    return Math.max(Math.min(d,base),-py-.94);
  };
  if(id==='coral')return (px,py,pz)=>{
    let x=px,y=py+.86,z=pz,s=1,d=1e3;
    for(let i=0;i<=iterations;i++){
      const q=y-Math.max(0,Math.min(.6,y));
      d=Math.min(d,s*(Math.hypot(x,q,z)-detail));
      // Alternate the branch plane at every level. The two child limbs
      // are mirror images around x=0 in each branch's local frame.
      x=Math.abs(x);y-=.55;
      const u=.8191520443*x-.5735764364*y,v=.5735764364*x+.8191520443*y;
      x=z/.65;y=v/.65;z=-u/.65;s*=.65;
    }
    const base=Math.max(Math.hypot(px,pz)-.32,Math.abs(py+.91)-.075);
    return Math.max(Math.min(d,base),-py-.985);
  };
  if(id==='gyroid')return (x,y,z)=>{
    let g=0,k=5.6,amp=1;
    for(let i=0;i<iterations;i++){
      const a=x*k,b=y*k,c=z*k;
      g+=amp*(Math.sin(a)*Math.cos(b)+Math.sin(b)*Math.cos(c)+Math.sin(c)*Math.cos(a));
      k*=2;amp*=.32;
    }
    const box=boxDistance(x,y,z,.9);
    const base=Math.max(Math.max(Math.abs(x),Math.abs(z))-.9,Math.abs(y+.835)-.065);
    return Math.min(Math.max(box,(g-detail)/5.6),base);
  };
  if(id==='cage')return (px,py,pz)=>{
    let x=px,y=py,z=pz,s=1,d=1e3;
    for(let i=0;i<=iterations;i++){
      const a=Math.abs(x)-.8,b=Math.abs(y)-.8,c=Math.abs(z)-.8;
      const m=Math.min(Math.hypot(Math.max(a,0),b,c),Math.hypot(a,Math.max(b,0),c),Math.hypot(a,b,Math.max(c,0)));
      d=Math.min(d,s*(m-detail));
      x=2*(Math.abs(x)-.4);y=2*(Math.abs(y)-.4);z=2*(Math.abs(z)-.4);s*=.5;
    }
    return Math.max(d,-py-(.8+.55*detail));
  };
  if(id==='rosette')return (x,y,z)=>{
    const a=Math.atan2(z,x)+detail*Math.PI*(y+.9)/.9;
    let r=.64+.12*Math.cos(Math.PI*y/.9),amp=.15,f=6;
    for(let i=0;i<iterations;i++){
      r+=amp*Math.cos(f*a);amp*=.42;f*=2;
    }
    return Math.max(Math.hypot(x,z)-r,Math.abs(y)-.9);
  };
  if(id==='crystal')return (px,py,pz)=>{
    let x=px,y=py,z=pz,s=1;
    for(let i=0;i<iterations;i++){
      const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
      if(a>=b&&a>=c)x=2*x-(x>=0?1:-1),y*=2,z*=2;
      else if(b>=c)y=2*y-(y>=0?1:-1),x*=2,z*=2;
      else z=2*z-(z>=0?1:-1),x*=2,y*=2;
      s*=2;
    }
    return Math.max((Math.abs(x)+Math.abs(y)+Math.abs(z)-1)/(Math.sqrt(3)*s)-detail,-py-.94);
  };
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
  return {id:p.id,iterations:p.iterations,power:p.power,detail:p.detail,bounds:p.bounds,resolution:p.resolution??(p.escape?128:96),refine:p.refine??(p.escape?5:0),iso:p.escape?.35:0,polish:p.polish??(p.escape?1:0),fieldMode:'distance',adaptive:p.escape,backend:'auto'};
}
