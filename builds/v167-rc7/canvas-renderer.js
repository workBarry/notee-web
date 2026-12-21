import {createSceneIndex,rectsOverlap} from './scene-index.js';
import {drawPhoto,photoRect} from './photo-pixels.js';
import {viewportTilePlan,VIEWPORT_TILE_EDGE,VIEWPORT_TILE_BLEED} from './viewport-plan.js';
import {rasterBrushPaths,paintRasterBrush} from './raster-brush-engine.js';
export {paintBrushCatalog,penBrushCatalog,isPenBrush,setLiveInk} from './raster-brush-engine.js';
import {vectorMarkPaths,paintVectorMark} from './vector-shape-engine.js';
import {VECTOR_SHAPE,vectorBounds,vectorStrokePad} from './vector-path-engine.js';
export {shapeCatalog,isShape,pathIsClosed,supportsShapeFill,isInsidePaths} from './vector-shape-engine.js';
import {paintTextMark,textExportBounds} from './text-layout-engine.js';
export {markFont,markSize,textFontStyle,textFontOptions,isTextFont,textDecoration,textMetrics,textInkBounds} from './text-layout-engine.js';
function rasterSurface(){return typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas')}
export function loadImage(src){
 if(typeof document==='undefined'){
  const match=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(src);
  if(!match)return Promise.reject(new Error('Invalid raster'));
  const binary=atob(match[2]),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return createImageBitmap(new Blob([bytes],{type:match[1]}));
 }
 return new Promise((ok,no)=>{const image=new Image();image.onload=()=>ok(image);image.onerror=no;image.src=src})}
export function makeThumbnail(image){
 const scale=Math.min(1,144/Math.max(image.naturalWidth,image.naturalHeight)), c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale));
 c.getContext('2d').drawImage(image,0,0,c.width,c.height);return c.toDataURL('image/webp',.8);
}
const strokeWidth=(w,h)=>Math.max(2,Math.min(w,h)*.006);
export const markStrokeWidth=(m,w,h)=>m.drawWidth??(m.kind==='pen'&&Number.isFinite(m.width)?Math.min(64,Math.max(1,m.width)):strokeWidth(w,h));
export function markPaths(m,w,h){
 return m.kind==='pen'?rasterBrushPaths(m,w,h):vectorMarkPaths(m,w,h,markStrokeWidth(m,w,h),strokeWidth(w,h));
}
function drawMark(g,m,w,h){
 const a=m.points?.[0];if(!a)return;
 if(m.kind==='pen')return paintRasterBrush(g,m,w,h,markStrokeWidth(m,w,h));
 if(m.kind==='text')return paintTextMark(g,m,w,h);
 g.save();g.strokeStyle=g.fillStyle=m.color;
 const width=markStrokeWidth(m,w,h);
 paintVectorMark(g,m,w,h,width,strokeWidth(w,h));g.restore();
}
export function paintPenSample(g,brush,width,color,texture=brush==='paint-water'?3:2){
 const {width:w,height:h}=g.canvas;
 const margin=Math.min(.35,Math.max(.1,width/(2*w)+.04));
 const points=Array.from({length:41},(_,i)=>{
  const t=i/40;
  return [margin+t*(1-2*margin),.52-.18*Math.sin(2*Math.PI*(t+.05))];
 });
 g.clearRect(0,0,w,h);drawMark(g,{kind:'pen',brush,width,color,points,texture},w,h);
}
const maskLayers=new WeakMap(),maskRegions=new WeakMap(),compactMaskLayers=new WeakMap();
const COMPACT_MASK_SIDE=192;
const MASK_MEMO_BUDGET=2*1024*1024;
export function createMaskMemoBudget(limit=MASK_MEMO_BUDGET){
 let used=0;
 return {canReserve:bytes=>used+bytes<=limit, reserve:bytes=>{used+=bytes},release:bytes=>{used-=bytes}};
}
function createMaskMemo(budget,ceiling){
 const entries=new Map(),sources=new WeakMap();let bytes=0,nextId=0,scope=null,images=null;
 function clear(){
  for(const c of entries.values())c.width=c.height=0;
  budget.release(bytes);entries.clear();bytes=0;scope=null;images=null;
 }
 function bind(key,map,sameImages){
  if(scope===key&&sameImages(images,map))return;
  clear();scope=key;images=map;
 }
 function key(source,rect,matrix,area,cuts,edit){
  if(cuts.length>16||cuts.reduce((n,c)=>n+(c.points?.length??0),0)>128)return null;
  if(!sources.has(source))sources.set(source,++nextId);
  const signature=JSON.stringify([sources.get(source),matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f,area,rect,cuts.map(({points,radius,restores})=>[points,radius,restores]),edit]);
  return signature.length<=4096?signature:null;
 }
 function capture(key,layer,x,y,w,h){
  const cost=w*h*4;
  // Keep useful entries when the scene is bigger than the budget.
  if(bytes+cost>ceiling||entries.size>=128||!budget.canReserve(cost))return;
  const copy=rasterSurface();copy.width=w;copy.height=h;
  copy.getContext('2d').drawImage(layer,x,y,w,h,0,0,w,h);
  entries.set(key,copy);bytes+=cost;budget.reserve(cost);
 }
 return {clear,bind,key,capture,get:key=>entries.get(key)};
}
const restoreMaskPools=new WeakMap();
function traceCut(c,{points,radius}){
 if(!points?.length||!(radius>0))return;
 c.beginPath();
 if(points.length===1){c.arc(...points[0],radius,0,2*Math.PI);c.fill()}
 else{
  c.lineWidth=radius*2;c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  c.stroke();
 }
}
function applyRestorableCuts(c,cuts){
 const target=c.canvas,transform=c.getTransform();
 let pair=restoreMaskPools.get(target);
 if(!pair){pair=[rasterSurface(),rasterSurface()];restoreMaskPools.set(target,pair)}
 const [combined,single]=pair;
 for(const m of pair){
  if(m.width!==target.width)m.width=target.width;
  if(m.height!==target.height)m.height=target.height;
 }
 const sum=combined.getContext('2d'),scratch=single.getContext('2d');
 sum.resetTransform();sum.clearRect(0,0,combined.width,combined.height);
 for(const cut of cuts){
  const part=cut.restores?.length?scratch:sum;
  if(part===scratch){part.resetTransform();part.clearRect(0,0,single.width,single.height)}
  part.setTransform(transform);part.globalCompositeOperation='source-over';
  part.lineCap=part.lineJoin='round';part.strokeStyle=part.fillStyle='#000';
  traceCut(part,cut);
  if(part===scratch){
   part.globalCompositeOperation='destination-out';
   for(const restored of cut.restores)traceCut(part,restored);
   sum.resetTransform();sum.drawImage(single,0,0);
  }
 }
 c.save();c.resetTransform();c.drawImage(combined,0,0);c.restore();
}

