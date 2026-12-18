import {makeDistanceField} from './distance.js?v=3';
import {contourCubes} from './cubes.js?v=3';
import {polishSurface,calculateNormals} from './mesher.js?v=3';
import {makeAttributes} from './colors.js?v=3';
export function generate(o,mesh,progress=()=>{}){
  const {field,orbit}=makeDistanceField(o);
  const {result,counts,countsN}=contourCubes(field,o,{mesh,orbit},progress);
  if(mesh&&o.polish>0&&result.indices.length){
    result.positions=polishSurface(result.positions,result.indices,o.polish,result.step,o.bounds,v=>progress('Polishing mesh',v));
    result.normals=calculateNormals(result.positions,result.indices);
  }
  result.attributes=makeAttributes(result,counts,countsN,o,orbit,progress);
  return result;
}
function arrays(r){return [...new Set(Object.values(r).filter(ArrayBuffer.isView).map(a=>a.buffer))];}
let last=0;
self.onmessage=({data})=>{
  const {options,mesh,request,sequence}=data, start=performance.now();
  const report=(stage,value)=>{
    const now=performance.now();
    if(now-last>80||value===1){self.postMessage({request,type:'progress',stage,value});last=now;}
  };
  try{
    if(sequence){
      let bytes=0;
      const {min,max,frames,resolution}=sequence;
      if(options.id!=='quaternion'||frames<2||frames>65||min>=max||resolution<16||resolution>160)throw Error('Invalid 4D slice settings');
      for(let i=0;i<frames;i++){
        const w=min+(max-min)*i/(frames-1),o={...options,detail:w,resolution};
        const result=generate(o,true,(stage,v)=>report('4D slice '+(i+1)+'/'+frames+' · '+stage,(i+v)/frames));
        const transfer=arrays(result),frameBytes=transfer.reduce((s,b)=>s+b.byteLength,0);
        bytes+=frameBytes;
        if(bytes>320*1024*1024)throw Error('4D cache reached its 320 MiB budget. Reduce slice resolution or number of frames.');
        self.postMessage({request,type:'frame',index:i,options:o,result,bytes},transfer);
      }
      self.postMessage({request,type:'sequenceDone',elapsed:(performance.now()-start)/1000,bytes});
    }else{
      const result=generate(options,mesh,report);
      self.postMessage({request,type:'result',result,elapsed:(performance.now()-start)/1000,mesh},arrays(result));
    }
  }catch(e){self.postMessage({request,type:'error',message:e.message});}
};
