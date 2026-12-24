import {validStretchOps} from './stretch-engine.js';
import {validPhotoEdit,validPhotoEffects} from './photo-pixels.js';
import {isPenBrush,isShape,validCutAxes,validBrushClip} from './canvas-renderer.js';
import {isTextFont} from './text-layout-engine.js';

import {VECTOR_SHAPE,validVectorSpec} from './vector-path-engine.js';

import {validPageBoard,isPdfSource,isPdfAssetKey} from './page-document.js';
import {validStylusMark} from './canvas-input.js';
import {validAnimationTrack} from './animation-timeline.js';

export const raster=/^data:image\/(png|jpeg|webp|gif|bmp|avif);base64,[a-z0-9+/=]+$/i;
const validCutStroke=c=>c&&Number.isFinite(c.radius)&&c.radius>0&&c.radius<=100000&&Array.isArray(c.points)&&c.points.length>0&&c.points.length<=5000&&c.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER));
const validCuts=cuts=>cuts===undefined||(Array.isArray(cuts)&&cuts.length<=10000&&cuts.every(c=>validCutStroke(c)&&(c.restores===undefined||(Array.isArray(c.restores)&&c.restores.length<=128&&c.restores.every(s=>validCutStroke(s)&&s.restores===undefined)))));
const validInkEffects=effects=>effects===undefined||(Array.isArray(effects)&&effects.length<=128&&effects.every(e=>['blur','mosaic'].includes(e?.kind))&&validCuts(effects));
function validSpray(m){
 if(m.spray===undefined)return true;
 if(m.kind!=='pen'||m.brush!=='paint-air'||m.texture!==2||!Array.isArray(m.points)||!Array.isArray(m.spray)||m.spray.length>480)return false;
 let last=-1,total=0;
 return m.spray.every(pair=>{
  if(!Array.isArray(pair)||pair.length!==2)return false;
  const [index,count]=pair;
  if(!Number.isInteger(index)||index<=last||index>=m.points.length||!Number.isInteger(count)||count<1||count>20)return false;
  last=index;total+=count;return total<=480;
 });
}
const validImageMark=(m,assets)=>m&&m.kind==='image'&&typeof m.name==='string'&&m.name.length<=1000&&Object.hasOwn(assets,m.asset)&&!isPdfAssetKey(m.asset)&&validPhotoEdit(m.photoEdit)&&validPhotoEffects(m.photoEffects)&&validCuts(m.cuts)&&Array.isArray(m.points)&&m.points.length===2&&m.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER))&&m.points[0][0]<m.points[1][0]&&m.points[0][1]<m.points[1][1];
export const maxGroupDepth=20;
export const textFlags=['bold','italic','underline','strike'];
export function validTextFormat(m){
 return (m.fontFamily===undefined||isTextFont(m.fontFamily))&&textFlags.every(k=>m[k]===undefined||typeof m[k]==='boolean');
}
function validMark(m,assets,depth=0){
 if(!validStretchOps(m?.stretchOps)||Array.isArray(m?.cuts)&&m.cuts.some(c=>c?.afterStretch!==undefined&&!(Number.isInteger(c.afterStretch)&&c.afterStretch>0&&c.afterStretch<=(m.stretchOps?.length??0))))return false;
 if(!validStylusMark(m))return false;
 if(m?.animation!==undefined&&!validAnimationTrack(m.animation))return false;
 if(m?.smoothInk!==undefined&&(m.kind!=='pen'||typeof m.smoothInk!=='boolean'))return false;
 if(m?.filled!==undefined&&(!['arrow','shape'].includes(m.kind)||typeof m.filled!=='boolean'))return false;
 if(m?.reflection!==undefined&&(!Array.isArray(m.reflection)||m.reflection.length!==2||!m.reflection.every(n=>n===1||n===-1)))return false;
 if(m?.transform!==undefined){
  const t=m.transform;
  if(!Array.isArray(t)||t.length!==6||!t.every(n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER))return false;
  const [a,b,c,d]=t;
  if(Math.abs(a*a+b*b-1)>1e-6||Math.abs(c*c+d*d-1)>1e-6||Math.abs(a*c+b*d)>1e-6)return false;
 }
 if(m?.kind==='group')return depth<maxGroupDepth&&validInkEffects(m.inkEffects)&&validCuts(m.cuts)&&Array.isArray(m.members)&&m.members.length>=2&&m.members.every(child=>validMark(child,assets,depth+1));
 return validImageMark(m,assets)||(m&&validInkEffects(m.inkEffects)&&validCuts(m.cuts)&&(m.drawWidth===undefined||(Number.isFinite(m.drawWidth)&&m.drawWidth>=1&&m.drawWidth<=64))&&(m.fontSize===undefined||(Number.isFinite(m.fontSize)&&m.fontSize>=1&&m.fontSize<=100))&&(m.texture===undefined||m.texture===2||(m.texture===3&&m.kind==='pen'&&m.brush==='paint-water'))&&validSpray(m)&&(m.brush===undefined||isPenBrush(m.brush))&&(m.width===undefined||(Number.isFinite(m.width)&&m.width>=1&&m.width<=64))&&['pen','arrow','text','shape'].includes(m.kind)&&(m.kind!=='shape'||((isShape(m.shape)||m.shape===VECTOR_SHAPE&&validVectorSpec(m.vector)&&typeof m.filled==='boolean'&&(m.vectorStrokeWidth===undefined||Number.isFinite(m.vectorStrokeWidth)&&m.vectorStrokeWidth>0&&m.vectorStrokeWidth<=64))&&m.points?.length===2))&&/^#[0-9a-f]{6}$/i.test(m.color)&&(m.kind!=='text'||typeof m.text==='string'&&validTextFormat(m))&&Array.isArray(m.points)&&m.points.length>0&&m.points.length<=5000&&m.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER)));
}
const validBoard=(b,assets)=>b&&validPageBoard(b,assets)&&typeof b.id==='string'&&typeof b.name==='string'&&(b.canvasTitle===undefined||(typeof b.canvasTitle==='string'&&b.canvasTitle.trim().length>0&&b.canvasTitle.length<=80))&&Number.isInteger(b.w)&&b.w>0&&b.w<=1600&&Number.isInteger(b.h)&&b.h>0&&b.h<=1600&&(b.asset===null||Object.hasOwn(assets,b.asset)&&!isPdfAssetKey(b.asset))&&validCuts(b.imageCuts)&&(b.imageHidden===undefined||(!!b.asset&&typeof b.imageHidden==='boolean'))&&(b.imageLocked===undefined||typeof b.imageLocked==='boolean')&&(b.textLocked===undefined||typeof b.textLocked==='boolean')&&['shapeLocked','penLocked'].every(key=>b[key]===undefined||typeof b[key]==='boolean')&&Array.isArray(b.marks)&&b.marks.every(m=>validMark(m,assets));
function validNote(n){if(!n||typeof n.title!=='string'||typeof n.body!=='string'||typeof n.updated!=='string'||!Number.isFinite(Date.parse(n.updated))||!n.assets||typeof n.assets!=='object'||Array.isArray(n.assets)||!Object.entries(n.assets).every(([k,x])=>isPdfAssetKey(k)?isPdfSource(x):typeof x==='string'&&raster.test(x)))return false;const bs=x=>Array.isArray(x)&&x.length>0&&x.every(y=>validBoard(y,n.assets));return (n.originalSerial===undefined||(Number.isSafeInteger(n.originalSerial)&&n.originalSerial>=0))&&bs(n.boards)&&(n.versionDrafts===undefined||(Array.isArray(n.versionDrafts)&&n.versionDrafts.every(d=>d&&typeof d.base==='string'&&typeof d.title==='string'&&typeof d.body==='string'&&bs(d.boards))))&&Array.isArray(n.versions)&&n.versions.every(v=>v&&typeof v.name==='string'&&typeof v.t==='string'&&Number.isFinite(Date.parse(v.t))&&typeof v.title==='string'&&typeof v.body==='string'&&bs(v.boards))}

export const MAX_BACKUP_BYTES=150*1024*1024;

export function prepareBackupImport(source,nextId){
 const data=JSON.parse(source);
 if(data?.format!=='notee-v1'||!Array.isArray(data.notes)||!data.notes.every(validNote))
  throw new Error('Invalid NOTEE backup');
 return data.notes.map(({editSteps,thumbnails,versionDrafts,...note})=>({
  ...note,id:nextId(),
  ...(versionDrafts?{versionDrafts:versionDrafts.map(({base,title,body,boards})=>({base,title,body,boards}))}:{}),
 }));
}

export async function createBackup(notes){
 const parts=['{"format":"notee-v1","notes":['];
 let comma='';
 for await(const note of notes){
  parts.push(new Blob([comma+JSON.stringify(note)]));
  comma=',';
 }
 parts.push(']}');
 return new Blob(parts,{type:'application/json'});
}

export const canvasClipboardType='application/x-notee-canvas-v1';
const clipFormat='notee-canvas-v1',clipboardLimit=12*1024*1024;
const fields=('kind name asset points color shape shapePaths shapeRadius vector filled vectorStrokeWidth drawWidth subpixelWidth extendedWidth width fontSize fontFamily bold italic underline strike text brush smoothInk texture spray penDynamics opacity reflection animation transform stretchOps cuts inkEffects photoEdit photoEffects members').split(' ');
const clipCoordinates=pts=>Array.isArray(pts)&&pts.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e7));
const clipDim=n=>Number.isSafeInteger(n)&&n>0&&n<=100000;
function clipMark(m,assets,budget,depth=0){
 if(!m||typeof m!=='object'||Array.isArray(m)||--budget.layers<0||depth>maxGroupDepth)throw Error('Invalid clipboard layers');
 const clean={};
 for(const key of fields)if(Object.hasOwn(m,key))clean[key]=m[key];
 if(clean.name!==undefined&&(typeof clean.name!=='string'||clean.name.length>1000))throw Error('Invalid layer name');
 const count=pts=>{if(!clipCoordinates(pts)||(budget.points-=pts.length)<0)throw Error('Invalid clipboard points')};
 const cut=c=>{
  if(!c||typeof c!=='object')throw Error('Invalid clipboard cut');
  count(c.points);
  if(c.brushAxes!==undefined&&!validCutAxes(c.brushAxes))throw Error('Invalid brush axes');
  if(c.brushClip!==undefined){if(!validBrushClip(c.brushClip))throw Error('Invalid brush clip');count(c.brushClip)}
  if(c.restores!==undefined){
   if(!Array.isArray(c.restores)||c.restores.length>128||c.restores.some(s=>!s||s.restores!==undefined))throw Error('Invalid restores');
   c.restores.forEach(cut);
  }
 };
 for(const group of [clean.cuts,clean.inkEffects])if(group!==undefined){
  if(!Array.isArray(group)||group.length>10000)throw Error('Invalid clipboard masks');
  group.forEach(cut);
 }
 if(clean.points!==undefined)count(clean.points);
 if(clean.shapePaths!==undefined){
  if(!Array.isArray(clean.shapePaths)||clean.shapePaths.length>2048)throw Error('Invalid clipboard paths');
  clean.shapePaths.forEach(count);
 }
 if(clean.text!==undefined&&(typeof clean.text!=='string'||clean.text.length>50000))throw Error('Invalid clipboard text');
 if(clean.kind==='group'){
  if(!Array.isArray(clean.members)||clean.members.length<2)throw Error('Invalid clipboard group');
  clean.members=clean.members.map(child=>clipMark(child,assets,budget,depth+1));
 }
 if(!validMark(clean,assets,depth))throw Error('Unsupported clipboard layer');
 return clean;
}
function clippedAssets(layers,assets,limit=clipboardLimit){
 let total=0;
 const needed=new Set(),visit=m=>{if(m?.kind==='image')needed.add(m.asset);if(m?.kind==='group'&&Array.isArray(m.members))m.members.forEach(visit)};
 layers.forEach(visit);
 return Object.fromEntries([...needed].map(key=>{
  if(typeof key!=='string'||!key||key.length>200||['__proto__','constructor','prototype'].includes(key)||!Object.hasOwn(assets,key))throw Error('Missing clipboard image');
  const src=assets[key];
  if(typeof src!=='string'||!raster.test(src))throw Error('Invalid clipboard image');
  total+=src.length;if(total>limit)throw Error('NOTEE clipboard too large');
  return [key,src];
 }));
}
function checkedClipboard(p){
 if(p?.format!==clipFormat||!clipDim(p.w)||!clipDim(p.h)||!Array.isArray(p.layers)||!p.layers.length||
    p.layers.length>Math.floor(clipboardLimit/24)||!p.assets||typeof p.assets!=='object'||Array.isArray(p.assets))throw Error('Invalid NOTEE clipboard');
 // Byte-derived structural guard for untrusted portable data; no 2,048-element cap.
 const budget={layers:Math.floor(clipboardLimit/24),points:Math.floor(clipboardLimit/5)};
 // Validate limits before collecting assets or accepting a model from another app.
 const layers=p.layers.map(layer=>clipMark(layer,p.assets,budget));
 const assets=clippedAssets(layers,p.assets);
 return {format:clipFormat,w:p.w,h:p.h,layers,assets};
}
// A trusted copy from the open editor snapshots only the selected image assets.
// Local copies are not serialized into a system clipboard-sized text payload.
export function snapshotCanvasClipboard(source,assets){
 return {...source,assets:clippedAssets(source.layers,assets,Infinity)};
}
export function packCanvasClipboard(source,assets){
 const format=clipFormat,{w,h,layers}=source;
 // Only selected, referenced assets leave the note. No title, versions or other objects.
 const checked=checkedClipboard({format,w,h,layers,assets});
 const bytes=new TextEncoder().encode(JSON.stringify(checked));
 if(bytes.length>clipboardLimit)throw Error('NOTEE clipboard too large');
 let bin='';for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
 const token=btoa(bin);
 const leaves=checked.layers.flatMap(function unpack(m){return m.kind==='group'?m.members.flatMap(unpack):[m]});
 const plain=leaves.every(m=>m.kind==='text')?leaves.map(m=>m.text).join('\n'):'NOTEE ('+leaves.length+' elements)';
 const html='<span data-notee-canvas="'+token+'">'+plain.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</span>';
 return {token,plain,html};
}
export function unpackCanvasClipboard(custom,html=''){
 if(typeof custom!=='string'||typeof html!=='string')throw Error('Invalid clipboard value');
 const max=Math.ceil(clipboardLimit*4/3)+4,start='data-notee-canvas="';
 let token=custom;
 if(!token){
  const at=html.indexOf(start);if(at<0)return null;
  const from=at+start.length,to=html.indexOf('"',from);
  if(to<0||to-from>max)throw Error('NOTEE clipboard too large');
  token=html.slice(from,to);
 }
 if(!token||token.length>max||!/^[A-Za-z0-9+/]+={0,2}$/.test(token))throw Error('Invalid NOTEE clipboard');
 const bin=atob(token),bytes=Uint8Array.from(bin,s=>s.charCodeAt(0));
 if(bytes.length>clipboardLimit)throw Error('NOTEE clipboard too large');
 return checkedClipboard(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}
export function remapCanvasClipboard(source,destAssets,nextId){
 const assets={},remapped=new Map();
 for(const [key,src] of Object.entries(source.assets)){
  if(Object.hasOwn(destAssets,key)&&destAssets[key]===src){remapped.set(key,key);continue}
  let id;do{id=nextId()}while(Object.hasOwn(destAssets,id)||Object.hasOwn(assets,id));
  assets[id]=src;remapped.set(key,id);
 }
 const remap=m=>m.kind==='group'?{...m,members:m.members.map(remap)}:m.kind==='image'?{...m,asset:remapped.get(m.asset)}:m;
 return {layers:source.layers.map(remap),assets};
}
