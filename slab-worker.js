import {makeDistanceField} from './distance.js?v=10';
import {contourCubes,contourPlanes} from './cubes.js?v=10';
let savedKey='',field;
self.onmessage=({data})=>{
  const {options,settings,planes,id}=data;let last=0;
  try{
    const key=JSON.stringify(options);if(key!==savedKey){field=makeDistanceField(options).field;savedKey=key;}
    const progress=(stage,v)=>{const now=performance.now();if(now-last>100||v===1){last=now;self.postMessage({id,progress:v});}};
    const part=planes?contourPlanes(field,options,settings,planes,progress):contourCubes(field,options,settings,progress);
    const transfer=[...new Set([...Object.values(part),...Object.values(part.result)].filter(ArrayBuffer.isView).map(a=>a.buffer))];
    self.postMessage({id,part},transfer);
  }catch(e){self.postMessage({id,error:e.message||String(e)});}
};
