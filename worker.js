import {makeField} from './fractals.js?v=2';
import {sampleField,extractSurface,polishSurface,calculateNormals} from './mesher.js?v=2';
let cachedGrid=null, cachedKey='';
self.onmessage=({data})=>{
  const {options,mesh,request}=data, start=performance.now();
  const {polish,refine,...fieldOptions}=options;
  const key=JSON.stringify(fieldOptions);
  let last=0;
  const progress=(stage,value)=>{
    const now=performance.now();
    if(now-last>70||value===1){self.postMessage({request,type:'progress',stage,value});last=now;}
  };
  try{
    if(key!==cachedKey||!cachedGrid){
      cachedGrid=null;cachedGrid=sampleField(makeField(options),options,v=>progress('Sampling lattice',v));cachedKey=key;
    }else progress('Reusing sampled lattice',1);
    const result=extractSurface(cachedGrid,{mesh,refine:options.refine},v=>progress(mesh?'Tessellating surface':'Extracting surface points',v));
    const transfers=[result.positions.buffer,result.indices.buffer];
    if(mesh&&polish>0&&result.indices.length){
      result.pointPositions=result.positions;
      result.positions=polishSurface(result.pointPositions,result.indices,polish,cachedGrid.step,cachedGrid.size,v=>progress('Polishing mesh',v));
      result.normals=calculateNormals(result.positions,result.indices);
      transfers.push(result.positions.buffer);
    }
    transfers.push(result.normals.buffer);
    self.postMessage({request,type:'result',result,elapsed:(performance.now()-start)/1000,mesh},transfers);
  }catch(e){self.postMessage({request,type:'error',message:e.message});}
};
