export const photoSliders=[
 ['brightness','亮度',-100,100],['contrast','對比度',-100,100],['saturation','飽和度',-100,100],
 ['warmth','色溫',-100,100],['tint','色調',-100,100],['highlights','亮部',-100,100],['shadows','暗部',-100,100],
 ['fade','褪色',0,100],['grayscale','黑白',0,100],['sharpness','銳利度',0,100],['opacity','透明度',0,100,100],
];
export const photoPerspectiveSliders=[['perspectiveX','左右透視',-50,50],['perspectiveY','上下透視',-50,50]];
export const fullCrop=()=>[0,0,1,1];
export const effectStyles=new Set(['mosaic','blur']);
export const clamp=(x,l,r)=>Math.max(l,Math.min(r,x));
const specs=new Map([...photoSliders,...photoPerspectiveSliders].map(([id,_,lo,hi,start=0])=>[id,{lo,hi,start}]));
export function validPhotoEdit(edit){
 if(edit===undefined)return true;
 if(!edit||typeof edit!=='object'||Array.isArray(edit))return false;
 return Object.entries(edit).every(([key,value])=>{
  if(key==='crop')return Array.isArray(value)&&value.length===4&&value.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&value[2]-value[0]>=.00999&&value[3]-value[1]>=.00999;
  const spec=specs.get(key);return !!spec&&Number.isFinite(value)&&value>=spec.lo&&value<=spec.hi;
 });
}
export function compactPhotoEdit(edit){
 return Object.fromEntries(Object.entries(edit).filter(([key,value])=>key==='crop'?value.some((n,i)=>n!==fullCrop()[i]):value!==specs.get(key)?.start));
}
export function validPhotoEffects(effects){
 return effects===undefined||Array.isArray(effects)&&effects.length<=256&&effects.every(e=>e&&effectStyles.has(e.kind)&&Number.isFinite(e.radius)&&e.radius>0&&e.radius<=16&&Array.isArray(e.points)&&e.points.length>0&&e.points.length<=2500&&e.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=1000)));
}
export function photoRect(mark,w,h,uncropped=false){
 const [[x,y],[x2,y2]]=mark.points, [l,t,r,b]=uncropped?fullCrop():(mark.photoEdit?.crop??fullCrop());
 return [(x+(x2-x)*l)*w,(y+(y2-y)*t)*h,(x+(x2-x)*r)*w,(y+(y2-y)*b)*h];
}
function makeLayer(w,h){
 const c=typeof document==='undefined'?new OffscreenCanvas(w,h):document.createElement('canvas');c.width=w;c.height=h;return c;
}
const rasterCache=new Map();
let cacheBytes=0;
function readCached(image,key){
 const hit=[...rasterCache.keys()].find(k=>k.image===image&&k.value===key);
 if(hit){const canvas=rasterCache.get(hit);rasterCache.delete(hit);rasterCache.set(hit,canvas);return canvas}
 return null;
}
function cached(image,key,build){
 const hit=readCached(image,key);
 if(hit)return hit;
 const canvas=build(),bytes=canvas.width*canvas.height*4;
 if(bytes>24*1024*1024)return canvas;
 while(rasterCache.size&&cacheBytes+bytes>24*1024*1024){
  const first=rasterCache.keys().next().value,old=rasterCache.get(first);
  cacheBytes-=old.width*old.height*4;rasterCache.delete(first);
 }
 rasterCache.set({image,value:key},canvas);cacheBytes+=bytes;return canvas;
}
let photoToneKernel=null;
export function setPhotoToneKernel(kernel){photoToneKernel=kernel}
function tonePixels(ctx,w,h,e){
 const data=ctx.getImageData(0,0,w,h),d=data.data;
 if(!e.sharpness&&photoToneKernel?.(d,e)){ctx.putImageData(data,0,0);return}
 const brightness=(e.brightness??0)*1.15,contrast=1+(e.contrast??0)*((e.contrast??0)<0?.01:.013),saturation=1+(e.saturation??0)*.01;
 const warm=(e.warmth??0)*.52,tint=(e.tint??0)*.35,high=(e.highlights??0)*.86,shadow=(e.shadows??0)*.86;
 const gray=1-(e.grayscale??0)/100,fade=(e.fade??0)*.007;
 for(let i=0;i<d.length;i+=4){
  const l=d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722,n=l/255;
  const exposure=brightness+high*n*n+shadow*(1-n)*(1-n);
  const red=d[i]+warm+tint,green=d[i+1]-tint,blue=d[i+2]-warm+tint*.5;
  const mean=red*.2126+green*.7152+blue*.0722;
  const gain=saturation*gray*contrast*(1-fade);
  const offset=(mean-128)*contrast*(1-fade)+(128+exposure)*(1-fade)+128*fade;
  d[i]=(red-mean)*gain+offset;d[i+1]=(green-mean)*gain+offset;d[i+2]=(blue-mean)*gain+offset;
 }
 if(e.sharpness&&w>2&&h>2){
  const src=d.slice(),amount=e.sharpness*.011;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=(y*w+x)*4;
   if(src[i+3]<250||src[i-1]<250||src[i+7]<250||src[i+3-w*4]<250||src[i+3+w*4]<250)continue;
   for(let c=0;c<3;c++){
    const p=i+c;d[p]=src[p]+amount*(src[p]-(src[p-4]+src[p+4]+src[p-w*4]+src[p+w*4])/4);
   }
  }
 }
 ctx.putImageData(data,0,0);
}
function reducePhotoEffect(source,kind,strength){
 const {width:w,height:h}=source,amount=clamp(Math.round(strength*w*(kind==='mosaic'?.48:.28)),5,56);
 const reduced=makeLayer(Math.max(1,Math.ceil(w/amount)),Math.max(1,Math.ceil(h/amount)));
 const small=reduced.getContext('2d');small.imageSmoothingQuality='high';small.drawImage(source,0,0,reduced.width,reduced.height);
 return reduced;
}
function stylize(source,kind,strength){
 const {width:w,height:h}=source,reduced=reducePhotoEffect(source,kind,strength);
 const c=makeLayer(w,h),g=c.getContext('2d');
 g.imageSmoothingEnabled=kind==='blur';g.imageSmoothingQuality='high';g.drawImage(reduced,0,0,w,h);return c;
}
const effectVariant=(image,base,key,{kind,radius})=>{
 const size=clamp(Math.round(radius*base.width*(kind==='mosaic'?.48:.28)),5,56);
 return cached(image,key+'|'+kind+':'+size,()=>stylize(base,kind,radius));
};
const effectTileSize=256,effectTileHalo=3;
let photoEffectTileKernel=null;
export function setPhotoEffectTileKernel(kernel){photoEffectTileKernel=kernel}
export function photoEffectTiles(points,radius,w,h){
 const accelerated=photoEffectTileKernel?.(points,radius,w,h);
 if(accelerated)return accelerated;
 const cols=Math.ceil(w/effectTileSize),rows=Math.ceil(h/effectTileSize),tiles=new Set();
 let px=points[0][0]*w,py=points[0][1]*h;
 for(const [u,v] of points){
  const x=u*w,y=v*h,reach=radius+effectTileHalo;
  const left=Math.max(0,Math.floor((Math.min(x,px)-reach)/effectTileSize));
  const top=Math.max(0,Math.floor((Math.min(y,py)-reach)/effectTileSize));
  const right=Math.min(cols-1,Math.floor((Math.max(x,px)+reach)/effectTileSize));
  const bottom=Math.min(rows-1,Math.floor((Math.max(y,py)+reach)/effectTileSize));
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++)tiles.add(row*cols+col);
  px=x;py=y;
 }
 // A broad stroke is cheaper as one pass. A sparse stroke touches only nearby tiles.
 if(tiles.size>cols*rows*.55||tiles.size*points.length>18000)return [[0,0,w,h]];
 return Array.from(tiles,i=>{
  const x=i%cols*effectTileSize,y=Math.floor(i/cols)*effectTileSize;
  return [x,y,Math.min(effectTileSize,w-x),Math.min(effectTileSize,h-y)];
 });
}
function stampPhotoMask(m,points,r,w,h,l,t){
   m.resetTransform();m.clearRect(0,0,m.canvas.width,m.canvas.height);
   m.globalCompositeOperation='source-over';m.strokeStyle=m.fillStyle='#000';m.lineCap=m.lineJoin='round';m.lineWidth=r*2;
   m.translate(-l,-t);m.beginPath();
   const [u,v]=points[0];
   if(points.length>1){m.moveTo(u*w,v*h);for(let i=1;i<points.length;i++)m.lineTo(points[i][0]*w,points[i][1]*h);m.stroke()}
   else{m.arc(u*w,v*h,r,0,Math.PI*2);m.fill()}
}
function exactWorkingMosaicMask(w,h,effect,tiles=photoEffectTiles(effect.points,effect.radius*w,w,h),rect=[0,0,w,h]){
 const mask=makeLayer(rect[2],rect[3]),g=mask.getContext('2d'),r=effect.radius*w;
 let tile,ctx;
 for(const [x,y,tw,th] of tiles){
  const l=Math.max(0,x-effectTileHalo),t=Math.max(0,y-effectTileHalo);
  const mw=Math.min(w,x+tw+effectTileHalo)-l,mh=Math.min(h,y+th+effectTileHalo)-t;
  if(!tile){tile=makeLayer(mw,mh);ctx=tile.getContext('2d')}
  if(tile.width<mw)tile.width=mw;if(tile.height<mh)tile.height=mh;
  stampPhotoMask(ctx,effect.points,r,w,h,l,t);ctx.resetTransform();
  g.drawImage(tile,x-l,y-t,tw,th,x-rect[0],y-rect[1],tw,th);
 }
 return mask;
}
function drawEffects(target,base,effects,image,toneKey){
 const {width:w,height:h}=target,g=target.getContext('2d');
 let mask,m;
 const variants=new Map();
 for(const effect of effects){
  const {kind,radius,points}=effect,r=radius*w;
  if(!points.length)continue;
  const variant=kind+':'+clamp(Math.round(r*(kind==='mosaic'?.48:.28)),5,56);
  if(!variants.has(variant))variants.set(variant,effectVariant(image,base,toneKey,effect));
  const texture=variants.get(variant);
  for(const [x,y,tw,th] of photoEffectTiles(points,r,w,h)){
   // A halo keeps stroke joins, antialiasing and the mosaic grid continuous across tiles.
   const l=Math.max(0,x-effectTileHalo),t=Math.max(0,y-effectTileHalo);
   const mw=Math.min(w,x+tw+effectTileHalo)-l,mh=Math.min(h,y+th+effectTileHalo)-t;
   if(!mask){mask=makeLayer(mw,mh);m=mask.getContext('2d')}
   if(mask.width<mw)mask.width=mw;if(mask.height<mh)mask.height=mh;
   stampPhotoMask(m,points,r,w,h,l,t);
   m.resetTransform();m.globalCompositeOperation='source-in';m.drawImage(texture,l,t,mw,mh,0,0,mw,mh);
   g.globalCompositeOperation='source-atop';g.drawImage(mask,x-l,y-t,tw,th,x,y,tw,th);
  }
 }
 g.globalCompositeOperation='source-over';
}
const photoTone=edit=>Object.fromEntries(photoSliders.flatMap(([id])=>id!=='opacity'&&edit[id]?[[id,edit[id]]]:[]));
function photoToneLayer(image,tone,toneKey,limit){
 return cached(image,toneKey,()=>{
  const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height,scale=Math.min(1,limit/Math.max(iw,ih));
  const c=makeLayer(Math.max(1,Math.round(iw*scale)),Math.max(1,Math.round(ih*scale))),g=c.getContext('2d');
  g.drawImage(image,0,0,c.width,c.height);if(Object.keys(tone).length)tonePixels(g,c.width,c.height,tone);return c;
 });
}
export function preparePhotoEffect(image,edit,effect,limit=1600){
 const tone=photoTone(edit??{}),key=limit+':'+JSON.stringify(tone);
 return effectVariant(image,photoToneLayer(image,tone,key,limit),key,effect);
}
// Only used for one synchronous editor paint. Export never sees these textures.
let commitTextures=null,commitMaskContext=null;
export function withPhotoCommitTextures(entries,draw,maskContext=null){
 const saved=commitTextures,savedMask=commitMaskContext;
 commitTextures=entries;commitMaskContext=entries.length?maskContext:null;
 try{return draw()}finally{commitTextures=saved;commitMaskContext=savedMask}
}
let residentCommit=null,commitSerial=0;
export function clearCommittedPhotoWorker(){
 const lane=residentCommit;
 if(!lane)return;
 residentCommit=null;clearTimeout(lane.idle);
 if(lane.cancel)lane.cancel();
 else lane.worker.terminate();
}
// Prime at most one exact source from a visible brush patch, never from the 8K original.
// A stroke can finish while this is loading; paint the normal frame instead of waiting.
export function primeCommittedPhotoWorker(image,edit,onReady){
 if(typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function'||
    !image||Object.keys(photoTone(edit??{})).length)return;
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
 if(!w||!h||Math.max(w,h)>7680||w*h>7680*4320)return;
 const input=readCached(image,'1600:{}');
 if(!input||residentCommit?.input===input||residentCommit?.cancel)return;
 clearCommittedPhotoWorker();
 const started=performance.now(),url=new URL(import.meta.url);url.searchParams.set('commit-texture','1');
 let worker;
 try{worker=new Worker(url,{type:'module'})}catch{return}
 const lane={worker,input,loading:true,idle:0,primed:true};
 residentCommit=lane;
 const drop=()=>{if(residentCommit===lane)clearCommittedPhotoWorker()};
 lane.idle=setTimeout(drop,350);
 worker.onerror=worker.onmessageerror=drop;
 worker.onmessage=({data})=>{
  if(!data.ready||residentCommit!==lane){data.bitmap?.close();return}
  clearTimeout(lane.idle);lane.loading=false;lane.readyAt=performance.now();
  lane.idle=setTimeout(drop,12000);
  onReady?.(lane.readyAt-started);
 };
 Promise.resolve().then(()=>residentCommit===lane?createImageBitmap(input):null).then(bitmap=>{
  if(!bitmap)return;
  if(residentCommit!==lane){bitmap.close();return}
  try{worker.postMessage({type:'photo-preview-init',bitmap},[bitmap])}catch{bitmap.close();drop()}
 },drop);
}
export function prepareCommittedPhotoTexture(image,edit,effects,signal,{warm=false,reuse=false,readyOnly=false,onTiming}={}){
 const limit=1600;
 const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
 if(signal?.aborted||typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function'||
    !effects?.length||!validPhotoEffects(effects)||Object.keys(photoTone(edit??{})).length||!iw||!ih||Math.max(iw,ih)>7680||iw*ih>7680*4320)return Promise.resolve(null);
 const scale=Math.min(1,limit/Math.max(iw,ih)),width=Math.max(1,Math.round(iw*scale)),height=Math.max(1,Math.round(ih*scale));
 // Never recopy the original for the warmed modes.
 const input=warm?readCached(image,limit+':{}'):image;
 if(!input)return Promise.resolve(null);
 const held=reuse&&residentCommit?.input===input&&!residentCommit.cancel&&!residentCommit.loading?residentCommit:null;
 if(readyOnly&&!held)return Promise.resolve(null);
 if(reuse&&!held)clearCommittedPhotoWorker();
 if(held)clearTimeout(held.idle);
 const start=onTiming?performance.now():0,metrics=onTiming?{mode:readyOnly?'prewarm':reuse?'reuse':warm?'warm':'cold',reused:!!held,primed:!!held?.primed,lead:held?.readyAt?performance.now()-held.readyAt:0,pixels:held?0:(input.naturalWidth||input.width)*(input.naturalHeight||input.height)}:null;
 return new Promise(resolve=>{
  let worker,timer,lane=held,closed=false;
  const job=++commitSerial;
  const done=value=>{
   if(closed){value?.close();return}
   closed=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   if(value&&lane&&residentCommit===lane){
    lane.cancel=null;
    lane.idle=setTimeout(()=>{if(residentCommit===lane)clearCommittedPhotoWorker()},12000);
   }else{
    if(residentCommit===lane)residentCommit=null;
    worker?.terminate();
   }
   resolve(value);
  };
  const abort=()=>done(null);
  signal?.addEventListener('abort',abort,{once:true});
  const url=new URL(import.meta.url);url.searchParams.set('commit-texture','1');
  try{worker=held?.worker??new Worker(url,{type:'module'})}catch{done(null);return}
  if(reuse){lane??={worker,input,idle:0};residentCommit=lane;lane.cancel=abort}
  worker.onerror=worker.onmessageerror=()=>{
   if(!closed)abort();
   else if(lane&&residentCommit===lane)clearCommittedPhotoWorker();
  };
  const sendEffect=()=>{try{worker.postMessage({type:'photo-preview',edit:{},effects,limit,job})}catch{done(null)}};
  worker.onmessage=({data})=>{
   if(closed){data.bitmap?.close();return}
   if(data.boot){if(metrics)metrics.boot=performance.now()-start;return}
   if(data.ready){if(metrics)metrics.ready=performance.now()-start;sendEffect();return}
   const bitmap=data.bitmap;
   if(data.job!==job){bitmap?.close();return}
   if(bitmap?.width!==width||bitmap?.height!==height){bitmap?.close();done(null);return}
   if(metrics){metrics.reply=performance.now()-start;metrics.filter=data.filter;metrics.output=data.output;onTiming(metrics)}
   done(bitmap);
  };
  timer=setTimeout(abort,350);
  if(held){sendEffect();return}
  Promise.resolve().then(()=>closed?null:createImageBitmap(input)).then(bitmap=>{
   if(!bitmap)return;
   if(closed){bitmap.close();return}
   if(metrics)metrics.copy=performance.now()-start;
   try{worker.postMessage({type:'photo-preview-init',bitmap},[bitmap])}catch{bitmap.close();done(null)}
  },abort);
 });
}
export function photoSource(image,edit={},effects=[],limit=1600,{freshEffects=false}={}){
 const tone=photoTone(edit);
 const prepared=limit===1600&&commitTextures?.find(value=>value.image===image&&value.effects===effects);
 if(prepared&&!Object.keys(tone).length)return prepared.bitmap;
 const toneKey=limit+':'+JSON.stringify(tone);
 if(!Object.keys(tone).length&&!effects.length)return image;
 const base=photoToneLayer(image,tone,toneKey,limit);
 if(!effects.length)return base;
 const effectKey=toneKey+'|effects|',key=effectKey+JSON.stringify(effects);
 return cached(image,key,()=>{
  // Commit workers must match a cold Canvas reload, including alpha rounding.
  const previous=!freshEffects&&effects.length>1?readCached(image,effectKey+JSON.stringify(effects.slice(0,-1))):null;
  const target=makeLayer(base.width,base.height);target.getContext('2d').drawImage(previous??base,0,0);
  drawEffects(target,base,previous?effects.slice(-1):effects,image,toneKey);return target;
 });
}
const effectLayers=new WeakMap(),brushPaths=new WeakMap();
function photoBrushPath(effect,ar){
 const {points,radius}=effect,old=brushPaths.get(effect);
 if(old?.count===points.length&&old.ar===ar)return old;
 const path=new Path2D(),[x,y]=points[0],dot=points.length===1;
 let l=x,r=x,t=y*ar,b=t;
 if(dot)path.arc(x,y*ar,radius,0,Math.PI*2);
 else{
  path.moveTo(x,y*ar);
  for(let i=1;i<points.length;i++){
   const [u,v]=points[i],yy=v*ar;
   path.lineTo(u,yy);l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,yy);b=Math.max(b,yy);
  }
 }
 const entry={ar,count:points.length,path,dot,bounds:[l-radius,t-radius,r+radius,b+radius]};
 brushPaths.set(effect,entry);return entry;
}
// These are independent inputs, not a rendered photo: the reference filter's
// reduced color grid and the exact brush geometry at source and output resolution.
export const gpuMosaicTileSize=256;
const gpuMosaicTileBudget=48;
function mosaicOutputTiles(effect,placement,iw,ih,ar){
 const {width:w,height:h,transform:[a,b,c,d,tx,ty]}=placement,S=gpuMosaicTileSize;
 const dst=([u,v])=>[a*u*iw+c*v*ih+tx,b*u*iw+d*v*ih+ty];
 const pad=Math.max(iw,ih/ar)*effect.radius+3;
 const keys=new Map();
 let prior=dst(effect.points[0]);
 for(const point of effect.points){
  const next=dst(point);
  const L=Math.max(0,Math.floor((Math.min(prior[0],next[0])-pad)/S));
  const T=Math.max(0,Math.floor((Math.min(prior[1],next[1])-pad)/S));
  const R=Math.min(Math.ceil(w/S)-1,Math.floor((Math.max(prior[0],next[0])+pad)/S));
  const B=Math.min(Math.ceil(h/S)-1,Math.floor((Math.max(prior[1],next[1])+pad)/S));
  for(let row=T;row<=B;row++)for(let col=L;col<=R;col++){
   const k=row*Math.ceil(w/S)+col;
   if(keys.has(k))continue;
   if(keys.size===gpuMosaicTileBudget)return null;
   const x=col*S,y=row*S;
   keys.set(k,[x,y,Math.min(S,w-x),Math.min(S,h-y)]);
  }
  prior=next;
 }
 return Array.from(keys.values());
}
export function mosaicGpuInputs(image,effect,placement,live=false,tiled=false){
 const {width:w,height:h}=placement;
 const iw=image.naturalWidth??image.width,ih=image.naturalHeight??image.height;
 const work=photoToneLayer(image,{},'1600:{}',1600),ww=work.width,wh=work.height;
 const size=clamp(Math.round(effect.radius*ww*.48),5,56);
 const grid=cached(image,'1600:{}|mosaic-grid:'+size,()=>reducePhotoEffect(work,'mosaic',effect.radius));
 const ar=wh/ww,{path,dot}=photoBrushPath(effect,ar);
 const draw=(width,height,transform,sx,sy)=>{
  const layer=makeLayer(width,height),g=layer.getContext('2d');
  g.setTransform(...transform);g.scale(sx,sy);
  g.fillStyle=g.strokeStyle='#000';g.lineWidth=effect.radius*2;
  g.lineCap=g.lineJoin='round';
  if(dot)g.fill(path);else g.stroke(path);
  return layer;
 };
 let tiles=null,outer=null;
 if(tiled){
  const rects=mosaicOutputTiles(effect,placement,iw,ih,ar);
  if(!rects)return null;
  const [a,b,c,d,tx,ty]=placement.transform,halo=2;
  // Rasterize past both sides of each seam, then copy just the core.
  tiles=rects.map(rect=>{
   const [x,y,w,h]=rect;
   return {rect,halo,mask:draw(w+2*halo,h+2*halo,[a,b,c,d,tx-x+halo,ty-y+halo],iw,ih/ar)};
  });
 }else outer=draw(w,h,placement.transform,iw,ih/ar);
 // Keep the unmodified 1600px working source separate from the effect output.
 // The GPU samples and blends it; nothing here prepares a composed mosaic.
 return {sources:[grid,live?null:tiled?exactWorkingMosaicMask(ww,wh,effect):draw(ww,wh,[1,0,0,1,0,0],ww,ww),outer,ww===iw&&wh===ih?null:work],tiles};
}
function drawMaskedPhoto(g,base,src,rect,effects,live){
 const [x,y,r,b]=rect,w=r-x,h=b-y,t=g.getTransform();
 const corners=[[x,y],[r,y],[x,b],[r,b]].map(([u,v])=>[t.a*u+t.c*v+t.e,t.b*u+t.d*v+t.f]);
 const left=Math.max(0,Math.floor(Math.min(...corners.map(p=>p[0])))-2),top=Math.max(0,Math.floor(Math.min(...corners.map(p=>p[1])))-2);
 const W=Math.min(g.canvas.width,Math.ceil(Math.max(...corners.map(p=>p[0])))+2)-left;
 const H=Math.min(g.canvas.height,Math.ceil(Math.max(...corners.map(p=>p[1])))+2)-top;
 if(W<=0||H<=0)return;
 let pair=effectLayers.get(g.canvas);
 if(!pair){pair=[makeLayer(W,H),makeLayer(W,H)];effectLayers.set(g.canvas,pair)}
 const contexts=pair.map(c=>{
  if(c.width!==W)c.width=W;if(c.height!==H)c.height=H;
  const ctx=c.getContext('2d');ctx.resetTransform();ctx.globalCompositeOperation='source-over';
  ctx.clearRect(0,0,W,H);ctx.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);return ctx;
 });
 const [out,mask]=contexts;
 out.drawImage(base,x,y,w,h);
 const overlay=(raster,paths,replace)=>{
 if(!paths.length)return;
 // Brush geometry is independent of raster preparation and updates every frame.
 const ar=raster.height/raster.width;
 mask.translate(x,y);mask.scale(w,h/ar);
 mask.fillStyle=mask.strokeStyle='#000';mask.lineCap=mask.lineJoin='round';
 const inv=mask.getTransform().inverse();
 const halo=2,view=[[-halo,-halo],[W+halo,-halo],[-halo,H+halo],[W+halo,H+halo]].map(([u,v])=>[inv.a*u+inv.c*v+inv.e,inv.b*u+inv.d*v+inv.f]);
 const L=Math.min(...view.map(p=>p[0])),R=Math.max(...view.map(p=>p[0]));
 const T=Math.min(...view.map(p=>p[1])),B=Math.max(...view.map(p=>p[1]));
 const limited=!live&&commitMaskContext===g;
 const matrix=limited?mask.getTransform():null;
 let x0=W,y0=H,x1=0,y1=0,hit=false;
 for(const effect of paths){
  if(!effect.points.length)continue;
  const {path,dot,bounds:[l,t,r,b]}=photoBrushPath(effect,ar);
  if(r<L||l>R||b<T||t>B)continue;
  hit=true;
  if(matrix){
   for(const [u,v] of [[l,t],[r,t],[r,b],[l,b]]){
    const x=matrix.a*u+matrix.c*v+matrix.e,y=matrix.b*u+matrix.d*v+matrix.f;
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
   }
  }
  if(dot)mask.fill(path);
  else{mask.lineWidth=effect.radius*2;mask.stroke(path)}
 }
 if(!hit)return;
 mask.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);
 out.resetTransform();
 // Keep full scratch dimensions and transforms. Limit only mask copies/blending;
 // padding encloses antialias coverage even under a fractional transform.
 const pad=4;
 const sx=Math.max(0,Math.floor(x0)-pad),sy=Math.max(0,Math.floor(y0)-pad);
 const sw=Math.min(W,Math.ceil(x1)+pad)-sx,sh=Math.min(H,Math.ceil(y1)+pad)-sy;
 const bounded=limited&&sw>0&&sh>0&&sw*sh<W*H*.85,copy=()=>{
  if(bounded)out.drawImage(pair[1],sx,sy,sw,sh,sx,sy,sw,sh);
  else out.drawImage(pair[1],0,0);
 };
 if(replace){out.globalCompositeOperation='destination-out';copy()}
 mask.globalCompositeOperation='source-in';mask.drawImage(raster,x,y,w,h);
 out.globalCompositeOperation=replace?'lighter':'source-atop';copy();
 };
 overlay(src,effects,true);
 if(live){
  mask.resetTransform();mask.clearRect(0,0,W,H);mask.globalCompositeOperation='source-over';
  mask.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);
  overlay(live.raster,live.effects,false);
 }
 g.resetTransform();g.drawImage(pair[0],left,top);
}
export function perspectiveQuad(edit){
 const value=n=>Number.isFinite(n)?clamp(n,-50,50)/200:0;
 const x=value(edit?.perspectiveX),y=value(edit?.perspectiveY);
 if(!x&&!y)return null;
 const l=Math.max(0,-x),r=Math.max(0,x),t=Math.max(0,-y),b=Math.max(0,y);
 return [[t,l],[1-t,r],[1-b,1-r],[b,1-l]];
}
// Inverse of the homography from the source unit square to the destination quad.
// The bounded tapers above keep all corners ordered and the matrix nonsingular.
export function inversePerspective([[x0,y0],[x1,y1],[x2,y2],[x3,y3]]){
 const dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2;
 const dx3=x0-x1+x2-x3,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1;
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 const a=x1-x0+g*x1,b=x3-x0+h*x3,c=x0;
 const d=y1-y0+g*y1,e=y3-y0+h*y3,f=y0;
 return [e-f*h,c*h-b,b*f-c*e,f*g-d,a-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d];
}
// Convert a pointer on the warped, cropped display back to the normalized
// unwarped image. Transparent corners have no source coordinate.
export function unwarpPhotoPoint(edit,[x,y]){
 const quad=perspectiveQuad(edit);
 if(!quad)return [x,y];
 const [l,t,r,b]=edit?.crop??fullCrop(),cw=r-l,ch=b-t;
 const u=(x-l)/cw,v=(y-t)/ch;
 if(u<0||u>1||v<0||v>1)return null;
 const [a,c,d,e,f,j,g,h,k]=inversePerspective(quad);
 const z=g*u+h*v+k,px=(a*u+c*v+d)/z,py=(e*u+f*v+j)/z;
 const epsilon=1e-8;
 if(!Number.isFinite(px)||!Number.isFinite(py)||px< -epsilon||px>1+epsilon||py< -epsilon||py>1+epsilon)return null;
 return [l+clamp(px,0,1)*cw,t+clamp(py,0,1)*ch];
}
let photoPerspectiveKernel=null;
export function setPhotoPerspectiveKernel(kernel){photoPerspectiveKernel=kernel}
function perspectiveRaster(layer,quad){
 const {width:w,height:h}=layer,ctx=layer.getContext('2d');
 const src=ctx.getImageData(0,0,w,h).data;
 const inverse=inversePerspective(quad),rows=64,frame=ctx.createImageData(w,Math.min(rows,h)),dst=frame.data;
 const write=(start,count)=>ctx.putImageData(frame,0,start,0,0,w,count);
 // If a Rust strip fails partway through, the original readback is still intact;
 // the compatibility path below replaces every strip, including any already written.
 if(photoPerspectiveKernel?.(src,w,h,inverse,dst,write))return layer;
 const [a,b,c,d,e,f,g,j,k]=inverse;
 const ux=a/w,vx=d/w,zx=g/w,stride=w*4;
 // Keep only one output strip in CPU memory, including on 4K export.
 for(let start=0;start<h;start+=rows){
  dst.fill(0);
  const end=Math.min(start+rows,h);
  for(let y=start,i=0;y<end;y++){
   const v=(y+.5)/h;
   let U=b*v+c+ux/2,V=e*v+f+vx/2,Z=j*v+k+zx/2;
   for(let x=0;x<w;x++,i+=4,U+=ux,V+=vx,Z+=zx){
    // Extend edge colors under the vector clip without a transparent rim.
    const px=clamp(U/Z*w-.5,0,w-1),py=clamp(V/Z*h-.5,0,h-1);
    const ox=Math.floor(px),oy=Math.floor(py),fx=px-ox,fy=py-oy;
    const p=oy*stride+ox*4,q=ox+1<w?p+4:p,r=oy+1<h?p+stride:p,s=r+(q-p);
    // Interpolate premultiplied color to avoid dark halos around transparency.
    const A=src[p+3]*(1-fx)*(1-fy),B=src[q+3]*fx*(1-fy),C=src[r+3]*(1-fx)*fy,D=src[s+3]*fx*fy;
    const alpha=A+B+C+D;
    if(alpha<.5)continue;
    dst[i]=(src[p]*A+src[q]*B+src[r]*C+src[s]*D)/alpha;
    dst[i+1]=(src[p+1]*A+src[q+1]*B+src[r+1]*C+src[s+1]*D)/alpha;
    dst[i+2]=(src[p+2]*A+src[q+2]*B+src[r+2]*C+src[s+2]*D)/alpha;
    dst[i+3]=alpha;
   }
  }
  write(start,end-start);
 }
 return layer;
}
// Keep UHD coverage and styled inputs local to their touched source-tile bounds.
export function planMixedRegions(effects,w,h){
 const regions=[];let pixels=0;
 for(const effect of effects){
  const tiles=photoEffectTiles(effect.points,effect.radius*w,w,h);
  const l=Math.min(...tiles.map(x=>x[0])),t=Math.min(...tiles.map(x=>x[1]));
  const r=Math.max(...tiles.map(([x,,w])=>x+w)),b=Math.max(...tiles.map(([,y,,h])=>y+h));
  const rect=tiles.length?[l,t,r-l,b-t]:[0,0,1,1];
  pixels+=rect[2]*rect[3];regions.push({tiles,rect});
 }
 return pixels<=2_200_000?regions:null;
}
// Uncomposited filter sources and geometry only; the GPU owns the ordered
// blend, warp and final clip. Cache limit stays local to this small opt-in slice.
export function mixedGpuInputs(photo,scratch){
 const {image,iw,ih,width,height,transform,mixed:{quad,effects,liveRaster,regions,working},params}=photo;
 const [l,t,r,b]=params.subarray(8,12);
 const key=JSON.stringify([width,height,transform,quad,l,t,r,b,params[3]]);
 if(scratch.key!==key){
  const clip=makeLayer(width,height),c=clip.getContext('2d');
  c.setTransform(...transform);c.beginPath();
  quad.forEach(([u,v],i)=>c[i?'lineTo':'moveTo'](l+(r-l)*u,t+(b-t)*v));
  c.closePath();c.clip();
  const opaque=makeLayer(1,1),solid=opaque.getContext('2d');solid.fillRect(0,0,1,1);
  c.globalAlpha=params[3];c.drawImage(opaque,l,t,r-l,b-t);
  scratch.key=key;scratch.clip=clip;
 }
 const {clip}=scratch;
 const blank=scratch.blank??=makeLayer(1,1);
 // A transparent WebGPU source needs an initialized drawing context.
 blank.getContext('2d');
 if(working){
  // The Canvas compatibility path filters two inputs independently at this
  // working size. Only texture inputs cross to the GPU; the brush, blend and
  // perspective result are not painted or uploaded as a complete frame.
  const map=src=>{
   const layer=makeLayer(working.w,working.h),ctx=layer.getContext('2d');
   const sx=working.w*iw/(r-l),sy=working.h*ih/(b-t);
   ctx.drawImage(src,-l*sx/iw,-t*sy/ih,sx,sy);
   return layer;
  };
  const mask=makeLayer(working.w,working.h),ctx=mask.getContext('2d'),e=effects.at(-1),ar=liveRaster.height/liveRaster.width,{path,dot}=photoBrushPath(e,ar);
  const sx=working.w*iw/(r-l),sy=working.h*ih/(b-t);
  ctx.setTransform(sx,0,0,sy/ar,-l*sx/iw,-t*sy/ih);
  ctx.fillStyle=ctx.strokeStyle='#000';ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=e.radius*2;
  if(dot)ctx.fill(path);else ctx.stroke(path);
  const workKey=JSON.stringify([l,t,r,b,working.w,working.h]);
  const saved=working.saved;
  if(scratch.work?.key!==workKey||scratch.work.image!==image||scratch.work.liveRaster!==liveRaster||scratch.work.saved!==saved?.effect){
   const next={key:workKey,image,liveRaster,saved:saved?.effect,base:map(image),filtered:map(liveRaster)};
   if(saved){
    const {sw,sh,l,t,effect}=saved;
    next.savedFilter=makeLayer(working.w,working.h);
    next.savedFilter.getContext('2d').drawImage(preparePhotoEffect(image,{},effect,640),-l,-t);
    next.savedMask=exactWorkingMosaicMask(sw,sh,effect,undefined,[l,t,working.w,working.h]);
   }
   scratch.work=next;
  }
  const work=scratch.work;
  return saved?[work.savedFilter,work.savedMask,work.filtered,mask,clip,work.base]:[work.filtered,mask,blank,blank,clip,work.base];
 }
 const sources=effects.map((e,i)=>{
  if(liveRaster&&i===effects.length-1){
   const mask=makeLayer(iw,ih),ctx=mask.getContext('2d'),{path,dot}=photoBrushPath(e,ih/iw);
   ctx.scale(iw,iw);ctx.fillStyle=ctx.strokeStyle='#000';ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=e.radius*2;
   if(dot)ctx.fill(path);else ctx.stroke(path);
   return [liveRaster,mask];
  }
  const region=regions?.[i];
  if(region){
   const [x,y,w,h]=region.rect;
   const styled=makeLayer(w,h),ctx=styled.getContext('2d');
   ctx.imageSmoothingEnabled=e.kind==='blur';ctx.imageSmoothingQuality='high';
   ctx.drawImage(reducePhotoEffect(image,e.kind,e.radius),-x,-y,iw,ih);
   return [styled,exactWorkingMosaicMask(iw,ih,e,region.tiles,region.rect)];
  }
  return [preparePhotoEffect(image,{},e,Math.max(iw,ih)),exactWorkingMosaicMask(iw,ih,e)];
 });
 while(sources.length<2)sources.push([blank,blank]);
 return [sources[0][0],sources[0][1],sources[1][0],sources[1][1],clip];
}
function drawPerspectivePhoto(g,image,preview,rect,edit,crop,quad,effects,live){
 const [x,y,r,b]=rect,[l,t,u,v]=crop,cw=u-l,ch=v-t;
 const w=(r-x)*cw,h=(b-y)*ch,left=x+l*(r-x),top=y+t*(b-y);
 if(w<=0||h<=0)return;
 const transform=g.getTransform();
 const screen=Math.max(w*Math.hypot(transform.a,transform.b),h*Math.hypot(transform.c,transform.d));
 // Cache view-resolution buckets, but use the requested output resolution
 // (up to 4096px) for large canvas/PNG draws rather than the editor preview.
 const tiers=live?[256,512,640]:[256,512,768,1024,1536,2048,3072,4096],limit=tiers.find(n=>n>=screen)??tiers.at(-1);
 const fw=image.naturalWidth||image.width,fh=image.naturalHeight||image.height;
 const cropShare=Math.max(fw*cw,fh*ch)/Math.max(fw,fh);
 const sourceTier=tiers.find(n=>n>=limit/cropShare)??tiers.at(-1);
 const src=preview??photoSource(image,edit,effects,sourceTier);
 const iw=src.naturalWidth||src.width,ih=src.naturalHeight||src.height;
 const scale=Math.min(1,limit/Math.max(iw*cw,ih*ch));
 const W=Math.max(1,Math.round(iw*cw*scale)),H=Math.max(1,Math.round(ih*ch*scale));
 const build=()=>{
  const layer=makeLayer(W,H),ctx=layer.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  if(live){
   ctx.setTransform(W/cw,0,0,H/ch,-l*W/cw,-t*H/ch);
   drawMaskedPhoto(ctx,effects?.length?photoSource(image,edit,[],sourceTier):src,src,[0,0,1,1],effects??[],live);
   ctx.resetTransform();
  }else ctx.drawImage(src,l*iw,t*ih,cw*iw,ch*ih,0,0,W,H);
  return perspectiveRaster(layer,quad);
 };
 const warped=live?build():cached(src,'perspective:'+JSON.stringify([W,H,crop,quad]),build);
 g.beginPath();
 for(const [i,[u,v]] of quad.entries())g[i===0?'moveTo':'lineTo'](left+u*w,top+v*h);
 g.closePath();g.clip();g.drawImage(warped,left,top,w,h);
}
// This budgeted sampling path is a screen-preview operation only.
let overviewSampling=0;
export function withPhotoOverviewSampling(render,sample=1){
 const previous=overviewSampling;overviewSampling=sample;
 try{return render()}finally{overviewSampling=previous}
}
export function drawPhoto(g,image,rect,edit,effects,preview=null,live=null){
 g.save();
 const crop=edit?.crop??fullCrop(),quad=perspectiveQuad(edit);
 g.globalAlpha*=(edit?.opacity??100)/100;
 if(quad){
  drawPerspectivePhoto(g,image,preview,rect,edit,crop,quad,effects,live);
  g.restore();return;
 }
 const src=preview??photoSource(image,edit,effects);
 const [x,y,r,b]=rect,[l,t,u,v]=crop,width=r-x,height=b-y;
 // A full-image clip is redundant. At overview scales its separately
 // antialiased edges leave translucent cracks between touching photos.
 // Keep the normal clip for real crops, effects and non-axis-aligned marks.
 if(l===0&&t===0&&u===1&&v===1&&!effects?.length&&!live){
  const m=g.getTransform();
  if(m.b===0&&m.c===0&&Math.max(Math.abs(m.a),Math.abs(m.d))<=.05*Math.max(1,overviewSampling)&&
     width*Math.abs(m.a)>=1&&height*Math.abs(m.d)>=1){
   g.drawImage(src,x,y,width,height);g.restore();return;
  }
 }
 // At distant preview scales isolate the crop's actual pixels before
 // filtering. Sampling the uncropped source under a clip can import hidden
 // edge colors and separately antialias the same boundary.
 if(overviewSampling&&(l!==0||t!==0||u!==1||v!==1)&&!effects?.length&&!live){
  const m=g.getTransform(),sw=src.naturalWidth||src.width,sh=src.naturalHeight||src.height;
  const left=Math.ceil(l*sw-.5),top=Math.ceil(t*sh-.5),right=Math.ceil(u*sw-.5),bottom=Math.ceil(v*sh-.5);
  const cw=right-left,ch=bottom-top;
  if(m.b===0&&m.c===0&&Math.max(Math.abs(m.a),Math.abs(m.d))<=.05*Math.max(1,overviewSampling)&&
     (u-l)*width*Math.abs(m.a)>=1&&(v-t)*height*Math.abs(m.d)>=1&&cw>0&&ch>0&&cw*ch*4<=24*1024*1024){
   const isolated=cached(src,'overview-crop:'+JSON.stringify([left,top,right,bottom]),()=>{
    const c=makeLayer(cw,ch),gc=c.getContext('2d');gc.imageSmoothingEnabled=false;
    gc.drawImage(src,left,top,cw,ch,0,0,cw,ch);return c;
   });
   g.drawImage(isolated,x+l*width,y+t*height,(u-l)*width,(v-t)*height);g.restore();return;
  }
 }
 g.beginPath();g.rect(x+l*width,y+t*height,(u-l)*width,(v-t)*height);g.clip();
 if(effects?.length||live){
  // Only replace brushed pixels; keep the untouched photo at its original sampling quality.
  drawMaskedPhoto(g,effects?.length?photoSource(image,edit):src,src,rect,effects??[],live);
 }else g.drawImage(src,x,y,width,height);
 g.restore();
}