function withCuts(g,cuts,draw,contentRect=null,compactPhotoMasks=false,maskMemo=null,source=null,edit=null){
 if(!cuts?.length){draw(g);return}
 const matrix=g.getTransform();
 const W=g.canvas.width,H=g.canvas.height;
 let x=0,y=0,w=W,h=H;
 if(contentRect){
  const [l,t,r,b]=transformRect([matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f],contentRect);
  const sx=Math.max(0,Math.floor(l)-4),sy=Math.max(0,Math.floor(t)-4);
  const sw=Math.min(W,Math.ceil(r)+4)-sx,sh=Math.min(H,Math.ceil(b)+4)-sy;
  if(sw<=0||sh<=0)return;
  if(sw*sh<W*H*.6){x=sx;y=sy;w=Math.min(W-x,Math.ceil(sw/16)*16);h=Math.min(H-y,Math.ceil(sh/16)*16)}
 }
 // Keep the original raster origin for clipped, transformed and subpixel images.
 const compact=compactPhotoMasks&&!!contentRect&&w<=COMPACT_MASK_SIDE&&h<=COMPACT_MASK_SIDE&&
   x>0&&y>0&&x+w<W&&y+h<H&&matrix.a===1&&matrix.d===1&&matrix.b===0&&matrix.c===0&&
   Number.isInteger(matrix.e)&&Number.isInteger(matrix.f)&&
   contentRect.every(v=>Math.abs(v-Math.round(v))<1e-9);
 let key=null;
 if(maskMemo&&source&&contentRect&&!compact&&w*h<W*H&&w*h*4<=64*1024){
  key=maskMemo.key(source,contentRect,matrix,[x,y,w,h],cuts,edit);
  const cached=key&&maskMemo.get(key);
  if(cached){g.save();g.resetTransform();g.drawImage(cached,x,y);g.restore();return}
 }
 const pool=compact?compactMaskLayers:maskLayers;
 const width=compact?COMPACT_MASK_SIDE:W,height=compact?COMPACT_MASK_SIDE:H;
 let layer=pool.get(g.canvas);
 if(!layer){layer=rasterSurface();pool.set(g.canvas,layer)}
 const changedSize=layer.width!==width||layer.height!==height;
 if(layer.width!==width)layer.width=width;
 if(layer.height!==height)layer.height=height;
 const c=layer.getContext('2d'),limited=w*h<W*H,prior=maskRegions.get(layer);
 c.resetTransform();
 if(!changedSize){
  if(compact)c.clearRect(0,0,width,height);
  else if(limited&&prior)c.clearRect(...prior);
  else c.clearRect(0,0,W,H);
 }
 maskRegions.set(layer,limited?[x,y,w,h]:null);
 if(compact)c.setTransform(1,0,0,1,matrix.e-x,matrix.f-y);
 else c.setTransform(matrix);
 draw(c);
 c.globalCompositeOperation='destination-out';
 c.strokeStyle=c.fillStyle='#000';c.lineCap=c.lineJoin='round';
 if(cuts.some(cut=>cut.restores?.length))applyRestorableCuts(c,cuts);
 else for(const cut of cuts)traceCut(c,cut);
 c.globalCompositeOperation='source-over';
 if(key)maskMemo.capture(key,layer,x,y,w,h);
 g.save();g.resetTransform();
 if(limited)g.drawImage(layer,compact?0:x,compact?0:y,w,h,x,y,w,h);else g.drawImage(layer,0,0);
 g.restore();
}
// Canvas-space 2D transforms use the same coefficient order as CanvasRenderingContext2D.
export function composeTransforms([a,b,c,d,e,f],[g,h,i,j,k,l]){
 return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}
