// Symmetric marching-cube face contours. Only the 12 *axis-aligned* cube
// edges are sampled; no preferred body/face diagonal. Ambiguous faces use
// the same bilinear asymptotic decider on both adjacent cells. Face contour
// loops are triangulated with a local centroid fan, avoiding a directional
// diagonal and keeping shared boundary edges consistent. This is a
// face-consistent polygonizer, not the full MC33 interior ambiguity solver.
import {geometryLimit,surfaceIso} from './print-tools.js?v=10';
import {MAX_MESH_GRID,densityCellSize} from './resolution.js?v=10';
import {calculateNormals} from './mesher.js?v=10';
const EDGES=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
// CCW from outside; each pair is [corners, edge numbers].
const FACES=[
 [[0,4,6,2],[8,6,10,4]], [[1,3,7,5],[5,11,7,9]],
 [[0,1,5,4],[0,9,2,8]], [[2,6,7,3],[10,3,11,1]],
 [[0,2,3,1],[4,1,5,0]], [[4,5,7,6],[2,7,3,6]]
];
class Buffer {
  constructor(type,capacity=65536,limit=50_000_000){this.type=type;this.limit=limit;this.data=new type(Math.min(capacity,limit));this.length=0;}
  push(...v){if(this.length+v.length>this.limit)throw Error("Geometry exceeds the browser safety budget. Reduce grid resolution or fractal depth.");if(this.length+v.length>this.data.length){const a=new this.type(Math.min(this.limit,Math.max(Math.ceil(this.data.length*1.5),this.length+v.length)));a.set(this.data);this.data=a;}this.data.set(v,this.length);this.length+=v.length;}
  // avoid retaining exponential capacity on long precomputed sequences
  done(){return this.data.slice(0,this.length);}
}

