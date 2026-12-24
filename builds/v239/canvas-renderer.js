import {usableStretchOps,drawStretchOps,stretchedBounds,stretchRenderSegments,compactStretchState} from './stretch-engine.js';
import {createSceneIndex,rectsOverlap} from './scene-index.js';
import {drawPhoto,photoRect,withPhotoOverviewSampling} from './photo-pixels.js';
import {viewportTilePlan,VIEWPORT_TILE_EDGE,VIEWPORT_TILE_BLEED} from './viewport-plan.js';
import {rasterBrushPaths,paintRasterBrush} from './raster-brush-engine.js';
export {paintBrushCatalog,penBrushCatalog,isPenBrush,setLiveInk} from './raster-brush-engine.js';
import {vectorMarkPaths,paintVectorMark,simpleShapeBounds} from './vector-shape-engine.js';
import {VECTOR_SHAPE,vectorBounds,vectorStrokePad,linearVectorBounds,fillVectorPath,linearStrokeGrid} from './vector-path-engine.js';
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
// Keep a legacy-readable fallback, while the new renderer preserves the thinner stroke.
export function strokeWidthFields(value){
 const width=Math.max(1e-9,Math.min(1e6,value));
 return {drawWidth:Math.max(1,Math.min(64,width)),subpixelWidth:width<1?width:undefined,extendedWidth:width>64?width:undefined};
}
export const markStrokeWidth=(m,w,h)=>m.drawWidth===64&&Number.isFinite(m.extendedWidth)&&m.extendedWidth>64&&m.extendedWidth<=1e6?m.extendedWidth:
 m.drawWidth===1&&Number.isFinite(m.subpixelWidth)&&m.subpixelWidth>0&&m.subpixelWidth<1?m.subpixelWidth:
 m.drawWidth??(m.kind==='pen'&&Number.isFinite(m.width)?Math.min(64,Math.max(1,m.width)):strokeWidth(w,h));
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
export function paintPenSample(g,brush,width,color,texture=brush==='paint-water'?3:2,logicalSize=null){
 const [w,h]=logicalSize??[g.canvas.width,g.canvas.height];
 const margin=Math.min(.35,Math.max(.1,width/(2*w)+.04));
 const points=Array.from({length:41},(_,i)=>{
  const t=i/40;
  return [margin+t*(1-2*margin),.5-Math.max(0,Math.min(.18,(h-width-5)/(2*h)))*Math.sin(2*Math.PI*(t+.05))];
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
  const signature=JSON.stringify([sources.get(source),matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f,area,rect,cuts.map(({points,radius,restores,brushAxes,brushClip})=>[points,radius,restores,brushAxes,brushClip]),edit]);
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

export function validCutAxes(a){
 if(!Array.isArray(a)||a.length!==4||!a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e12))return false;
 const [x,y,z,w]=a,det=x*w-y*z;
 return Number.isFinite(det)&&Math.abs(det)>1e-18;
}

const cutCross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const cutArea=p=>p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-a[1]*b[0]},0);
function clipCutPolygon(points,bound,pad=0){
 const sign=Math.sign(cutArea(bound));if(!sign)return [];
 let out=points;
 for(let i=0;i<bound.length&&out.length;i++){
  const a=bound[i],b=bound[(i+1)%bound.length],margin=pad*Math.hypot(b[0]-a[0],b[1]-a[1]);
  const side=p=>sign*cutCross(a,b,p)+margin;
  const prev=out;out=[];
  let p=prev.at(-1),t=side(p);
  for(const q of prev){
   const u=side(q);
   if((t<0)!==(u<0)){const f=t/(t-u);out.push([p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f])}
   if(u>=0)out.push(q);
   p=q;t=u;
  }
 }
 return out.length>=3&&Math.abs(cutArea(out))>1e-10?out:[];
}
function cutTriangles(p,anchor){
 const n=p.length,ids=p.map((_,i)=>i),sign=Math.sign(cutArea(p));
 if(!sign||n<3)return [];
 const inside=(a,b,c,x)=>sign*cutCross(a,b,x)>=-1e-8&&sign*cutCross(b,c,x)>=-1e-8&&sign*cutCross(c,a,x)>=-1e-8;
 const convex=ids.every((i)=>sign*cutCross(p[(i+n-1)%n],p[i],p[(i+1)%n])>1e-8);
 if(convex)return Array.from({length:n-2},(_,i)=>[anchor,(anchor+i+1)%n,(anchor+i+2)%n]);
 const result=[];
 while(ids.length>3){
  const ear=ids.findIndex((i,k)=>{
   const a=ids[(k+ids.length-1)%ids.length],b=ids[(k+1)%ids.length];
   return sign*cutCross(p[a],p[i],p[b])>1e-8&&!ids.some(j=>j!==a&&j!==i&&j!==b&&inside(p[a],p[i],p[b],p[j]));
  });
  if(ear<0)return [];
  result.push([ids[(ear+ids.length-1)%ids.length],ids[ear],ids[(ear+1)%ids.length]]);
  ids.splice(ear,1);
 }
 return [...result,ids];
}
function triangleCutTransform([p,q,r],[x,y,z]){
 const [u,v]=[q[0]-p[0],q[1]-p[1]],[w,t]=[r[0]-p[0],r[1]-p[1]],det=u*t-v*w;
 if(Math.abs(det)<1e-10||cutCross(x,y,z)/det<1e-5)return null;
 const [U,V]=[y[0]-x[0],y[1]-x[1]],[W,T]=[z[0]-x[0],z[1]-x[1]];
 const a=(U*t-W*v)/det,b=(V*t-T*v)/det,c=(W*u-U*w)/det,d=(T*u-V*w)/det;
 return [a,b,c,d,x[0]-a*p[0]-c*p[1],x[1]-b*p[0]-d*p[1]];
}
const identityCutTransform=[1,0,0,1,0,0];
export function polygonMaskMesh(before,after,chosenPath,chosenNode,pad){
 const mesh=[];
 for(let i=0;i<before.length;i++){
  const s=before[i],z=after[i];
  const closed=s.length>3&&s[0][0]===s.at(-1)[0]&&s[0][1]===s.at(-1)[1];
  if(closed){
   const p=s.slice(0,-1),q=z.slice(0,-1),parts=cutTriangles(p,i===chosenPath?chosenNode:0);
   const cells=parts.map(ids=>{const from=ids.map(k=>p[k]),to=ids.map(k=>q[k]);return {from,matrix:triangleCutTransform(from,to)}});
   const valid=cells.every(c=>c.matrix)&&Math.abs(cutArea(q))>1e-8;
   for(const {from,matrix} of cells)mesh.push({from,matrix:valid?matrix:identityCutTransform,pad});
   if(parts.length)continue;
  }
  // Open contours have only their stroked band; never let a cut extend beyond it.
  for(let j=0;j<s.length-1;j++){
   const [a,b]=s.slice(j,j+2),[c,d]=z.slice(j,j+2);
   const ux=b[0]-a[0],uy=b[1]-a[1],len=Math.hypot(ux,uy);
   if(len<1e-8)continue;
   const nx=-uy/len*pad,ny=ux/len*pad;
   const from=[[a[0]+nx,a[1]+ny],[a[0]-nx,a[1]-ny],[b[0]-nx,b[1]-ny],[b[0]+nx,b[1]+ny]];
   const vx=d[0]-c[0],vy=d[1]-c[1],h=Math.hypot(vx,vy)||len;
   const to=[c,d,[c[0]-vy/h*pad,c[1]+vx/h*pad]];
   const matrix=pad>0?triangleCutTransform([a,b,from[0]],to):null;
   mesh.push({from,matrix:matrix??identityCutTransform,pad:0});
  }
 }
 return mesh;
}
export function deformShapeCuts(cuts,affine,mesh){
 if(!cuts?.length||!affine&&!mesh?.length)return cuts;
 if(affine)return cuts.map(c=>stretchCutMask(c,affine));
 const result=[];
 for(const cut of cuts){
  const reach=cut.radius*(validCutAxes(cut.brushAxes)?Math.hypot(...cut.brushAxes):1);
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
  for(const [x,y] of cut.points){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)}
  let region=[[l-reach,t-reach],[r+reach,t-reach],[r+reach,b+reach],[l-reach,b+reach]];
  if(validBrushClip(cut.brushClip))region=clipCutPolygon(region,cut.brushClip);
  if(!region.length)continue;
  for(const {from,matrix,pad} of mesh){
   const brushClip=clipCutPolygon(region,from,pad);
   if(brushClip.length)result.push(stretchCutMask({...cut,brushClip},matrix));
   if(result.length>10000)return cuts;
  }
 }
 return result;
}
export function validBrushClip(p){
 return Array.isArray(p)&&p.length>=3&&p.length<=128&&p.every(q=>Array.isArray(q)&&q.length===2&&q.every(Number.isFinite));
}