export function transformPoint(m,[x,y]){
 if(!m)return [x,y];
 const [a,b,c,d,e,f]=m;return [a*x+c*y+e,b*x+d*y+f];
}
export function untransformPoint(m,[x,y]){
 if(!m)return [x,y];
 const [a,b,c,d,e,f]=m,det=a*d-b*c;
 return [(d*(x-e)-c*(y-f))/det,(-b*(x-e)+a*(y-f))/det];
}
export function transformRect(m,rect){
 if(!m||!rect)return rect;
 const [l,t,r,b]=rect,p=[[l,t],[r,t],[r,b],[l,b]].map(x=>transformPoint(m,x));
 return [Math.min(...p.map(x=>x[0])),Math.min(...p.map(x=>x[1])),Math.max(...p.map(x=>x[0])),Math.max(...p.map(x=>x[1]))];
}
export function reframeTransform(m,k,x,y){
 if(!m)return {};
 const [a,b,c,d,e,f]=m;
 return {transform:[a,b,c,d,k*e+x-a*x-c*y,k*f+y-b*x-d*y]};
}
export function* leafMarks(marks){for(const m of marks)if(m.kind==='group')yield* leafMarks(m.members);else yield m}
export function paint(g,b,im,extra,replace=null,localPhotoMasks=false){
 g.clearRect(0,0,b.w,b.h);
 paintContent(g,b,im,b.marks,extra,replace,localPhotoMasks);
}
export function paintLocalPhotoMasks(g,b,im,extra,replace){paint(g,b,im,extra,replace,true)}
const effectRasters=new Map();
let effectRasterBytes=0;
function drawInkEffects(ctx,mark,b,draw){
 if(!mark.inkEffects?.length){draw(ctx);return}
 const key=b.w+':'+b.h;
 let entry=effectRasters.get(mark);
 if(entry){effectRasters.delete(mark);effectRasterBytes-=entry.bytes}
 if(entry?.key!==key){
  // Use the object's local coordinates, so effects follow subsequent moves and rotation.
  const bounds=scenePaintBounds(ctx,b,{...mark,transform:null});
  if(!bounds){draw(ctx);return}
  const [l,t,r,z]=bounds,w=r-l,h=z-t;
  const density=Math.min(1,768/Math.max(w,h));
  if(!(density>0&&w>0&&h>0)){draw(ctx);return}
  const W=Math.ceil(w*density),H=Math.ceil(h*density);
  const make=(x=W,y=H)=>{const c=rasterSurface();c.width=x;c.height=y;return c};
  const original=make(),target=make(),mask=make();
  const g=original.getContext('2d');g.setTransform(density,0,0,density,-l*density,-t*density);draw(g);
  const dest=target.getContext('2d'),m=mask.getContext('2d');
  dest.drawImage(original,0,0);
  for(const e of mark.inkEffects){
   const step=Math.min(56,Math.max(3,Math.round(e.radius*density*(e.kind==='mosaic'?.9:.65))));
   const reduced=make(Math.ceil(W/step),Math.ceil(H/step)),s=reduced.getContext('2d');
   s.imageSmoothingQuality='high';s.drawImage(original,0,0,reduced.width,reduced.height);
   m.resetTransform();m.clearRect(0,0,W,H);m.globalCompositeOperation='source-over';
   m.setTransform(density,0,0,density,-l*density,-t*density);
   m.beginPath();m.lineCap=m.lineJoin='round';m.lineWidth=e.radius*2;
   const first=e.points[0];if(!first)continue;
   if(e.points.length===1){m.arc(...first,e.radius,0,2*Math.PI);m.fill()}
   else{m.moveTo(...first);for(let i=1;i<e.points.length;i++)m.lineTo(...e.points[i]);m.stroke()}
   dest.globalCompositeOperation='destination-out';dest.drawImage(mask,0,0);
   m.resetTransform();m.globalCompositeOperation='source-in';
   m.imageSmoothingEnabled=e.kind==='blur';m.imageSmoothingQuality='high';m.drawImage(reduced,0,0,W,H);
   dest.globalCompositeOperation='lighter';dest.drawImage(mask,0,0);
  }
  entry={key,target,l,t,w:W/density,h:H/density,bytes:W*H*4};
 }
 while(effectRasters.size&&(effectRasterBytes+entry.bytes>12*1024*1024||effectRasters.size>=24)){
  const [old,value]=effectRasters.entries().next().value;effectRasters.delete(old);effectRasterBytes-=value.bytes;
 }
 effectRasters.set(mark,entry);effectRasterBytes+=entry.bytes;
 ctx.drawImage(entry.target,entry.l,entry.t,entry.w,entry.h);
}
function paintContent(g,b,im,marks,extra=null,replace=null,localPhotoMasks=false,compactPhotoMasks=false,maskMemo=null){
 const images=im?.layers instanceof Map?im:null;
 if(images)im=images.base;
 if(im&&!b.imageHidden)withCuts(g,b.imageCuts,c=>{
  const base=b.baseEffectPreview;
  if(base)drawPhoto(c,im,[0,0,b.w,b.h],base.photoEdit,base.photoEffects,null,base.livePhotoEffect);
  else c.drawImage(im,0,0,b.w,b.h);
 });
 const draw=(ctx,m)=>{
  if(m.kind==='group'){withCuts(ctx,m.cuts,c=>drawInkEffects(c,m,b,d=>{for(const child of m.members)mark(d,child)}));return}
  if(m.kind==='image'){
   const image=images?.layers.get(m.asset);
   if(!image)return;
   const r=photoRect(m,b.w,b.h,true),eligible=localPhotoMasks&&ctx===g&&!m.photoEffects?.length&&!m.livePhotoEffect&&!m.photoEdit?.perspectiveX&&!m.photoEdit?.perspectiveY;
   withCuts(ctx,m.cuts,c=>drawPhoto(c,image,r,m.photoEdit,m.photoEffects,null,m.livePhotoEffect),eligible?r:null,compactPhotoMasks,maskMemo,image,m.photoEdit);
   return;
  }
  withCuts(ctx,m.cuts,c=>drawInkEffects(c,m,b,d=>drawMark(d,m,b.w,b.h)));
 };
 const mark=(ctx,m)=>{
  if(!m.transform){draw(ctx,m);return}
  ctx.save();ctx.transform(...m.transform);
  try{draw(ctx,m)}finally{ctx.restore()}
 };
 for(const m of marks){
  if(m===replace){if(extra)mark(g,extra);extra=null}else mark(g,m);
 }
 if(extra)mark(g,extra);
}
// Repaint a small device-pixel rectangle without allocating a full-size mask per frame.
export function createPatchPainter(){
 const patches=new WeakMap();
 return function repaint(g,board,images,bounds,query){
  const t=g.getTransform(),{width,height}=g.canvas;
  const [x,y,r,b]=bounds;
  const l=Math.max(0,Math.floor(x*t.a+t.e)-3),top=Math.max(0,Math.floor(y*t.d+t.f)-3);
  const right=Math.min(width,Math.ceil(r*t.a+t.e)+3),bottom=Math.min(height,Math.ceil(b*t.d+t.f)+3);
  const w=right-l,h=bottom-top;
  if(!(w>0&&h>0))return;
  let patch=patches.get(g.canvas);
  if(!patch){patch=rasterSurface();patches.set(g.canvas,patch)}
  // Reuse a small backing buffer across nearby samples rather than resizing it every frame.
  const bucket=n=>Math.min(4096,Math.max(n,Math.ceil(n/32)*32));
  if(patch.width!==bucket(w))patch.width=bucket(w);
  if(patch.height!==bucket(h))patch.height=bucket(h);
  const c=patch.getContext('2d');
  c.resetTransform();c.clearRect(0,0,patch.width,patch.height);
  c.setTransform(t.a,0,0,t.d,t.e-l,t.f-top);
  const region=[(l-t.e)/t.a,(top-t.f)/t.d,(right-t.e)/t.a,(bottom-t.f)/t.d];
  const source=region[0]>=board.w||region[2]<=0||region[1]>=board.h||region[3]<=0?{...board,imageHidden:true}:board;
  paintContent(c,source,images,query(region,Math.min(t.a,t.d)));
  g.save();g.resetTransform();g.clearRect(l,top,w,h);g.drawImage(patch,0,0,w,h,l,top,w,h);g.restore();
 }
}
export function createLayerPatchPainter(){
 let buffer=null;
 function clear(){
  if(!buffer)return;
  for(const pool of [maskLayers,compactMaskLayers]){const scratch=pool.get(buffer);if(scratch){scratch.width=scratch.height=0;pool.delete(buffer)}}
  buffer.width=buffer.height=0;buffer=null;
 }
 function render(c,b,im,old,region,density,moved){
 if(!old||old.board!==b||old.asset!==b.asset||old.hidden!==b.imageHidden||old.cuts!==b.imageCuts||old.effect!==b.baseEffectPreview||
    old.density!==density||old.size[0]!==c.width||old.size[1]!==c.height||['x','y','w','h'].some(k=>old.region[k]!==region[k])||
    old.images?.base!==im?.base||old.images?.layers?.size!==im?.layers?.size||
    (im?.layers&&[...im.layers].some(([k,v])=>old.images.layers.get(k)!==v)))return false;
 if(!moved||moved.kind!=='image'||moved.livePhotoEffect||moved.photoEffects?.length||moved.photoEdit?.perspectiveX||moved.photoEdit?.perspectiveY)return false;
 const before=old.marks,after=b.marks,i=before.indexOf(moved),j=after.indexOf(moved);
 if(i<0||j<0||i===j||before.length!==after.length)return false;
 if(!before.every((item,k)=>k===i||after[k+(i<j?(k>i&&k<=j?-1:0):(k>=j&&k<i?1:0))]===item))return false;
 const g=c.getContext('2d'),t=g.getTransform(),W=c.width,H=c.height;
 if(t.a<=0||t.d<=0||t.b||t.c)return false;
 const bounds=scenePaintBounds(g,b,moved);if(!bounds)return false;
 const [from,to]=[before.indexOf(moved),after.indexOf(moved)];
 const gap=8/Math.min(t.a,t.d);
 const changed=before.slice(Math.min(from,to),Math.max(from,to)+1).filter(m=>m!==moved);
 if(changed.every(m=>{const a=scenePaintBounds(g,b,m);return a&&(a[2]+gap<bounds[0]||a[0]-gap>bounds[2]||a[3]+gap<bounds[1]||a[1]-gap>bounds[3])})){
  return {marks:0,total:after.length,pixels:0,full:W*H,skip:true};
 }
 const [x,y,r,z]=bounds,l=Math.max(0,Math.floor(x*t.a+t.e)-4),top=Math.max(0,Math.floor(y*t.d+t.f)-4),
       right=Math.min(W,Math.ceil(r*t.a+t.e)+4),bottom=Math.min(H,Math.ceil(z*t.d+t.f)+4);
 const w=right-l,h=bottom-top;
 if(w<=0||h<=0)return false;
 if(w*h>W*H*.3)return false;
 const rect=[(l-t.e)/t.a,(top-t.f)/t.d,(right-t.e)/t.a,(bottom-t.f)/t.d];
 const pad=6/Math.min(t.a,t.d);
 const marks=after.filter(mark=>{const a=scenePaintBounds(g,b,mark);return !a||a[0]<=rect[2]+pad&&a[2]>=rect[0]-pad&&a[1]<=rect[3]+pad&&a[3]>=rect[1]-pad});
 if(W*H*4>2*1024*1024||marks.some(m=>m.kind==='group'||m.inkEffects?.length||m.livePhotoEffect))return false;
 if(buffer&&(buffer.width!==W||buffer.height!==H))clear();
 buffer??=rasterSurface();
  if(buffer.width!==W)buffer.width=W;if(buffer.height!==H)buffer.height=H;
  const stage=buffer.getContext('2d');stage.resetTransform();stage.clearRect(0,0,W,H);stage.setTransform(t);
  paintContent(stage,b,im,marks,null,null,true);
  g.save();try{g.resetTransform();g.clearRect(l,top,w,h);g.drawImage(buffer,l,top,w,h,l,top,w,h)}finally{g.restore()}
  return {marks:marks.length,total:after.length,pixels:w*h,full:W*H};
 }
 return {render,clear};
}

