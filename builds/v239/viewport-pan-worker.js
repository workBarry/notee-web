import {paint} from './canvas-renderer.js';
import {alignedPanRaster,panRasterLevel} from './viewport-plan.js';

export function paintPanRaster(canvas,board,images,raster){
 const {width,height,density,originX,originY}=raster;
 canvas.width=width;canvas.height=height;
 const g=canvas.getContext('2d');
 g.setTransform(density,0,0,density,-originX,-originY);
 paint(g,board,images);return canvas;
}

const LIMIT=96*1024*1024, MAX_SIDE=4096;
export function createPanFrameWorker(onFrame){
 let session=null, disabled=false;
 function clear(){
  if(!session)return;
  const old=session;session=null;old.worker.terminate();old.result?.bitmap.close();
 }
 function fail(s){
  if(session!==s)return;
  disabled=true;clear();onFrame();
 }
 function send(s){
  if(session!==s||!s.ready||s.busy||!s.wanted)return;
  const raster=s.wanted;s.wanted=null;s.busy=true;
  try{s.worker.postMessage({type:'render',raster})}catch{fail(s)}
 }
 function request(board,images,view,density){
  const raster=alignedPanRaster(view,panRasterLevel(density),MAX_SIDE);
  if(!raster)return false;
  const {area}=raster;
  if(disabled||typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function')return false;
  if(!session){
   const sources=[...images.layers].filter(([,image])=>image);
   const base=images.base??null;
   const size=image=>(image.naturalWidth||image.width)*(image.naturalHeight||image.height)*4;
   if(sources.length>12||sources.reduce((n,[,image])=>n+size(image),base?size(base):0)>LIMIT)return false;
   let worker;
   try{worker=new Worker(import.meta.url,{type:'module'})}catch{disabled=true;return false}
   const s={worker,ready:false,busy:false,wanted:null,result:null};
   session=s;
   worker.onmessage=({data})=>{
    if(session!==s){data.bitmap?.close();return}
    if(data.error){fail(s);return}
    if(data.ready){s.ready=true;send(s);return}
    if(!data.bitmap)return;
    s.busy=false;s.result?.bitmap.close();s.result=data;onFrame();send(s);
   };
   worker.onerror=worker.onmessageerror=()=>fail(s);
   const descriptor={w:board.w,h:board.h,marks:board.marks,asset:board.asset,imageHidden:board.imageHidden,imageCuts:board.imageCuts,baseEffectPreview:board.baseEffectPreview};
   const created=[];
   (async()=>{
    try{
     const baseBitmap=base?await createImageBitmap(base):null;
     if(baseBitmap)created.push(baseBitmap);
     const layers=[];
     for(const [key,image] of sources){
      if(session!==s)return;
      const bitmap=await createImageBitmap(image);created.push(bitmap);layers.push([key,bitmap]);
     }
     if(session!==s)return;
     worker.postMessage({type:'setup',board:descriptor,base:baseBitmap,layers},created);
     created.length=0;
    }catch{fail(s)}finally{for(const bitmap of created)bitmap.close()}
   })();
  }
  const s=session;if(!s)return false;
  const wanted=s.last;
  if(!wanted||wanted.density!==density||!['x','y','w','h'].every(key=>wanted.area[key]===area[key])){
   s.last=s.wanted=raster;send(s);
  }
  return true;
 }
 function take(){
  if(!session)return null;
  const result=session.result;session.result=null;return result;
 }
 return {request,take,clear};
}

if(typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope){
 let board,images;
 addEventListener('message',({data})=>{
  try{
   if(data.type==='setup'){
    board=data.board;images={base:data.base,layers:new Map(data.layers)};postMessage({ready:true});return;
   }
   if(data.type!=='render'||!board)return;
   const {raster}=data;
   const {area,density,originX,originY,width,height}=raster;
   if(![originX,originY,width,height].every(Number.isSafeInteger)||!Number.isFinite(density)||
      density<=0||density>1||width<1||height<1||width>MAX_SIDE||height>MAX_SIDE)throw new Error('viewport budget');
   const canvas=paintPanRaster(new OffscreenCanvas(1,1),board,images,raster);
   const bitmap=canvas.transferToImageBitmap();postMessage({area,density,originX,originY,bitmap},[bitmap]);
  }catch{postMessage({error:true})}
 });
}