// Three planes of scalar samples are enough for arbitrary grid size. No
// gigantic N^3 allocation. Sparse exterior skips are optional, and only
// used when an estimated distance well beyond a block's enclosing radius.
function* contour(field,o,{mesh=true,orbit=null,external=false,startZ=0,endZ=o.resolution,partial=false}={},progress=()=>{}){
  const N=Math.round(o.resolution),n=N+1,extent=o.bounds,h=2*extent/N,nn=n*n;
  if(N<8||N>MAX_MESH_GRID||!Number.isFinite(h)||h<=0)throw Error('Grid resolution must be 8–5120, with positive bounds.');
  if(!Number.isInteger(startZ)||!Number.isInteger(endZ)||startZ<0||startZ>=endZ||endZ>N)throw Error('Invalid contour slab range');
  const iso=surfaceIso(o),limit=geometryLimit(o),floor=o.printFloor??-1e6;
  const signed=(x,y,z)=>{const v=field(x,y,z)-iso;return Math.max(Number.isFinite(v)?v:1e3,floor-y)+h*1e-7;};
  const position=new Buffer(Float32Array,65536,limit),raw=new Buffer(Float32Array,65536,limit),indices=new Buffer(Uint32Array,65536,limit);
  // Surface crossings and centers have separate point-cloud indexing.
  const rawMap=new Buffer(Uint32Array,65536,limit),densitySize=densityCellSize(N),countsN=Math.ceil(N/densitySize)+1,countZ0=partial?Math.floor(startZ/densitySize):0,countZCount=partial?Math.floor((endZ-1)/densitySize)-countZ0+1:countsN,counts=new Uint32Array(countsN*countsN*countZCount);
  const startSeam=partial&&startZ>0?new Buffer(Uint32Array,4096):null,endSeam=partial&&endZ<N?new Buffer(Uint32Array,4096):null;
  let actualSamples=0,boundaryInside=0,interior=0,active=0;
  const block=2*densitySize,blocks=Math.ceil(n/block),blockZ0=Math.floor(startZ/block),blockZ1=Math.floor(endZ/block);
  let skips=null;
  if(!external&&o.adaptive&&o.fieldMode!=='escape'){
    skips=new Uint8Array(blocks*blocks*(blockZ1-blockZ0+1));
    // A skipped block needs a wide safety margin. The DE is heuristic, so
    // users can turn this optimization off for exhaustive sampling.
    for(let bz=blockZ0;bz<=blockZ1;bz++)for(let by=0;by<blocks;by++)for(let bx=0;bx<blocks;bx++){
      const x0=bx*block,x1=Math.min(N,x0+block-1),y0=by*block,y1=Math.min(N,y0+block-1),z0=bz*block,z1=Math.min(N,z0+block-1);
      const cx=(x0+x1)*.5*h-extent,cy=(y0+y1)*.5*h-extent,cz=(z0+z1)*.5*h-extent;
      const radius=Math.hypot(x1-x0,y1-y0,z1-z0)*h*.5;
      const v=signed(cx,cy,cz);actualSamples++;
      if(v>3*radius+2*h)skips[bx+blocks*(by+blocks*(bz-blockZ0))]=1;
    }
  }
  function plane(z,a,provided){
    if(provided){
      if(provided.packed){for(let i=0;i<nn;i++)a[i]=provided.packed[4*i];}
      else a.set(provided.values);actualSamples+=nn;
      if(startZ===0||z!==startZ)for(let i=0;i<nn;i++)if(a[i]<0){interior++;const x=i%n,y=Math.floor(i/n);if(!x||!y||!z||x===N||y===N||z===N)boundaryInside++;}
      return;
    }
    const pz=z*h-extent,bz=Math.floor(z/block);
    for(let y=0;y<n;y++){
      const py=y*h-extent,by=Math.floor(y/block);
      for(let x=0;x<n;x++){
        const index=x+y*n;
        if(skips?.[Math.floor(x/block)+blocks*(by+blocks*(bz-blockZ0))]){a[index]=h*block;continue;}
        const v=signed(x*h-extent,py,pz);a[index]=v;actualSamples++;
        if(v<0&&(startZ===0||z!==startZ)){interior++;if(!x||!y||!z||x===N||y===N||z===N)boundaryInside++;}
      }
    }
  }
  let a=new Float32Array(nn),b=new Float32Array(nn);
  let planeA=external?yield startZ:null,planeB=null;
  plane(startZ,a,planeA);
  // Each slab needs just horizontal edge IDs on its lower/upper planes and
  // vertical edges connecting them. A plane's upper cache becomes the next
  // slab's lower cache.
  let low=new Int32Array(2*nn),high=new Int32Array(2*nn),vertical=new Int32Array(nn);low.fill(-1);
  const v=new Float64Array(8),crossings=new Int32Array(12),next=new Int8Array(12),loop=new Int32Array(12);
  let x=0,y=0,z=0;
  const polygon=new Int8Array(12),tx=new Float64Array(12),ty=new Float64Array(12),tri=new Uint32Array(30);
  function compactLoop(len){
    const p=position.data;let nx=0,ny=0,nz=0;
    for(let i=0;i<len;i++){const a=loop[i]*3,b=loop[(i+1)%len]*3;nx+=(p[a+1]-p[b+1])*(p[a+2]+p[b+2]);ny+=(p[a+2]-p[b+2])*(p[a]+p[b]);nz+=(p[a]-p[b])*(p[a+1]+p[b+1]);}
    const axis=Math.abs(nx)>=Math.abs(ny)&&Math.abs(nx)>=Math.abs(nz)?0:Math.abs(ny)>=Math.abs(nz)?1:2;
    const u=(axis+1)%3,w=(axis+2)%3,sign=Math.sign(axis===0?nx:axis===1?ny:nz);if(!sign)return false;
    const eps=h*h*1e-12;
    for(let i=0;i<len;i++){polygon[i]=i;tx[i]=p[loop[i]*3+u];ty[i]=p[loop[i]*3+w];}
    const area=(a,b,c)=>sign*((tx[b]-tx[a])*(ty[c]-ty[a])-(ty[b]-ty[a])*(tx[c]-tx[a]));
    // A diagonal between vertices on the same cube face could coincide with
    // another cell's diagonal. Preserve only the original boundary edges.
    function validDiagonal(a,c){const ia=3*loop[a],ic=3*loop[c];for(let k=0;k<3;k++){
      const low=(k===0?x:k===1?y:z)*h-extent,high=low+h,tol=h*2e-5+1e-7;
      if(Math.abs(p[ia+k]-low)<tol&&Math.abs(p[ic+k]-low)<tol||Math.abs(p[ia+k]-high)<tol&&Math.abs(p[ic+k]-high)<tol)return false;
    }return true;}
    if(len===4){
      const a=validDiagonal(0,2)&&area(0,1,2)>eps&&area(0,2,3)>eps;
      const b=validDiagonal(1,3)&&area(0,1,3)>eps&&area(1,2,3)>eps;
      if(!a&&!b)return false;
      const d02=(tx[0]-tx[2])**2+(ty[0]-ty[2])**2,d13=(tx[1]-tx[3])**2+(ty[1]-ty[3])**2;
      if(a&&(!b||d02<=d13))indices.push(loop[0],loop[1],loop[2],loop[0],loop[2],loop[3]);
      else indices.push(loop[0],loop[1],loop[3],loop[1],loop[2],loop[3]);
      return true;
    }
    let count=len,used=0;
    while(count>3){let best=-1,score=Infinity;
      for(let j=0;j<count;j++){
        const a=polygon[(j+count-1)%count],b=polygon[j],c=polygon[(j+1)%count];if(area(a,b,c)<=eps||!validDiagonal(a,c))continue;
        let inside=false;for(let k=0;k<count;k++){const q=polygon[k];if(q===a||q===b||q===c)continue;if(area(a,b,q)>=-eps&&area(b,c,q)>=-eps&&area(c,a,q)>=-eps){inside=true;break;}}
        const d=(tx[a]-tx[c])**2+(ty[a]-ty[c])**2;if(!inside&&d<score){best=j;score=d;}
      }
      if(best<0)return false;
      tri[used++]=loop[polygon[(best+count-1)%count]];tri[used++]=loop[polygon[best]];tri[used++]=loop[polygon[(best+1)%count]];
      for(let i=best;i<count-1;i++)polygon[i]=polygon[i+1];count--;
    }
    if(area(polygon[0],polygon[1],polygon[2])<=eps)return false;
    tri[used++]=loop[polygon[0]];tri[used++]=loop[polygon[1]];tri[used++]=loop[polygon[2]];
    for(let i=0;i<used;i+=3)indices.push(tri[i],tri[i+1],tri[i+2]);return true;
  }
  const coord=(corner,axis)=>((axis===0?x:axis===1?y:z)+((corner>>axis)&1))*h-extent;
  function crossing(e){
    const [i,j]=EDGES[e],axis=e<4?0:e<8?1:2;
    const gx=x+(i&1),gy=y+((i>>1)&1),gz=z+(i>>2);
    const key=gx+gy*n, cache=axis===2?vertical:gz===z?low:high,ci=axis===2?key:2*key+axis;
    let idx=cache[ci];if(idx!==-1)return idx;
    let t=v[i]/(v[i]-v[j]),lo=0,hi=1,bestT=t,bestError=Infinity;
    const px=coord(i,0),py=coord(i,1),pz=coord(i,2),dx=axis===0?h:0,dy=axis===1?h:0,dz=axis===2?h:0;
    // Safeguarded interpolation, with true field re-evaluation. Unlike the
    // old method, none of these evaluations are on diagonal voxel edges.
    const source=gz===z?planeA:planeB;
    const pre=source?.refined?source.packed[4*key+1+axis]:source?.edges?.[3*key+axis];
    if(Number.isFinite(pre)&&pre>=0){t=pre;actualSamples+=o.refine??0;}
    else {
    for(let k=0;k<(o.refine??0);k++){
      t=Math.max(lo+.1*(hi-lo),Math.min(hi-.1*(hi-lo),t));
      const val=signed(px+t*dx,py+t*dy,pz+t*dz);actualSamples++;
      if(Math.abs(val)<bestError){bestError=Math.abs(val);bestT=t;}
      if((val<0)===(v[i]<0))lo=t;else hi=t;
      t=(lo+hi)*.5;
    }
    if(o.refine>0&&o.fieldMode!=='escape')t=bestT;
    }
    t=Math.max(.00001,Math.min(.99999,t));
    idx=position.length/3;position.push(px+t*dx,py+t*dy,pz+t*dz);
    if(axis<2){
      if(gz===startZ&&startSeam)startSeam.push(ci,idx,rawMap.length);
      if(gz===endZ&&endSeam)endSeam.push(ci,idx,rawMap.length);
    }
    raw.push(px+t*dx,py+t*dy,pz+t*dz);rawMap.push(idx);cache[ci]=idx;
    return idx;
  }
  function connect(c,e,i,j){
    // Orient patch boundary: outward->inside face edge to inside->outward.
    if(v[c[i]]>=0)next[e[i]]=e[j];else next[e[j]]=e[i];
  }
  for(z=startZ;z<endZ;z++){
    planeB=external?yield z+1:null;plane(z+1,b,planeB);high.fill(-1);vertical.fill(-1);
    for(y=0;y<N;y++)for(x=0;x<N;x++){
      const k=x+y*n;
      const v0=a[k],v1=a[k+1],v2=a[k+n],v3=a[k+n+1],v4=b[k],v5=b[k+1],v6=b[k+n],v7=b[k+n+1];
      if((v0<0)===(v1<0)&&(v0<0)===(v2<0)&&(v0<0)===(v3<0)&&(v0<0)===(v4<0)&&(v0<0)===(v5<0)&&(v0<0)===(v6<0)&&(v0<0)===(v7<0))continue;
      v[0]=v0;v[1]=v1;v[2]=v2;v[3]=v3;v[4]=v4;v[5]=v5;v[6]=v6;v[7]=v7;
      active++;
      counts[Math.floor(x/densitySize)+countsN*(Math.floor(y/densitySize)+countsN*(Math.floor(z/densitySize)-countZ0))]++;
      crossings.fill(-1);next.fill(-1);
      for(let e=0;e<12;e++){const [i,j]=EDGES[e];if((v[i]<0)!==(v[j]<0))crossings[e]=crossing(e);}
      if(!mesh)continue;
      for(const [c,e] of FACES){
        let q0=-1,q1=-1,count=0;
        for(let i=0;i<4;i++)if(crossings[e[i]]>=0){if(count===0)q0=i;else if(count===1)q1=i;count++;}
        if(count===2)connect(c,e,q0,q1);
        else if(count===4){
          const q=v[c[0]]*v[c[2]]-v[c[1]]*v[c[3]];
          // The zero determinant fallback selects outside as connected, and
          // is invariant to rotating/reversing the face corner order.
          const connected0=q>0||(q===0&&v[c[0]]>=0);
          if(connected0){connect(c,e,0,1);connect(c,e,2,3);}
          else{connect(c,e,3,0);connect(c,e,1,2);}
        }
      }
      for(let start=0;start<12;start++){
        if(next[start]<0)continue;
        let e=start,len=0;
        while(e>=0&&next[e]>=0&&len<12){
          loop[len++]=crossings[e];const k=next[e];next[e]=-1;e=k;
          if(e===start)break;
        }
        if(e!==start||len<3)throw Error('Invalid cube contour loop');
        if(len===3){indices.push(loop[0],loop[1],loop[2]);continue;}
        if(o.compact&&compactLoop(len))continue;
        let px=0,py=0,pz=0;
        for(let i=0;i<len;i++){const q=3*loop[i];px+=position.data[q];py+=position.data[q+1];pz+=position.data[q+2];}
        const center=position.length/3;position.push(px/len,py/len,pz/len);
        for(let i=0;i<len;i++)indices.push(center,loop[i],loop[(i+1)%len]);
      }
    }
    [a,b]=[b,a];[low,high]=[high,low];planeA=planeB;
    if(z%2===0||z===endZ-1)progress(external?'GPU sampling · CPU contouring':'CPU sampling & contouring',(z+1-startZ)/(endZ-startZ));
  }
  const positions=position.done(),indicesArray=indices.done(),pointPositions=raw.done();
  const result={positions,normals:mesh&&!partial?calculateNormals(positions,indicesArray):new Float32Array(0),indices:indicesArray,pointPositions,pointMap:rawMap.done(),
    active,gridPoints:n**3,actualSamples,interior,boundaryInside,step:h};
  return {result,counts,countsN,orbit,...(partial?{startZ,endZ,countZ0,startSeam:startSeam?.done()??new Uint32Array(0),endSeam:endSeam?.done()??new Uint32Array(0)}:{})};
}

// The same exact contour loop is used for both backends. Only the field
// values and edge-refinement positions differ (WebGPU uses f32).
export function contourCubes(field,o,settings={},progress=()=>{}){
  return contour(field,o,settings,progress).next().value;
}
export async function contourGpu(field,o,settings,sampler,progress=()=>{}){
  const job=contour(field,o,{...settings,external:true},progress);
  let state=job.next();
  while(!state.done)state=job.next(await sampler.plane(state.value));
  return state.value;
}

// Run a bounded chunk from already sampled GPU planes in a CPU worker.
export function contourPlanes(field,o,settings,planes,progress=()=>{}){
  const job=contour(field,o,{...settings,external:true},progress);let state=job.next();
  while(!state.done)state=job.next(planes[state.value-settings.startZ]);
  return state.value;
}