// Keep exact draw order while caching the largest unchanged contiguous runs.
export function createPreviewPainter(budget=24*1024*1024){
 const slots=new Map();let bytes=0;
 function release(entry){entry.layer.width=entry.layer.height=0;bytes-=entry.bytes}
 function clear(){for(const entries of slots.values())for(const entry of entries)release(entry);slots.clear()}
 function paintPreview(g,b,images,extra,replace,stable,baseStable,seedStatic=false){
  const {width,height}=g.canvas,layerBytes=width*height*4;
  if(!stable||!layerBytes||layerBytes>budget){paint(g,b,images,extra,replace);return}
  const runs=[];let run=null;
  const add=(mark,fixed)=>{
   if(!run||run.fixed!==fixed){run={fixed,marks:[],base:false};runs.push(run)}
   if(mark)run.marks.push(mark);
  };
  if(!b.imageHidden&&images?.base){add(null,baseStable);run.base=true}
  let pending=extra;
  for(const mark of b.marks){
   if(mark===replace){if(pending)add(pending,false);pending=null}
   else add(mark,stable.has(mark));
  }
  if(pending)add(pending,false);
  const cached=new Set(runs.filter(r=>r.fixed&&(r.base||r.marks.length>=12||r.marks.some(m=>m.kind==='image'||m.kind==='group')))
   .sort((u,v)=>(v.base*32+v.marks.length)-(u.base*32+u.marks.length))
   .slice(0,Math.min(2,Math.floor(budget/layerBytes))));
  if(!cached.size){paint(g,b,images,extra,replace);return}
  const t=g.getTransform(),key=[width,height,b.w,b.h,t.a,t.b,t.c,t.d,t.e,t.f].join('/');
  const base=b.imageCuts;
  const equal=(entry,r)=>entry.key===key&&entry.base===r.base&&(!r.base||entry.image===images?.base&&entry.cuts===base)
   &&entry.images===stable&&entry.marks.length===r.marks.length&&entry.marks.every((m,i)=>m===r.marks[i]);
  const prior=slots.get(g.canvas)||[],used=[];
  const hits=new Map();
  for(const r of cached){const found=prior.find(entry=>equal(entry,r));if(found)hits.set(r,found)}
  const keep=new Set(hits.values());
  for(const entry of prior)if(!keep.has(entry))release(entry);
  slots.delete(g.canvas);
  const trim=need=>{
   for(const [surface,entries] of slots){
    if(bytes+need<=budget)break;
    for(const entry of entries)release(entry);slots.delete(surface);
   }
  };
  // Copy the already-rendered base before clearing when a fresh stroke is simply appended.
  const seed=seedStatic&&runs.length===2&&cached.has(runs[0])&&!hits.has(runs[0])?runs[0]:null;
  let seeded=null;
  if(seed){
   trim(layerBytes);
   if(bytes+layerBytes<=budget){
    seeded=document.createElement('canvas');seeded.width=width;seeded.height=height;
    seeded.getContext('2d').drawImage(g.canvas,0,0);
   }
  }
  g.clearRect(0,0,b.w,b.h);
  for(const r of runs){
   const board=r.base?b:{...b,imageHidden:true};
   if(!cached.has(r)){paintContent(g,board,images,r.marks);continue}
   let entry=hits.get(r);
   if(!entry){
    trim(layerBytes);
    if(bytes+layerBytes>budget){paintContent(g,board,images,r.marks);continue}
    const seededLayer=r===seed?seeded:null;
    const layer=seededLayer??document.createElement('canvas');
    if(!seededLayer){
     layer.width=width;layer.height=height;
     const ctx=layer.getContext('2d');ctx.setTransform(t);
     paintContent(ctx,board,images,r.marks);
    }
    entry={layer,bytes:layerBytes,key,base:r.base,image:images?.base,cuts:base,marks:r.marks,images:stable};
    bytes+=layerBytes;
   }
   used.push(entry);
   g.save();g.resetTransform();g.drawImage(entry.layer,0,0);g.restore();
  }
  slots.set(g.canvas,used);
 }
 return {paint:paintPreview,clear};
}
export function contentBounds(g,b,extra=null,replace=null,includeCanvas=true){
 let x=includeCanvas?0:Infinity,y=x,right=includeCanvas?b.w:-Infinity,bottom=includeCanvas?b.h:-Infinity;
 function measure(m,parent){
  const own=m?.transform;
  const matrix=parent&&own?composeTransforms(parent,own):parent??own;
  if(m?.kind==='group'){m.members.forEach(child=>measure(child,matrix));return}
  const includeRect=rect=>{
   const [l,t,r,b]=transformRect(matrix,rect);
   x=Math.min(x,Math.floor(l));y=Math.min(y,Math.floor(t));right=Math.max(right,Math.ceil(r));bottom=Math.max(bottom,Math.ceil(b));
  };
  if(!m?.points?.[0]?.every(Number.isFinite))return;
  if(m.kind==='image'){
   includeRect(photoRect(m,b.w,b.h));
   return;
  }
  if(m.shape===VECTOR_SHAPE){
   const [l,t,r,z]=vectorBounds(m,b.w,b.h),pad=vectorStrokePad(m);
   includeRect([l-pad,t-pad,r+pad,z+pad]);return;
  }
  if(m.kind!=='text'){
   const width=markStrokeWidth(m,b.w,b.h),r=width*(m.kind==='pen'&&m.brush==='square'?Math.SQRT1_2:.5);
   const include=(xx,yy)=>{
    if(!Number.isFinite(xx+yy))return;
    const [tx,ty]=transformPoint(matrix,[xx,yy]);
    x=Math.min(x,Math.floor(tx-r));y=Math.min(y,Math.floor(ty-r));
    right=Math.max(right,Math.ceil(tx+r));bottom=Math.max(bottom,Math.ceil(ty+r));
   };
   for(const p of markPaths(m,b.w,b.h))for(const [xx,yy] of p)include(xx,yy);
   return;
  }
  includeRect(textExportBounds(g,b,m));
 }
 for(const m of b.marks)if(m!==replace)measure(m);
 measure(extra);return {x,y,w:right-x,h:bottom-y};
}

