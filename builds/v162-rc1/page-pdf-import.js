import {MAX_PDF_PAGES,MAX_PDF_SOURCE_BYTES,pdfPageDimensions,isPdfSource,PDF_SOURCE_PREFIX} from './page-document.js';

const runtime=new URL('./vendor/pdfjs/',import.meta.url);
const MAX_PREVIEW_CHARS=20*1024*1024;
const toDataURL=bytes=>{
 const chunks=[];
 for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
 return PDF_SOURCE_PREFIX+btoa(chunks.join(''));
};
export async function readPdfPages(file,{signal}={}){
 signal?.throwIfAborted();
 if(file.size===0||file.size>MAX_PDF_SOURCE_BYTES)throw Error('size');
 const data=new Uint8Array(await file.arrayBuffer()),original=toDataURL(data);
 if(!isPdfSource(original))throw Error('format');
 const filename=(file.name||'document.pdf').replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(-180);
 const pdf=await import('./vendor/pdfjs/pdf.min.mjs');
 signal?.throwIfAborted();
 // Require a dedicated local worker. Never parse a PDF on the UI thread.
 const port=new Worker(new URL('pdf.worker.min.mjs',runtime),{type:'module'});
 let worker,task;
 try{
  worker=new pdf.PDFWorker({port});
  task=pdf.getDocument({data,worker,stopAtErrors:true,enableXfa:false,isEvalSupported:false,useWasm:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,
  cMapUrl:new URL('cmaps/',runtime).href,cMapPacked:true,
  standardFontDataUrl:new URL('standard_fonts/',runtime).href,
  iccUrl:new URL('iccs/',runtime).href,wasmUrl:new URL('wasm/',runtime).href,
  maxImageSize:36_000_000,canvasMaxAreaInBytes:64*1024*1024});
 }catch(error){worker?.destroy();port.terminate();throw error}
 let abort,loadError,timeout,settled=false;
 const stop=()=>{if(!settled){settled=true;worker.destroy();port.terminate()}};
 const fail=(reject,reason)=>{reject(Error(reason));stop();void task.destroy().catch(()=>{})};
 const interrupted=new Promise((_,reject)=>{
  abort=()=>fail(reject,'cancelled');
  loadError=()=>fail(reject,'worker');
  port.addEventListener('error',loadError,{once:true});
  timeout=setTimeout(()=>fail(reject,'timeout'),30000);
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
 });
 let render;
 try{
  return await Promise.race([interrupted,(async()=>{
   const doc=await task.promise;
   if(doc.numPages<1||doc.numPages>MAX_PDF_PAGES)throw Error('pages');
   const pages=[];let chars=0;
   for(let number=1;number<=doc.numPages;number++){
    signal?.throwIfAborted();
    const page=await doc.getPage(number),view=page.getViewport({scale:1});
    const bounds=pdfPageDimensions(view.width,view.height);
    const {w,h}=bounds,canvas=Object.assign(document.createElement('canvas'),{width:w,height:h});
    try{
     const viewport=page.getViewport({scale:Math.min(w/view.width,h/view.height)});
     const canvasContext=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
     if(!canvasContext)throw Error('canvas');
     render=page.render({canvas,canvasContext,viewport,annotationMode:pdf.AnnotationMode.DISABLE,background:'#ffffff'});
     await render.promise;render=null;
     const image=canvas.toDataURL('image/png');chars+=image.length;
     if(!image.startsWith('data:image/png;base64,')||chars>MAX_PREVIEW_CHARS)throw Error('preview');
     pages.push({...bounds,image,number});
    }finally{canvas.width=canvas.height=1;page.cleanup()}
   }
   return {original,filename,pages};
  })()]);
 }finally{
  clearTimeout(timeout);port.removeEventListener('error',loadError);signal?.removeEventListener('abort',abort);
  render?.cancel();
  // On cancellation the process is already terminated; a stuck worker must
  // not hold the UI in the importing state while waiting for an IPC reply.
  if(!settled)try{
   await Promise.race([task.destroy().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1000))]);
  }finally{stop()}
 }
}
