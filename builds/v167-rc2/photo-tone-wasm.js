// Optional preview backend. The separate export worker keeps the compatibility backend.
import {setPhotoToneKernel,setPhotoPerspectiveKernel,setPhotoEffectTileKernel} from './photo-pixels.js';
const fields=['brightness','contrast','saturation','warmth','tint','highlights','shadows','fade','grayscale'];
export async function enableRustPhotoTone(root=document.documentElement){
 const report=(v)=>{root.dataset.photoTone=v};
 try{
  const response=await fetch(new URL('./photo-tone.wasm',import.meta.url),{signal:AbortSignal.timeout(2500)});
  if(!response.ok)throw Error('Rust photo module unavailable');
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  const {photo_tone_abi,tone_buffer,tone_apply,warp_buffer,warp_strip,memory}=instance.exports;
  if(photo_tone_abi?.()!==2||[tone_buffer,tone_apply,warp_buffer,warp_strip].some(fn=>typeof fn!=='function')||!(memory instanceof WebAssembly.Memory))throw Error('Rust photo ABI mismatch');
  let count=0,warpCount=0,toneFailed=false,warpFailed=false;
  setPhotoToneKernel((data,edit)=>{
   if(toneFailed)return false;
   try{
    const len=data.length,ptr=tone_buffer(len);
    if(!ptr)return false;
    new Uint8Array(memory.buffer,ptr,len).set(data);
    if(tone_apply(len,...fields.map(key=>edit[key]??0))!==1)return false;
    data.set(new Uint8Array(memory.buffer,ptr,len));
    root.dataset.photoToneJobs=String(++count);
    return true;
   }catch{toneFailed=true;report('canvas');return false}
  });
  setPhotoPerspectiveKernel((src,w,h,matrix,strip,write)=>{
   if(warpFailed||w>1600||h>1600)return false;
   try{
    const ptr=warp_buffer(w,h),rows=strip.length/(w*4);
    if(!ptr)return false;
    new Uint8Array(memory.buffer,ptr,src.length).set(src);
    for(let y=0;y<h;y+=rows){
     const count=warp_strip(w,h,y,...matrix);
     if(count!==Math.min(rows,h-y))throw Error('Rust perspective strip failed');
     strip.set(new Uint8Array(memory.buffer,ptr+src.length,count*w*4));
     write(y,count);
    }
    root.dataset.photoPerspectiveJobs=String(++warpCount);
    return true;
   }catch{warpFailed=true;root.dataset.photoPerspectiveBackend='canvas';return false}
  });
  const {effect_tiles_abi,effect_tiles_buffer,effect_tiles_apply}=instance.exports;
  root.dataset.photoEffectTilesBackend='canvas';
  if(effect_tiles_abi?.()===1&&typeof effect_tiles_buffer==='function'&&typeof effect_tiles_apply==='function'){
   let jobs=0,failed=false;
   root.dataset.photoEffectTilesBackend='rust-wasm';
   setPhotoEffectTileKernel((points,radius,w,h)=>{
    if(failed||!points.length||points.length>8192||w>8192||h>8192)return null;
    try{
     const n=points.length,ptr=effect_tiles_buffer(n);
     if(!ptr)return null;
     const data=new Float64Array(memory.buffer,ptr,n*2+1024);
     for(let i=0;i<n;i++){data[2*i]=points[i][0];data[2*i+1]=points[i][1]}
     const count=effect_tiles_apply(n,radius,w,h),cols=Math.ceil(w/256),rows=Math.ceil(h/256);
     if(count===-1)return null;
     if(count!==-2&&(!Number.isInteger(count)||count<0||count>cols*rows))throw Error('invalid effect tile count');
     const tiles=count===-2?[[0,0,w,h]]:Array.from({length:count},(_,i)=>{
      const index=data[n*2+i];
      if(!Number.isInteger(index)||index<0||index>=cols*rows)throw Error('invalid effect tile index');
      const x=index%cols*256,y=Math.floor(index/cols)*256;
      return [x,y,Math.min(256,w-x),Math.min(256,h-y)];
     });
     root.dataset.photoEffectTilesJobs=String(++jobs);
     return tiles;
    }catch{failed=true;root.dataset.photoEffectTilesBackend='canvas';return null}
   });
  }
  root.dataset.photoPerspectiveBackend='rust-wasm';
  report('rust-wasm');
  return true;
 }catch{root.dataset.photoEffectTilesBackend='canvas';root.dataset.photoPerspectiveBackend='canvas';report('canvas');return false}
}