export function scenePaintBounds(g,b,mark){
 if(mark.kind==='group'){
  const boxes=mark.members.map(child=>scenePaintBounds(g,b,child));
  if(!boxes.length||boxes.some(box=>!box))return null;
  const union=boxes.reduce((a,z)=>[Math.min(a[0],z[0]),Math.min(a[1],z[1]),Math.max(a[2],z[2]),Math.max(a[3],z[3])]);
  return transformRect(mark.transform,union);
 }
 const a=contentBounds(g,{w:b.w,h:b.h,marks:[]},mark,null,false);
 if(!Number.isFinite(a.x+a.y+a.w+a.h))return null;
 const pad=(mark.kind==='image'?0:Math.max(4,markStrokeWidth(mark,b.w,b.h)*(mark.kind==='pen'?3:1)))*Math.max(1,...(mark.transform?.slice(0,4).map(Math.abs)??[]));
 return [a.x-pad,a.y-pad,a.x+a.w+pad,a.y+a.h+pad];
}

const hasErasedPixels=m=>!!m&&(m.cuts?.length||m.kind==='group'&&m.members.some(hasErasedPixels));

const emptyErasedFootprint=Object.freeze({bounds:null,containsPoint:()=>false,intersects:()=>false});
function coveredPhotoBounds(rect,cuts){
 // An endpoint's round disk is part of the actual eraser stroke. Accept only
 // when one disk strictly contains the entire raster box with a safety margin.
 const [l,t,r,b]=rect, margin=4*Math.max(1,(Math.max(r-l,b-t)+4)/2048);
 return cuts?.some(({points,radius,restores})=>{
  if(restores?.length)return false;
  const reach=radius-margin;
  if(!(reach>0))return false;
  for(const [x,y] of points??[]){
   const dx=Math.max(Math.abs(x-l),Math.abs(x-r)),dy=Math.max(Math.abs(y-t),Math.abs(y-b));
   if(dx*dx+dy*dy<reach*reach)return true;
  }
  return false;
 })??false;
}

