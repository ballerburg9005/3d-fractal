import {densityCellSize} from './resolution.js?v=10';
// Finite-scale surface density, not an exact pointwise Hausdorff dimension.
// Count mixed-sign fine cells in nested neighborhoods using a coarse
// 3D summed-volume table. D = log(C_large/C_small)/log(7/3).
export function makeAttributes(result,counts,n,o,orbit,progress=()=>{},gpuOrbits=null){
  const stride=n+1,nn=stride*stride,integral=new Float64Array(stride**3);
  for(let z=1;z<=n;z++)for(let y=1;y<=n;y++)for(let x=1;x<=n;x++){
    const i=x+y*stride+z*nn;
    integral[i]=counts[(x-1)+(y-1)*n+(z-1)*n*n]+integral[i-1]+integral[i-stride]+integral[i-nn]-integral[i-1-stride]-integral[i-1-nn]-integral[i-stride-nn]+integral[i-1-stride-nn];
  }
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function count(x,y,z,r){
    const a=clamp(x-r,0,n),b=clamp(y-r,0,n),c=clamp(z-r,0,n),d=clamp(x+r+1,0,n),e=clamp(y+r+1,0,n),f=clamp(z+r+1,0,n);
    const at=(x,y,z)=>integral[x+y*stride+z*nn];
    return at(d,e,f)-at(a,e,f)-at(d,b,f)-at(d,e,c)+at(a,b,f)+at(a,e,c)+at(d,b,c)-at(a,b,c);
  }
  const pos=result.positions,attrs=new Uint8Array(pos.length),h=result.step,densitySpacing=densityCellSize(o.resolution)*h;
  const local=new Float32Array(n**3);
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=Math.max(1,count(x,y,z,1)),b=Math.max(a,count(x,y,z,3));
    local[x+y*n+z*n*n]=clamp((Math.log(b/a)/Math.log(7/3)-1.5)/1.5,0,1);
  }
  function dimension(px,py,pz){
    const x=clamp((px+o.bounds)/densitySpacing-.5,0,n-1),y=clamp((py+o.bounds)/densitySpacing-.5,0,n-1),z=clamp((pz+o.bounds)/densitySpacing-.5,0,n-1);
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),u=x-i,v=y-j,w=z-k;
    let d=0;
    for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++){
      const idx=Math.min(n-1,i+a)+Math.min(n-1,j+b)*n+Math.min(n-1,k+c)*n*n;
      d+=local[idx]*(a?u:1-u)*(b?v:1-v)*(c?w:1-w);
    }
    return d;
  }
  // Each vertex gets the slope of occupied surface-cell counts across two
  // spatial scales; palette maps [1.5,3.0] to [0,1]. Orbit data is also
  // cached so changing color modes requires no re-tessellation.
  for(let i=0;i<pos.length;i+=3){
    const px=pos[i],py=pos[i+1],pz=pos[i+2];
    attrs[i]=Math.round(255*dimension(px,py,pz));
    if(gpuOrbits){attrs[i+1]=gpuOrbits[2*(i/3)];attrs[i+2]=gpuOrbits[2*(i/3)+1];}
    else if(orbit){const [escape,trap]=orbit(px,py,pz);attrs[i+1]=Math.round(escape*255);attrs[i+2]=Math.round(trap*255);}
    else {attrs[i+1]=attrs[i];attrs[i+2]=attrs[i];}
    if(i%196608===0)progress('Measuring surface & orbits',i/pos.length);
  }
  progress('Measuring surface & orbits',1);
  return attrs;
}
const PALETTES={
  aurora:[[.035,.06,.22],[.13,.22,.54],[.05,.69,.78],[.8,.9,.47],[1,.39,.12]],
  ember:[[.09,.025,.18],[.35,.04,.35],[.77,.14,.27],[.98,.57,.11],[1,.93,.66]],
  spectrum:[[.08,.14,.4],[.45,.08,.75],[.08,.72,.82],[.39,.85,.2],[1,.48,.06],[.95,.1,.23]],
  ice:[[.055,.12,.22],[.12,.35,.52],[.17,.68,.72],[.75,.94,.89],[1,1,.98]]
};
export function paletteColor(value,palette='aurora',out=new Float32Array(3)){
  const stops=PALETTES[palette]||PALETTES.aurora;
  const f=Math.max(0,Math.min(.999999,value))*(stops.length-1),i=Math.floor(f),t=f-i;
  for(let j=0;j<3;j++)out[j]=stops[i][j]+(stops[i+1][j]-stops[i][j])*t;
  return out;
}
export function colorize(result,mode,palette='aurora',points=false){
  if(mode==='solid'||!result.attributes)return null;
  const mapping=points?result.pointMap:null,attr=result.attributes,count=mapping?mapping.length:result.positions.length/3;
  const out=new Uint8Array(count*3),ch=mode==='dimension'?0:mode==='escape'?1:2, rgb=new Float32Array(3);
  for(let i=0;i<count;i++){
    const index=mapping?mapping[i]:i;let t=attr[index*3+ch]/255;
    if(mode==='escape')t=(t*3.5)%1;
    if(mode==='orbit')t=Math.pow(t,.75);
    paletteColor(t,palette,rgb);
    for(let j=0;j<3;j++)out[i*3+j]=Math.round(rgb[j]*255);
  }
  return out;
}
