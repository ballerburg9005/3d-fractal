// Marching tetrahedra on a regular point lattice. A conforming 6-tet split
// makes every neighboring cube agree on the shared face diagonal. Edge IDs
// are canonical across cubes, so the resulting triangles share their vertices.
const TETS=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
const finiteValue = v => Number.isFinite(v)?Math.max(-1e6,Math.min(1e6,v)):1e6;

export function sampleField(field, options, onProgress=()=>{}){
  const n=Math.trunc(options.resolution)+1, size=options.bounds, step=2*size/(n-1), iso=options.iso??0;
  if(!Number.isFinite(size)||size<=0||n<3||n>201)throw new Error('Invalid grid bounds or resolution (2–200 cells)');
  const values=new Float32Array(n*n*n);
  // A tiny sign bias prevents vertices exactly at 0 from creating degenerate
  // tetrahedra on analytic surfaces aligned with the lattice.
  const signed=(x,y,z)=>finiteValue(field(x,y,z)-iso)+step*1e-5;
  let interior=0,boundaryInside=0,k=0;
  for(let z=0;z<n;z++){
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const v=signed(x*step-size,y*step-size,z*step-size);
      values[k++]=v;
      if(v<0){interior++;if(!x||!y||!z||x===n-1||y===n-1||z===n-1)boundaryInside++;}
    }
    if(z%4===0||z===n-1)onProgress((z+1)/n);
  }
  return {n,size,step,values,interior,boundaryInside,signed};
}

export function extractSurface(grid, {mesh=true,refine=0}={}, onProgress=()=>{}){
  const {n,size,step,values}=grid, n2=n*n, total=values.length;
  const offsets=[0,1,n,n+1,n2,n2+1,n2+n,n2+n+1];
  const pos=[],faces=[],edgeMap=new Map(), ids=new Array(8);
  let active=0;
  // Convert a global point index to its exact lattice coordinate.
  const coords=i=>[(i%n)*step-size,(Math.floor(i/n)%n)*step-size,Math.floor(i/n2)*step-size];
  function crossing(a,b){
    if(a>b)[a,b]=[b,a];
    const key=a*total+b;
    const old=edgeMap.get(key);if(old!==undefined)return old;
    const A=coords(a),B=coords(b), va=values[a], vb=values[b];
    let t=va/(va-vb);
    if(refine>0 && grid.signed){
      let lo=0,hi=1;
      for(let i=0;i<refine;i++){
        const mid=(lo+hi)*0.5;
        const v=grid.signed(A[0]+(B[0]-A[0])*mid,A[1]+(B[1]-A[1])*mid,A[2]+(B[2]-A[2])*mid);
        if((v<0)===(va<0))lo=mid;else hi=mid;
      }
      t=(lo+hi)*0.5;
    }
    // Keep Float32 coordinates distinct even on exact grid-aligned boundaries.
    t=Math.max(0.00001,Math.min(0.99999,t));
    const index=pos.length/3;
    pos.push(A[0]+t*(B[0]-A[0]),A[1]+t*(B[1]-A[1]),A[2]+t*(B[2]-A[2]));
    edgeMap.set(key,index);
    return index;
  }
  function tri(a,b,c,dx,dy,dz){
    if(!mesh)return;
    const i=a*3,j=b*3,k=c*3;
    const ux=pos[j]-pos[i],uy=pos[j+1]-pos[i+1],uz=pos[j+2]-pos[i+2];
    const vx=pos[k]-pos[i],vy=pos[k+1]-pos[i+1],vz=pos[k+2]-pos[i+2];
    const dot=(uy*vz-uz*vy)*dx+(uz*vx-ux*vz)*dy+(ux*vy-uy*vx)*dz;
    if(dot<0)faces.push(a,c,b);else faces.push(a,b,c);
  }
  const cx=i=>i&1,cy=i=>(i>>1)&1,cz=i=>i>>2;
  const ins=[],outs=[];
  for(let z=0;z<n-1;z++){
    for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){
      const base=z*n2+y*n+x;
      let count=0;
      for(let v=0;v<8;v++){const id=ids[v]=base+offsets[v];if(values[id]<0)count++;}
      if(count===0||count===8)continue;
      active++;
      for(const tet of TETS){
        ins.length=0;outs.length=0;
        for(const v of tet)(values[ids[v]]<0?ins:outs).push(v);
        if(!ins.length||!outs.length)continue;
        let dx=0,dy=0,dz=0;
        for(const v of ins){dx-=cx(v)/ins.length;dy-=cy(v)/ins.length;dz-=cz(v)/ins.length;}
        for(const v of outs){dx+=cx(v)/outs.length;dy+=cy(v)/outs.length;dz+=cz(v)/outs.length;}
        if(ins.length===1 || outs.length===1){
          const one=ins.length===1?ins[0]:outs[0],other=ins.length===1?outs:ins;
          const a=crossing(ids[one],ids[other[0]]),b=crossing(ids[one],ids[other[1]]),c=crossing(ids[one],ids[other[2]]);
          tri(a,b,c,dx,dy,dz);
        }else{
          const a=crossing(ids[ins[0]],ids[outs[0]]),b=crossing(ids[ins[0]],ids[outs[1]]);
          const c=crossing(ids[ins[1]],ids[outs[1]]),d=crossing(ids[ins[1]],ids[outs[0]]);
          tri(a,b,c,dx,dy,dz);tri(a,c,d,dx,dy,dz);
        }
      }
    }
    if(z%4===0||z===n-2)onProgress((z+1)/(n-1));
  }
  const positions=new Float32Array(pos), indices=new Uint32Array(faces);
  const normals=mesh?calculateNormals(positions,indices):new Float32Array(0);
  return {positions,normals,indices,active,gridPoints:total,interior:grid.interior,boundaryInside:grid.boundaryInside};
}

export function calculateNormals(positions, indices){
  const normals=new Float32Array(positions.length);
  for(let t=0;t<indices.length;t+=3){
    const a=indices[t]*3,b=indices[t+1]*3,c=indices[t+2]*3;
    const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2];
    const vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    for(const i of [a,b,c]){normals[i]+=x;normals[i+1]+=y;normals[i+2]+=z;}
  }
  for(let i=0;i<normals.length;i+=3){
    const len=Math.hypot(normals[i],normals[i+1],normals[i+2]);
    if(len>0){normals[i]/=len;normals[i+1]/=len;normals[i+2]/=len;}
  }
  return normals;
}
export function meshEdges(indices){
  // Duplicate edges are harmless for wireframe and avoid an expensive second map.
  const out=new Uint32Array(indices.length*2);
  for(let i=0,j=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    out[j++]=a;out[j++]=b;out[j++]=b;out[j++]=c;out[j++]=c;out[j++]=a;
  }
  return out;
}