// Interaction geometry only: do not alter the object, its masks, or export bounds.
export function createErasedFootprints({pooled=false}={}){
 const entries=new Map(),imageIds=new WeakMap();
 let nextImageId=0;
 const budget=8*1024*1024,maxEntries=1024;
 const weight=entry=>entry.bits.byteLength+256; // Allow for the record and lookup metadata.
 const sourceId=image=>{let id=imageIds.get(image);if(!id){id=++nextImageId;imageIds.set(image,id)}return id};
 const surface=rasterSurface(),g=surface.getContext('2d',{willReadFrequently:true});

 const canvases=new Map();
 function footprintSurface(W,H,mark){
  // A plain photo paints only within its crop. Bucket dimensions may change
  // the scratch capacity but never the sampled rectangle or its transform.
  if(!pooled||mark?.kind!=='image'||mark.photoEffects?.length||
    mark.photoEdit?.perspectiveX||mark.photoEdit?.perspectiveY||W>256||H>256){
   surface.width=W;surface.height=H;return g;
  }
  const width=Math.ceil(W/32)*32,height=Math.ceil(H/32)*32,key=width+':'+height;
  let c=canvases.get(key);
  if(c)canvases.delete(key);
  else{
   if(canvases.size>=4)canvases.delete(canvases.keys().next().value);
   const layer=rasterSurface();layer.width=width;layer.height=height;
   c=layer.getContext('2d',{willReadFrequently:true});
  }
  canvases.set(key,c);
  c.resetTransform();c.clearRect(0,0,width,height);
  return c;
 }
 let bytes=0;
 return function footprint(b,images,mark,pixelBudget=Infinity,painted=false){
  const key=mark??b.imageCuts??b;
  if(!painted&&(mark?!hasErasedPixels(mark):!b.imageCuts?.length))return;
  // Key by the decoded sources used by this mark, not the board image map.
  // Storing the map would keep every decoded image alive after closing a board.
  const sources=mark?[...leafMarks([mark])].filter(child=>child.kind==='image').map(child=>images?.layers.get(child.asset)):[images?.base];
  if(sources.some(image=>!image))return;
  const signature=sources.map(sourceId).join(',');
  const prior=entries.get(key);
  const match=prior?.signature===signature&&prior.w===b.w&&prior.h===b.h;
  if(prior){entries.delete(key);bytes-=weight(prior)}
  let result=match?prior:null;
  if(!result){
   const rect=mark?scenePaintBounds(g,b,mark):[0,0,b.w,b.h];
   if(!rect)return;
   if((!mark||mark.kind==='image'&&!mark.transform)&&coveredPhotoBounds(rect,mark?mark.cuts:b.imageCuts))return emptyErasedFootprint;
   const [l,t,r,z]=rect,x=Math.floor(l)-1,y=Math.floor(t)-1;
   const w=Math.ceil(r)+1-x,h=Math.ceil(z)+1-y;
   if(!(w>0&&h>0&&Number.isFinite(w+h)))return;
   const scale=Math.min(1,2048/Math.max(w,h));
   const W=Math.max(1,Math.ceil(w*scale)),H=Math.max(1,Math.ceil(h*scale));
   if(W*H>pixelBudget)return;
   const raster=footprintSurface(W,H,mark);
   raster.setTransform(scale,0,0,scale,-x*scale,-y*scale);
   try{paintContent(raster,mark?{...b,imageHidden:true}:b,images,mark?[mark]:[])}
   catch{return}
   let rgba;
   try{rgba=raster.getImageData(0,0,W,H).data}catch{return}
   const bits=new Uint8Array(Math.ceil(W*H/8));
   let minX=W,minY=H,maxX=-1,maxY=-1;
   for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const k=j*W+i;if(!rgba[k*4+3])continue;
    bits[k>>3]|=1<<(k&7);
    if(i<minX)minX=i;if(i>maxX)maxX=i;if(j<minY)minY=j;if(j>maxY)maxY=j;
   }
   const bounds=maxX<0?null:[x+minX/scale,y+minY/scale,x+(maxX+1)/scale,y+(maxY+1)/scale];
   result={signature,w:b.w,h:b.h,bits,bounds,containsPoint([px,py]){
    if(!bounds)return false;
    const i=Math.floor((px-x)*scale),j=Math.floor((py-y)*scale);
    if(i<minX||i>maxX||j<minY||j>maxY)return false;
    const k=j*W+i;return !!(bits[k>>3]&(1<<(k&7)));
   },intersects([l,t,r,bottom]){
    if(!bounds)return false;
    const L=Math.max(minX,Math.floor((l-x)*scale)),R=Math.min(maxX+1,Math.ceil((r-x)*scale));
    const T=Math.max(minY,Math.floor((t-y)*scale)),B=Math.min(maxY+1,Math.ceil((bottom-y)*scale));
    for(let j=T;j<B;j++)for(let i=L;i<R;i++){
     const k=j*W+i;if(bits[k>>3]&(1<<(k&7)))return true;
    }
    return false;
   }};
  }
  while(entries.size&&(bytes+weight(result)>budget||entries.size>=maxEntries)){
   const [old,value]=entries.entries().next().value;entries.delete(old);bytes-=weight(value);
  }
  entries.set(key,result);bytes+=weight(result);
  return result;
 };
}

export function createViewportPainter(budget=12*1024*1024){
 const tile=VIEWPORT_TILE_EDGE,bleed=VIEWPORT_TILE_BLEED,rasterSize=tile+bleed*2,bytes=rasterSize*rasterSize*4;
 const tiles=new Map();
 let indexed=null;
 function release(c){c.width=c.height=0}
 function clear(){for(const {canvas} of tiles.values())release(canvas);tiles.clear();indexed=null;fallback.clear()}
 const fallback=createSceneIndex();
 function prepare(g,b,images){
  fallback.sync(b.marks,mark=>scenePaintBounds(g,b,mark));
  indexed={board:b,images};
 }
 function render(g,b,images,a,dirty,scene=null){
  if(budget<bytes||!(a.w>0&&a.h>0)){paint(g,b,images);return}
  if(indexed&&indexed.board!==b)clear();
  if(!scene&&(dirty||indexed?.board!==b||indexed.images!==images))prepare(g,b,images);
  if(scene)indexed={board:b,images};
  const plan=viewportTilePlan(a,g.canvas.width,g.canvas.height);
  if(!plan){paint(g,b,images);return}
  const {power,scale,size,gutter,x0,x1,y0,y1}=plan;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const wx=x*size,wy=y*size,bounds=[wx-gutter,wy-gutter,wx+size+gutter,wy+size+gutter];
   const index=scene??fallback,key=power+':'+x+':'+y;
   const base=!b.imageHidden&&rectsOverlap(bounds,[0,0,b.w,b.h])?images?.base:null;
   const cuts=base?b.imageCuts:null;
   let entry=tiles.get(key);tiles.delete(key);
   if(entry&&!dirty&&Number.isFinite(index.revision)&&entry.index===index&&entry.revision===index.revision&&entry.images===images&&entry.base===base&&entry.cuts===cuts){
    tiles.set(key,entry);g.drawImage(entry.canvas,bleed,bleed,tile,tile,wx,wy,size,size);continue;
   }
   const marks=index.query(bounds).map(e=>e.mark);
   if(!marks.length&&!base){if(entry)release(entry.canvas);continue;}
   if(entry&&(entry.images!==images||entry.base!==base||entry.cuts!==cuts||entry.marks.length!==marks.length||!entry.marks.every((m,i)=>m===marks[i]))){release(entry.canvas);entry=null}
   if(!entry){
    while((tiles.size+1)*bytes>budget){const oldest=tiles.keys().next().value;release(tiles.get(oldest).canvas);tiles.delete(oldest)}
    const canvas=document.createElement('canvas');canvas.width=canvas.height=rasterSize;
    const ctx=canvas.getContext('2d');ctx.setTransform(scale,0,0,scale,-bounds[0]*scale,-bounds[1]*scale);
    paintContent(ctx,base?b:{...b,imageHidden:true},images,marks);
    entry={canvas,base,cuts,images,marks};
   }
   entry.index=index;entry.revision=index.revision;
   tiles.set(key,entry);g.drawImage(entry.canvas,bleed,bleed,tile,tile,wx,wy,size,size);
  }
 }
 return {render,clear};
}

