// Exact intersection of the rotated 4D hypercube [-1,1]^4 and W=offset.
// No sampling lattice, ray marching, voxelization or precomputed frames.
export const vertices=Array.from({length:16},(_,k)=>Array.from({length:4},(_,axis)=>(k&(1<<axis))?1:-1));
export const edges=[];
for(let k=0;k<16;k++)for(let i=0;i<4;i++)if(!(k&(1<<i)))edges.push([k,k|(1<<i),i]);
const eps=1e-9;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>Math.hypot(...a);
const norm=a=>{const l=length(a)||1;return a.map(x=>x/l);};
const facets=Array.from({length:8},(_,i)=>{
  const axis=i>>1,side=i&1,sign=side?1:-1;
  return {axis,sign,edges:edges.map(([a,b],j)=>(((a>>axis)&1)===side&&((b>>axis)&1)===side)?j:-1).filter(j=>j>=0)};
});
// Rotations in the three independent XW, YW, ZW planes, optionally XY.
// The same orthogonal matrix is used to transform vertices and facet normals.
export function rotation4(angles){
  const m=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
  const planes=[[0,3],[1,3],[2,3],[0,1]];
  for(let i=0;i<planes.length;i++){
    const [a,b]=planes[i],c=Math.cos(angles[i]||0),s=Math.sin(angles[i]||0);
    for(let j=0;j<4;j++){const x=m[a][j],y=m[b][j];m[a][j]=c*x-s*y;m[b][j]=s*x+c*y;}
  }
  return m;
}
export function transform4(m,p){
  return m.map(row=>row[0]*p[0]+row[1]*p[1]+row[2]*p[2]+row[3]*p[3]);
}
export function rotateTesseract(angles){
  const matrix=rotation4(angles),points=vertices.map(p=>transform4(matrix,p));
  let span=0;for(const p of points)span=Math.max(span,Math.abs(p[3]));
  return {matrix,points,span};
}
export function sliceTesseract(rotated,w){
  const {matrix,points,span}=rotated;
  const section={points:[],faces:[],edges:[],volume:0,w,span};
  if(Math.abs(w)>span+eps)return section;
  const hits=edges.map(()=>[]);
  // Deduplicate intersections including exact plane/vertex or plane/edge
  // coincidences, which otherwise produce zero-length lines or duplicate faces.
  function add(p){
    for(let i=0;i<section.points.length;i++){const q=section.points[i];if(Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])+Math.abs(p[2]-q[2])<eps*8)return i;}
    section.points.push(p.slice(0,3));return section.points.length-1;
  }
  for(let i=0;i<edges.length;i++){
    const [ia,ib]=edges[i],a=points[ia],b=points[ib],da=a[3]-w,db=b[3]-w;
    if(Math.abs(da)<=eps)hits[i].push(add(a));
    if(Math.abs(db)<=eps)hits[i].push(add(b));
    if((da<-eps&&db>eps)||(da>eps&&db<-eps)){
      const t=da/(da-db);
      hits[i].push(add([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]));
    }
  }
  const faceKeys=new Set,edgeKeys=new Set;
  for(let id=0;id<facets.length;id++){
    const f=facets[id],ids=[...new Set(f.edges.flatMap(i=>hits[i]))];
    if(ids.length<3)continue;
    // The original cube cell's supporting 4D hyperplane has outward normal
    // +/- R e_axis. Restrict it to the W=slice plane to get the 3D normal.
    const raw=[matrix[0][f.axis]*f.sign,matrix[1][f.axis]*f.sign,matrix[2][f.axis]*f.sign];
    if(length(raw)<eps)continue; // parallel boundary facet, not a 2D polygon
    const n=norm(raw),center=[0,0,0];
    for(const i of ids)for(let j=0;j<3;j++)center[j]+=section.points[i][j]/ids.length;
    const u=norm(sub(section.points[ids[0]],center)),v=cross(n,u);
    if(length(u)<eps)continue;
    ids.sort((a,b)=>{const p=sub(section.points[a],center),q=sub(section.points[b],center);return Math.atan2(dot(p,v),dot(p,u))-Math.atan2(dot(q,v),dot(q,u));});
    let area=0;for(let j=1;j+1<ids.length;j++)area+=dot(cross(sub(section.points[ids[j]],section.points[ids[0]]),sub(section.points[ids[j+1]],section.points[ids[0]])),n)*.5;
    if(area<eps)continue;
    const key=[...ids].sort((a,b)=>a-b).join(',');
    if(faceKeys.has(key))continue;faceKeys.add(key);
    section.faces.push({indices:ids,normal:n,facet:id});
    for(let j=0;j<ids.length;j++){const a=ids[j],b=ids[(j+1)%ids.length],key=Math.min(a,b)+':'+Math.max(a,b);if(!edgeKeys.has(key)){edgeKeys.add(key);section.edges.push([a,b]);}}
    for(let j=1;j+1<ids.length;j++)section.volume+=dot(section.points[ids[0]],cross(section.points[ids[j]],section.points[ids[j+1]]))/6;
  }
  section.volume=Math.max(0,Math.abs(section.volume));
  return section;
}