export function createPhotoPreview(image,onFrame){
 if(typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function'||Math.max(image.naturalWidth,image.naturalHeight)<=640)return null;
 let worker;
 try{worker=new Worker(import.meta.url,{type:'module'})}catch{return null}
 let ready=false,inFlight=false,desired=null,submitted=null,failed=false,closed=false,current=null,timer=0;
 const stop=()=>{clearTimeout(timer);worker.terminate()};
 const fail=()=>{if(closed||failed)return;failed=true;stop();onFrame()};
 const deadline=()=>{clearTimeout(timer);timer=setTimeout(fail,3000)};
 function queue(){
  if(!ready||inFlight||failed||closed||!desired||desired.key===current?.key)return;
  submitted=desired;inFlight=true;deadline();
  try{worker.postMessage({type:'photo-preview',edit:submitted.edit,effects:submitted.effects,limit:submitted.limit})}catch{fail()}
 }
 worker.onmessage=({data})=>{
  if(closed){data.bitmap?.close();return}
  clearTimeout(timer);
  if(data.error){fail();return}
  if(data.ready){ready=true;queue();return}
  if(!data.bitmap)return;
  inFlight=false;
  // A completed intermediate frame is useful, but never resurrect an earlier job.
  current?.bitmap.close();current={key:submitted.key,bitmap:data.bitmap};onFrame();
  queue();
 };
 worker.onerror=fail;worker.onmessageerror=fail;
 deadline();
 createImageBitmap(image).then(bitmap=>{
  if(closed||failed){bitmap.close();return}
  try{worker.postMessage({type:'photo-preview-init',bitmap},[bitmap])}catch{bitmap.close();fail()}
 },fail);
 return {
  get(edit,effects=[],limit=640){
   if(failed||closed)return undefined;
   const tone=Object.fromEntries(photoSliders.flatMap(([id])=>id!=='opacity'&&edit[id]?[[id,edit[id]]]:[]));
   if(!Object.keys(tone).length&&!effects.length)return image;
   const key=JSON.stringify([tone,effects,limit]);
   if(desired?.key!==key){desired={key,edit:tone,effects:structuredClone(effects),limit};queue()}
   return current?.bitmap??image;
  },
  close(){if(closed)return;closed=true;stop();current?.bitmap.close();current=null}
 };
}
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope){
 let source=null;
 const commit=new URL(import.meta.url).searchParams.has('commit-texture');
 if(commit)postMessage({boot:true});
 addEventListener('message',async({data})=>{
  if(data.type==='photo-preview-init'){
   source?.close();source=data.bitmap;postMessage({ready:true});return;
  }
  if(data.type!=='photo-preview'||!source)return;
  try{
   const t=commit?performance.now():0,raster=photoSource(source,data.edit,data.effects,data.limit,{freshEffects:commit}),u=commit?performance.now():0;
   const bitmap=await createImageBitmap(raster);
   postMessage({bitmap,...(commit?{job:data.job,filter:u-t,output:performance.now()-u}:{})},[bitmap]);
  }catch{postMessage({error:true,...(commit?{job:data.job}:{})})}
 });
}