export function createExpandedPrefixPainter(budget=8*1024*1024,{resumePrime=false,localPhotoMasks=false,compactPhotoMasks=false,memoPhotoMasks=false,memoBudget=null,memoCeiling=MASK_MEMO_BUDGET}={}){
 const maskMemo=memoPhotoMasks?createMaskMemo(memoBudget??createMaskMemoBudget(),memoCeiling):null;
 let slot=null,pending=null;
 const cancelPrime=()=>{
  if(!pending)return;
  cancelIdleCallback(pending.handle);
  pending.layer.width=pending.layer.height=0;pending=null;
 };
 const clear=()=>{
  cancelPrime();
  if(slot){slot.layer.width=slot.layer.height=0;slot=null}
 };
 const identicalImages=(map,b)=>map===b||!!(map&&b&&map.base===b.base&&map.layers.size===b.layers.size&&
  [...map.layers].every(([key,image])=>b.layers.get(key)===image));
 function render(g,b,images,extra,replace){
  const {width,height}=g.canvas,count=b.marks.length-8;
  if(extra||replace||count<64||width*height*4>budget){clear();paint(g,b,images,extra,replace);return}
  const t=g.getTransform();
  const phase=[width,height,t.a,t.b,t.c,t.d,t.e,t.f,b.w,b.h].join(':');
  maskMemo?.bind(b.id+'|'+phase,images,identicalImages);
  const valid=slot?.board===b&&slot.phase===phase&&slot.hidden===b.imageHidden&&slot.cuts===b.imageCuts&&
   slot.count===count&&identicalImages(slot.images,images)&&slot.marks.every((mark,index)=>mark===b.marks[index]);
  if(!valid&&resumePrime&&pending?.at>0&&pending.board===b&&pending.phase===phase&&
   pending.hidden===b.imageHidden&&pending.cuts===b.imageCuts&&pending.baseEffect===b.baseEffectPreview&&
   identicalImages(pending.images,images)&&pending.at<=count&&
   pending.marks.slice(0,pending.at).every((mark,index)=>mark===b.marks[index])){
   // Reclaim only the verified, already-painted prefix; nothing async presents pixels.
   const {layer,target,at,handle}=pending;
   pending=null;cancelIdleCallback(handle);
   const marks=b.marks.slice(0,count);
   paintContent(target,{...b,imageHidden:true},images,marks.slice(at),null,null,localPhotoMasks,compactPhotoMasks,maskMemo);
   slot={board:b,images,layer,phase,count,marks,hidden:b.imageHidden,cuts:b.imageCuts};
  }else if(!valid){
   clear();
   const layer=rasterSurface();layer.width=width;layer.height=height;
   const target=layer.getContext('2d');target.setTransform(t);
   const marks=b.marks.slice(0,count);
   paintContent(target,b,images,marks,null,null,localPhotoMasks,compactPhotoMasks,maskMemo);
   slot={board:b,images,layer,phase,count,marks,hidden:b.imageHidden,cuts:b.imageCuts};
  }
  // Copy the ordered prefix onto transparent pixels without resampling or
  // flattening the foreground into a separate translucent intermediate layer.
  g.save();g.resetTransform();g.clearRect(0,0,width,height);g.drawImage(slot.layer,0,0);g.restore();
  paintContent(g,{...b,imageHidden:true},images,b.marks.slice(count),null,null,localPhotoMasks,compactPhotoMasks,maskMemo);
 }
 function prime(g,b,images,current){
  // Warm an offscreen prefix only; no delayed work can paint either visible canvas.
  if(typeof requestIdleCallback!=='function'||typeof cancelIdleCallback!=='function'||!images)return;
  const {width,height}=g.canvas,count=b.marks.length-8,t=g.getTransform();
  if(count<64||count>512||!width||!height||width*height*4>budget)return;
  const phase=[width,height,t.a,t.b,t.c,t.d,t.e,t.f,b.w,b.h].join(':');
  maskMemo?.bind(b.id+'|'+phase,images,identicalImages);
  if(slot?.board===b&&slot.phase===phase&&slot.hidden===b.imageHidden&&slot.cuts===b.imageCuts&&
   slot.count===count&&identicalImages(slot.images,images)&&slot.marks.every((mark,index)=>mark===b.marks[index]))return;
  clear();
  const layer=rasterSurface(),marks=b.marks.slice(0,count),hidden=b.imageHidden,cuts=b.imageCuts;
  const job=pending={layer,handle:0,at:0,target:null,board:b,images,phase,marks,hidden,cuts,baseEffect:b.baseEffectPreview};
  const remaining={...b,imageHidden:true};
  const queue=()=>{job.handle=requestIdleCallback(slice)};
  function slice(deadline){
   if(pending!==job)return;
   if(!current()||width!==g.canvas.width||height!==g.canvas.height){cancelPrime();return}
   const start=performance.now();
   if(deadline.timeRemaining()>3&&!job.target){
    layer.width=width;layer.height=height;job.target=layer.getContext('2d');job.target.setTransform(t);
    paintContent(job.target,b,images,[]);
   }
   while(job.target&&job.at<count&&deadline.timeRemaining()>3&&performance.now()-start<3){
    paintContent(job.target,remaining,images,[marks[job.at++]],null,null,localPhotoMasks,compactPhotoMasks,maskMemo);
   }
   if(job.at<count)queue();
   else{pending=null;slot={board:b,images,layer,phase,count,marks,hidden,cuts}}
  }
  queue();
 }
 return {render,clear,prime,cancelPrime,clearMaskMemo:()=>maskMemo?.clear()};
}

