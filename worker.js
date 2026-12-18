import {makeField} from './fractals.js';
import {sampleField,extractSurface} from './mesher.js';
let cachedGrid=null, cachedKey='';
self.onmessage=({data})=>{
  const {options,mesh,request}=data, start=performance.now();
  const key=JSON.stringify(options);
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
    self.postMessage({request,type:'result',result,elapsed:(performance.now()-start)/1000,mesh},[result.positions.buffer,result.normals.buffer,result.indices.buffer]);
  }catch(e){self.postMessage({request,type:'error',message:e.message});}
};
