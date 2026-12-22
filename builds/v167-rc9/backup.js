import {validStretchOps} from './stretch-engine.js';
import {validPhotoEdit,validPhotoEffects} from './photo-pixels.js';
import {isPenBrush,isShape} from './canvas-renderer.js';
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