export function paintExpanded(c,b,im,a,extra=null,replace=null,density=1,render=paint,maxSide=4096){
 const scale=Math.min(density,maxSide/Math.max(a.w,a.h));
 const w=Math.max(1,Math.ceil(a.w*scale)),h=Math.max(1,Math.ceil(a.h*scale));
 if(c.width!==w)c.width=w;
 if(c.height!==h)c.height=h;
 const g=c.getContext('2d');
 g.setTransform(w/a.w,0,0,h/a.h,-a.x*w/a.w,-a.y*h/a.h);
 g.clearRect(a.x,a.y,a.w,a.h);
 render(g,b,im,extra,replace);
}
export async function loadBoardImages(b,assets){
 const data=typeof assets==='string'?assets:assets?.[b.asset];
 const keys=[...new Set([...leafMarks(b.marks)].filter(m=>m.kind==='image').map(m=>m.asset))];
 const [base,layers]=await Promise.all([
  data&&!b.imageHidden?loadImage(data):null,
  Promise.all(keys.filter(key=>assets?.[key]).map(async key=>[key,await loadImage(assets[key])]))
 ]);
 return {base,layers:new Map(layers)};
}
export const NATIVE_PNG_EDGE_LIMIT=8192;
export const NATIVE_PNG_PIXEL_LIMIT=7680*4320;
export function nativePngFits(w,h){
 return Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0&&
  w<=NATIVE_PNG_EDGE_LIMIT&&h<=NATIVE_PNG_EDGE_LIMIT&&w*h<=NATIVE_PNG_PIXEL_LIMIT;
}
export async function renderSnapshot(b,data,maxSide=4096,{nativeSize=false}={}){
 const c=rasterSurface(),bounds=contentBounds(c.getContext('2d'),b);
 // Never silently resize an explicitly native export. Reject before decoding assets.
 if(nativeSize&&!nativePngFits(bounds.w,bounds.h))throw new RangeError('Native PNG pixel limit');
 const im=await loadBoardImages(b,data);
 const density=nativeSize?1:Math.min(1,maxSide/Math.max(bounds.w,bounds.h));
 paintExpanded(c,b,im,bounds,null,null,density,paint,nativeSize?NATIVE_PNG_EDGE_LIMIT:4096);return c;
}
export function renderPngInWorker(board,assets,area=null,{maxSide=4096,signal,nativeSize=false}={}){
 if((nativeSize&&area)||signal?.aborted||typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function')return Promise.resolve(null);
 return new Promise(resolve=>{
  let worker,timer,settled=false;
  const abort=()=>done(null);
  const done=blob=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();resolve(blob??null)};
  signal?.addEventListener('abort',abort,{once:true});
  try{
   worker=new Worker(import.meta.url,{type:'module'});
   worker.onmessage=({data})=>done(data.blob);
   worker.onerror=()=>done(null);worker.onmessageerror=()=>done(null);
   timer=setTimeout(()=>done(null),nativeSize?45000:15000);
   const keys=new Set([board.asset,...[...leafMarks(board.marks)].filter(m=>m.kind==='image').map(m=>m.asset)]);
   const used=Object.fromEntries([...keys].filter(key=>typeof key==='string'&&Object.hasOwn(assets??{},key)).map(key=>[key,assets[key]]));
   worker.postMessage({type:'board-png',board,assets:used,area,maxSide,nativeSize});
  }catch{done(null)}
 });
}
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope){
 // Isolated editor-frame experiment. Export and the live editor do not opt in.
 if(new URL(import.meta.url).searchParams.has('board-frame-probe')){
  let resident=new Map();
  addEventListener('message',({data})=>{
   const {type,id}=data??{};
   try{
    if(type==='frame-sources'){
     const entries=data.sources;
     if(!Array.isArray(entries)||entries.length>2||entries.some(entry=>!Array.isArray(entry)||typeof entry[0]!=='string'||!(entry[1] instanceof ImageBitmap))||
        entries.reduce((n,[,bitmap])=>n+bitmap.width*bitmap.height,0)>2*7680*4320||
        new Set(entries.map(([key])=>key)).size!==entries.length){
      for(const entry of Array.isArray(entries)?entries:[])entry?.[1]?.close?.();
      throw Error('source budget');
     }
     for(const bitmap of resident.values())bitmap.close();
     resident=new Map(entries);postMessage({id,ready:true});return;
    }
    if(type!=='board-frame')return;
    const {board}=data;
    if(!board||!Number.isInteger(board.w)||!Number.isInteger(board.h)||board.w<1||board.h<1||board.w>2048||board.h>2048||!Array.isArray(board.marks))throw Error('frame budget');
    const c=new OffscreenCanvas(board.w,board.h),start=performance.now();
    paint(c.getContext('2d'),board,{base:resident.get(board.asset)??null,layers:resident});
    const bitmap=c.transferToImageBitmap();
    postMessage({id,bitmap,work:performance.now()-start},[bitmap]);
   }catch(error){postMessage({id,error:String(error)})}
  });
 }

 addEventListener('message',async({data})=>{
  if(data.type!=='board-png')return;
  let c;
  try{
   const {board,assets,area,maxSide,nativeSize}=data;
   if(area&&nativeSize)throw new Error('Native selection export is not supported');
   c=area?new OffscreenCanvas(1,1):await renderSnapshot(board,assets,maxSide,{nativeSize});
   if(area)paintExpanded(c,board,await loadBoardImages(board,assets),area);
   postMessage({blob:await c.convertToBlob({type:'image/png'})});
  }catch(error){postMessage({blob:null,error:String(error)})}
  finally{if(c)c.width=c.height=1;}
 });
}
