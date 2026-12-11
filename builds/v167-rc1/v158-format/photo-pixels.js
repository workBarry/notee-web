export const photoSliders=[
 ['brightness','亮度',-100,100],['contrast','對比度',-100,100],['saturation','飽和度',-100,100],
 ['warmth','色溫',-100,100],['tint','色調',-100,100],['highlights','亮部',-100,100],['shadows','暗部',-100,100],
 ['fade','褪色',0,100],['grayscale','黑白',0,100],['sharpness','銳利度',0,100],['opacity','透明度',0,100,100],
];
export const fullCrop=()=>[0,0,1,1];
export const effectStyles=new Set(['mosaic','blur']);
export const clamp=(x,l,r)=>Math.max(l,Math.min(r,x));
const specs=new Map(photoSliders.map(([id,_,lo,hi,start=0])=>[id,{lo,hi,start}]));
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
 while(rasterCache.size&&cacheBytes+bytes>24*1024*1024){
  const first=rasterCache.keys().next().value,old=rasterCache.get(first);
  cacheBytes-=old.width*old.height*4;rasterCache.delete(first);
 }
 rasterCache.set({image,value:key},canvas);cacheBytes+=bytes;return canvas;
}
function tonePixels(ctx,w,h,e){
 const data=ctx.getImageData(0,0,w,h),d=data.data;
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
function stylize(source,kind,strength){
 const {width:w,height:h}=source,amount=clamp(Math.round(strength*w*(kind==='mosaic'?.48:.28)),5,56);
 const reduced=makeLayer(Math.max(1,Math.ceil(w/amount)),Math.max(1,Math.ceil(h/amount)));
 const small=reduced.getContext('2d');small.imageSmoothingQuality='high';small.drawImage(source,0,0,reduced.width,reduced.height);
 const c=makeLayer(w,h),g=c.getContext('2d');
 g.imageSmoothingEnabled=kind==='blur';g.imageSmoothingQuality='high';g.drawImage(reduced,0,0,w,h);return c;
}
const effectVariant=(image,base,key,{kind,radius})=>{
 const size=clamp(Math.round(radius*base.width*(kind==='mosaic'?.48:.28)),5,56);
 return cached(image,key+'|'+kind+':'+size,()=>stylize(base,kind,radius));
};
const effectTileSize=256,effectTileHalo=3;
function photoEffectTiles(points,radius,w,h){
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
   m.resetTransform();m.clearRect(0,0,mask.width,mask.height);
   m.globalCompositeOperation='source-over';m.strokeStyle=m.fillStyle='#000';m.lineCap=m.lineJoin='round';m.lineWidth=r*2;
   m.translate(-l,-t);m.beginPath();
   const [u,v]=points[0];
   if(points.length>1){m.moveTo(u*w,v*h);for(let i=1;i<points.length;i++)m.lineTo(points[i][0]*w,points[i][1]*h);m.stroke()}
   else{m.arc(u*w,v*h,r,0,Math.PI*2);m.fill()}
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
export function photoSource(image,edit={},effects=[],limit=1600){
 const tone=photoTone(edit);
 const toneKey=limit+':'+JSON.stringify(tone);
 if(!Object.keys(tone).length&&!effects.length)return image;
 const base=photoToneLayer(image,tone,toneKey,limit);
 if(!effects.length)return base;
 const effectKey=toneKey+'|effects|',key=effectKey+JSON.stringify(effects);
 return cached(image,key,()=>{
  const previous=effects.length>1?readCached(image,effectKey+JSON.stringify(effects.slice(0,-1))):null;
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
 let hit=false;
 for(const effect of paths){
  if(!effect.points.length)continue;
  const {path,dot,bounds:[l,t,r,b]}=photoBrushPath(effect,ar);
  if(r<L||l>R||b<T||t>B)continue;
  hit=true;
  if(dot)mask.fill(path);
  else{mask.lineWidth=effect.radius*2;mask.stroke(path)}
 }
 if(!hit)return;
 mask.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);
 out.resetTransform();
 if(replace){out.globalCompositeOperation='destination-out';out.drawImage(pair[1],0,0)}
 mask.globalCompositeOperation='source-in';mask.drawImage(raster,x,y,w,h);
 out.globalCompositeOperation=replace?'lighter':'source-atop';out.drawImage(pair[1],0,0);
 };
 overlay(src,effects,true);
 if(live){
  mask.resetTransform();mask.clearRect(0,0,W,H);mask.globalCompositeOperation='source-over';
  mask.setTransform(t.a,t.b,t.c,t.d,t.e-left,t.f-top);
  overlay(live.raster,[live.effect],false);
 }
 g.resetTransform();g.drawImage(pair[0],left,top);
}
export function drawPhoto(g,image,rect,edit,effects,preview=null,live=null){
 const src=preview??photoSource(image,edit,effects);
 g.save();
 const [x,y,r,b]=rect,[l,t,u,v]=edit?.crop??fullCrop(),width=r-x,height=b-y;
 g.beginPath();g.rect(x+l*width,y+t*height,(u-l)*width,(v-t)*height);g.clip();
 g.globalAlpha*=(edit?.opacity??100)/100;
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
 addEventListener('message',async({data})=>{
  if(data.type==='photo-preview-init'){
   source?.close();source=data.bitmap;postMessage({ready:true});return;
  }
  if(data.type!=='photo-preview'||!source)return;
  try{
   const bitmap=await createImageBitmap(photoSource(source,data.edit,data.effects,data.limit));
   postMessage({bitmap},[bitmap]);
  }catch{postMessage({error:true})}
 });
}