export function stretchCutMask(cut,[a,b,c,d,e,f]){
 const [u,v,w,z]=cut.brushAxes??[1,0,0,1];
 const brushAxes=[a*u+c*v,b*u+d*v,a*w+c*z,b*w+d*z];
 if(!validCutAxes(brushAxes))return cut;
 const map=([x,y])=>[a*x+c*y+e,b*x+d*y+f];
 return {...cut,brushAxes,points:cut.points.map(map),...(validBrushClip(cut.brushClip)?{brushClip:cut.brushClip.map(map)}:{}),
  ...(cut.restores?{restores:cut.restores.map(s=>stretchCutMask(s,[a,b,c,d,e,f]))}:{})};
}
function traceCut(c,{points,radius,brushAxes,brushClip}){
 if(!points?.length||!(radius>0))return;
 const stretch=validCutAxes(brushAxes),clipped=validBrushClip(brushClip);
 let relative;
 if(stretch||clipped)c.save();
 if(clipped){c.beginPath();c.moveTo(...brushClip[0]);for(const p of brushClip.slice(1))c.lineTo(...p);c.closePath();c.clip()}
 if(stretch){
  const [a,b,u,v]=brushAxes,det=a*v-b*u,[x,y]=points[0];
  relative=([p,q])=>[(v*(p-x)-u*(q-y))/det,(-b*(p-x)+a*(q-y))/det];
  c.transform(a,b,u,v,x,y);
 }
 const at=i=>stretch?relative(points[i]):points[i];
 c.beginPath();
 if(points.length===1){c.arc(...at(0),radius,0,2*Math.PI);c.fill()}
 else{
  c.lineWidth=radius*2;c.moveTo(...at(0));
  for(let i=1;i<points.length;i++)c.lineTo(...at(i));
  c.stroke();
 }
 if(stretch||clipped)c.restore();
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

function withCuts(g,cuts,draw,contentRect=null,compactPhotoMasks=false,maskMemo=null,source=null,edit=null,tightScratch=false){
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
 const tight=tightScratch&&w*h<W*H*.6;
 const pool=compact||tight?compactMaskLayers:maskLayers;
 const width=tight?w:compact?COMPACT_MASK_SIDE:W,height=tight?h:compact?COMPACT_MASK_SIDE:H;
 let layer=pool.get(g.canvas);
 if(!layer){layer=rasterSurface();pool.set(g.canvas,layer)}
 const changedSize=layer.width!==width||layer.height!==height;
 if(layer.width!==width)layer.width=width;
 if(layer.height!==height)layer.height=height;
 const c=layer.getContext('2d'),limited=w*h<W*H,prior=maskRegions.get(layer);
 c.resetTransform();
 if(!changedSize){
  if(compact||tight)c.clearRect(0,0,width,height);
  else if(limited&&prior)c.clearRect(...prior);
  else c.clearRect(0,0,W,H);
 }
 maskRegions.set(layer,limited?[x,y,w,h]:null);
 if(tight)c.setTransform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e-x,matrix.f-y);
 else if(compact)c.setTransform(1,0,0,1,matrix.e-x,matrix.f-y);
 else c.setTransform(matrix);
 draw(c);
 c.globalCompositeOperation='destination-out';
 c.strokeStyle=c.fillStyle='#000';c.lineCap=c.lineJoin='round';
 if(cuts.some(cut=>cut.restores?.length))applyRestorableCuts(c,cuts);
 else for(const cut of cuts)traceCut(c,cut);
 c.globalCompositeOperation='source-over';
 if(key)maskMemo.capture(key,layer,x,y,w,h);
 g.save();g.resetTransform();
 if(limited)g.drawImage(layer,compact||tight?0:x,compact||tight?0:y,w,h,x,y,w,h);else g.drawImage(layer,0,0);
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
export function paintFit(g,b,im){
 g.clearRect(0,0,b.w,b.h);
 paintContent(g,b,im,b.marks,null,null,false,{fitBoxes:true});
}
export function paintLocalPhotoMasks(g,b,im,extra,replace){paint(g,b,im,extra,replace,true)}
const effectRasters=new Map(),effectUses=new WeakMap(),effectStats={hits:0,misses:0,admitted:0,rejected:0,evicted:0};
const effectCacheBudget=12*1024*1024,effectCacheEntries=24;
let effectRasterBytes=0,effectAccess=0;
export const inkEffectCacheStats=()=>({...effectStats,bytes:effectRasterBytes,entries:effectRasters.size});
function removeEffectRaster(mark){
 const entry=effectRasters.get(mark);if(!entry)return;
 effectRasters.delete(mark);effectRasterBytes-=entry.bytes;
}
function effectScore(mark,now){
 const use=effectUses.get(mark);
 return use?use.count>>Math.min(4,now-use.epoch):0;
}
function effectCacheTouch(mark){
 const epoch=Math.floor(++effectAccess/128),count=Math.min(12,effectScore(mark,epoch)+1);
 effectUses.set(mark,{epoch,count});return {epoch,count};
}
function admitEffectRaster(mark,entry,{epoch,count}){
 if(entry.bytes>effectCacheBudget){effectStats.rejected++;return}
 let bytes=effectRasterBytes,n=effectRasters.size;
 const evict=[];
 if(bytes+entry.bytes>effectCacheBudget||n>=effectCacheEntries){
  // A sequential scan of more than 24 objects should not evict every object
  // each frame. Repeatedly visible items outrank one-off arrivals; activity
  // decays so a new area can still warm without growing the cache.
  const priority=[...effectRasters.keys()].map(key=>[key,effectScore(key,epoch)]).sort((a,b)=>a[1]-b[1]);
  for(const [key,score] of priority){
   if(bytes+entry.bytes<=effectCacheBudget&&n<effectCacheEntries)break;
   if(score>=count){effectStats.rejected++;return}
   bytes-=effectRasters.get(key).bytes;n--;evict.push(key);
  }
 }
 for(const key of evict){removeEffectRaster(key);effectStats.evicted++}
 effectRasters.set(mark,entry);effectRasterBytes+=entry.bytes;effectStats.admitted++;
}
function effectPaintRect(e,l,t,s,W,H){
 let x=Infinity,y=Infinity,u=-Infinity,v=-Infinity;
 for(const [p,q] of e.points){x=Math.min(x,p);y=Math.min(y,q);u=Math.max(u,p);v=Math.max(v,q)}
 const pad=e.radius+2/s;
 x=Math.max(0,Math.floor((x-l-pad)*s));y=Math.max(0,Math.floor((y-t-pad)*s));
 u=Math.min(W,Math.ceil((u-l+pad)*s));v=Math.min(H,Math.ceil((v-t+pad)*s));
 if(!(u>x&&v>y))return null;
 return [x,y,u-x,v-y];
}
function drawInkEffects(ctx,mark,b,draw){
 if(!mark.inkEffects?.length){draw(ctx);return}
 const key=b.w+':'+b.h;
 const usage=effectCacheTouch(mark);
 let entry=effectRasters.get(mark);
 if(entry&&entry.key!==key){removeEffectRaster(mark);entry=null}
 if(entry){effectStats.hits++;effectRasters.delete(mark);effectRasters.set(mark,entry)}
 else{
  effectStats.misses++;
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
  let previous=null;
  for(const e of mark.inkEffects){
   if(!e.points?.length)continue;
   const rect=effectPaintRect(e,l,t,density,W,H);
   if(!rect)continue;
   const step=Math.min(56,Math.max(3,Math.round(e.radius*density*(e.kind==='mosaic'?.9:.65))));
   const reduced=make(Math.ceil(W/step),Math.ceil(H/step)),s=reduced.getContext('2d');
   s.imageSmoothingQuality='high';s.drawImage(original,0,0,reduced.width,reduced.height);
   m.resetTransform();if(previous)m.clearRect(...previous);
   previous=rect;m.globalCompositeOperation='source-over';
   m.setTransform(density,0,0,density,-l*density,-t*density);
   m.beginPath();m.lineCap=m.lineJoin='round';m.lineWidth=e.radius*2;
   const first=e.points[0];if(!first)continue;
   if(e.points.length===1){m.arc(...first,e.radius,0,2*Math.PI);m.fill()}
   else{m.moveTo(...first);for(let i=1;i<e.points.length;i++)m.lineTo(...e.points[i]);m.stroke()}
   // The filtered source is still sampled at the original full-layer scale.
   // Limit only integer pixel compositing; do not recrop or resample its inputs.
   const [x,y,w,h]=rect;
   dest.globalCompositeOperation='destination-out';dest.drawImage(mask,x,y,w,h,x,y,w,h);
   m.resetTransform();m.save();m.beginPath();m.rect(x,y,w,h);m.clip();
   m.globalCompositeOperation='source-in';m.imageSmoothingEnabled=e.kind==='blur';m.imageSmoothingQuality='high';
   m.drawImage(reduced,0,0,W,H);m.restore();
   dest.globalCompositeOperation='lighter';dest.drawImage(mask,x,y,w,h,x,y,w,h);
  }
  entry={key,target,l,t,w:W/density,h:H/density,bytes:W*H*4};
  admitEffectRaster(mark,entry,usage);
 }
 ctx.drawImage(entry.target,entry.l,entry.t,entry.w,entry.h);
}
const stretchInkMemo=new WeakMap(),stretchStageBase=new WeakMap();
function stretchInkBounds(ctx,b,m){
 const saved=stretchInkMemo.get(m);if(saved?.w===b.w&&saved?.h===b.h)return saved.rect;
 const raw=contentBounds(ctx,{w:b.w,h:b.h,marks:[]},{...m,transform:undefined,stretchOps:undefined},null,false);
 const rect=Number.isFinite(raw.x+raw.y+raw.w+raw.h)?[raw.x-4,raw.y-4,raw.x+raw.w+4,raw.y+raw.h+4]:null;
 stretchInkMemo.set(m,{w:b.w,h:b.h,rect});return rect;
}
// Share the same conservative source bounds as the exact stretch painter.
export function compactStretchMark(ctx,b,m,nested=false){
 if(!usableStretchOps(m))return m;
 const after=compactStretchState(m,stretchInkBounds(ctx,b,m));
 if(after===m)return m;
 // Whole-board raster dimensions and Fit All are part of the existing
 // public contract. Do not change the exported extent for an optimization.
 const beforeBounds=contentBounds(ctx,{w:b.w,h:b.h,marks:[m]},null,null,!nested),afterBounds=contentBounds(ctx,{w:b.w,h:b.h,marks:[after]},null,null,!nested);
 return JSON.stringify(beforeBounds)===JSON.stringify(afterBounds)?after:m;
}
let activeStretchProxy=null;
export function createStretchProxy(b,items,density){
 const sources=new Set(items.filter(({mark})=>mark?.stretchOps?.filter(o=>o.clip).length>=4).map(({mark})=>mark));
 if(!sources.size)return null;
 const budget=12*1024*1024,entries=new Map(),mapped=new WeakMap();
 let bytes=0,primeFrame=0,primeGeneration=0;
 return {
  map(changes){for(const [from,to] of changes)if(sources.has(from))mapped.set(to,from)},
  use(run){const prior=activeStretchProxy;activeStretchProxy=this;try{return run()}finally{activeStretchProxy=prior}},
  isWarm(){return entries.size===sources.size},
  warm(images,current,ready){
   if(this.isWarm()){ready?.();return}
   if(primeFrame)cancelAnimationFrame(primeFrame);
   const ticket=++primeGeneration,pending=[...sources].filter(m=>!entries.has(m)),scratch=rasterSurface();
   scratch.width=scratch.height=1;
   const g=scratch.getContext('2d');
   let at=0;
   const frame=()=>{
    primeFrame=0;if(ticket!==primeGeneration||!current()||at>=pending.length)return;
    const start=performance.now();
    do{
     const m=pending[at++];
     if(!entries.has(m))paintContent(g,{...b,imageHidden:true},images,[m],null,null,false,{prime:this});
    }while(at<pending.length&&performance.now()-start<5);
    if(at<pending.length)primeFrame=requestAnimationFrame(frame);
    else ready?.();
   };
   primeFrame=requestAnimationFrame(frame);
  },
  lookup(ctx,m,draw,warm=false){
   const before=warm&&sources.has(m)?m:mapped.get(m);if(!before)return null;
   if(entries.has(before))return entries.get(before);
   const original=usableStretchOps(before);
   const ink=stretchInkBounds(ctx,b,before);
   if(!original||!ink){entries.set(before,null);return null}
   const dr=stretchedBounds(ink,original),s=Math.max(.4,Math.min(3,density));
   const x=Math.floor(dr[0]*s)-3,y=Math.floor(dr[1]*s)-3;
   const w=Math.ceil(dr[2]*s)-x+3,h=Math.ceil(dr[3]*s)-y+3;
   const needed=w*h*4;
   if(!(w>0&&h>0&&needed<=budget-bytes&&w<=2048&&h<=2048)){entries.set(before,null);return null}
   const canvas=rasterSurface();canvas.width=w;canvas.height=h;
   const target=canvas.getContext('2d');target.setTransform(s,0,0,s,-x,-y);
   draw(target,before,original,ink);
   const entry={canvas,rect:[x/s,y/s,w/s,h/s],ink:[x/s,y/s,(x+w)/s,(y+h)/s]};
   bytes+=needed;entries.set(before,entry);return entry;
  }
 };
}
function paintContent(g,b,im,marks,extra=null,replace=null,localPhotoMasks=false,options={}){
 const {compactPhotoMasks=false,maskMemo=null,prime=null,fastPreview=false,fitBoxes=false}=options;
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
  const tight=!!(m.cuts?.length&&usableStretchOps(m));
  const ink=tight?stretchInkBounds(ctx,b,m):null;
  withCuts(ctx,m.cuts,c=>drawInkEffects(c,m,b,d=>drawMark(d,m,b.w,b.h)),ink,false,null,null,null,tight);
 };
 const drawHistory=(ctx,m,ops,ink)=>{
  const cuts=m.cuts,history=stretchRenderSegments(ops,cuts,ink);
  if(!history){
   if(fastPreview&&ink&&cuts?.length&&ops.filter(op=>op.clip).length>=3){
    // Build the pre-stretch mask once in local coordinates instead of
    // rasterizing that same cut at every clipped leaf of the stretch history.
    const t=ctx.getTransform(),[l,y,r,bottom]=ink;
    const scale=Math.min(Math.max(Math.hypot(t.a,t.b),Math.hypot(t.c,t.d)),1,512/Math.max(r-l,bottom-y));
    const width=Math.ceil((r-l)*scale)+4,height=Math.ceil((bottom-y)*scale)+4;
    if(scale>0&&width>4&&height>4&&width*height<=270000){
     const source=rasterSurface();source.width=width;source.height=height;
     const local=source.getContext('2d');local.setTransform(scale,0,0,scale,2-l*scale,2-y*scale);
     draw(local,m);
     try{drawStretchOps(ctx,ops,()=>ctx.drawImage(source,l-2/scale,y-2/scale,width/scale,height/scale),ink)}
     finally{source.width=source.height=0}
     return;
    }
   }
   drawStretchOps(ctx,ops,()=>draw(ctx,m),ink);return;
  }
  // Preserve the original stage boundaries and erase/restore order.
  const {parts:segments,baseCuts}=history;
  let staged=stretchStageBase.get(m);
  if(staged?.history!==history){staged={history,base:{...m,cuts:baseCuts}};stretchStageBase.set(m,staged)}
  const {base}=staged;
  const render=(ctx,i)=>{
   if(i<0){draw(ctx,base);return}
   const s=segments[i];
   withCuts(ctx,s.cuts,c=>drawStretchOps(c,s.part,()=>render(c,i-1),s.ink),s.result,false,null,null,null,true);
  };
  render(ctx,segments.length-1);
 };
 const mark=(ctx,m)=>{
  const ops=usableStretchOps(m);
  if(prime){if(ops)prime.lookup(ctx,m,drawHistory,true);return}
  if(!m.transform&&!ops){draw(ctx,m);return}
  ctx.save();if(m.transform)ctx.transform(...m.transform);
  try{
   const proxy=ops&&activeStretchProxy?.lookup(ctx,m,drawHistory);
   if(proxy)drawStretchOps(ctx,[ops.at(-1)],()=>ctx.drawImage(proxy.canvas,...proxy.rect),proxy.ink);
   else if(ops)drawHistory(ctx,m,ops,stretchInkBounds(ctx,b,m));
   else draw(ctx,m);
  }finally{ctx.restore()}
 };
 if(fitBoxes)return paintFitMarks(g,b,mark);
 for(const m of marks){
  if(m===replace){if(extra)mark(g,extra);extra=null}else mark(g,m);
 }
 if(extra)mark(g,extra);
}
// Repaint a small device-pixel rectangle without allocating a full-size mask per frame.
export function queueExactErasePatch(g,board,images,bounds,query,current,present,invalidated,lead=false){
 const t=g.getTransform(),{width,height}=g.canvas;
 if(!(t.a>0&&t.d>0&&!t.b&&!t.c)||![t.a,t.d,t.e,t.f,...bounds].every(Number.isFinite))return null;
 const [x,y,r,b]=bounds;
 const l=Math.max(0,Math.floor(x*t.a+t.e)-3),top=Math.max(0,Math.floor(y*t.d+t.f)-3),
  w=Math.min(width,Math.ceil(r*t.a+t.e)+3)-l,h=Math.min(height,Math.ceil(b*t.d+t.f)+3)-top;
 if(!(w>0&&h>0)||w>2048||h>2048)return null;
 const bucket=n=>Math.ceil(n/32)*32;
 if(bucket(w)*bucket(h)*4>4*1024*1024)return null;
 const region=[(l-t.e)/t.a,(top-t.f)/t.d,(l+w-t.e)/t.a,(top+h-t.f)/t.d];
 const marks=query(region,Math.min(t.a,t.d));
 // Keep the new scheduling path limited to independent vector layers.
 if(marks.some(m=>m.kind!=='shape'||m.inkEffects?.length)||
    marks.filter(m=>m.stretchOps?.filter(o=>o.clip).length>=4).length<2)return null;
 const patch=rasterSurface();patch.width=bucket(w);patch.height=bucket(h);
 const c=patch.getContext('2d');c.setTransform(t.a,0,0,t.d,t.e-l,t.f-top);
 const overlay={...board,imageHidden:true};
 let frame=0,index=0,closed=false;
 const cancel=()=>{if(closed)return;closed=true;if(frame)cancelAnimationFrame(frame);patch.width=patch.height=0};
 const tick=(limit=2)=>{
  frame=0;
  if(!current()){cancel();invalidated();return}
  const time=performance.now();
  for(let done=0;index<marks.length&&done<limit;done++){
   paintContent(c,overlay,images,[marks[index++]]);
   if(performance.now()-time>=4)break;
  }
  if(index<marks.length){frame=requestAnimationFrame(()=>tick());return}
  try{present(patch,l,top,w,h)}finally{cancel()}
 };
 if(lead)queueMicrotask(()=>{if(!closed)tick(1)});
 else frame=requestAnimationFrame(()=>tick());
 return cancel;
}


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
  const cached=new Set(runs.filter(r=>r.fixed&&(seedStatic||r.base||r.marks.length>=12||r.marks.some(m=>m.kind==='image'||m.kind==='group')))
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
  g.save();g.resetTransform();g.clearRect(0,0,width,height);g.restore();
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
  const includeRect=rect=>{
   const [l,t,r,b]=transformRect(matrix,rect);
   x=Math.min(x,Math.floor(l));y=Math.min(y,Math.floor(t));right=Math.max(right,Math.ceil(r));bottom=Math.max(bottom,Math.ceil(b));
  };
  const ops=usableStretchOps(m);
  if(ops){const raw=contentBounds(g,{...b,marks:[]},{...m,transform:undefined,stretchOps:undefined},null,false);if(Number.isFinite(raw.x+raw.y+raw.w+raw.h))includeRect(stretchedBounds([raw.x,raw.y,raw.x+raw.w,raw.y+raw.h],ops));return}
  if(m?.kind==='group'){m.members.forEach(child=>measure(child,matrix));return}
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

export function sceneIndexBounds(g,b,m){
 if(!simpleDetailShape(m))return scenePaintBounds(g,b,m);
 const box=simpleShapeBounds(m,b.w,b.h),width=markStrokeWidth(m,b.w,b.h);
 if(!box||!Number.isFinite(width)||width<=0)return scenePaintBounds(g,b,m);
 const radius=width*.5,pad=Math.max(4,width);
 const left=Math.floor(box[0]-radius),top=Math.floor(box[1]-radius);
 const right=Math.ceil(box[2]+radius),bottom=Math.ceil(box[3]+radius);
 if(!Number.isSafeInteger(left)||!Number.isSafeInteger(top)||!Number.isSafeInteger(right)||
    !Number.isSafeInteger(bottom)||!Number.isSafeInteger(right-left)||!Number.isSafeInteger(bottom-top))return scenePaintBounds(g,b,m);
 box[0]=left-pad;box[1]=top-pad;box[2]=right+pad;box[3]=bottom+pad;
 return box;
}

export function scenePaintBounds(g,b,mark){
 if(mark.kind==='group'&&!usableStretchOps(mark)){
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

const hasErasedPixels=m=>!!m&&(usableStretchOps(m)||m.cuts?.length||m.kind==='group'&&m.members.some(hasErasedPixels));

const emptyErasedFootprint=Object.freeze({bounds:null,containsPoint:()=>false,intersects:()=>false,intersectsDisk:()=>false});
function footprintGrid([l,t,r,z]){
 const x=Math.floor(l)-1,y=Math.floor(t)-1;
 return {x,y,w:Math.ceil(r)+1-x,h:Math.ceil(z)+1-y};
}
function simpleSvgCrossing(b,m,svgJoins){
 const v=m.vector,width=m.vectorStrokeWidth??m.drawWidth;
 const supported=svgJoins?['butt','round'].includes(v.cap)&&['miter','round','bevel'].includes(v.join):
  v.cap==='round'&&v.join==='round';
 return m.filled===true&&v.stroke&&supported&&width>0&&Number.isFinite(width)&&
  !m.transform&&!m.cuts?.length&&!m.inkEffects?.length&&!usableStretchOps(m)&&
  v.commands.length>=4096&&!!linearVectorBounds(m,b.w,b.h);
}
function coveredPhotoBounds(rect,cuts){
 // An endpoint's round disk is part of the actual eraser stroke. Accept only
 // when one disk strictly contains the entire raster box with a safety margin.
 const [l,t,r,b]=rect, margin=4*Math.max(1,(Math.max(r-l,b-t)+4)/2048);
 return cuts?.some(({points,radius,restores,brushAxes})=>{
  if(restores?.length||brushAxes)return false;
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
export function createErasedFootprints({pooled=false,svgJoins=true}={}){
 const entries=new Map(),imageIds=new WeakMap(),boundsEntries=new WeakMap();
 let nextImageId=0;
 const budget=8*1024*1024,maxEntries=1024;
 const weight=entry=>entry.bits.byteLength+256+(entry.stroke?128:0);
 const fillKeys=new WeakMap();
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
 function removeEntry(key){
  const old=entries.get(key);
  if(old){entries.delete(key);bytes-=weight(old)}
 }
 function remember(key,result){
  while(entries.size&&(bytes+weight(result)>budget||entries.size>=maxEntries)){
   removeEntry(entries.keys().next().value);
  }
  entries.set(key,result);bytes+=weight(result);
  return result;
 }
 function footprint(b,images,mark,pixelBudget=Infinity,painted=false,boundsOnly=false){
  const key=mark??b.imageCuts??b;
  if(!painted&&(mark?!hasErasedPixels(mark):!b.imageCuts?.length))return;
  // Key by the decoded sources used by this mark, not the board image map.
  // Storing the map would keep every decoded image alive after closing a board.
  const sources=mark?[...leafMarks([mark])].filter(child=>child.kind==='image').map(child=>images?.layers.get(child.asset)):[images?.base];
  if(sources.some(image=>!image))return;
  const signature=sources.map(sourceId).join(',');
  const metadata=entry=>entry?.signature===signature&&entry.w===b.w&&entry.h===b.h;
  const summary=boundsEntries.get(key);
  if(boundsOnly&&metadata(summary))return summary;
  const cacheBounds=bounds=>{const entry={signature,w:b.w,h:b.h,bounds};boundsEntries.set(key,entry);return entry};
  const prior=entries.get(key);
  const match=metadata(prior);
  if(boundsOnly&&match)return cacheBounds(prior.bounds);
  if(prior)removeEntry(key);
  let result=match?prior:null;
  if(!result){
   const rect=mark?scenePaintBounds(g,b,mark):[0,0,b.w,b.h];
   if(!rect)return;
   if((!mark||mark.kind==='image'&&!mark.transform&&!usableStretchOps(mark))&&coveredPhotoBounds(rect,mark?mark.cuts:b.imageCuts)){
    const entry=cacheBounds(null);return boundsOnly?entry:emptyErasedFootprint;
   }
   const {x,y,w,h}=footprintGrid(rect);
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
   const bits=boundsOnly?null:new Uint8Array(Math.ceil(W*H/8));
   let minX=W,minY=H,maxX=-1,maxY=-1;
   for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const k=j*W+i;if(!rgba[k*4+3])continue;
    if(bits)bits[k>>3]|=1<<(k&7);
    if(i<minX)minX=i;if(i>maxX)maxX=i;if(j<minY)minY=j;if(j>maxY)maxY=j;
   }
   const bounds=maxX<0?null:[x+minX/scale,y+minY/scale,x+(maxX+1)/scale,y+(maxY+1)/scale];
   const summary=cacheBounds(bounds);if(boundsOnly)return summary;
   result={signature,w:b.w,h:b.h,bits,bounds,containsPoint([px,py]){
    if(!bounds)return false;
    const i=Math.floor((px-x)*scale),j=Math.floor((py-y)*scale);
    if(i<minX||i>maxX||j<minY||j>maxY)return false;
    const k=j*W+i;return !!(bits[k>>3]&(1<<(k&7)));
   },intersectsDisk(px,py,radius){
    if(!bounds||!(radius>0))return false;
    const cx=(px-x)*scale,cy=(py-y)*scale,r=radius*scale,rr=r*r;
    const L=Math.max(minX,Math.floor(cx-r)),R=Math.min(maxX,Math.floor(cx+r));
    const T=Math.max(minY,Math.floor(cy-r)),B=Math.min(maxY,Math.floor(cy+r));
    for(let j=T;j<=B;j++){
     const dy=Math.max(j-cy,0,cy-j-1);
     for(let i=L;i<=R;i++){
      const k=j*W+i;if(!(bits[k>>3]&(1<<(k&7))))continue;
      const dx=Math.max(i-cx,0,cx-i-1);if(dx*dx+dy*dy<=rr)return true;
     }
    }
    return false;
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
  if(fillKeys.has(key))removeEntry(fillKeys.get(key));
  return remember(key,result);
 }
 // Share the byte limit, but never return fill-only pixels as a complete footprint.
 function svgMask(b,m,{x,y,w,h}){
  const key=fillKeys.get(m)??{},previous=entries.get(key);
  if(previous)removeEntry(key);
  if(previous?.w===b.w&&previous.h===b.h)return remember(key,previous);
  const raster=footprintSurface(w,h,m);
  raster.setTransform(1,0,0,1,-x,-y);
  raster.fillStyle=m.color;
  fillVectorPath(raster,m,b.w,b.h);
  const rgba=raster.getImageData(0,0,w,h).data;
  const bits=new Uint8Array(Math.ceil(w*h/8));
  for(let i=0;i<w*h;i++)if(rgba[i*4+3])bits[i>>3]|=1<<(i&7);
  const stroke=linearStrokeGrid(m,b.w,b.h,[x,y,x+w,y+h]);
  fillKeys.set(m,key);
  return remember(key,{w:b.w,h:b.h,bits,stroke});
 }
 footprint.svgCrossing=(b,m,broad,[l,t,r,z])=>{
  if(entries.has(m)||!simpleSvgCrossing(b,m,svgJoins)||!broad.every(v=>Math.abs(v)<=1e6))return null;
  const grid=footprintGrid(broad),{x,y,w,h}=grid;
  if(!(w>0&&h>0&&w<=2048&&h<=2048&&w*h<=65536))return null;
  const L=Math.max(0,Math.floor(l-x)),R=Math.min(w,Math.ceil(r-x));
  const T=Math.max(0,Math.floor(t-y)),B=Math.min(h,Math.ceil(z-y));
  if(L>=R||T>=B)return false;
  let mask;
  try{mask=svgMask(b,m,grid)}catch{return null}
  // Source-over strokes cannot remove a filled pixel. Ambiguous edges need the full mask.
  for(let j=T;j<B;j++)for(let i=L;i<R;i++){
   const k=j*w+i;if(mask.bits[k>>3]&(1<<(k&7)))return true;
  }
  return mask.stroke([x+L,y+T,x+R,y+B])?null:false;
 };
 footprint.svgEnvelope=(b,m)=>{
  const prior=entries.get(fillKeys.get(m));
  if(prior?.w!==b.w||prior.h!==b.h||!prior.stroke.envelope)return null;
  return prior.bits.some(Boolean)?prior.stroke.envelope:null;
 };
 // Fit needs only four coordinates, not the full hit-test bitmap.
 footprint.bounds=(b,images,mark,pixelBudget=Infinity)=>footprint(b,images,mark,pixelBudget,false,true);
 return footprint;
}

export function createViewportPainter(budget=12*1024*1024){
 const tile=VIEWPORT_TILE_EDGE,bleed=VIEWPORT_TILE_BLEED,rasterSize=tile+bleed*2,bytes=rasterSize*rasterSize*4;
 const tiles=new Map();
 let indexed=null;
 function release(c){c.width=c.height=0}
 function clear(){for(const {canvas} of tiles.values())release(canvas);tiles.clear();indexed=null;fallback.clear()}
 function setBudget(next){
  if(next===budget)return;
  budget=next;
  while(tiles.size&&tiles.size*bytes>budget){
   const oldest=tiles.keys().next().value;release(tiles.get(oldest).canvas);tiles.delete(oldest);
  }
 }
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
 return {render,clear,setBudget};
}

export function createExpandedPrefixPainter(budget=8*1024*1024,{resumePrime=false,localPhotoMasks=false,compactPhotoMasks=false,memoPhotoMasks=false,memoBudget=null,memoCeiling=MASK_MEMO_BUDGET}={}){
 const maskMemo=memoPhotoMasks?createMaskMemo(memoBudget??createMaskMemoBudget(),memoCeiling):null;
 const maskOptions={compactPhotoMasks,maskMemo};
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
   paintContent(target,{...b,imageHidden:true},images,marks.slice(at),null,null,localPhotoMasks,maskOptions);
   slot={board:b,images,layer,phase,count,marks,hidden:b.imageHidden,cuts:b.imageCuts};
  }else if(!valid){
   clear();
   const layer=rasterSurface();layer.width=width;layer.height=height;
   const target=layer.getContext('2d');target.setTransform(t);
   const marks=b.marks.slice(0,count);
   paintContent(target,b,images,marks,null,null,localPhotoMasks,maskOptions);
   slot={board:b,images,layer,phase,count,marks,hidden:b.imageHidden,cuts:b.imageCuts};
  }
  // Copy the ordered prefix onto transparent pixels without resampling or
  // flattening the foreground into a separate translucent intermediate layer.
  g.save();g.resetTransform();g.clearRect(0,0,width,height);g.drawImage(slot.layer,0,0);g.restore();
  paintContent(g,{...b,imageHidden:true},images,b.marks.slice(count),null,null,localPhotoMasks,maskOptions);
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
    paintContent(job.target,remaining,images,[marks[job.at++]],null,null,localPhotoMasks,maskOptions);
   }
   if(job.at<count)queue();
   else{pending=null;slot={board:b,images,layer,phase,count,marks,hidden,cuts}}
  }
  queue();
 }
 return {render,clear,prime,cancelPrime,clearMaskMemo:()=>maskMemo?.clear()};
}

export function photoFitSample(b,images,area,density){
 // Distant photo scenes receive a single ordered composite, including ordinary
 // annotations. Expensive history/effects keep the established renderer.
 const scale=Math.min(density,4096/Math.max(area.w,area.h));
 if(!(scale>0&&scale<=.05)||!images?.layers?.size||b.imageCuts?.length||b.baseEffectPreview)return 1;
 let photos=0;
 const stack=[...b.marks];
 while(stack.length){
  const m=stack.pop();
  if(m.stretchOps?.length||m.inkEffects?.length)return 1;
  if(m.kind==='group'){for(const child of m.members)stack.push(child);continue}
  if(m.kind==='shape'||m.kind==='text'||m.kind==='pen')continue;
  if(m.kind!=='image'||m.photoEffects?.length||m.livePhotoEffect||m.photoEdit?.perspectiveX||m.photoEdit?.perspectiveY)return 1;
  photos++;
 }
 if(photos<2)return 1;
 const w=Math.ceil(area.w*scale),h=Math.ceil(area.h*scale);
 if(!(w>0&&h>0))return 1;
 // Select by physical output density, not by window mode. Fullscreen may
 // cross the former .012 threshold while still showing a distant scene.
 for(const n of photos>=1024||scale>.012?[2]:[4,2]){
  if(w*n<=4096&&h*n<=4096&&w*h*n*n*4<=32*1024*1024)return n;
 }
 // Oversized overviews use a bounded padded surface on the same global grid.
 return 2;
}

const FIT_SCRATCH_BYTES=32*1024*1024;
export function paintExpanded(c,b,im,a,extra=null,replace=null,density=1,render=paint,maxSide=4096,keep=false,sample=1){
 const scale=Math.min(density,maxSide/Math.max(a.w,a.h));
 const w=Math.max(1,Math.ceil(a.w*scale)),h=Math.max(1,Math.ceil(a.h*scale));
 if(c.width!==w)c.width=w;
 if(c.height!==h)c.height=h;
 const g=c.getContext('2d');
 g.setTransform(w/a.w,0,0,h/a.h,-a.x*w/a.w,-a.y*h/a.h);
 if(sample>1&&!keep){
  // Draw the whole mosaic on one finer pixel grid. Resolve only after
  // composition, using the original transform for the on-screen canvas.
  const source=rasterSurface(),resolved=rasterSurface();
  const sx=w*sample/a.w,sy=h*sample/a.h;
  const one=w*sample<=4096&&h*sample<=4096&&w*h*sample*sample*4<=FIT_SCRATCH_BYTES;
  // Each tile has a four-output-pixel filter apron. Draw all marks in
  // original order on the same sample grid, resolve with the same scale,
  // and copy only the integer-aligned interior (no second resampling).
  const pad=4,side=one?Math.max(w,h):Math.floor(Math.sqrt(FIT_SCRATCH_BYTES/((sample*sample+1)*4)))-2*pad;
  g.save();
  try{
   g.resetTransform();g.clearRect(0,0,w,h);
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   for(let y=0;y<h;y+=side)for(let x=0;x<w;x+=side){
    const tw=Math.min(side,w-x),th=Math.min(side,h-y);
    const l=Math.max(0,x-pad),t=Math.max(0,y-pad),r=Math.min(w,x+tw+pad),z=Math.min(h,y+th+pad);
    const pw=r-l,ph=z-t;
    source.width=pw*sample;source.height=ph*sample;
    // Stable low-zoom composition: GPU texture sampling can differ between
    // cold and warm image loads. Keep only this bounded scratch CPU-backed;
    // the editor surface, normal zoom and exports retain their existing path.
    const layer=source.getContext('2d',{willReadFrequently:true});
    layer.setTransform(sx,0,0,sy,-a.x*sx-l*sample,-a.y*sy-t*sample);
    let scene=b;
    if(!one&&render===paint&&!extra&&!replace){
     const left=a.x+l*sample/sx,top=a.y+t*sample/sy,right=a.x+r*sample/sx,bottom=a.y+z*sample/sy;
     // Cull only untransformed photos with known support, preserving order.
     // Unknown bounds, masks/groups/annotations remain on the exact path.
     const marks=b.marks.filter(m=>{
      if(m.kind!=='image'||m.transform||m.stretchOps?.length||m.photoEdit?.perspectiveX||m.photoEdit?.perspectiveY)return true;
      const [x0,y0,x1,y1]=photoRect(m,b.w,b.h,true);
      return ![x0,y0,x1,y1].every(Number.isFinite)||Math.max(x0,x1)>=left&&Math.min(x0,x1)<=right&&Math.max(y0,y1)>=top&&Math.min(y0,y1)<=bottom;
     });
     if(marks.length!==b.marks.length)scene={...b,marks};
    }
    withPhotoOverviewSampling(()=>render(layer,scene,im,extra,replace),sample);
    if(one){g.drawImage(source,0,0,w,h);continue}
    resolved.width=pw;resolved.height=ph;
    const out=resolved.getContext('2d');out.imageSmoothingEnabled=true;out.imageSmoothingQuality='high';
    out.drawImage(source,0,0,pw,ph);
    g.drawImage(resolved,x-l,y-t,tw,th,x,y,tw,th);
   }
  }finally{g.restore();source.width=source.height=resolved.width=resolved.height=0}
  return;
 }
 if(!keep)g.clearRect(a.x,a.y,a.w,a.h);
 render(g,b,im,extra,replace);
}
// Culling is a display query, never a document/query selection mutation.
// Unknown sampling support (for example text, photos and brushes) fails open.
const sliceShapeBounds=new Set(['rectangle','square','line','circle','ellipse','oval']);
const sliceCounters={requests:0,submitted:0,skipped:0};
export const slicedViewportStats=()=>({...sliceCounters});
function isSliceCullable(m){
 return m?.kind==='shape'&&sliceShapeBounds.has(m.shape)&&!m.shapePaths&&!m.inkEffects?.length;
}
function viewportQuery(area,scale){
 if(!(scale>0)||!(area.w>0&&area.h>0))return null;
 const [l,t,r,z]=[area.x,area.y,area.x+area.w,area.y+area.h];
 if(![l,t,r,z].every(v=>Number.isFinite(v)&&Math.abs(v*scale)<=1e9))return null;
 const guard=6/scale;
 return [l-guard,t-guard,r+guard,z+guard];
}
function indexedMarks(b,scene,rect,cullable){
 const entries=scene.query(rect);
 if(entries.some(e=>b.marks[e.index]!==e.mark))return b.marks;
 const visible=new Set(entries.map(e=>e.index));
 return b.marks.filter((m,i)=>visible.has(i)||!cullable(m));
}
function slicedPaintMarks(b,area,scale,scene){
 const rect=scene&&b.marks.length>=24&&viewportQuery(area,scale);
 return rect?indexedMarks(b,scene,rect,isSliceCullable):b.marks;
}
function simpleDetailShape(m){
 if(!isSliceCullable(m)||m.transform||m.stretchOps?.length||m.cuts?.length||m.shapeCurve)return false;
 return (m.shape==='rectangle'||m.shape==='square'||m.shape==='line')&&m.points?.length===2;
}
function fitBox(m,b){
 if(!simpleDetailShape(m)||m.shape==='line'||typeof m.color!=='string'||!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(m.color))return null;
 const box=simpleShapeBounds(m,b.w,b.h);
 return box?.every(Number.isFinite)?box:null;
}
function paintFitMarks(g,b,mark){
 let color=null,width=0;
 try{
  for(const m of b.marks){
   const box=fitBox(m,b),stroke=box&&markStrokeWidth(m,b.w,b.h);
   if(!box||!Number.isFinite(stroke)||stroke<=0){
    if(color!==null){g.restore();color=null;width=0}
    mark(g,m);continue;
   }
   if(color===null){g.save();g.lineCap=g.lineJoin='round'}
   if(color!==m.color)g.strokeStyle=g.fillStyle=color=m.color;
   if(width!==stroke)g.lineWidth=width=stroke;
   // Preserve each mark's compositing order and the vector engine's explicit closing edge.
   const [x,y,r,z]=box;
   g.beginPath();g.moveTo(x,y);g.lineTo(r,y);g.lineTo(r,z);g.lineTo(x,z);g.lineTo(x,y);g.closePath();
   if(m.filled===true)g.fill('evenodd');
   g.stroke();
  }
 }finally{if(color!==null)g.restore()}
}
function outsideDetail(m,b,rect){
 const [a,z]=m.points,x=a[0]*b.w,y=a[1]*b.h;
 let right=z[0]*b.w,bottom=z[1]*b.h;
 if(m.shape==='square'){
  const side=Math.max(Math.abs(right-x),Math.abs(bottom-y));
  right=x+(right<x?-side:side);bottom=y+(bottom<y?-side:side);
 }
 const pad=Math.max(4,markStrokeWidth(m,b.w,b.h));
 if(!Number.isFinite(x+y+right+bottom+pad))return false;
 return Math.max(x,right)+pad<rect[0]||Math.min(x,right)-pad>rect[2]||
  Math.max(y,bottom)+pad<rect[1]||Math.min(y,bottom)-pad>rect[3];
}
export function detailPaintMarks(b,area,density,scene){
 const rect=viewportQuery(area,Math.min(density,4096/Math.max(area.w,area.h)));
 if(!rect)return b.marks;
 if(scene)return indexedMarks(b,scene,rect,simpleDetailShape);
 // Avoid building an index for text, curves and deep groups on the first camera input.
 return b.marks.filter(m=>!simpleDetailShape(m)||!outsideDetail(m,b,rect));
}
function smallPlainBox(m,b,scale,side){
 if(!isSliceCullable(m)||m.transform||m.cuts?.length||m.stretchOps?.length||m.points?.length!==2)return false;
 if(m.shape!=='rectangle'&&m.shape!=='square')return false;
 const [a,z]=m.points;
 return markStrokeWidth(m,b.w,b.h)*scale<=16&&
  Math.abs(z[0]-a[0])*b.w*scale<=side&&Math.abs(z[1]-a[1])*b.h*scale<=side;
}
export function paintExpandedInSlices(b,im,area,density,current,present,{fastPreview=false,viewportScene=null,packPlain=false,packCamera=false}={}){
 const c=document.createElement('canvas');
 const scale=Math.min(density,4096/Math.max(area.w,area.h));
 const bytes=Math.ceil(area.w*scale)*Math.ceil(area.h*scale)*4;
 if(!Number.isFinite(bytes)||bytes>24*1024*1024)return null;
 const paintMarks=slicedPaintMarks(b,area,scale,viewportScene);
 const batch=b.marks.length>12?4:1;
 const limit=packCamera?10:packPlain?16:batch;
 const side=packCamera?80:64;
 sliceCounters.requests++;sliceCounters.skipped+=b.marks.length-paintMarks.length;
 let at=0,frame=0,prepared=false;
 const cancel=()=>{if(frame)cancelAnimationFrame(frame);frame=0;c.width=c.height=0};
 const next=()=>{
  frame=0;if(!current()){cancel();return}
  const start=performance.now();
  if(!prepared){
   paintExpanded(c,b,im,area,null,null,density,(g)=>paintContent(g,b,im,[]));
   prepared=true;
  }
  const g=c.getContext('2d'),overlay={...b,imageHidden:true};
  if(at<paintMarks.length){
   // Submit bounded batches; canvas implementations may defer the raster work
   // until presentation. Never queue the entire heavy scene in one callback.
   let heavy=0;
   for(let done=0;at<paintMarks.length&&done<limit;done++){
    const mark=paintMarks[at];
    // Only small, unmasked closed primitives can share a larger batch.
    if(limit>batch&&!smallPlainBox(mark,b,scale,side)){
      if(heavy>=batch)break;
      heavy++;
    }
    at++;sliceCounters.submitted++;paintContent(g,overlay,im,[mark],null,null,false,{fastPreview});
    if(performance.now()-start>=5)break;
   }
  }
  if(at<paintMarks.length)frame=requestAnimationFrame(next);
  else {try{present(c,g.getTransform())}finally{cancel()}}
 };
 frame=requestAnimationFrame(next);
 return cancel;
}
// A bounded, ordered raster of alternating fixed and moving layers. All work
// is disposable display state; the editable scene and final raster stay authoritative.
export function createTranslationPreview(board,images,indices,area,density,current,ready){
 const W=Math.ceil(area.w*density),H=Math.ceil(area.h*density),layers=[{move:false,marks:[],base:!!images?.base&&!board.imageHidden}];
 if(!(W>0&&H>0&&W<=2048&&H<=2048&&density>0))return null;
 for(const [i,mark] of board.marks.entries()){
  const move=indices.has(i),tail=layers.at(-1);
  if(tail.move!==move){
   if(!tail.marks.length&&!tail.base)tail.move=move;
   else layers.push({move,marks:[],base:false});
  }
  layers.at(-1).marks.push(mark);
 }
 if(layers.length>5||W*H*4*layers.length>16*1024*1024||!layers.some(layer=>layer.move&&layer.marks.length))return null;
 let next=0,stop=null,closed=false,complete=false;
 const release=()=>{
  if(closed)return;closed=true;stop?.();
  for(const layer of layers)if(layer.bitmap)layer.bitmap.width=layer.bitmap.height=0;
 };
 const prepare=()=>{
  if(closed||!current()){release();return}
  if(next===layers.length){complete=true;ready();return}
  const layer=layers[next++];
  stop=paintExpandedInSlices({...board,marks:layer.marks,imageHidden:!layer.base},images,area,density,()=>!closed&&current(),
   source=>{if(closed||!current())return;layer.bitmap=rasterSurface();layer.bitmap.width=source.width;layer.bitmap.height=source.height;layer.bitmap.getContext('2d').drawImage(source,0,0);prepare();},{fastPreview:true});
  if(!stop)release();
 };
 // Start asynchronously so the caller can finish constructing its lease.
 prepare();
 return {
  release,
  paint(target,view,[dx,dy]){
   if(closed||!complete||!current())return false;
   const w=Math.ceil(view.w*density),h=Math.ceil(view.h*density);
   if(target.width!==w)target.width=w;
   if(target.height!==h)target.height=h;
   const g=target.getContext('2d');
   g.resetTransform();g.clearRect(0,0,w,h);
   for(const layer of layers)g.drawImage(layer.bitmap,(area.x-view.x+(layer.move?dx:0))*density,(area.y-view.y+(layer.move?dy:0))*density);
   g.setTransform(density,0,0,density,-view.x*density,-view.y*density);
   return true;
  }
 };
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
