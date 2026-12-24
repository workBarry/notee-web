import {makeStretch,regionLimit,usableStretchOps,rebaseStretchOps,affineStretchMatrix,stretchPaintStats,recordStretchFrame} from './stretch-engine.js';
import {mapCutPath,intersectedCuts,restoreCuts} from './eraser-restore.js';
import {gateBInstance} from "./native-core/gate-b-test-core.mjs";

import {createFieldEditor} from "./native-core/document-field-editor.mjs";
const gateBEditField=gateBInstance?createFieldEditor(gateBInstance):null;
import {reorderExistingLayers} from "./native-core/editor-layer-order.mjs";
import {createTopologyCore} from "./native-core/working-document.mjs";
const gateBLayerCore=gateBInstance?createTopologyCore(gateBInstance):null;
function gateBReorder(marks,order,first=null){const result=reorderExistingLayers(marks,order,gateBLayerCore,first);globalThis.gateBLayerMoves=(globalThis.gateBLayerMoves??0)+result.moves;return result.marks}
import {createTopologyEditor} from "./native-core/editor-topology-edit.mjs";
const gateBTopologyEdit=gateBInstance?createTopologyEditor(gateBInstance):null;
function gateBReserve(boards){
 const scan=m=>{if(m._coreLayerId!==undefined)gateBTopologyEdit.reserve(m._coreLayerId);if(m.kind==="group")m.members.forEach(scan)};
 for(const b of boards){if(b._coreBaseLayerId!==undefined)gateBTopologyEdit.reserve(b._coreBaseLayerId);b.marks.forEach(scan)}
}
function gateBMarks(before,after){
 const result=gateBTopologyEdit(before,after);
 globalThis.gateBTopologyCommits=(globalThis.gateBTopologyCommits??0)+1;
 sessionStorage.setItem("gateBTopologyEver","1");
 return result;
}
function gateBChanges(b,changes,forward){
 gateBApplyProperties(b,changes,forward);
 const next=b.marks.slice();
 for(const {index,before,after} of forward?changes.slice().reverse():changes){
  if(forward)next.splice(index,1,...(after?[after]:[]));
  else next.splice(index,after?1:0,before);
 }
 return gateBMarks(b.marks,next);
}
function gateBImplicitPhoto(b){
 return b.asset?{...originalLayer(b),_coreLayerId:b._coreBaseLayerId}:null;
}
function gateBBoardTransition(before,dest){
 const a=gateBImplicitPhoto(before),z=gateBImplicitPhoto(dest);
 if(a&&z&&a.asset===z.asset&&z._coreLayerId===undefined)z._coreLayerId=a._coreLayerId;
 const result=gateBMarks(a?[a,...before.marks]:before.marks,z?[z,...dest.marks]:dest.marks);
 if(a)before._coreBaseLayerId=a._coreLayerId;
 if(z)dest._coreBaseLayerId=z._coreLayerId;else delete dest._coreBaseLayerId;
 dest.marks=z?result.slice(1):result;
}
import {createPropertyCore,applyPropertyCommand,prepareMarkProperties} from "./native-core/editor-property-core.mjs";
const gateBPropertyCore=gateBInstance?createPropertyCore(gateBInstance):null;
function gateBApplyProperties(b,changes,forward=true){
 const staged=[];
 for(const {index,before,after} of changes)if(before&&after){
  const expected=forward?before:after,next=forward?after:before;
  staged.push(prepareMarkProperties(gateBPropertyCore,b.marks[index],expected,next));
 }
 for(const commit of staged)commit();
 if(staged.length)sessionStorage.setItem("gateBPropertiesEver","1");
}
function gateBApplyBoardField(board,key,expected,next){
 const current=board[key];
 // Legacy empty flags/masks deliberately treat missing as an empty value.
 const actual=current??(Array.isArray(expected)?[]:typeof expected==="boolean"?expected:current);
 const result=applyPropertyCommand(gateBPropertyCore,actual,expected,next);
 board[key]=result;
 sessionStorage.setItem("gateBPropertiesEver","1");
}
import {createPanFrameWorker} from './viewport-pan-worker.js';
import {settledPanPlacement,preferPanFrame,panRasterLevel} from './viewport-plan.js';
import {createSceneIndex} from './scene-index.js';
import {appendInkSamples,appendStylusSamples,stylusSample,supportsStylusBrush,createFrameQueue,createWheelZoomCadence} from './canvas-input.js';
import {effectStyles,photoRect,preparePhotoEffect,prepareCommittedPhotoTexture,primeCommittedPhotoWorker,clearCommittedPhotoWorker,withPhotoCommitTextures,unwarpPhotoPoint} from './photo-pixels.js';
import {createPhotoEditor} from './photo-editor.js';
import {createBackup,prepareBackupImport,MAX_BACKUP_BYTES,maxGroupDepth,raster,textFlags,validTextFormat,canvasClipboardType,packCanvasClipboard,unpackCanvasClipboard,remapCanvasClipboard,snapshotCanvasClipboard} from './backup.js';
import {PAGE_FORMATS,pageDimensions,MAX_PDF_PAGES,isPdfSource,PDF_SOURCE_PREFIX} from './page-document.js';
import {exportPaperPdf} from './page-pdf-export.js';
import {createAnimationPanel} from './animation-panel.js';
import {VECTOR_SHAPE,MAX_SVG_BYTES,importSvgPaths,hitsVectorPath,vectorBounds,linearVectorBounds,vectorStrokePad,serializeVectorSvg} from './vector-path-engine.js';
import {inRect,marqueeMatches,measurePinch,paintedPathsMatch,pinchGeometry,rectUnion,twoPointRect,planElementArrangement} from './canvas-geometry.js';

import {coverKey,describeNote,openStorage,saveLocalCanvasClipboard,readLocalCanvasClipboard,clearLocalCanvasClipboard} from './storage.js';
import {renderNoteList,renderSelectionList,imageClipboard} from './ui.bundle.js';
import {markFont,markSize,textFontStyle,textFontOptions,isTextFont,textDecoration,textMetrics,textInkBounds,isTextCompositionKey} from './text-layout-engine.js';
import {defaultShapeCurve,validShapeCurve,curveGeometryAt,halfCircleFrame,shapeCurveGeometry,curveSamples,curvePathData,hitsCurvedShape} from './vector-shape-engine.js';
import {compactStretchMark,loadImage,makeThumbnail,paint,paintFit,paintLocalPhotoMasks,loadBoardImages,renderSnapshot,renderPngInWorker,leafMarks,contentBounds,paintExpanded,photoFitSample,paintExpandedInSlices,createTranslationPreview,createStretchProxy,inkEffectCacheStats,slicedViewportStats,detailPaintMarks,setLiveInk,createPreviewPainter,createMaskMemoBudget,createExpandedPrefixPainter,createLayerPatchPainter,createViewportPainter,createPatchPainter,queueExactErasePatch,createErasedFootprints,scenePaintBounds,sceneIndexBounds,shapeCatalog,markPaths,pathIsClosed,supportsShapeFill,isInsidePaths,isPenBrush,markStrokeWidth,strokeWidthFields,penBrushCatalog,paintPenSample,composeTransforms,stretchCutMask,transformPoint,untransformPoint,transformRect,reframeTransform} from './canvas-renderer.js';
import {deformShapeCuts,polygonMaskMesh} from './canvas-renderer.js';
import {ensureGraph,createSnapshot,switchVersion,versionSavePlan,hasVersionChanges,deleteBranch,deleteVersion,setVersionLocked} from './versions.js';

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(text,fn,cls)=>{const e=el('button',text,cls);e.type='button';e.onclick=fn;return e};
const clone=structuredClone, id=()=>crypto.randomUUID(), stamp=()=>new Date().toISOString();
let db,openRequest=0;const cards=new Map();
let note=null,boardId=null,mode='pan',label='',stroke=null,toaster,aiOn=false,paintSeq=0,boardImage=null;
const canvas=$('canvas'),ctx=canvas.getContext('2d'), dialog=$('dialog'), box=$('dialogBody');
const freshBoard=(name='畫布',asset=null,w=720,h=520)=>({id:id(),name,asset,w,h,marks:[]});
const makeNote=()=>{const t=stamp();return {id:id(),title:'',body:'',boards:[freshBoard()],assets:{},versions:[],updated:t}};
const active=()=>note?.boards.find(b=>b.id===boardId);
const showsOriginal=b=>!!b?.asset&&b.imageHidden!==true;
const defaultPhotoNumber=/^(?:原圖|圖片)\s+(\d+)$/;
const photoDisplayName=name=>(name||'圖片').replace(/^原圖(?=$| \d+$)/,'圖片');
function boardTitle(b){
 if(b.canvasTitle)return b.canvasTitle;
 if(!b.asset&&imageMarks(b).length>1)return '合併畫布';
 const match=defaultPhotoNumber.exec(b.name);
 return match?'畫布 '+match[1]:b.name==='白紙'?'畫布':b.asset?photoDisplayName(b.name):b.name;
}
function imageMarks(b){
 const images=[];
 if(b)for(const mark of leafMarks(b.marks))if(mark.kind==='image')images.push(mark);
 return images;
}
function boardHasPhoto(b){
 if(!b)return false;
 if(showsOriginal(b))return true;
 for(const mark of leafMarks(b.marks))if(mark.kind==='image')return true;
 return false;
}
const when=t=>new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
function toast(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toaster);toaster=setTimeout(()=>$('toast').hidden=true,2800)}
let historyThumbnailObserver,disposeVersionPreview,disposeAnimationPreview;
dialog.addEventListener('close',()=>{if(!dialog.open){historyThumbnailObserver?.disconnect();disposeVersionPreview?.();disposeAnimationPreview?.()}});
function present(presentation,title,pieces){
 if(pendingColorEdit&&!pieces.some(piece=>piece.matches?.('.color-palette')))pendingColorEdit();
 historyThumbnailObserver?.disconnect();disposeVersionPreview?.();disposeAnimationPreview?.();
 dialog.dataset.presentation=presentation;
 $('close').parentElement.querySelector('.shape-dialog-actions')?.remove();
 $('dialogTitle').textContent=title;box.replaceChildren(...pieces);
 if(!dialog.open)dialog.showModal();
 else if(!dialog.contains(document.activeElement))$('close').focus({preventScroll:true});
 box.scrollTop=0;
}
const pop=(title,...pieces)=>present('sheet',title,pieces);
const popBrowse=(title,...pieces)=>present('browse',title,pieces);
const popConfirm=(title,...pieces)=>present('confirm',title,pieces);
const onBackdrop=e=>{
 if(e.target!==dialog)return false;
 const r=dialog.getBoundingClientRect();
 return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
};
let pendingTextEdits=null,pendingColorEdit=null;
dialog.addEventListener('close',()=>{if(!dialog.open)pendingColorEdit?.()});
function dismissDialog(){
 pendingColorEdit?.();pendingTextEdits?.();
 dialog.close();
}
dialog.addEventListener('cancel',()=>{pendingColorEdit?.();pendingTextEdits?.()});
let backdropStart=false;
dialog.addEventListener('pointerdown',e=>{backdropStart=onBackdrop(e)});
dialog.addEventListener('click',e=>{
 if(backdropStart&&onBackdrop(e)&&dialog.dataset.presentation==='browse')dismissDialog();
 backdropStart=false;
});
async function put(...rows){
 if(!db)throw new Error('storage');
 const summaries=rows.map(describeNote);
 await db.put(...rows);
 for(const card of summaries)cards.set(card.id,card);
}
async function putVersion(target){
 const summary=describeNote(target);
 await db.putVersion(target);
 cards.set(summary.id,summary);
}
async function putErase(note,op){
 const summary=describeNote(note);
 await db.putErase(note,op);
 cards.set(summary.id,summary);
}
let lastSave=0,dirtySinceVersion=false;
function save(target=note,{sceneChanged=true,eraseOp=null,versionWrite=false}={}){if(!target)return;if(target===note&&sceneChanged)sceneDirty=true;target.updated=stamp();const seq=++lastSave;if(note===target){$('saveState').className='';$('saveState').textContent='儲存中'} const write=eraseOp?putErase(target,eraseOp):versionWrite?putVersion(target):put(target);const saved=write.then(()=>{if(!note&&db)list()});saved.then(()=>{if(seq===lastSave&&note===target)$('saveState').textContent='已儲存'},()=>{if(seq===lastSave&&note===target){$('saveState').textContent='儲存失敗';$('saveState').className='error'}toast('儲存失敗，請先匯出備份')});return saved}
let versionTransition=false;
async function enterVersion(n,v){
 if(note!==n||n.headVersionId===v.id||versionTransition)return;
 const before={title:n.title,body:n.body,boards:n.boards,headVersionId:n.headVersionId,
  versionDrafts:n.versionDrafts,editSteps:n.editSteps,updated:n.updated};
 if(!switchVersion(n,v.id,{keepDraft:false}))return;
 versionTransition=true;
 try{
  await save(n);if(note!==n)return;
  if(dialog.open)dialog.close();clearEditorMaskMemos();edit(n);toast('已切換版本');
 }catch{
  Object.assign(n,before);if(note===n)versionPreview(n,v);
 }finally{versionTransition=false}
}
function requestVersionSwitch(n,v){
 if(note!==n||n.headVersionId===v.id||versionTransition)return;
 finishInlineText();if(objectDraft)document.activeElement?.blur();
 if(!hasVersionChanges(n)){enterVersion(n,v);return}
 const actions=el('div',undefined,'version-confirm-actions');
 const stay=btn('留在此版本',()=>versionPreview(n,v),'quiet');
 actions.append(stay,btn('捨棄並切換',()=>enterVersion(n,v),'danger'),
  btn('先儲存再切換',()=>versionDialog(()=>enterVersion(n,v),()=>versionPreview(n,v)),'primary'));
 popConfirm('有未儲存的版本變更',el('p','目前的改動已自動儲存在筆記，但還沒存成版本。','muted'),actions);
 stay.focus({preventScroll:true});
}
const firstText=n=>n.body.split(/\r?\n/).map(line=>line.trim()).find(Boolean)?.slice(0,46)||'';
const previewCover=n=>n.thumbnail??n.thumbnails?.[coverKey(n)]??null;
const displayTitle=n=>n.title.trim()||firstText(n);
function titleNode(n){
 const title=displayTitle(n),cover=previewCover(n);
 if(title)return el('strong',title);
 if(!cover)return null;
 const im=el('img');im.className='note-cover';im.alt='筆記縮圖';im.src=cover;im.loading='lazy';return im;
}

const homeCoverRows=new WeakMap(),homeCovers=new Map();
let homeCoverQueue=Promise.resolve(),homeCoverJob=null;
function homeCover(summary){
 const entry=homeCovers.get(summary.id);
 return entry?.summary===summary?entry:null;
}
function cacheHomeCover(summary,src){
 homeCovers.delete(summary.id);homeCovers.set(summary.id,{summary,src});
 if(homeCovers.size>48)homeCovers.delete(homeCovers.keys().next().value);
}
function cancelHomeCover(){homeCoverJob?.abort();homeCoverJob=null}
async function drawHomeCover(board,assets,signal){
 const size=256,blob=await renderPngInWorker(board,assets,null,{maxSide:size,signal});
 if(signal.aborted)return null;
 if(blob){
  const im=await createImageBitmap(blob);
  try{
   if(signal.aborted)return null;
   const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);return c;
  }finally{im.close()}
 }
 const tmp=document.createElement('canvas'),bounds=contentBounds(tmp.getContext('2d'),board);
 const images=await loadBoardImages(board,assets);
 if(signal.aborted)return null;
 const density=Math.min(1,size/Math.max(bounds.w,bounds.h));
 return new Promise(resolve=>{
  let cancel=null;
  const abort=()=>{cancel?.();resolve(null)};
  signal.addEventListener('abort',abort,{once:true});
  cancel=paintExpandedInSlices(board,images,bounds,density,()=>!signal.aborted,c=>{
   signal.removeEventListener('abort',abort);
   // The sliced renderer owns its scratch raster and releases it on return.
   const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;
   copy.getContext('2d').drawImage(c,0,0);resolve(copy);
  });
  if(!cancel){signal.removeEventListener('abort',abort);resolve(null)}
 });
}
async function loadHomeCover(summary,signal){
 const saved=await db.note(summary.id);
 if(!saved||signal.aborted)return null;
 for(const b of saved.boards){
  if(!b.marks.length&&(!b.asset||b.imageHidden))continue;
  const c=await drawHomeCover(b,saved.assets,signal);
  if(signal.aborted)return null;
  if(!c)continue;
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i])return c.toDataURL('image/png');
 }
 return null;
}
const homeCoverObserver=new IntersectionObserver(entries=>{
 for(const {target:image,isIntersecting} of entries){
  if(!isIntersecting)continue;
  homeCoverObserver.unobserve(image);
  const request=homeCoverRows.get(image),summary=request?.summary;
  if(!summary)continue;
  homeCoverQueue=homeCoverQueue.then(async()=>{
   const valid=()=>!$('home').hidden&&image.isConnected&&homeCoverRows.get(image)===request&&cards.get(summary.id)===summary;
   if(!valid())return;
   const job=new AbortController();homeCoverJob=job;
   try{
    const cached=homeCover(summary), src=cached?cached.src:await loadHomeCover(summary,job.signal);
    if(!valid()||job.signal.aborted)return;
    if(!cached)cacheHomeCover(summary,src);
    if(src){
     image.loading='eager';image.src=src;await image.decode();
     if(valid()&&!job.signal.aborted&&image.naturalWidth>0)image.classList.remove('cover-pending');
    }
    else {image.hidden=true;image.closest('.note-card')?.classList.remove('has-cover')}
   }finally{if(homeCoverJob===job)homeCoverJob=null}
  }).catch(()=>{if(image.isConnected&&homeCoverRows.get(image)===request&&cards.get(summary.id)===summary){image.hidden=true;image.closest('.note-card')?.classList.remove('has-cover')}});
 }
});
function list(){
 cancelHomeCover();
 const q=$('search').value.trim().toLocaleLowerCase();
 const found=[...cards.values()].filter(n=>!n.deletedAt&&(n.title+' '+n.body).toLocaleLowerCase().includes(q)).sort((a,b)=>b.updated.localeCompare(a.updated));
 homeCoverObserver.disconnect();
 renderNoteList($('notes'),{
  rows:found.map(n=>{
   const cached=homeCover(n);
   return {id:n.id,title:displayTitle(n),meta:when(n.updated)+' \u00b7 '+n.versionCount+' \u500b\u7248\u672c',
    cover:null,hasImage:cached?!!cached.src:n.hasCanvas!==false};
  }),
  emptyLabel:q?'\u627e\u4e0d\u5230\u7b26\u5408\u7684\u7b46\u8a18\u3002':'\u9084\u6c92\u6709\u7b46\u8a18',
  openNote,
  watchCover(image,id){image.classList.add('cover-pending');image.removeAttribute('src');image.hidden=false;image.closest('.note-card')?.classList.add('has-cover');homeCoverRows.set(image,{summary:cards.get(id)});homeCoverObserver.observe(image)},
 });
}
async function openNote(id){
 const seq=++openRequest;
 try{
  const n=await db.note(id);
  if(seq===openRequest&&!note&&n&&!n.deletedAt)edit(n);
 }catch{if(seq===openRequest)toast('無法載入筆記')}
}
function goHome(){cancelCanvasTransfer();++openRequest;finishInlineText();if(objectDraft)document.activeElement?.blur();selectedText=null;if(note&&dirtySinceVersion){save(note);dirtySinceVersion=false}if(dialog.open)dialog.close();note=null;stroke=null;resetEraseGesture();dropBoardFrames();canvas.width=1;canvas.height=1;box.replaceChildren();paintSeq++;$('editor').hidden=true;$('home').hidden=false;list();window.scrollTo(0,0)}
function edit(n,focus=false){cancelHomeCover();++openRequest;setTextListOpen(false);selectedText=null;dirtySinceVersion=false;note=n;$("editor").inert=!gateBInstance;resetBoardNavigation();boardId=n.boards[0].id;$('home').hidden=true;$('editor').hidden=false;$('title').value=n.title;$('body').value=n.body;$('saveState').textContent='';boards();setMode(rememberedView());window.scrollTo(0,0);if(focus)$('body').focus()}
function newNote(focus=false){if(!db){toast('資料庫尚未準備好');return null}const n=makeNote();edit(n,focus);save();return n}
const editState=n=>n.editSteps??={past:[],future:[]};
const copyBoards=n=>clone(n.boards);
function syncStepButtons(){
 const h=note?.editSteps,past=h?.past.length||0,future=h?.future.length||0;
 $('editSteps').hidden=!past&&!future;
 $('undo').disabled=!past;$('redo').disabled=!future;
}
function step(n,op){
 const h=editState(n),last=h.past.at(-1);
 if(op.kind==='field'&&op.before===op.after)return;
 if(op.kind==='field'&&!h.future.length&&last?.kind==='field'&&last.field===op.field&&op.at-last.at<650){
  last.after=op.after;last.at=op.at;if(last.before===last.after)h.past.pop();
 }else{h.past.push(op);if(h.past.length>40)h.past.shift()}
 h.future=[];if(n===note)syncStepButtons();
}
function changesField(field,value){
 if(!note||note[field]===value)return;
 const before=note[field]; try{value=gateBEditField(field,before,before,value)}catch{ $(field).value=before;return }note[field]=value;globalThis.gateBLastFieldEdit={field,value};
 step(note,{kind:'field',field,before,after:value,at:Date.now()});
 dirtySinceVersion=true;save(note,{sceneChanged:false});
}
const eraserLockKeys={imageLock:'imageLocked',textLock:'textLocked',shapeLock:'shapeLocked',penLock:'penLocked'};
function eraserProtected(b,mark){
 if(mark.kind==='image')return b.imageLocked!==false;
 if(mark.kind==='text')return b.textLocked!==false;
 if(mark.kind==='pen')return b.penLocked===true;
 return (mark.kind==='shape'||mark.kind==='arrow')&&b.shapeLocked===true;
}
function applyStep(forward){
 if(!note)return;
 const h=editState(note),from=forward?h.future:h.past,to=forward?h.past:h.future;
 const op=from.at(-1);if(!op)return;
 if(op.kind==='mark'){
  const b=note.boards.find(x=>x.id===op.board);
  if(!b)return;
  b.marks=gateBMarks(b.marks,forward?[...b.marks,op.mark]:b.marks.slice(0,-1));
  boardId=b.id;boards();
  }else if(op.kind==='eraseChanges'||op.kind==='markChanges'||Object.hasOwn(eraserLockKeys,op.kind)){
  const b=note.boards.find(x=>x.id===op.board);if(!b)return;
  if(Object.hasOwn(eraserLockKeys,op.kind))gateBApplyBoardField(b,eraserLockKeys[op.kind],forward?op.before:op.after,forward?op.after:op.before);
  else{
   const changes=forward?op.changes.slice().reverse():op.changes;
   const committed=changes.length?gateBChanges(b,op.changes,forward):b.marks;
   for(const {index,before,after} of changes){
    if(elementFocus?.board===b&&elementFocus.mark===(forward?before:after)){
     const mark=forward?after:before;elementFocus=mark?{board:b,mark}:null;
    }
    /* Rust already committed the topology */
   }
   b.marks=committed;
   if(op.image)gateBApplyBoardField(b,'imageCuts',forward?op.image.before:op.image.after,forward?op.image.after:op.image.before);
   if(op.imageHidden){gateBApplyBoardField(b,'imageHidden',forward?op.imageHidden.before:op.imageHidden.after,forward?op.imageHidden.after:op.imageHidden.before);if(b.imageHidden&&elementFocus?.board===b&&!elementFocus.mark)elementFocus=null}
   if(op.objectLock)gateBApplyBoardField(b,'imageObjectLocked',forward?op.objectLock.before:op.objectLock.after,forward?op.objectLock.after:op.objectLock.before);
  }
  if(currentInkFit(b))fitInkFrame=visibleArtworkFit(b);
  boardId=b.id;selectedText=null;if(!op.keepGroup||selectedMarks?.board!==b)selectedMarks=null;boards();
 }else if(op.kind==='erase'){
  const b=note.boards.find(x=>x.id===op.board);if(!b)return;
  if(forward){for(const {index} of op.removed.slice().reverse())b.marks.splice(index,1)}
  else for(const {index,mark} of op.removed)b.marks.splice(index,0,mark);
  boardId=b.id;selectedText=null;boards();
 }else if(op.kind==='deleteText'){
  const b=note.boards.find(x=>x.id===op.board);
  if(!b)return;
  const next=b.marks.slice();if(forward)next.splice(op.index,1);else next.splice(op.index,0,op.mark);b.marks=gateBMarks(b.marks,next);
  boardId=b.id;selectedText=forward?null:{board:b.id,index:op.index};boards();
 }else if(op.kind==='replaceMark'){
  const b=note.boards.find(x=>x.id===op.board);
  if(!b||b.marks[op.index]?.kind!=='text')return;
  if(elementFocus?.mark===b.marks[op.index])elementFocus={board:b,mark:forward?op.after:op.before};
  gateBApplyProperties(b,[{index:op.index,before:op.before,after:op.after}],forward);
  b.marks[op.index]=forward?op.after:op.before;
  const switched=boardId!==b.id;boardId=b.id;selectedText={board:b.id,index:op.index};if(switched)boards();else{paintEditor(b);showTextObjects();}
 }else if(op.kind==='layerOrder'){
  const b=note.boards.find(x=>x.id===op.board);if(!b)return;
  applyLayerOrder(b,op,forward);boardId=b.id;boards({layerReorder:true});
 }else if(op.kind==='boards'){
  const target=clone(forward?op.after:op.before);
  for(const id of op.topologyBoards??(op.topologyBoard?[op.topologyBoard]:[])){
   const current=note.boards.find(b=>b.id===id),dest=target.find(b=>b.id===id);
   if(!current&&!dest)return;
   gateBBoardTransition(current??{marks:[]},dest??{marks:[]});
  }
  note.boards=target;
  if(op.transfer)boardId=forward?op.transfer.to:op.transfer.from;
  if(!active())boardId=note.boards[0].id;
  selectedText=null;selectedMarks=null;
  if(op.fit){resetBoardNavigation();navigationBoard=boardId;fitBoard=true}
  boards();
 }else if(op.kind==='field'){
  try{note[op.field]=gateBEditField(op.field,note[op.field],forward?op.before:op.after,forward?op.after:op.before)}catch{return}
  $(op.field).value=note[op.field];
 }
 from.pop();to.push(op);if(op.kind==='field')op.at=0;
 syncStepButtons();dirtySinceVersion=true;save(note,{sceneChanged:op.kind!=='field'});
}
$('undo').onclick=()=>applyStep(false);$('redo').onclick=()=>applyStep(true);
function boards({deferEffectPaint=false,effectPhotos,layerReorder=false}={}){if(!note)return;sceneDirty=true;if(inlineText&&inlineText.board!==active())finishInlineText(false);syncStepButtons();if(mode==='move')syncPickList();else{showTextObjects();refreshElementList()}$('boards').hidden=note.boards.length<2;const tabs=$('boards'),tabScroll=tabs.scrollLeft;tabs.replaceChildren(...note.boards.map(b=>{const k=btn(boardTitle(b),()=>{boardId=b.id;boards();setMode(rememberedView())});k.dataset.boardId=b.id;k.setAttribute('aria-pressed',String(b.id===boardId));return k}));tabs.scrollLeft=tabScroll;const title=boardTitle(active());boardMenuName.textContent=title;boardMenuTool.title='管理畫布：'+title;boardMenuTool.setAttribute('aria-description','目前畫布：'+title);drawBoard({deferEffectPaint,effectPhotos,layerReorder})}

// Decoded pixels belong to an asset, not to how it is positioned on the board.
// The same bitmap can move between the original/background slot and an image layer.
const boardBitmapCache=new Map();
const boardBitmapBudget=32*1024*1024;
let boardBitmapBytes=0,boardFrame=null,pendingBoardFrame=null,cancelColdBoardRaster=null;
function cancelBoardRasters(){
 cancelHeavyCamera();releasePanEdge();
 clearTimeout(expandedIdle);expandedIdle=0;
 cancelCameraRaster?.();cancelCameraRaster=null;
 cancelColdBoardRaster?.();cancelColdBoardRaster=null;
}
function dropBoardFrames(){
 releaseHeavyMove();cancelBoardRasters();clearExactStretchFrames();
 panFrames.clear();displayedPanFrame=null;expandedFrame=null;
 overflowBoard.hidden=true;overflowBoard.width=overflowBoard.height=1;
 cancelFitAllJob();lastFitBounds=null;
 boardPresenter?.release();
 cancelEffectPaint();clearCommittedPhotoWorker();residentPhotoBoard=null;
 cancelFitPrime();boardImage=null;boardFrame=null;pendingBoardFrame=null;staticFrame=null;sceneBoard=null;sceneIndex.clear();editorQueue.cancel();resetEditorPreview();viewportPainter.clear();expandedPrefix.clear();layerPrefix.clear();clearEditorMaskMemos();
 boardBitmapCache.clear();boardBitmapBytes=0;
}
function cachedBoardBitmap(owner,key,src){
 const displayed=boardFrame?.noteId===owner.id?boardFrame.decoded.get(key):null;
 if(displayed?.src===src)return displayed;
 const entry=boardBitmapCache.get(key);
 if(entry?.noteId!==owner.id||entry.src!==src)return null;
 boardBitmapCache.delete(key);boardBitmapCache.set(key,entry);
 return entry;
}
function keepBoardBitmap(owner,key,src,image){
 const bytes=image.naturalWidth*image.naturalHeight*4,entry={noteId:owner.id,src,image,bytes};
 if(note?.id!==owner.id||bytes>boardBitmapBudget)return entry;
 const old=boardBitmapCache.get(key);
 if(old){boardBitmapBytes-=old.bytes;boardBitmapCache.delete(key)}
 while(boardBitmapBytes+bytes>boardBitmapBudget&&boardBitmapCache.size){
  const first=boardBitmapCache.keys().next().value;
  boardBitmapBytes-=boardBitmapCache.get(first).bytes;boardBitmapCache.delete(first);
 }
 boardBitmapCache.set(key,entry);boardBitmapBytes+=bytes;return entry;
}
async function drawBoard({deferEffectPaint=false,effectPhotos,layerReorder=false}={}){
 const owner=note,b=active();if(!b)return;
 cancelBoardRasters();
 const coldHeavy=b.marks.length>=24&&b.marks.some(heavyStretchMark)&&(!boardFrame||boardFrame.noteId!==owner.id||boardFrame.boardId!==b.id);
 cancelEffectPaint();
 if(reuseCommitWorkers&&residentPhotoBoard!==b){clearCommittedPhotoWorker();residentPhotoBoard=b}
 if(navigationBoard!==b.id){resetBoardNavigation();navigationBoard=b.id;fitBoard=!!b.marks.length}
 const seq=++paintSeq,base=b.imageHidden?null:b.asset;
 const layers=new Set(imageMarks(b).map(m=>m.asset));
 const keys=new Set([base,...layers]);keys.delete(null);
 const decoded=new Map(),missing=[];
 for(const key of keys){
  const src=owner.assets?.[key];if(!src)continue;
  const old=cachedBoardBitmap(owner,key,src);
  if(old)decoded.set(key,old);else missing.push([key,src]);
 }
 if(memoLayerMasks&&boardFrame&&(boardFrame.noteId!==owner.id||boardFrame.boardId!==b.id||missing.length||canvas.width!==b.w||canvas.height!==b.h))clearEditorMaskMemos();
 const render=()=>{
  pendingBoardFrame=null;
  boardFrame={noteId:owner.id,boardId:b.id,decoded};overviewWithoutBase.delete(b);
  boardImage={
   base:decoded.get(base)?.image??null,
   layers:new Map([...layers].flatMap(key=>decoded.has(key)?[[key,decoded.get(key).image]]:[])),
  };
  if(canvas.width!==b.w)canvas.width=b.w;
  if(canvas.height!==b.h)canvas.height=b.h;
  if(coldHeavy&&!deferEffectPaint&&!layerReorder){
   const images=boardImage,ownerBoard=boardFrame;
   const current=()=>active()===b&&note===owner&&seq===paintSeq&&boardFrame===ownerBoard;
   const bounds=contentBounds(ctx,b);
   boardBounds=bounds;lastLayoutKey=b.id+':'+b.w+'x'+b.h;staticFrame=null;expandedFrame=null;
   overflowBoard.hidden=true;
   canvas.style.removeProperty('opacity');overflowBoard.style.removeProperty('visibility');
   ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
   layoutBoard(b);pendingBoardFrame={board:b,hold:true,initial:true};
   const exactCopy=(node,source,matrix)=>{
    if(node.width!==source.width)node.width=source.width;
    if(node.height!==source.height)node.height=source.height;
    const target=node.getContext('2d');target.resetTransform();target.clearRect(0,0,node.width,node.height);
    target.drawImage(source,0,0);target.setTransform(matrix);
   };
   const ready=()=>{
    if(!current())return;
    cancelColdBoardRaster=null;pendingBoardFrame=null;
    staticFrame={board:b,images,bounds,heavyStretch:true};
    layoutBoard(b);refreshVisiblePreviews();presentSettledBoard(b);
   };
   const initialDensity=boardScale(b)*(window.devicePixelRatio||1);
   // A zoomed-out heavy board needs only the pixels it will present.
   // Leave the full-size backing raster cold; exact export still uses the model.
   if(isHeavyInteractive(b)&&initialDensity>0&&initialDensity<.82){
    cancelColdBoardRaster=paintExpandedInSlices(b,images,bounds,initialDensity,current,(source,matrix)=>{
     if(!current())return;
     exactCopy(overflowBoard,source,matrix);overflowBoard.hidden=false;
     overviewWithoutBase.add(b);
     expandedFrame={board:b,images,region:bounds,density:initialDensity,camera:!!camera,marksRef:b.marks};
     rememberExactStretchFrame(b,images,bounds,initialDensity,source,matrix);
     ready();
    });
    if(cancelColdBoardRaster)return;
   }
   cancelColdBoardRaster=paintExpandedInSlices(b,images,{x:0,y:0,w:b.w,h:b.h},1,current,(source,matrix)=>{
    if(!current())return;
    exactCopy(canvas,source,matrix);
    const s=boardScale(b),density=s*(window.devicePixelRatio||1);
    if(density<=1.001&&bounds.x===0&&bounds.y===0&&bounds.w===b.w&&bounds.h===b.h){ready();return}
    const area=camera?{x:camera.x,y:camera.y,w:boardWorld.clientWidth/s,h:boardWorld.clientHeight/s}:bounds;
    cancelColdBoardRaster=paintExpandedInSlices(b,images,area,density,current,(source,matrix)=>{
     if(!current())return;
     exactCopy(overflowBoard,source,matrix);overflowBoard.hidden=false;
     expandedFrame={board:b,images,region:area,density,camera:!!camera,marksRef:b.marks};
     ready();
    });
    if(!cancelColdBoardRaster){pendingBoardFrame=null;paintEditor(b);refreshVisiblePreviews()}
   });
   if(cancelColdBoardRaster)return;
   pendingBoardFrame=null;
  }
  if(deferEffectPaint&&!missing.length)queueEffectPaint(owner,b,refreshVisiblePreviews,effectPhotos);
  else{paintEditor(b,false,false,!missing.length&&layerReorder);refreshVisiblePreviews()}
  if(!deferEffectPaint)primeVisibleFit(b,boardImage,seq);
 };
 const addCover=()=>{
  const key=coverKey(owner),cover=decoded.get(key)?.image;
  if(cover&&!owner.thumbnails?.[key]){
   (owner.thumbnails??={})[key]=makeThumbnail(cover);put(owner).catch(()=>{});
  }
 };
 if(!missing.length){render();addCover();return}
 const hold=boardFrame?.noteId===owner.id&&boardFrame.boardId===b.id&&canvas.width===b.w&&canvas.height===b.h;
 const deferIncomplete=!hold&&b.marks.length>=24&&b.marks.some(heavyStretchMark);
 if(deferIncomplete){
  // Do not replay dense geometry twice just because the source photo has
  // not finished decoding. Clear the outgoing note before holding this frame.
  boardImage=null;staticFrame=null;expandedFrame=null;resetEditorPreview();
  canvas.width=b.w;canvas.height=b.h;overflowBoard.hidden=true;
  canvas.style.removeProperty('opacity');overflowBoard.style.removeProperty('visibility');
  boardBounds=contentBounds(ctx,b);layoutBoard(b);
 }else if(!hold)render();
 pendingBoardFrame={board:b,hold:hold||deferIncomplete,initial:deferIncomplete};
 const results=await Promise.allSettled(missing.map(async([key,src])=>[key,keepBoardBitmap(owner,key,src,await loadImage(src))]));
 if(seq!==paintSeq||note!==owner||active()!==b)return;
 for(const result of results)if(result.status==='fulfilled')decoded.set(...result.value);
 render();addCover();
 if(results.some(result=>result.status==='rejected'))toast('部分圖片無法顯示');
}
function setMode(next){
 next=normalizeViewMode(next);
 if(next==='move'&&selectedMarks?.filter)delete selectedMarks.filter;
 if(mode!==next&&(stretchMode(mode)||stretchMode(next))){if(stretchDrag)stopStretchDrag();stretchSelection=null;elementFocus=null;selectedMarks=null}
 if(next!=='text')setTextListOpen(false);
 mode=next;stroke=null;uncheckedGroup=null;
 const drawing=next==='pen'||next==='arrow'||next==='erase'||next==='shape';
 const manipulating=interactionTools.has(next);
 if(viewGesture){clearTimeout(viewGesture.hold);viewGesture=null;strokeBounds=null;paintEditor()}
 const browsing=next==='pan'||next==='view';
 if(browsing||next==='multi'){elementFocus=null;selectedMarks=null}
 if(!manipulating)selectedMarks=null;
 if(browsing){
  selectedText=null;dragText=null;selectionBeforePinch=null;
  for(const row of $('textObjects').querySelectorAll('[data-selected=true]'))row.dataset.selected='false';
  positionTextSelection();
 }
 refreshShapeTool();refreshViewTool(next);refreshPenTool();refreshEraserTool();
 drawingStage.classList.toggle('canvas-gestures',manipulating||drawing||next==='text');
 drawingStage.classList.toggle('canvas-fixed',next==='view');
 boardWorld.classList.toggle('manipulating',manipulating);boardWorld.dataset.interaction=manipulating?next:'';
 if(eraseGesture){if(commitTextureMode==='prewarm'&&eraseGesture.photoPrimeQueued)clearCommittedPhotoWorker();resetEraseGesture();strokeBounds=null;paintEditor()}
 canvas.classList.toggle('inking',drawing);
 boardWorld.classList.toggle('inking',drawing);
 for(const [tool,key] of [['viewMode','view'],['pen','pen'],['arrow','arrow'],['erase','erase'],['imageMode','image']])$(tool).setAttribute('aria-pressed',String(key===next||(key==='arrow'&&next==='shape')||(key==='view'&&manipulating)));
 if(next==='text')setTextListOpen(true);
 else if(drawing||manipulating){selectedText=null;dragText=null;showTextObjects()}
 if(next==='move')syncPickList();else refreshElementList();
 positionViewBox();
}
function nextOriginalName(n){
 if(!Number.isSafeInteger(n.originalSerial)){
  let high=Object.values(n.assets).filter(src=>typeof src==='string'&&src.startsWith('data:image/')).length;
  for(const group of [n.boards,...n.versions.map(v=>v.boards),...(n.versionDrafts??[]).map(d=>d.boards)]){
   for(const b of group)for(const item of [b,...imageMarks(b)]){
    const value=Number(defaultPhotoNumber.exec(item.name)?.[1]);
    if(Number.isSafeInteger(value))high=Math.max(high,value);
   }
  }
  n.originalSerial=high;
 }
 return '圖片 '+(++n.originalSerial);
}
function changeBoards(owner,change,{fit=false,deferEffectPaint=false,effectPhotos,topologyBoard}={}){
 const before=copyBoards(owner);
 change();
 step(owner,{kind:'boards',before,after:copyBoards(owner),fit,topologyBoard});
 selectedText=null;selectedMarks=null;
 if(fit){resetBoardNavigation();navigationBoard=boardId;fitBoard=true}
 dirtySinceVersion=true;boards({deferEffectPaint,effectPhotos});save(owner).catch(()=>toast('變更尚未儲存'));
}
function renameBoardItem(owner,b,kind,mark=null){
 const name=()=>kind==='canvas'?boardTitle(b):photoDisplayName(mark?.name??b.name);
 const field=el('input');field.value=name();field.maxLength=80;field.setAttribute('aria-label',kind==='canvas'?'畫布名稱':'圖片名稱');
 const submit=()=>{
  const value=field.value.trim();
  if(!value){field.focus();return}
  if(note!==owner||!owner.boards.includes(b)||(mark&&!b.marks.includes(mark)))return;
  if(kind==='image'&&((!mark&&!showsOriginal(b))||isElementLocked(b,mark)))return;
  if(value!==name())changeBoards(owner,()=>{
   if(kind==='canvas')gateBApplyBoardField(b,'canvasTitle',b.canvasTitle,value);
   else if(mark)gateBApplyBoardField(mark,'name',mark.name,value);
   else{b.canvasTitle??=boardTitle(b);gateBApplyBoardField(b,'name',b.name,value)}
  });
  dialog.close();
 };
 const row=el('div',undefined,'row');row.append(field,btn('儲存',submit,'primary'));
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit()}};
 pop('改名',row);field.focus();field.select();
}
function originalLayer(b){
 return {kind:'image',asset:b.asset,name:b.name,locked:b.imageObjectLocked===true,points:[[0,0],[1,1]],cuts:b.imageCuts};
}
function rebaseLayer(m,source,target,dx,dy){
 const cuts=Object.fromEntries(['cuts','inkEffects'].filter(k=>m[k]).map(k=>[k,m[k].map(c=>mapCutPath(c,([x,y])=>[x+dx,y+dy]))]));
 const space={...reframeTransform(m.transform,1,dx,dy),...rebaseStretchOps(m.stretchOps,1,dx,dy)};
 if(m.kind==='group')return {...m,...cuts,...space,members:m.members.map(child=>rebaseLayer(child,source,target,dx,dy))};
 return {...m,...space,
  points:m.points.map(([x,y])=>[(x*source.w+dx)/target.w,(y*source.h+dy)/target.h]),
  ...cuts,
  ...(m.kind==='text'?{fontSize:markSize(m,source.w,source.h),locked:m.locked===true}:m.kind!=='image'?strokeWidthFields(markStrokeWidth(m,source.w,source.h)):{})
 };
}
function boardContent(source,target,dx=0,dy=0){
 const layers=showsOriginal(source)?[originalLayer(source),...source.marks]:source.marks;
 return layers.map(m=>rebaseLayer(m,source,target,dx,dy));
}
async function fillBoardPreviews(owner,queue){
 for(const {slot,board} of queue){
  const isOpen=()=>dialog.open&&slot.isConnected&&note===owner;
  if(!isOpen())return;
  try{
   const thumbnail=await renderSnapshot(board,owner.assets,144);
   if(isOpen())slot.replaceChildren(thumbnail);
  }catch{/* Leave the placeholder if this board cannot be rendered. */}
 }
}
function addPaperPage(owner,format){
 if(note!==owner)return;
 const {w,h}=pageDimensions(format),taken=new Set(owner.boards.map(boardTitle));
 let serial=1;while(taken.has('\u9801\u9762 '+serial))serial++;
 const page=freshBoard('\u9801\u9762 '+serial,null,w,h);
 page.page={kind:'paper',format};
 finishInlineText(true);commitTextObjectDraft();
 changeBoards(owner,()=>{owner.boards.push(page);boardId=page.id},{fit:true});
 dismissDialog();setMode(rememberedView());
}
async function addPdfPages(owner,file,upload,status){
 if(note!==owner||!dialog.open||upload.disabled)return;
 const head=owner.headVersionId,controller=new AbortController();
 const current=()=>note===owner&&!owner.deletedAt&&owner.headVersionId===head&&dialog.open&&upload.isConnected;
 const observer=new MutationObserver(()=>{if(!current())controller.abort()});
 observer.observe(dialog,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
 upload.disabled=true;status.textContent='\u8b80\u53d6\u4e2d\u2026';
 try{
  const {readPdfPages}=await import('./page-pdf-import.js');
  const {original,filename,pages}=await readPdfPages(file,{signal:controller.signal});
  if(!current())return;
  const source='pdf:'+id(),titles=new Set(owner.boards.map(boardTitle)),assets={[source]:original};
  const boardsToAdd=pages.map(({w,h,widthPt,heightPt,number,image})=>{
   const base=filename.replace(/\.pdf$/i,'').slice(0,58)||'PDF';
   let title=base+' '+number,i=2;while(titles.has(title))title=base+' '+number+' ('+(i++)+')';titles.add(title);
   const key=id(),b=freshBoard(title,key,w,h);
   b.canvasTitle=title;b.imageObjectLocked=true;b.page={kind:'pdf',widthPt,heightPt,number,source,filename};
   assets[key]=image;return b;
  });
  finishInlineText(true);commitTextObjectDraft();
  changeBoards(owner,()=>{Object.assign(owner.assets,assets);owner.boards.push(...boardsToAdd);boardId=boardsToAdd[0].id},{fit:true});
  dismissDialog();setMode(rememberedView());
 }catch(error){
  if(!current())return;
  status.textContent=error?.name==='PasswordException'?'\u4e0d\u652f\u63f4\u52a0\u5bc6 PDF':
   ({size:'PDF \u4e0a\u9650 8 MB',pages:'PDF \u4e0a\u9650 '+MAX_PDF_PAGES+' \u9801',preview:'PDF \u9810\u89bd\u592a\u5927',timeout:'PDF \u8b80\u53d6\u903e\u6642'})[error?.message]||
   '\u7121\u6cd5\u532f\u5165\u9019\u500b PDF';
 }finally{observer.disconnect();upload.disabled=false}
}

function paperPageActions(owner){
 const row=el('div',undefined,'row paper-actions');
 const size=el('select');size.id='paperFormat';size.setAttribute('aria-label','\u7d19\u5f35\u5c3a\u5bf8');
 const labels={a4:'A4','a4-landscape':'A4 \u6a6b\u5f0f',letter:'Letter','letter-landscape':'Letter \u6a6b\u5f0f'};
 for(const key of Object.keys(PAGE_FORMATS)){const option=el('option',labels[key]);option.value=key;size.append(option)}
 const add=btn('\u65b0\u589e\u9801\u9762',()=>addPaperPage(owner,size.value),'quiet');add.id='addPaperPage';row.append(size,add);
 const picker=el('input');picker.type='file';picker.accept='.pdf,application/pdf';picker.hidden=true;picker.id='paperPdfFile';row.append(picker);
 const upload=btn('\u532f\u5165 PDF',()=>picker.click(),'quiet');upload.id='importPaperPdf';
 const status=el('span');status.setAttribute('role','status');row.append(upload,status);
 picker.onchange=()=>{const file=picker.files?.[0];picker.value='';if(file)void addPdfPages(owner,file,upload,status)};
 const page=active()?.page,source=page?.kind==='pdf'&&owner.assets[page.source];
 if(isPdfSource(source)){
  const original=btn('\u4e0b\u8f09 PDF \u539f\u6a94',()=>{
   const bytes=Uint8Array.from(atob(source.slice(PDF_SOURCE_PREFIX.length)),c=>c.charCodeAt(0));
   saveAs(new Blob([bytes],{type:'application/pdf'}),page.filename);
  },'quiet');original.id='downloadSourcePdf';row.append(original);
 }
 if(owner.boards.some(b=>b.page)){
  const download=btn('\u532f\u51fa PDF',async()=>{
   if(note!==owner)return;
   finishInlineText(true);commitTextObjectDraft();
   if(owner.boards.filter(b=>b.page).length>MAX_PDF_PAGES){toast('\u4e00\u6b21\u6700\u591a\u532f\u51fa '+MAX_PDF_PAGES+' \u9801');return}
   download.disabled=true;
   try{const blob=await exportPaperPdf(clone(owner.boards),{...owner.assets});saveAs(blob,'NOTEE-pages.pdf')}
   catch{toast('PDF \u532f\u51fa\u5931\u6557')}
   finally{download.disabled=false}
  },'quiet');download.id='exportPaperPdf';row.append(download);
 }
 return row;
}
function manageBoards(){
 const owner=note,current=active();if(!current)return;
 const list=el('div',undefined,'photo-board-list'),queue=[];
 for(const board of owner.boards){
  const name=boardTitle(board);
  const exists=()=>note===owner&&owner.boards.includes(board);
  const rename=()=>{if(dialog.open&&exists())renameBoardItem(owner,board,'canvas')};
  const remove=()=>{
   if(!exists()||owner.boards.length<2)return;
   const index=owner.boards.indexOf(board);
   changeBoards(owner,()=>{
    owner.boards.splice(index,1);
    if(boardId===board.id)boardId=owner.boards[Math.min(index,owner.boards.length-1)].id;
   });
   manageBoards();toast('已刪除畫布，可用上一步復原');
  };
  const open=btn('',()=>{if(!exists())return;dialog.close();boardId=board.id;boards();setMode(rememberedView())},'photo-board-open');
  open.dataset.openBoard=board.id;
  if(board===current)open.setAttribute('aria-current','true');
  open.setAttribute('aria-description',owner.boards.length>1?'左滑或按 Alt 加左方向鍵刪除。長按或按 F2 改名。':'長按或按 F2 改名。');
  open.setAttribute('aria-keyshortcuts',owner.boards.length>1?'F2 Alt+ArrowLeft':'F2');
  open.onkeydown=e=>{
   if(e.key==='F2'||e.altKey&&e.key==='ArrowLeft'&&owner.boards.length>1){e.preventDefault();if(e.key==='F2')rename();else remove()}
  };
  let press=null;
  const cancelPress=()=>{clearTimeout(press?.timer);press=null};
  open.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   cancelPress();press={x:e.clientX,y:e.clientY,timer:setTimeout(rename,430)};
  };
  open.onpointermove=e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)cancelPress()};
  open.onpointerup=open.onpointercancel=open.onpointerleave=cancelPress;
  open.oncontextmenu=e=>e.preventDefault();
  const slot=el('span',undefined,'photo-board-thumb');slot.setAttribute('aria-hidden','true');
  slot.innerHTML=toolIcon('M4 5h16v14H4z M5 17l4-4 3 3 3-4 4 5 M8 9h.01');
  queue.push({slot,board});open.append(slot,el('span',name,'photo-board-name'));
  const row=el('div',undefined,'element-swipe-row photo-board-row'),face=el('div',undefined,'text-object-face');
  const [,trash]=makeSwipeHints();
  face.append(open);row.append(trash,face);list.append(row);
  enableRowSwipe(row,open,remove,()=>owner.boards.length<2,dir=>dir<0);
 }
 const add=btn('新增畫布',()=>{
  if(note!==owner)return;
  const next=freshBoard(),names=new Set(owner.boards.map(boardTitle));
  let n=owner.boards.length+1;while(names.has('畫布 '+n))n++;
  next.canvasTitle='畫布 '+n;
  changeBoards(owner,()=>{owner.boards.push(next);boardId=next.id});
  dialog.close();setMode(rememberedView());
 },'quiet');
 popBrowse('管理畫布',list,add,paperPageActions(owner));
 void fillBoardPreviews(owner,queue);
}
$('boardMenu').onclick=manageBoards;
function point(e){const r=canvasFrame();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]}

function readFile(file){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(file)})}
const captureImageTarget=()=>({owner:note,board:active(),head:note?.headVersionId});
const validImageTarget=(owner,board,head)=>!owner.deletedAt&&owner.boards.includes(board)&&owner.headVersionId===head;
async function attachImage(target,data,name=null,{board=null,head=target.headVersionId,stillCurrent=()=>true}={}){
 if(!raster.test(data))throw new Error('Unsupported image');
 const im=await loadImage(data),scale=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight));
 if(!stillCurrent()||target.deletedAt||board&&!validImageTarget(target,board,head))throw new Error('Canvas changed');
 const w=Math.max(1,Math.round(im.naturalWidth*scale)),h=Math.max(1,Math.round(im.naturalHeight*scale));
 if(board)gateBBoardTransition(board,board);
 const before=copyBoards(target),key=id(),assigned=name??nextOriginalName(target);
 target.assets[key]=data;(target.thumbnails??={})[key]=makeThumbnail(im);
 const b=board??freshBoard(assigned,key,w,h);
 if(!board){gateBBoardTransition({marks:[]},b);target.boards.push(b)}
 else if(!b.page&&!b.asset&&!b.marks.length&&['畫布','白紙'].includes(b.name)){const dest={...b,name:assigned,asset:key,w,h};gateBBoardTransition(b,dest);Object.assign(b,dest)}
 else{
  const a=contentBounds(ctx,b),s=b.page?Math.min(1,b.w*.8/w,b.h*.8/h):1,
   x=b.page?(b.w-w*s)/2:a.x+a.w+24,y=b.page?(b.h-h*s)/2:a.y;
  b.marks=gateBMarks(b.marks,[...b.marks,{kind:'image',asset:key,name:assigned,points:[[x/b.w,y/b.h],[(x+w*s)/b.w,(y+h*s)/b.h]]}]);
 }
 step(target,{kind:'boards',before,after:copyBoards(target),topologyBoards:[b.id]});
 return b;
}
async function importImages(files,destination=captureImageTarget(),stillCurrent=()=>true){
 const list=Array.from(files).slice(0,10);if(!list.length)return;
 const {owner,head}=destination,n=owner??makeNote(),b=destination.board??n.boards[0];
 let opened=false;
 for(const file of list){
  if(!stillCurrent()||!validImageTarget(n,b,head)){toast('畫布已切換版本或移除，未加入圖片');break}
  if(file.size>12*1024*1024){toast('單張圖片上限 12 MB');continue}
  try{
   await attachImage(n,await readFile(file),null,{board:b,head,stillCurrent});
   if(!owner&&!opened&&!note){opened=true;edit(n)}
   if(note===n){
    dirtySinceVersion=true;
    if(active()===b)boards()
   }
   await save(n);
  }catch{
   if(!stillCurrent()||!validImageTarget(n,b,head)){toast('畫布已切換版本或移除，未加入圖片');break}
   toast('此圖片無法讀取，請試 PNG 或 JPEG');
  }
 }
 if(!note)requestAnimationFrame(()=>{if(!note)window.scrollTo(0,0)});
}
function saveAs(blob,name){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}

const graphColors=['#527862','#886bb0','#2c789b','#ad6637','#9b4e69','#527f89'];
async function updateVersionHistory(owner,change,message,focusId){
 if(note!==owner||versionTransition)return;
 const before={versions:owner.versions,versionDrafts:owner.versionDrafts,updated:owner.updated};
 const scroll=box.scrollTop,wasHistory=$('dialogTitle').textContent==='版本歷程';
 if(!change())return;
 versionTransition=true;
 try{
  await save(owner);
  if(note===owner&&dialog.open){
   showHistory();
   if(wasHistory)box.scrollTop=scroll;
   if(focusId)[...box.querySelectorAll('.history-card')].find(row=>row.dataset.versionId===focusId)?.focus({preventScroll:true});
  }
  toast(message);
 }catch{Object.assign(owner,before);if(note===owner&&dialog.open&&wasHistory){showHistory();box.scrollTop=scroll}}
 finally{versionTransition=false}
}
function confirmDeleteVersion(owner,v){
 if(note!==owner||versionTransition||v.locked===true||owner.headVersionId===v.id)return;
 const actions=el('div',undefined,'version-confirm-actions');
 const cancel=btn('取消',showHistory,'quiet');
 actions.append(cancel,btn('刪除版本',()=>updateVersionHistory(owner,()=>deleteVersion(owner,v.id),'已刪除版本'),'danger'));
 popConfirm('刪除這個版本？',el('p',v.name+' 將從版本歷程移除，其他版本會保留。','muted'),actions);
 cancel.focus({preventScroll:true});
}
function confirmDeleteBranch(owner,v,branch){
 if(note!==owner||versionTransition||v.branchId==='main'||ensureGraph(owner).head?.branchId===v.branchId)return;
 const count=owner.versions.filter(row=>row.branchId===v.branchId).length;
 const actions=el('div',undefined,'version-confirm-actions');
 const cancel=btn('取消',()=>versionPreview(owner,v),'quiet');
 const remove=btn('刪除分支',async()=>{
  if(note!==owner||versionTransition)return;
  const before={versions:owner.versions,versionDrafts:owner.versionDrafts,updated:owner.updated};
  if(!deleteBranch(owner,v.branchId))return;
  versionTransition=true;remove.disabled=true;cancel.disabled=true;
  try{await save(owner);if(note===owner&&dialog.open)showHistory();toast('已刪除分支')}
  catch{Object.assign(owner,before);if(note===owner&&dialog.open)versionPreview(owner,v)}
  finally{versionTransition=false}
 },'danger');
 actions.append(cancel,remove);
 popConfirm('刪除'+branch+'？',el('p','將刪除這個分支的 '+count+' 個版本與草稿；主線及其他分支會保留。','muted'),actions);
 cancel.focus({preventScroll:true});
}
function preferredVersionBoard(version){
 return version.boards.find(b=>b.id===boardId)
  ??version.boards.find(b=>boardHasPhoto(b)||b.marks.length)
  ??version.boards[0];
}
const versionThumbnails=new WeakMap();
function mountVersionThumbnails(tiles,assets){
 let queue=Promise.resolve();
 const observe=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting)continue;
   observe.unobserve(target);
   const board=tiles.get(target);
   queue=queue.then(async()=>{
    if(!dialog.open||!target.isConnected)return;
    let src=versionThumbnails.get(board);
    if(!src){
     const preview=await renderSnapshot(board,assets,80);
     src=preview.toDataURL('image/webp',.8);
     versionThumbnails.set(board,src);
    }
    if(!dialog.open||!target.isConnected)return;
    const img=el('img');img.alt='';img.src=src;img.decoding='async';
    target.replaceWith(img);
   }).catch(()=>{});
  }
 });
 for(const tile of tiles.keys())observe.observe(tile);
 historyThumbnailObserver=observe;
}
function showHistory(){
 const owner=note;if(!owner)return;
 const graph=ensureGraph(owner),list=el('div',undefined,'historyList');
 if(!owner.versions.length){list.append(el('p','還沒有版本','muted'));popBrowse('版本歷程',list);return}
 const group=el('div',undefined,'version-graph'),tiles=new Map();
 const ordered=owner.versions.slice().reverse(),rows=new Map(ordered.map((v,i)=>[v.id,i]));
 const laneGap=Math.min(16,84/Math.max(1,graph.branches.size-1)),laneWidth=22+laneGap*(graph.branches.size-1);
 const laneX=v=>10+(graph.branches.get(v.branchId)||0)*laneGap;
 const rowY=i=>i*64+32;
 group.style.setProperty('--graph-width',laneWidth+'px');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.classList.add('version-graph-lines');svg.setAttribute('aria-hidden','true');
 svg.setAttribute('viewBox','0 0 '+laneWidth+' '+ordered.length*64);svg.setAttribute('preserveAspectRatio','none');
 const add=(tag,attrs)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));svg.append(e)};
 for(const [i,v] of ordered.entries()){
  const p=rows.get(v.parentId);if(p===undefined)continue;
  const x=laneX(v),px=laneX(ordered[p]),y=rowY(i),py=rowY(p),bend=Math.min(18,(py-y)/2);
  const curve=x===px?'M '+x+' '+y+' V '+py:'M '+x+' '+y+' V '+(py-bend)+' Q '+x+' '+py+' '+px+' '+py;
  add('path',{d:curve,fill:'none',stroke:graphColors[graph.branches.get(v.branchId)%graphColors.length],'stroke-width':1.8});
 }
 for(const [i,v] of ordered.entries()){
  const lane=graph.branches.get(v.branchId)||0,branch=lane?'分支 '+lane:'主線',current=v.id===owner.headVersionId;
  add('circle',{cx:laneX(v),cy:rowY(i),r:current?5:4,fill:current?graphColors[lane%graphColors.length]:'#fff','stroke-width':1.8,stroke:graphColors[lane%graphColors.length]});
  const b=btn('',()=>versionPreview(owner,v),'history-card');
  b.dataset.versionId=v.id;b.dataset.parentId=v.parentId||'';b.dataset.branchId=v.branchId;
  b.setAttribute('aria-label',[v.name,branch,when(v.t),current?'目前版本':''].filter(Boolean).join('，'));
  if(current)b.setAttribute('aria-current','true');
  const board=preferredVersionBoard(v),tile=el('span','Aa','version-paper');
  tile.setAttribute('aria-hidden','true');b.append(tile);
  if(board&&(boardHasPhoto(board)||board.marks.length))tiles.set(tile,board);
  const info=el('span',undefined,'version-info');
  const label=el('small',undefined,'version-meta');
  label.append(el('span',branch,'version-branch'),el('span',when(v.t),'version-time'));
  info.append(el('strong',v.name),label);
  const marker=el('span',current?'目前':'›',current?'current-version':'version-chevron');
  marker.setAttribute('aria-hidden','true');
  const locked=v.locked===true,canRemove=!current&&!locked;
  const state=el('span',undefined,'version-state');state.append(marker);
  if(locked){
   const lock=el('span',undefined,'version-lock');lock.innerHTML=closedLockIcon;
   lock.setAttribute('aria-hidden','true');state.prepend(lock);
  }
  const description=locked?'已鎖定，右滑解鎖。':current?'目前使用的版本不能刪除。右滑鎖定。':'左滑刪除，右滑鎖定。';
  b.setAttribute('aria-description',description);
  b.setAttribute('aria-keyshortcuts',canRemove?'Alt+ArrowRight Alt+ArrowLeft':'Alt+ArrowRight');
  b.append(info,state);
  const shell=el('div',undefined,'element-swipe-row version-swipe-row');
  const face=el('div',undefined,'text-object-face'),[hint,trash]=makeSwipeHints();
  shell.dataset.locked=String(locked);showSwipeLock(hint,locked);
  face.append(b);shell.append(hint,trash,face);list.append(shell);
  const swiped=(direction,keyboard=false)=>{
   if(direction<0){if(canRemove)confirmDeleteVersion(owner,v);return}
   updateVersionHistory(owner,()=>setVersionLocked(owner,v.id,!locked),locked?'已解鎖版本':'已鎖定版本',keyboard?v.id:null);
  };
  enableRowSwipe(shell,b,swiped,()=>locked,dir=>dir>0||canRemove);
  b.onkeydown=e=>{
   if(!e.altKey||e.ctrlKey||e.metaKey||e.repeat||!['ArrowRight','ArrowLeft'].includes(e.key))return;
   e.preventDefault();swiped(e.key==='ArrowLeft'?-1:1,true);
  };
 }
 group.append(svg,list);popBrowse('版本歷程',group);
 if(tiles.size)mountVersionThumbnails(tiles,owner.assets);
}
function versionPreview(owner,v){
 const layout=el('div',undefined,'version-layout'),nav=el('div',undefined,'version-nav'),pick=el('div',undefined,'version-switch');
 const back=btn('‹ 版本歷程',showHistory,'version-back');nav.append(back,el('span',when(v.t),'muted'));
 const options=el('select');options.className='version-board';options.setAttribute('aria-label','比較畫布');
 const compareBoards=new Map([...owner.boards,...v.boards].map(b=>[b.id,b]));
 for(const b of compareBoards.values()){const opt=el('option',boardTitle(b));opt.value=b.id;options.append(opt)}
 options.hidden=compareBoards.size<2;
 options.value=preferredVersionBoard(v)?.id??'';
 const image=el('img');image.className='preview';image.alt='版本畫布';image.hidden=true;
 const meta=el('p',undefined,'version-note'),missing=el('p','這個版本沒有這張畫布','muted');
 let saved=true,seq=0,closed=false;
 const frames=new Map();
 const release=entry=>{entry.abort.abort();if(entry.url)URL.revokeObjectURL(entry.url)};
 function getFrame(board){
  let entry=frames.get(board);
  if(entry){frames.delete(board);frames.set(board,entry);return entry}
  entry={abort:new AbortController(),url:null};
  frames.set(board,entry);
  if(frames.size>4){const first=frames.keys().next().value;release(frames.get(first));frames.delete(first)}
  entry.pending=(async()=>{
   const signal=entry.abort.signal,maxSide=1600;
   const heavy=board.marks.length>=80||boardHasPhoto(board);
   let blob=heavy?await renderPngInWorker(board,owner.assets,null,{maxSide,signal}):null;
   if(signal.aborted)return null;
   if(!blob){
    const c=await renderSnapshot(board,owner.assets,maxSide);
    if(signal.aborted)return null;
    blob=await new Promise(resolve=>c.toBlob(resolve));
   }
   if(!blob||signal.aborted)return null;
   const url=URL.createObjectURL(blob),probe=new Image();
   entry.url=url;probe.src=url;
   try{await probe.decode()}catch(error){if(!signal.aborted)release(entry);throw error}
   if(signal.aborted)return null;
   entry.ready=true;return url;
  })().catch(()=>null);
  return entry;
 }
 const past=btn('這個版本',()=>{saved=true;redraw()}),now=btn('目前草稿',()=>{saved=false;redraw()});
 async function redraw(){
  const current=++seq,source=saved?v:owner,b=source.boards.find(board=>board.id===options.value);
  past.setAttribute('aria-pressed',String(saved));now.setAttribute('aria-pressed',String(!saved));
  meta.textContent=[source.title,source.body].filter(Boolean).join('\n');meta.hidden=!meta.textContent.trim();
  missing.hidden=!!b;
  missing.textContent=saved?'這個版本沒有這張畫布':'目前草稿沒有這張畫布';
  if(!b){image.hidden=true;image.removeAttribute('src');image.style.visibility='';layout.removeAttribute('aria-busy');return}
  const entry=getFrame(b);
  const show=url=>{image.src=url;image.hidden=false;image.style.visibility='';layout.removeAttribute('aria-busy')};
  if(entry.ready){show(entry.url);return}
  // Preserve the preview's space while never displaying the previous side as the selected side.
  image.style.visibility='hidden';layout.setAttribute('aria-busy','true');
  try{
   const url=await entry.pending;
   if(closed||current!==seq||!layout.isConnected)return;
   if(!url){frames.delete(b);throw Error('Preview not available')}
   show(url);
  }
  catch{if(current===seq&&layout.isConnected){image.hidden=true;layout.removeAttribute('aria-busy');missing.hidden=false;missing.textContent='無法顯示這張畫布'}}
 }
 pick.append(past,now);options.onchange=redraw;
 const footer=el('div',undefined,'version-footer');
 if(owner.headVersionId!==v.id)
  footer.append(btn('切換到此版本',()=>requestVersionSwitch(owner,v),'primary'));
 else footer.append(btn('返回編輯',()=>dialog.close(),'primary'));
 const {head,branches}=ensureGraph(owner);
 if(v.branchId!=='main'&&v.branchId!==head?.branchId){
  const remove=btn('刪除分支',()=>confirmDeleteBranch(owner,v,'分支 '+branches.get(v.branchId)),'danger');
  remove.disabled=owner.versions.some(row=>row.branchId===v.branchId&&row.locked===true);
  if(remove.disabled)remove.title='分支內有鎖定版本，請先解鎖';
  footer.append(remove);
 }
 layout.append(nav,pick,options,image,missing,meta,footer);pop(v.name,layout);
 disposeVersionPreview=()=>{
  closed=true;disposeVersionPreview=null;
  for(const entry of frames.values())release(entry);
  frames.clear();image.removeAttribute('src');
 };
 redraw();
}
function versionDialog(afterSave=null,onCancel=null){
 const owner=note;if(!owner)return;
 finishInlineText();if(objectDraft)document.activeElement?.blur();
 const form=el('div',undefined,'version-form'),field=el('input');
 field.maxLength=60;field.setAttribute('aria-label','版本名稱');
 const persist=async()=>{
  if(button.disabled||note!==owner||!dialog.open||!box.contains(form))return;
  button.disabled=true;button.textContent='儲存中…';form.setAttribute('aria-busy','true');
  const head=owner.headVersionId,wasDirty=dirtySinceVersion;
  const version=createSnapshot(owner,field.value.trim()||'版本 '+(owner.versions.length+1));
  dirtySinceVersion=false;
  owner.versions.push(version);
  try{
   await save(owner,{versionWrite:true});
   if(afterSave&&dialog.open&&box.contains(form))await afterSave();
   else if(dialog.open&&box.contains(form))dialog.close();
   if(!afterSave)toast('已儲存版本');
  }catch{
   const i=owner.versions.indexOf(version);if(i>=0)owner.versions.splice(i,1);
   if(owner.headVersionId===version.id)owner.headVersionId=head;
   if(note===owner)dirtySinceVersion||=wasDirty;
   button.disabled=false;button.textContent='儲存';form.removeAttribute('aria-busy');
  }
 };
 const button=btn('儲存',persist,'primary');
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();persist()}};
 form.append(field,button);
 const hint=versionSavePlan(owner).branchesFromPast?el('p','儲存後會從這個版本開出新分支。','muted'):null;
 pop('儲存版本',form,...(hint?[hint]:[]),...(onCancel?[btn('取消切換',onCancel,'quiet')]:[]));
 field.focus();
}
function aiDialog(photo=null){
 const owner=note,current=active();if(!boardHasPhoto(current))return;
 const layers=imageMarks(current);
 if(!photo&&layers.length){
  popBrowse('選擇要改的圖片',...(showsOriginal(current)?[btn(current.name,()=>aiDialog(current))]:[]),
   ...layers.map(m=>btn(m.name,()=>aiDialog({asset:m.asset,w:Math.round((m.points[1][0]-m.points[0][0])*current.w),h:Math.round((m.points[1][1]-m.points[0][1])*current.h)}))));
  return;
 }
 const b=photo??current;if(!aiOn){pop('AI 改圖',el('p','本機尚未設定 OpenAI API 金鑰。請依專案 README 設定後重新啟動；筆記和手繪可照常使用。'));return}
 const selection=el('canvas');selection.className='mask-picker';selection.setAttribute('aria-label','拖拉圈選要編輯的區域');selection.width=b.w;selection.height=b.h;selection.style.width='min(100%, '+Math.round(31*b.w/b.h)+'vh, '+b.w+'px)';selection.style.height='auto';const g=selection.getContext('2d');let region=null,from=null,img=null;
 function redraw(){g.clearRect(0,0,b.w,b.h);if(img)g.drawImage(img,0,0,b.w,b.h);if(region){g.strokeStyle='#ff633f';g.lineWidth=Math.max(2,b.w/170);g.strokeRect(...region)}}
 loadImage(owner.assets[b.asset]).then(im=>{img=im;redraw()}).catch(()=>{});
 const pos=e=>{const r=selection.getBoundingClientRect();return [Math.max(0,Math.min(b.w,(e.clientX-r.left)*b.w/r.width)),Math.max(0,Math.min(b.h,(e.clientY-r.top)*b.h/r.height))]};
 selection.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;from=pos(e);selection.setPointerCapture(e.pointerId);region=null;redraw()};
 selection.onpointermove=e=>{if(!from||!selection.hasPointerCapture(e.pointerId))return;const [x,y]=pos(e);region=[Math.floor(Math.min(x,from[0])),Math.floor(Math.min(y,from[1])),Math.ceil(Math.abs(x-from[0])),Math.ceil(Math.abs(y-from[1]))];redraw()};
 selection.onpointerup=()=>{from=null;if(region&&(region[2]<2||region[3]<2))region=null;redraw()};selection.onpointercancel=()=>{from=null;region=null;redraw()};
 function requestBody(prompt){if(!img)throw new Error('圖片尚未載入');const work=document.createElement('canvas');work.width=b.w;work.height=b.h;const c=work.getContext('2d');c.drawImage(img,0,0);if(!region)return {image:work.toDataURL('image/png'),prompt};const image=work.toDataURL('image/png');c.clearRect(0,0,b.w,b.h);c.fillStyle='#000';c.fillRect(0,0,b.w,b.h);c.clearRect(...region);return {image,prompt,mask:work.toDataURL('image/png')}}
 const input=el('textarea');input.placeholder='例如：把卡片縮窄，按鈕放右邊';input.maxLength=2000;input.setAttribute('aria-label','改圖指令');const desc=el('p','只會送出這張圖和你的指令，不會送出其他筆記。','muted');const generate=btn('生成預覽',async()=>{const prompt=input.value.trim();if(!prompt){input.focus();return}generate.disabled=true;desc.textContent='正在生成…';try{const res=await fetch('/api/edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(requestBody(prompt))});const data=await res.json();if(!res.ok||!raster.test(data.image||''))throw new Error(data.error||'沒有收到可用圖片');if(!dialog.open||!box.contains(generate)||note!==owner||owner.deletedAt)return;const view=el('img');view.className='preview';view.alt='AI 改圖預覽';view.src=data.image;let revised=true;pop('比較改版',view,btn('未調整圖片／改版',()=>{revised=!revised;view.src=revised?data.image:owner.assets[b.asset];view.alt=revised?'AI 改圖預覽':'未調整圖片'}),btn('加入草稿',async e=>{const k=e.currentTarget;k.disabled=true;try{const newBoard=await attachImage(owner,data.image,'AI 改版 '+(owner.boards.filter(x=>x.name.startsWith('AI 改版')).length+1));dirtySinceVersion=true;await save(owner);boardId=newBoard.id;boards();dialog.close();toast('已加入草稿')}catch{toast('無法加入草稿');k.disabled=false}},'primary'))}catch(e){desc.textContent=e.message||'無法連線，請稍後再試'}finally{generate.disabled=false}},'primary');pop('AI 改圖',desc,selection,el('p','拖拉圈選範圍，不圈選則編輯整張圖。','muted'),btn('清除圈選',()=>{region=null;redraw()}),input,generate)}
async function exportBackup(){
 try{
  saveAs(await createBackup(db.backupNotes()),'NOTEE-'+new Date().toISOString().slice(0,10)+'.json');
 }catch{toast('無法匯出備份')}
}
const showSettings=()=>popBrowse('選單',btn('最近刪除',showTrash),el('p','備份包含圖片、手繪和版本。匯入不覆蓋既有筆記。','muted'),btn('匯出備份',exportBackup),btn('匯入備份',()=>$('backupFile').click()));
$('backupFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>MAX_BACKUP_BYTES)throw new Error('Backup too large');const imported=prepareBackupImport(await file.text(),id);await put(...imported);dialog.close();list();toast('已匯入 '+imported.length+' 則筆記')}catch{toast('無法匯入這個備份')}};
const fab=$('newNote'),wheel=$('quickWheel');
let dragQuick=null,quickChoice=null,quietClickUntil=0;
const actionsQuick=[
 ['筆記',()=>newNote()],
 ['拍照',()=>selectImageFiles('camera')],
 ['檔案',()=>selectImageFiles('photos')],
 ['貼上',pasteBox]
];
function closeWheel(){
 wheel.hidden=true;fab.setAttribute('aria-expanded','false');
 quickChoice?.classList.remove('aimed');quickChoice=null;
}
function openWheel(){
 if(!dragQuick||$('home').hidden||dialog.open)return;
 try{fab.setPointerCapture(dragQuick.id)}catch{};dragQuick.opened=true;wheel.hidden=false;fab.setAttribute('aria-expanded','true');
}
for(const [name,action] of actionsQuick){
 const option=btn(name,()=>{closeWheel();action()});
 option.quickAction=action;wheel.append(option);
}
function aimQuick(e){
 const choice=[...wheel.children].find(b=>{
  const r=b.getBoundingClientRect();
  return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
 })||null;
 if(choice===quickChoice)return;
 quickChoice?.classList.remove('aimed');quickChoice=choice;quickChoice?.classList.add('aimed');
}
fab.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||dragQuick)return;quietClickUntil=0;
 if(!wheel.hidden){closeWheel();quietClickUntil=performance.now()+700;return}
 dragQuick={id:e.pointerId,x:e.clientX,y:e.clientY,opened:false};
};
fab.onpointermove=e=>{
 const d=dragQuick;if(!d||e.pointerId!==d.id)return;
 if(!d.opened&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>=8)openWheel();
 if(d.opened)aimQuick(e);
};
function finishQuick(e,cancelled=false){
 const d=dragQuick;if(!d||e.pointerId!==d.id)return;
 dragQuick=null;quietClickUntil=performance.now()+700;
 if(cancelled){closeWheel();return}
 if(!d.opened){
  if(!$('home').hidden&&!dialog.open&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8
   &&fab.contains(document.elementFromPoint(e.clientX,e.clientY)))newNote();
  return;
 }
 aimQuick(e);const action=quickChoice?.quickAction;
 closeWheel();action?.();
}
document.addEventListener('pointermove',e=>{if(dragQuick&&e.target!==fab)fab.onpointermove(e)});
document.addEventListener('pointerup',e=>finishQuick(e));
fab.onpointercancel=e=>finishQuick(e,true);
fab.oncontextmenu=e=>e.preventDefault();
fab.onkeydown=e=>{if(e.key==='ArrowUp'){e.preventDefault();wheel.hidden=false;fab.setAttribute('aria-expanded','true');wheel.firstElementChild?.focus()}};
fab.onclick=e=>{
 if(e.detail>0&&performance.now()<quietClickUntil){e.preventDefault();return}
 closeWheel();newNote();
};
document.addEventListener('pointerdown',e=>{if(!wheel.hidden&&!wheel.contains(e.target)&&!fab.contains(e.target))closeWheel()},true);
function cancelQuick(){
 if(dragQuick){dragQuick=null;quietClickUntil=performance.now()+700}
 closeWheel();
}
fab.onlostpointercapture=e=>{if(dragQuick?.id===e.pointerId)cancelQuick()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(dragQuick||!wheel.hidden)){cancelQuick();fab.focus()}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelQuick()});
window.addEventListener('blur',cancelQuick);

let pasteRequest=0;
function canPasteInto(destination){
 return destination.owner===note&&destination.board===active()&&destination.head===note?.headVersionId&&destination.open===openRequest;
}
function pastedImageFiles(data){
 if(!data)return [];
 const files=Array.from(data.files??[]).filter(file=>file.type.startsWith('image/'));
 return files.length?files:Array.from(data.items??[]).filter(item=>item.kind==='file'&&item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
}
async function pasteRecentImage(destination,request,fromCanvas){
 let image;
 try{image=await imageClipboard.readImage()}catch{/* The browser may not expose clipboard access. */}
 if(request!==pasteRequest||!canPasteInto(destination))return;
 if(!image){
  toast(fromCanvas?'無法讀取剪貼簿圖片，請重新複製圖片或選擇檔案':'無法直接讀取圖片，可長按畫布選「貼上」或選擇檔案');
  return;
 }
 ++pasteRequest;
 await importImages([image],destination,()=>canPasteInto(destination));
}
function pasteBox(fromCanvas=false){
 const destination={...captureImageTarget(),open:openRequest},request=++pasteRequest;
 if(dialog.open)dialog.close();
 void pasteRecentImage(destination,request,fromCanvas===true);
}


const imagePickerTargets=new Map();
function selectImageFiles(field){imagePickerTargets.set(field,captureImageTarget());$(field).click()}
for(const field of ['photos','camera']){
 $(field).onchange=e=>{
  const files=[...e.target.files],destination=imagePickerTargets.get(field)??captureImageTarget();
  e.target.value='';imagePickerTargets.delete(field);importImages(files,destination);
 };
 $(field).oncancel=()=>imagePickerTargets.delete(field);
}
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});document.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();importImages(e.dataTransfer.files)});
$('title').oninput=e=>changesField('title',e.target.value);$('body').oninput=e=>changesField('body',e.target.value);
$('back').onclick=goHome;document.querySelector('.brand').onclick=e=>{e.preventDefault();goHome()};$('search').oninput=list;
$('history').onclick=showHistory;$('saveVersion').onclick=()=>versionDialog();$('ai').onclick=()=>aiDialog();$('close').onclick=dismissDialog;
const savedColorKey='notee-saved-colors',maxSavedColors=6;
const starterColors=['#202124','#ffffff','#f55442','#f4c430','#2e9859','#3277d5'];
let savedColors=[];
try{
 const items=JSON.parse(localStorage.getItem(savedColorKey)??'null');
 if(Array.isArray(items))savedColors=[...new Set(items.filter(color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)).map(color=>color.toLowerCase()))].slice(0,maxSavedColors);
}catch{}
function storeSavedColors(){try{localStorage.setItem(savedColorKey,JSON.stringify(savedColors))}catch{toast('無法儲存常用色')}}
function colorPalette(input){
 const panel=el('div',undefined,'color-palette'),strip=el('div',undefined,'palette-current'),grid=el('div',undefined,'palette-favorites');
 grid.setAttribute('role','group');grid.setAttribute('aria-label','我的常用色');
 const presets=el('div',undefined,'palette-favorites palette-presets');
 presets.setAttribute('role','group');presets.setAttribute('aria-label','預設常用色');
 const saveColor=btn('儲存目前顏色',()=>{
  const hex=input.value;
  if(savedColors.length>=maxSavedColors||savedColors.includes(hex))return;
  savedColors.push(hex);storeSavedColors();render();
 },'quiet palette-save');
 const title=el('div',undefined,'palette-heading');
 strip.append(input,saveColor);panel.append(presets,title,grid,strip);
 function render(){
  const full=savedColors.length>=maxSavedColors;
  const activePreset=presets.contains(document.activeElement);
  const makeSwatch=(hex,container)=>{
   const pick=btn('',()=>{
    input.value=hex;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    container.querySelector('[data-color="'+hex+'"]')?.focus({preventScroll:true});
   },'palette-swatch');
   pick.style.backgroundColor=hex;pick.dataset.color=hex;
   pick.setAttribute('aria-label','選用 '+hex);pick.title=hex;
   pick.setAttribute('aria-pressed',String(hex===input.value));return pick;
  };
  presets.replaceChildren(...starterColors.map(hex=>makeSwatch(hex,presets)));
  if(activePreset)presets.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  saveColor.disabled=full||savedColors.includes(input.value)||starterColors.includes(input.value);
  saveColor.textContent=full?'已存滿 6 色':'儲存目前顏色';
  title.hidden=grid.hidden=!savedColors.length;
  title.textContent='我的常用色 '+savedColors.length+' / '+maxSavedColors;
  grid.replaceChildren(...savedColors.map(hex=>{
   const item=el('div',undefined,'palette-favorite');
   const pick=makeSwatch(hex,grid);
   const remove=btn('×',()=>{savedColors=savedColors.filter(c=>c!==hex);storeSavedColors();render()},'palette-remove');
   remove.setAttribute('aria-label','移除 '+hex);remove.title='移除此色';
   item.append(pick,remove);return item;
  }));
 }
 input.addEventListener('input',render);render();
 return panel;
}
const inkField=$('ink');
function showInkMenu(){
 if(dialog.open)return;
 const owner=note,board=active(),start=inkField.value;
 const input=el('input');input.type='color';input.value=start;input.setAttribute('aria-label','自訂顏色');
 let touched=false;
 const preview=()=>{inkField.value=input.value;syncInkMenu()};
 const update=()=>{touched=true;preview()};
 input.addEventListener('input',update);input.addEventListener('change',update);
 const confirm=()=>{
  if(pendingColorEdit!==confirm)return;
  pendingColorEdit=null;preview();
  if(note===owner&&active()===board&&touched)inkField.dispatchEvent(new Event('change',{bubbles:true}));
 };
 pendingColorEdit=confirm;
 const draft=inlineText;
 if(draft)holdInlineForDialog(draft);
 popBrowse('顏色',colorPalette(input));
}
const inkMenu=btn('',showInkMenu,'icon-button');
inkMenu.id='inkMenu';inkMenu.setAttribute('aria-label','筆色');inkMenu.setAttribute('aria-haspopup','dialog');
inkMenu.oncontextmenu=e=>e.preventDefault();

inkField.hidden=true;inkField.after(inkMenu);
function syncInkMenu(){inkMenu.style.setProperty('--tool-color',inkField.value)}
inkField.addEventListener('change',syncInkMenu);syncInkMenu();
const eraser=btn('',()=>setMode('erase'));
eraser.id='erase';eraser.title='橡皮擦';eraser.setAttribute('aria-label','橡皮擦');
eraser.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m8.5 19-5-5a2 2 0 0 1 0-2.8l7.9-7.9a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8l-7.9 7.9H8.5Z M7.5 7.2l8 8 M11.3 19H21"/></svg>';
$('arrow').after(eraser);
const penTool=$('pen'),penIcon=penTool.innerHTML;
const arrowTool=$('arrow'),arrowIcon=arrowTool.innerHTML;
const toolStorageKey='notee-tool-choices';
let toolChoices={};
try{
 const choices=JSON.parse(localStorage.getItem(toolStorageKey)||'null');
 if(choices&&typeof choices==='object'&&!Array.isArray(choices))toolChoices=choices;
}catch{}
function rememberTool(key,value){
 toolChoices[key]=value;
 try{localStorage.setItem(toolStorageKey,JSON.stringify(toolChoices))}catch{}
}
const mobileSelection=matchMedia('(max-width: 767px) and (pointer: coarse)');
const normalizeViewMode=key=>key==='select'||key==='multi'&&!mobileSelection.matches?'move':key;
const rememberedView=()=>['view','pan','move','select','multi','stretch-object','stretch-region'].includes(toolChoices.view)?normalizeViewMode(toolChoices.view):'pan';
const redundantArrowChoices=new Set(['leftArrow','upArrow','downArrow']);
const heavyDoubleArrow={id:'blockDoubleArrow',label:'\u7c97\u96d9\u5411\u7bad\u982d',group:shapeCatalog.find(s=>s.id==='blockArrow')?.group,
 paths:[[[.04,.5],[.27,.13],[.27,.34],[.73,.34],[.73,.13],[.96,.5],[.73,.87],[.73,.66],[.27,.66],[.27,.87],[.04,.5]]]};
const shapeChoices=shapeCatalog.flatMap(shape=>redundantArrowChoices.has(shape.id)?[]:shape.id==='blockArrow'?[shape,heavyDoubleArrow]:[shape]);
const shapeChoice=id=>shapeChoices.find(shape=>shape.id===(redundantArrowChoices.has(id)?'blockArrow':id))??null;
let chosenShape=shapeChoice(toolChoices.shape);
let shapeFilled=toolChoices.shapeFilled===true;
const eraserStyles=[['object','整個元素'],['brush','局部擦除'],['mosaic','馬賽克'],['blur','模糊'],['restore','局部復原']];
const restoreEraserIcon='M4 11a8 8 0 1 1 3 6m-3-6V5m0 6h6m5-4v7m-3-3.5h6';
const eraserEffectsIcons={"mosaic":"M3 3h5v5H3zM10 3h5v5h-5zM17 3h4v5h-4zM3 10h5v5H3zM10 10h5v5h-5zM17 10h4v5h-4zM3 17h5v4H3zM10 17h5v4h-5zM17 17h4v4h-4z","blur":"M12 3c1 4 6 7 6 12a6 6 0 0 1-12 0c0-5 5-8 6-12Zm-3 12h6m-5 3h4"};
let eraseStyle=eraserStyles.some(([key])=>key===toolChoices.eraserStyle)?toolChoices.eraserStyle:'object';
let eraseSize=Number.isInteger(toolChoices.eraserSize)&&toolChoices.eraserSize>=6&&toolChoices.eraserSize<=72?toolChoices.eraserSize:24;
const selectShapeTool=()=>setMode(chosenShape?'shape':'arrow');
function pickShape(shape){
 chosenShape=shape;rememberTool('shape',shape?.id??null);if(dialog.open)dialog.close();selectShapeTool();
}
arrowTool.setAttribute('aria-haspopup','dialog');
arrowTool.setAttribute('aria-keyshortcuts','ArrowDown');
arrowTool.title='箭頭（拖曳選快捷圖形）';
function shapeIcon(def){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 const paths=def?def.paths.map((p,i)=>{
  const points=p.map(([x,y])=>[x*22+1,y*22+1]);
  return def.id==='doubleArrow'&&i>0?[...points,points[0]]:points;
 }):markPaths({kind:'arrow',points:[[.15,.68],[.87,.29]],filled:false},24,24);
 const iconPath=def?.id==='rectangle'?'M3 6H21V18H3Z':
  def?.id==='halfCircle'?'M3 16.5A9 9 0 0 1 21 16.5Z':
  def?.id==='ellipse'?curvePathData(curveGeometryAt(def.id,null,1,5,22,14)):
  def?curvePathData(curveGeometryAt(def.id,null,1,1,22,22)):'';
 const pathData=paths=>paths.map(p=>p.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' ')+(pathIsClosed(p)?' Z':'')).join(' ');
 const closed=paths.filter(pathIsClosed);
 if(closed.length){
  const fill=document.createElementNS(ns,'path');
  fill.setAttribute('class','shape-fill-preview');fill.setAttribute('fill-rule','evenodd');
  fill.setAttribute('stroke','none');fill.setAttribute('d',iconPath||pathData(closed));svg.append(fill);
 }
 const path=document.createElementNS(ns,'path');
 path.setAttribute('d',iconPath||pathData(paths));svg.append(path);return svg;
}
function refreshShapeTool(){
 if(chosenShape){
  arrowTool.replaceChildren(shapeIcon(chosenShape));
  arrowTool.setAttribute('aria-label',chosenShape.label+'（拖曳選快捷圖形）');
 }else{
  if(arrowTool.getAttribute('aria-label')!=='箭頭')arrowTool.innerHTML=arrowIcon;
  arrowTool.setAttribute('aria-label','箭頭');
 }
}
function shapeFillTargets(b){
 if(!b||mode==='pan'||mode==='view')return [];
 if(groupModes())return checkedGroupEntries(b).filter(({mark})=>mark&&['arrow','shape'].includes(mark.kind));
 const mark=currentElement(b)?.mark;
 return mark&&['arrow','shape'].includes(mark.kind)?[{mark,index:b.marks.indexOf(mark)}]:[];
}
function newShapeFillControl(items,b,onPreview){
 const controls=el('div',undefined,'shape-fill-toggle');
 controls.setAttribute('role','group');controls.setAttribute('aria-label','填色方式');
 const eligible=items.filter(({mark})=>supportsShapeFill(mark)&&!mark.locked);
 const choices=[['空心',false],['實心',true]].map(([name,value])=>{
  const choice=btn(name,()=>{
   if(active()!==b)return;
   if(items.length){
    // Resolve current objects again after a style change replaces them.
    const entries=shapeFillTargets(b).filter(({mark})=>supportsShapeFill(mark)&&!mark.locked&&mark.filled!==value);
    if(entries.length)commitElementTransform({board:b,items:entries,preview:new Map(entries.map(({mark})=>[mark,{...mark,filled:value}]))});
   }else{shapeFilled=value;rememberTool('shapeFilled',value);refreshShapeTool()}
   refresh();
  },'quiet');
  choice.dataset.shapeFill=value?'solid':'hollow';choice.disabled=!!items.length&&!eligible.length;
  return [choice,value];
 });
 const refresh=()=>{
  const current=items.length?shapeFillTargets(b).filter(({mark})=>supportsShapeFill(mark)&&!mark.locked):null;
  onPreview(current?.length?current.every(({mark})=>mark.filled===true):shapeFilled);
  for(const [button,value] of choices){
   const active=current?current.length>0&&current.every(({mark})=>(mark.filled===true)===value):shapeFilled===value;
   button.setAttribute('aria-pressed',String(active));
  }
 };
 controls.append(...choices.map(([choice])=>choice));refresh();return controls;
}
function importVectorFile(owner,b){
 if(!b)return;
 const field=el('input');field.id='svgFileInput';field.type='file';field.accept='.svg,image/svg+xml';field.hidden=true;document.body.append(field);
 field.addEventListener('cancel',()=>field.remove(),{once:true});
 field.addEventListener('change',async()=>{
  const file=field.files?.[0];field.remove();if(!file)return;
  try{
   if(file.size>MAX_SVG_BYTES)throw Error('SVG exceeds size limit');
   const next=importSvgPaths(await file.text(),b.w,b.h);
   if(note!==owner||active()!==b||!next.length)return;
   commitGroupMarks(b,[...b.marks,...next]);
   setMode('move');selectElement(b,b.marks.at(-1));syncPickList();positionViewBox();
  }catch{toast('\u9019\u4efd SVG \u542b\u6709\u5c1a\u672a\u652f\u63f4\u7684\u5143\u7d20\u6216\u8d85\u904e\u532f\u5165\u4e0a\u9650')}
 },{once:true});
 field.click();
}
function editVectorNode(b,mark){
 if(active()!==b||!b.marks.includes(mark)||mark.locked)return;
 const panel=el('div',undefined,'vector-node-panel'),select=el('select'),row=el('div',undefined,'row');
 select.id='vectorNode';select.setAttribute('aria-label','\u7bc0\u9ede');

 const nodes=[];
 for(const [i,coords] of mark.vector.commands.entries())for(let j=1;j<coords.length;j+=2)nodes.push({i,j});
 const pageSize=128;
 const jump=el('input');jump.id='vectorNodeJump';jump.type='number';jump.min='1';jump.max=String(nodes.length);jump.step='1';
 jump.setAttribute('aria-label','\u8df3\u5230\u7bc0\u9ede');
 function showNodes(index){
  const start=Math.floor(index/pageSize)*pageSize,options=[];
  for(let k=start;k<Math.min(start+pageSize,nodes.length);k++){
   const {i,j}=nodes[k],c=mark.vector.commands[i],option=el('option',String(k+1)+' '+c[0]+' '+(j+2===c.length?'\u7bc0\u9ede':'\u63a7\u5236\u9ede'));
   option.value=String(k);options.push(option);
  }
  select.replaceChildren(...options);select.value=String(index);
 }
 showNodes(0);
 const jumpLabel=el('label','\u7bc0\u9ede\u7de8\u865f / '+nodes.length);jumpLabel.append(jump);
 const number=(id,label)=>{const input=el('input');input.type='number';input.step='any';input.min='-800';input.max='800';input.id=id;const wrapper=el('label',label+' (%) ');wrapper.append(input);row.append(wrapper);return input};
 const x=number('vectorNodeX','X'),y=number('vectorNodeY','Y');
 const value=()=>nodes[Number(select.value)];
 const sync=()=>{const {i,j}=value(),c=mark.vector.commands[i];x.value=String(+(c[j]*100).toFixed(7));y.value=String(+(c[j+1]*100).toFixed(7));};
 select.onchange=()=>{jump.value=String(Number(select.value)+1);sync()};
 jump.onchange=()=>{if(jump.checkValidity()&&jump.value){showNodes(jump.valueAsNumber-1);select.onchange()}else jump.value=String(Number(select.value)+1)};
 select.onchange();
 const apply=btn('\u5957\u7528',()=>{
  if(active()!==b||!b.marks.includes(mark)||mark.locked||!x.checkValidity()||!y.checkValidity()||!x.value||!y.value)return;
  const {i,j}=value(),coords=mark.vector.commands[i].slice();
  coords[j]=x.valueAsNumber/100;coords[j+1]=y.valueAsNumber/100;
  if(!Number.isFinite(coords[j])||!Number.isFinite(coords[j+1]))return;
  if(coords[j]===mark.vector.commands[i][j]&&coords[j+1]===mark.vector.commands[i][j+1]){dismissDialog();return}
  const commands=mark.vector.commands.slice();commands[i]=coords;
  const after={...mark,vector:{...mark.vector,commands}};
  dismissDialog();
  commitElementTransform({board:b,items:[{index:b.marks.indexOf(mark),mark}],preview:new Map([[mark,after]])});
 },'primary');
 apply.id='applyVectorNode';panel.append(jumpLabel,select,row,apply);popBrowse('\u7de8\u8f2f\u8def\u5f91',panel);
}
function addVectorControls(panel,b,items){
 const row=el('div',undefined,'row'),mark=items.length===1&&items[0].mark.shape===VECTOR_SHAPE?items[0].mark:null;
 const load=btn('\u532f\u5165 SVG',()=>{const owner=note;dismissDialog();importVectorFile(owner,b)},'quiet');load.id='importSvgPath';row.append(load);
 if(mark){
  const edit=btn('\u7de8\u8f2f\u8def\u5f91',()=>{dismissDialog();editVectorNode(b,mark)},'quiet');edit.id='editSvgPath';edit.disabled=mark.locked===true;
  const save=btn('\u532f\u51fa SVG',()=>{
   try{const svg=serializeVectorSvg(mark,b.w,b.h,p=>transformPoint(mark.transform,p));saveAs(new Blob([svg],{type:'image/svg+xml'}),'notee-path.svg')}
   catch{toast('\u6709\u906e\u7f69\u6216\u7279\u6548\u7684\u8def\u5f91\u8acb\u532f\u51fa PNG')}
  },'quiet');save.id='exportSvgPath';row.append(edit,save);
 }
 panel.append(row);
}
function showShapes(fromSettings=false){
 if(!note||dialog.open&&!fromSettings)return;
 const b=active(),items=shapeFillTargets(b);
 if(!items.length&&!['arrow','shape'].includes(mode))selectShapeTool();
 const palette=el('div',undefined,'shape-palette'),groups=new Map();
 palette.append(newShapeFillControl(items,b,filled=>{palette.dataset.shapeFilled=String(filled)}));
 const basic=btn('',()=>pickShape(null),'shape-option');
 basic.dataset.shape='arrow-basic';basic.setAttribute('aria-pressed',String(!chosenShape));
 basic.append(shapeIcon(null),el('span','\u4e00\u822c\u7bad\u982d'));
 const basicGrid=el('div',undefined,'shape-grid');basicGrid.append(basic);palette.append(basicGrid);
 for(const def of shapeChoices){
  if(!groups.has(def.group)){
   const section=el('section'),grid=el('div',undefined,'shape-grid');
   section.append(el('h3',def.group),grid);palette.append(section);groups.set(def.group,grid);
  }
  const option=btn('',()=>pickShape(def),'shape-option');
  option.dataset.shape=def.id;option.setAttribute('aria-pressed',String(mode==='shape'&&chosenShape?.id===def.id));
  option.append(shapeIcon(def),el('span',def.label));groups.get(def.group).append(option);
 }
 popBrowse('\u5716\u5f62',palette);
 const actions=el('div',undefined,'shape-dialog-actions');
 const extra=btn('\u22ef',()=>{list.hidden=!list.hidden;extra.setAttribute('aria-expanded',String(!list.hidden));if(!list.hidden)settings.focus({preventScroll:true})},'quiet');
 extra.id='shapeDialogMore';extra.setAttribute('aria-label','\u66f4\u591a\u5716\u5f62\u9078\u9805');extra.setAttribute('aria-expanded','false');
 const list=el('div',undefined,'shape-dialog-menu');list.hidden=true;
 const settings=btn('\u5716\u5f62\u8a2d\u5b9a',()=>showShapeDefaults(b),'quiet');settings.id='shapeDefaultsMenu';
 list.append(settings);const vectorTarget=currentElement(b)?.mark;addVectorControls(list,b,vectorTarget?[{mark:vectorTarget}]:[]);actions.append(extra,list);$('close').before(actions);
}
function showShapeDefaults(b){
 if(active()!==b)return;
 const panel=el('div',undefined,'shape-palette'),row=el('div',undefined,'shape-defaults-row'),picker=el('select'),editor=shapeNodeEditor(b,null);
 picker.id='shapeDefaultPicker';picker.setAttribute('aria-label','\u9078\u64c7\u8981\u8a2d\u5b9a\u7684\u5716\u5f62');
 for(const [id,label] of [['arrow-basic','\u4e00\u822c\u7bad\u982d'],...shapeChoices.map(d=>[d.id,d.label])]){
  const option=el('option',label);option.value=id;picker.append(option);
 }
 const back=btn('\u8fd4\u56de\u5716\u5f62',()=>showShapes(true),'quiet');back.id='shapeDefaultsBack';
 picker.value=chosenShape?.id??'arrow-basic';
 const sync=()=>editor.setPreset(shapeChoice(picker.value));
 picker.onchange=sync;row.append(picker,back);panel.append(row,editor.box);sync();
 popBrowse('\u5716\u5f62\u8a2d\u5b9a',panel);
}
// Device emulation can report a touch hold as a mouse context menu.
document.querySelector('.tools').addEventListener('contextmenu',e=>e.preventDefault());

const photoTool=$('addPhoto'),imageTool=$('imageMode');
const photoShortcuts=[['paste','貼上圖片'],['camera','拍照'],['photos','從圖庫選取']];
function runPhotoShortcut(id){
 if(!note)return;
 if(id==='paste'){pasteBox();return}
 if(dialog.open)dialog.close();
 selectImageFiles(id);
}
function showPhotoSources(){
 if(!note||dialog.open)return;
 const choices=el('div',undefined,'photo-source-options');
 for(const [id,name] of photoShortcuts)choices.append(btn(name,()=>runPhotoShortcut(id),'photo-source-option'));
 popBrowse('新增圖片',choices);
}
let penBrush='paint-round',penWidth=null;
try{
 const p=JSON.parse(localStorage.getItem('notee-pen')||'null');
 if(isPenBrush(p?.brush))penBrush=p.brush;
 if(Number.isInteger(p?.width)&&p.width>=1&&p.width<=64)penWidth=p.width;
}catch{}
const toolIcon=path=>'<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
const brushIcons={
 'paint-nib-a':'M4 20q5 1 7-4l2-2 7-8-2-2-8 7-2 2q-4 1-4 7Zm6-9 3 3',
 'paint-nib-b':'M12 22l1-9m-1 9L7 9l7-7 5 8-7 12Zm1-9 1-1',
 'paint-air':'M4 18h10v-7H4v7Zm10-6h3m-8-1V7h4m6 4 1-1m-1 3h2m-2 2 1 1',
 'paint-oil':'m5 20 2-6 8-8 4 4-8 8-6 2Zm7-11 4 4m-9 1 4 4m4-12 3-3 4 4-3 3',
 'paint-crayon':'m4 20 2-6 10-10 4 4-10 10-6 2Zm9-13 4 4m-9 1 4 4',
 'paint-marker':'m4 21 2-6 10-11 5 5-11 10-6 2Zm9-14 5 5m-12 3 4 4',
 'paint-pencil':'m4 20 2-6L17 3l4 4-11 11-6 2Zm10-14 4 4M6 14l4 4',
 'paint-water':'M12 3c1 4 6 7 6 12a6 6 0 0 1-12 0c0-5 5-8 6-12Zm-3 12a3 3 0 0 0 3 3',
 'dash':'m4 20 3-3m2-2 3-3m2-2 3-3m2-2 1-1',
 'square':'M4 12h16v5H4z'
};
const equivalentBrush={fountain:'paint-nib-b',pencil:'paint-pencil','ink-brush':'paint-nib-a',felt:'paint-marker',marker:'paint-marker'};
function refreshPenTool(){
 const name=penBrushCatalog.find(([key])=>key===penBrush)?.[1]||'畫筆';
 if(penTool.dataset.penBrush!==penBrush){
  const path=brushIcons[equivalentBrush[penBrush]??penBrush];
  penTool.innerHTML=path?toolIcon(path):penIcon;penTool.dataset.penBrush=penBrush;
 }
 penTool.setAttribute('aria-label',penBrush==='paint-round'?'畫筆':name);
 penTool.title=name+'（拖曳切換）';
}
function rememberPen(){
 refreshPenTool();
 try{localStorage.setItem('notee-pen',JSON.stringify({brush:penBrush,width:penWidth}))}catch{}
}
function brushWidth(b){
 return Math.max(1,Math.min(64,Math.round(penWidth??penBrushCatalog.find(([key])=>key===penBrush)?.[2]??markStrokeWidth({kind:'pen'},b.w,b.h))));
}
const brushesWithScreenPattern=m=>!!m&&!['round','paint-round','square','marker','felt'].includes(m);
function shapeTapScreenSize(b){
 return Math.min(132,Math.max(brushWidth(b)*1.3,Math.min(drawingStage.clientWidth,drawingStage.clientHeight)*.14));
}
function configureInkPreview(preview,draw){
 preview.style.height='76px';
 const repaint=()=>{
  const w=preview.clientWidth||320,h=preview.clientHeight||76,dpr=window.devicePixelRatio||1;
  const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
  if(preview.width!==pw)preview.width=pw;if(preview.height!==ph)preview.height=ph;
  const g=preview.getContext('2d');g.setTransform(pw/w,0,0,ph/h,0,0);
  draw(g,w,h);
 };
 const observer=new ResizeObserver(repaint);observer.observe(preview);
 dialog.addEventListener('close',()=>observer.disconnect(),{once:true});
 return repaint;
}
const shapeDraftKey='notee-shape-geometry-v1';
const shapeDrafts=new Map(),curveDrafts=new Map();
const curveDraftKey='notee-shape-curve-v1';
try{for(const [key,curve] of Object.entries(JSON.parse(localStorage.getItem(curveDraftKey)||'{}'))){if(validShapeCurve(key,curve))curveDrafts.set(key,curve)}}catch{}
function validShapePaths(paths){
 return Array.isArray(paths)&&paths.length>0&&paths.length<=20&&paths.reduce((n,p)=>n+(Array.isArray(p)?p.length:1000),0)<=400&&
  paths.every(p=>Array.isArray(p)&&p.length>=2&&p.every(q=>Array.isArray(q)&&q.length===2&&q.every(v=>Number.isFinite(v)&&v>=-.35&&v<=1.35)));
}
try{for(const [key,paths] of Object.entries(JSON.parse(localStorage.getItem(shapeDraftKey)||'{}'))){if(typeof key==='string'&&validShapePaths(paths))shapeDrafts.set(key,paths)}}catch{}
const shapePathsFor=def=>def?.paths??[[[.05,.45],[.65,.45],[.65,.26],[.95,.5],[.65,.74],[.65,.55],[.05,.55],[.05,.45]]];
let canvasNodeSession=null,canvasShapeDraft=null,stretchSelection=null,stretchDrag=null;
const stretchMode=mode=>mode==='stretch-object'||mode==='stretch-region';
function canvasNodeBasis(b,m,curve){
 const [[u,v],[p,q]]=m.points,start=[u*b.w,v*b.h],end=[p*b.w,q*b.h];
 let x=start[0],y=start[1],dx=end[0]-x,dy=end[1]-y,points=m.points,custom=null;
 if(!m.shapePaths){
  if(m.shape==='halfCircle'){const frame=halfCircleFrame(x+Math.min(0,dx),y+Math.min(0,dy),Math.abs(dx),Math.abs(dy));if(frame.size<=1e-8)return null;return {x:frame.x,y:frame.y,dx:frame.size,dy:frame.size,points,custom:null}}
  if(m.kind==='arrow'){
   const paths=markPaths(m,b.w,b.h),r=localMarkRect(b,m);if(!r)return null;
   [x,y]=r;dx=Math.max(1e-5,r[2]-x);dy=Math.max(1e-5,r[3]-y);
   custom=paths.map(p=>p.map(([u,v])=>[(u-x)/dx,(v-y)/dy]));
  }else{
   const def=shapeCatalog.find(s=>s.id===m.shape);
   if(def?.square){const s=Math.max(Math.abs(dx),Math.abs(dy));dx=(dx<0?-s:s);dy=(dy<0?-s:s)}
   x+=Math.min(0,dx);y+=Math.min(0,dy);dx=Math.abs(dx);dy=Math.abs(dy);
  }
  if(dx&&dy)points=[[x/b.w,y/b.h],[(x+dx)/b.w,(y+dy)/b.h]];
 }
 if(!(Math.abs(dx)>1e-8&&Math.abs(dy)>1e-8))return null;
 return {x,y,dx,dy,points,custom};
}
function canEditCanvasShape(b,m,g){
 if(!b||!m||g||dialog.open||!['move','multi','select'].includes(mode)||!['shape','arrow'].includes(m.kind)||
    m.shape===VECTOR_SHAPE||m.shape==='line'||m.stretchOps?.some(op=>op.clip)||m.locked||m.points?.length!==2||selectionScale||selectionRotation||canvasPinch)return false;
 const basis=canvasNodeBasis(b,m);return !!basis&&Math.max(Math.abs(basis.dx),Math.abs(basis.dy))*boardScale(b)>=24;
}
function positionCanvasShapeEditor(b,items,g){
 const m=items.length===1?items[0].mark:null;
 if(canvasNodeSession?.editor.dragging())return;
 if(!canEditCanvasShape(b,m,g)){
  canvasNodeSession?.editor.svg.remove();canvasNodeSession=null;canvasShapeDraft=null;return;
 }
 if(canvasNodeSession?.mark!==m||canvasNodeSession.board!==b){
  canvasNodeSession?.editor.svg.remove();
  const editor=shapeNodeEditor(b,m,true);
  canvasNodeSession={board:b,mark:m,editor};
  boardWorld.append(editor.svg);
  editor.setPreset(m.shapeVariant===heavyDoubleArrow.id?heavyDoubleArrow:shapeCatalog.find(def=>def.id===m.shape)??null,m);
 }else canvasNodeSession.editor.render();
}
function shapeNodeEditor(b,target,onCanvas=false){
 const container=el('div',undefined,'shape-node-editor'),ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 220');svg.setAttribute('role','group');
 svg.setAttribute('aria-label','\u5716\u5f62\u7bc0\u9ede\u7de8\u8f2f');if(onCanvas){svg.dataset.canvasShapeEditor='true';svg.classList.add('canvas-shape-nodes')}else svg.dataset.shapeNodePreview='true';
 const title=el('strong'),header=el('div',undefined,'shape-node-header');
 const reset=btn('',()=>{curve=defaultShapeCurve(def?.id);draft=copy(shapePathsFor(def));save(true);draw()},'shape-node-reset');
 reset.id='resetShapeGeometry';
 reset.title='\u9084\u539f\u5716\u5f62';reset.setAttribute('aria-label',reset.title);
 reset.innerHTML=toolIcon('M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6');
 header.append(title,reset);container.append(header,svg);
 const origin=[80,30],span=160,copy=paths=>paths.map(p=>p.map(pt=>pt.slice()));
 let def=null,draft=[],curve=null,gesture=null,basis=null,boundMark=target??null,filled=shapeFilled,maskStretch=null,maskMesh=null;
 const key=()=>def?.id??'arrow-basic';
 function current(){
  if(boundMark&&!b.marks.includes(boundMark))boundMark=shapeFillTargets(b)[0]?.mark??null;
  return boundMark;
 }
 function setPreset(next,mark=null){
  def=next;boundMark=mark;maskStretch=maskMesh=null;
  const stored=mark?mark.shapePaths:shapeDrafts.get(key());
  const params=mark?mark.shapeCurve:curveDrafts.get(key());
  curve=validShapePaths(stored)?null:validShapeCurve(def?.id,params)?{...params}:defaultShapeCurve(def?.id);
  basis=onCanvas&&mark?canvasNodeBasis(b,mark,curve):null;
  if(curve&&def?.id==='halfCircle')curve.ry=curve.rx;
  draft=copy(validShapePaths(stored)?stored:basis?.custom??shapePathsFor(def));
  filled=mark?mark.filled===true:shapeFilled;draw();
 }
 function changedMark(mark,resetGeometry=false){return {...mark,...(basis?{points:basis.points}:{}),...((maskStretch||maskMesh)&&mark.cuts?.length?{cuts:deformShapeCuts(mark.cuts,maskStretch,maskMesh)}:{}),shapePaths:resetGeometry||curve?undefined:copy(draft),shapeCurve:resetGeometry||!curve?undefined:{...curve}}}
 function save(resetGeometry=false){
  if(curve?!validShapeCurve(def?.id,curve):!validShapePaths(draft))return;
  const mark=current();
  if(mark){
   if(active()!==b||mark.locked)return;
   const index=b.marks.indexOf(mark);if(index<0)return;
   const next=changedMark(mark,resetGeometry);canvasShapeDraft=null;maskStretch=maskMesh=null;
   if(onCanvas&&canvasNodeSession?.mark===mark)canvasNodeSession.mark=next;
   boundMark=next;commitElementTransform({board:b,items:[{mark,index}],preview:new Map([[mark,next]])});
  }else{
   if(resetGeometry||curve)shapeDrafts.delete(key());else shapeDrafts.set(key(),copy(draft));
   if(resetGeometry||!curve)curveDrafts.delete(key());else curveDrafts.set(key(),{...curve});
   try{localStorage.setItem(shapeDraftKey,JSON.stringify(Object.fromEntries(shapeDrafts)));localStorage.setItem(curveDraftKey,JSON.stringify(Object.fromEntries(curveDrafts)))}catch{}
  }
 }
 function node(tag,attrs={}){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n}
 const pt=([x,y])=>[origin[0]+x*span,origin[1]+y*span];
 function editorMatrix(frame=basis){
  const m=current(),s=boardScale(b),ox=parseFloat(canvas.style.left),oy=parseFloat(canvas.style.top);
  if(!frame||!m||!Number.isFinite(s+ox+oy))return null;
  return new DOMMatrix().translate(ox,oy).scale(s)
   .multiply(new DOMMatrix(affineStretchMatrix(m)??[1,0,0,1,0,0]))
   .translate(frame.x,frame.y).scale(frame.dx/span,frame.dy/span).translate(-origin[0],-origin[1]);
 }
 function screenPosition([x,y],angle=0){
  if(!onCanvas)return [x,y,angle];
  const mat=editorMatrix();if(!mat)return [-1000,-1000,angle];
  const p=new DOMPoint(x,y).matrixTransform(mat),t=angle*Math.PI/180,q=new DOMPoint(x+Math.cos(t),y+Math.sin(t)).matrixTransform(mat);
  return [p.x,p.y,Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI];
 }
 function curveDelta(before,handle,dx,dy){
  const key=handle.slice(6),next={...before};
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  if(def.id!=='roundRect'){
   if(key==='center'){
    next.cx=clamp(before.cx+dx,-.2,1.2);next.cy=clamp(before.cy+dy,-.2,1.2);return next;
   }
   if(key==='e'||key==='w'){
    next.rx=clamp(before.rx+(key==='e'?dx:-dx),.015,1.2);
    if(['circle','ring','target','halfCircle'].includes(def.id))next.ry=next.rx;
   }else{
    next.ry=clamp(before.ry+(key==='s'?dy:-dy),.015,1.2);
    if(['circle','ring','target','halfCircle'].includes(def.id))next.rx=next.ry;
   }
   return next;
  }
  if(key==='radius'){next.r=clamp(before.r+dx/Math.min(before.w,before.h),0,.5);return next}
  let {x,y,w,h}=before,right=x+w,bottom=y+h;
  if(key.includes('w'))x=clamp(x+dx,-.3,right-.03);
  if(key.includes('e'))right=clamp(right+dx,x+.03,1.3);
  if(key.includes('n'))y=clamp(y+dy,-.3,bottom-.03);
  if(key.includes('s'))bottom=clamp(bottom+dy,y+.03,1.3);
  return {...next,x,y,w:right-x,h:bottom-y};
 }
 function drawCurveHandles(focus){
  const h=(at,id,edge=false,angle=0)=>{
   const [x,y,turn]=screenPosition(pt(at),angle),group=node('g',{transform:'translate('+x+' '+y+') rotate('+turn+')','data-handle':'curve-'+id,tabindex:0,role:'button','aria-label':({'center':'\u5713\u5fc3',radius:'\u5713\u89d2\u534a\u5f91',e:'\u53f3',w:'\u5de6',n:'\u4e0a',s:'\u4e0b'})[id]??'\u62d6\u66f3\u63a7\u5236\u9ede'});
   group.append(edge?node('rect',{x:-7,y:-5,width:14,height:10,rx:3,fill:'transparent'}):node('circle',{r:8,fill:'transparent'}));
   group.append(edge?node('path',{d:'M -4 0 H 4',stroke:'#6276ed','stroke-width':3,'stroke-linecap':'round','pointer-events':'none'}):
    node('circle',{r:4.5,fill:id==='center'?'#cad6ff':'white',stroke:'#4054d2','stroke-width':1.7,'pointer-events':'none'}));
   svg.append(group);
  };
  if(def.id==='roundRect'){
   const {x,y,w,h:height,r}=curve,right=x+w,bottom=y+height;
   h([x,y],'nw');h([right,y],'ne');h([right,bottom],'se');h([x,bottom],'sw');
   h([x+w/2,y],'n',true);h([right,y+height/2],'e',true,90);h([x+w/2,bottom],'s',true);h([x,y+height/2],'w',true,90);
   h([x+Math.max(.02,Math.min(w,height)*r),y+Math.max(.02,Math.min(w,height)*r)],'radius');
  }else{
   const {cx,cy,rx,ry}=curve;
   h([cx,cy],'center');h([cx-rx,cy],'w');h([cx+rx,cy],'e');h([cx,cy-ry],'n');
   if(def.id!=='halfCircle')h([cx,cy+ry],'s');
  }
  if(focus)svg.querySelector('[data-handle="'+focus+'"]')?.focus({preventScroll:true});
 }
 function draw(focus=null){
  title.textContent=def?.label??'\u4e00\u822c\u7bad\u982d';svg.replaceChildren();
  const exact=curve?curveGeometryAt(def.id,curve,origin[0],origin[1],span,span):null;
  const paths=exact?curveSamples(exact):draft.map(p=>p.map(pt));
  if(onCanvas)svg.setAttribute('viewBox','0 0 '+boardWorld.clientWidth+' '+boardWorld.clientHeight);
  if(!onCanvas&&!gesture){
   const points=paths.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),pad=12;
   const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad,w=Math.max(...xs)-x+pad,h=Math.max(...ys)-y+pad;
   svg.setAttribute('viewBox',[x,y,w,h].join(' '));
   svg.style.setProperty('--shape-preview-height',Math.round(Math.max(82,Math.min(132,186*h/w)))+'px');
  }
  if(exact){
   if(!onCanvas)svg.append(node('path',{d:curvePathData(exact),fill:filled?$('ink').value:'none','fill-opacity':.18,'fill-rule':'evenodd',stroke:$('ink').value,'stroke-width':2,'pointer-events':'none'}));
   drawCurveHandles(focus);return;
  }
  const d=p=>p.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ')+(pathIsClosed(p)?' Z':'');
  if(!onCanvas&&filled)svg.append(node('path',{d:paths.filter(pathIsClosed).map(d).join(' '),fill:$('ink').value,'fill-rule':'evenodd',opacity:.18,'pointer-events':'none'}));
  if(!onCanvas)svg.append(node('path',{d:paths.map(d).join(' '),fill:'none',stroke:$('ink').value,'stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}));
  const count=paths.reduce((n,p)=>n+p.length,0),dot=count>32?3:5;
  for(const [i,p] of paths.entries())for(let j=0;j<p.length-1;j++){
   const a=p[j],b=p[j+1],x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
   const [sx,sy,turn]=screenPosition([x,y],angle);
   const group=node('g',{transform:'translate('+sx+' '+sy+') rotate('+turn+')','data-handle':'edge-'+i+'-'+j,tabindex:0,role:'button','aria-label':'\u62d6\u66f3\u7dda\u6bb5 '+(j+1)});
   group.append(node('rect',{x:-7,y:-5,width:14,height:10,rx:3,fill:'transparent'}),node('path',{d:'M -4 0 H 4',stroke:'#6276ed','stroke-width':3,'stroke-linecap':'round','pointer-events':'none'}));svg.append(group);
  }
  for(const [i,p] of paths.entries())for(let j=0;j<p.length-(pathIsClosed(p)?1:0);j++){
   const [cx,cy]=screenPosition(p[j]),group=node('g',{'data-handle':'node-'+i+'-'+j,tabindex:0,role:'button','aria-label':'\u62d6\u66f3\u7bc0\u9ede '+(j+1)});
   group.append(node('circle',{cx,cy,r:Math.max(5,dot+2),fill:'transparent'}),node('circle',{cx,cy,r:dot,fill:'white',stroke:'#4054d2','stroke-width':1.7,'pointer-events':'none'}));svg.append(group);
  }
  if(focus)svg.querySelector('[data-handle="'+focus+'"]')?.focus({preventScroll:true});
 }

 function setBasis(x,y,dx,dy,half=false){
  const top=half?y+dy/2:y;
  basis={x,y,dx,dy,points:[[x/b.w,top/b.h],[(x+dx)/b.w,(y+dy)/b.h]]};
 }
 function stretchEdge(source,handle,dx,dy){
  const [,i,j]=handle.split('-').map(Number),p=source[i];
  const [a0,a1]=p[j],[b0,b1]=p[j+1],wx=basis.dx,hy=basis.dy;
  const ex=(b0-a0)*wx,ey=(b1-a1)*hy,len=Math.hypot(ex,ey);
  if(len<1e-8)return copy(source);
  const nx=-ey/len,ny=ex/len,project=([u,v])=>u*wx*nx+v*hy*ny;
  const edge=project(p[j]),projections=source.flat().map(project);
  const min=Math.min(...projections),max=Math.max(...projections);
  const anchor=edge-min>=max-edge?min:max,d=edge-anchor;
  if(Math.abs(d)<1e-8)return copy(source);
  const travel=dx*wx*nx+dy*hy*ny;
  const factor=Math.max(Math.min(1,.1/Math.abs(d)),1+travel/d);
  if(Math.abs(factor-1)<1e-9)return copy(source);
  const k=factor-1,worldAnchor=anchor+basis.x*nx+basis.y*ny;
  maskStretch=[1+k*nx*nx,k*nx*ny,k*nx*ny,1+k*ny*ny,-worldAnchor*k*nx,-worldAnchor*k*ny];
  const next=source.map(path=>path.map(([u,v])=>{
   const shift=(project([u,v])-anchor)*(factor-1);
   return [u+shift*nx/wx,v+shift*ny/hy];
  }));
  return fitPathDraft(next,source);
 }
 function fitPathDraft(next,source){
  if(validShapePaths(next))return next;
  const pts=next.flat(),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const {x,y,dx,dy}=basis,l=Math.min(...xs),t=Math.min(...ys);
  const w=Math.max(1e-7,Math.max(...xs)-l),h=Math.max(1e-7,Math.max(...ys)-t);
  if(!Number.isFinite(w+h+l+t)||Math.max(Math.abs(x+l*dx),Math.abs(y+t*dy),Math.abs(w*dx),Math.abs(h*dy))>1e12){maskStretch=null;return copy(source)}
  setBasis(x+l*dx,y+t*dy,w*dx,h*dy);
  return next.map(path=>path.map(([u,v])=>[(u-l)/w,(v-t)/h]));
 }
 function scaleCutFrame(sx,sy,cx,cy,tx,ty){
  if(Math.abs(sx-1)+Math.abs(sy-1)+Math.abs(tx-cx)+Math.abs(ty-cy)>1e-9)maskStretch=[sx,0,0,sy,tx-sx*cx,ty-sy*cy];
 }
 function stretchCurve(before,handle,dx,dy){
  const dir=handle.slice(6),right=dir==='e',left=dir==='w',down=dir==='s',up=dir==='n';
  if(!onCanvas||!basis||!(right||left||down||up))return curveDelta(before,handle,dx,dy);
  const {x,y,dx:wx,dy:hy}=basis;
  if(def.id==='roundRect'){
   const l=before.x,t=before.y,r=l+before.w,z=t+before.h;
   const L=left?Math.min(r-Math.min(before.w,.1/wx),l+dx):l;
   const R=right?Math.max(l+Math.min(before.w,.1/wx),r+dx):r;
   const T=up?Math.min(z-Math.min(before.h,.1/hy),t+dy):t;
   const Z=down?Math.max(t+Math.min(before.h,.1/hy),z+dy):z;
   const rpx=Math.min(before.w*wx,before.h*hy)*before.r;
   const w=R-L,h=Z-T,radius=Math.min(.5,rpx/Math.min(w*wx,h*hy));
   scaleCutFrame(w/before.w,h/before.h,x+l*wx,y+t*hy,x+L*wx,y+T*hy);
   if([L,T,R,Z].every(v=>Math.abs(v)<=1.4))return {...before,x:L,y:T,w,h,r:radius};
   setBasis(x+L*wx,y+T*hy,w*wx,h*hy);
   return {x:0,y:0,w:1,h:1,r:radius};
  }
  const horizontal=left||right,half=def.id==='halfCircle';
  const circular=['circle','ring','target','halfCircle'].includes(def.id);
  const sign=right||down?1:-1,travel=horizontal?dx:dy,old=horizontal?before.rx:before.ry;
  // A semicircle's top handle scales from its flat diameter, not from an invisible lower arc.
  const fromDiameter=half&&up;
  const radius=Math.max(Math.min(old,.05/(horizontal?wx:hy)),old+sign*travel/(fromDiameter?1:2));
  const change=sign*(radius-old),next={...before};
  if(horizontal){next.rx=radius;next.cx+=change;if(circular)next.ry=radius}
  else{next.ry=radius;if(!fromDiameter)next.cy+=change;if(circular)next.rx=radius}
  scaleCutFrame(next.rx/before.rx,next.ry/before.ry,x+before.cx*wx,y+before.cy*hy,x+next.cx*wx,y+next.cy*hy);
  if(Object.values(next).every(v=>Math.abs(v)<=1.4))return next;
  const w=2*next.rx*wx,h=2*next.ry*hy;
  setBasis(x+next.cx*wx-w/2,y+next.cy*hy-h/2,w,h,half);
  return {cx:.5,cy:.5,rx:.5,ry:.5};
 }
 function dragDelta(source,handle,dx,dy,snap=false){
  const [kind,i,j]=handle.split('-'),p=source[+i],closed=pathIsClosed(p),length=p.length-(closed?1:0);
  if(onCanvas&&basis){
   if(kind==='edge')return stretchEdge(source,handle,dx,dy);
   const next=copy(source),path=next[+i];
   path[+j]=[p[+j][0]+dx,p[+j][1]+dy];
   if(closed)path[path.length-1]=path[0].slice();
   return fitPathDraft(next,source);
  }
  const indices=[+j];
  if(kind==='edge'){
   indices.push((+j+1)%length);
   const [a,b]=indices.map(k=>p[k]),ex=b[0]-a[0],ey=b[1]-a[1],n=Math.hypot(ex,ey);
   if(n<1e-9)return copy(source);
   const nx=-ey/n,ny=ex/n,travel=dx*nx+dy*ny;
   dx=nx*travel;dy=ny*travel;
  }
  const clamp=(n,k)=>Math.min(...indices.map(ix=>1.35-p[ix][k]),Math.max(...indices.map(ix=>-.35-p[ix][k]),n));
  let x=clamp(dx,0),y=clamp(dy,1);
  if(kind==='edge'||snap){
   // At the preview limit, stop the entire edge, keeping its direction.
   const factor=Math.min(1,Math.abs(dx)>1e-9?x/dx:1,Math.abs(dy)>1e-9?y/dy:1);
   x=dx*factor;y=dy*factor;
  }
  const next=copy(source),path=next[+i];
  for(const ix of new Set(indices))path[ix]=[p[ix][0]+x,p[ix][1]+y];
  if(closed)path[path.length-1]=path[0].slice();
  return next;
 }
 function applyGeometryDrag(handle,dx,dy,snap,source=draft,prior=curve){
  maskStretch=maskMesh=null;
  const frame=basis;
  if(prior){
   curve=stretchCurve(prior,handle,dx,dy);
   if(onCanvas&&frame&&!maskStretch){
    const {x,y,dx:w,dy:h}=frame;
    if(handle==='curve-center')scaleCutFrame(1,1,x+prior.cx*w,y+prior.cy*h,x+curve.cx*w,y+curve.cy*h);
    else if(def?.id==='roundRect'&&handle!=='curve-radius')scaleCutFrame(curve.w/prior.w,curve.h/prior.h,x+prior.x*w,y+prior.y*h,x+curve.x*w,y+curve.y*h);
   }
   return;
  }
  draft=dragDelta(source,handle,dx,dy,snap);
  if(onCanvas&&frame&&handle.startsWith('node-')&&boundMark?.cuts?.length&&(frame!==basis||JSON.stringify(draft)!==JSON.stringify(source))){
   const [,i,j]=handle.split('-').map(Number);
   const world=(paths,f)=>paths.map(p=>p.map(([u,v])=>[f.x+u*f.dx,f.y+v*f.dy]));
   maskMesh=polygonMaskMesh(world(source,frame),world(draft,basis),i,j,markStrokeWidth(boundMark,b.w,b.h)/2);
  }
 }
 const point=e=>{
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const mat=onCanvas?editorMatrix(gesture?.beforeBasis??basis):null;return mat?p.matrixTransform(mat.inverse()):p;
 };
 svg.onpointerdown=e=>{
  const handle=e.target.closest('[data-handle]')?.dataset.handle;
  if(!handle||!e.isPrimary||e.button!==0)return;
  e.preventDefault();e.stopPropagation();gesture={id:e.pointerId,handle,start:point(e),client:[e.clientX,e.clientY],before:copy(draft),beforeCurve:curve&&{...curve},beforeBasis:basis};svg.setPointerCapture(e.pointerId);
 };
 svg.onpointermove=e=>{
  if(gesture?.id!==e.pointerId)return;
  e.stopPropagation();const p=point(e);let dx=(p.x-gesture.start.x)/span,dy=(p.y-gesture.start.y)/span;
  const snap=e.shiftKey&&(gesture.handle.startsWith('node-')||gesture.handle==='curve-center');
  if(snap&&(dx||dy)){
   const [x,y]=onCanvas?[e.clientX-gesture.client[0],e.clientY-gesture.client[1]]:[dx,dy];
   const angle=Math.round(Math.atan2(y,x)/(Math.PI/4))*Math.PI/4;
   const ux=Math.cos(angle),uy=Math.sin(angle),distance=x*ux+y*uy;
   if(onCanvas){const q=point({clientX:gesture.client[0]+distance*ux,clientY:gesture.client[1]+distance*uy});dx=(q.x-gesture.start.x)/span;dy=(q.y-gesture.start.y)/span}
   else{dx=Math.abs(ux)<1e-10?0:distance*ux;dy=Math.abs(uy)<1e-10?0:distance*uy}
  }
  if(Math.hypot(dx,dy)>.004)gesture.changed=true;
  if(gesture.changed){
   basis=gesture.beforeBasis;
   applyGeometryDrag(gesture.handle,dx,dy,snap,gesture.before,gesture.beforeCurve);
   if(onCanvas&&boundMark){canvasShapeDraft={board:b,tool:mode,preview:new Map([[boundMark,changedMark(boundMark)]])};scheduleEditorPaint(b)}
   draw();
  }
 };
 svg.onpointerup=e=>{
  if(gesture?.id!==e.pointerId)return;
  e.stopPropagation();svg.onpointermove(e);const changed=basis!==gesture.beforeBasis||(curve?JSON.stringify(curve)!==JSON.stringify(gesture.beforeCurve):JSON.stringify(draft)!==JSON.stringify(gesture.before));gesture=null;
   if(onCanvas)canvasShapeDraft=null;
   if(changed){save();draw()}else if(onCanvas)paintEditor(b);
 };
 svg.onpointercancel=svg.onlostpointercapture=e=>{
  if(gesture?.id===e.pointerId){draft=gesture.before;curve=gesture.beforeCurve;basis=gesture.beforeBasis;maskStretch=maskMesh=null;gesture=null;if(onCanvas){canvasShapeDraft=null;paintEditor(b)}draw()}
 };
 svg.onkeydown=e=>{
  const handle=e.target.closest('[data-handle]')?.dataset.handle;
  const axis={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!handle||!axis)return;
  e.preventDefault();e.stopPropagation();const step=e.shiftKey?.05:.01,frame=basis,prior=JSON.stringify(curve??draft);
  applyGeometryDrag(handle,axis[0]*step,axis[1]*step,e.shiftKey);
  if(frame===basis&&JSON.stringify(curve??draft)===prior)return;save();draw(handle);
 };
 return {box:container,header,svg,render:draw,dragging:()=>!!gesture,setPreset,setFilled:value=>{filled=value;draw()},getPreset:()=>def,editingExisting:()=>!!current()};
}
function showPenOptions(){
 const b=active();if(!b||dialog.open)return;
 setMode('pen');
 const panel=el('div',undefined,'pen-options'),list=el('div',undefined,'paint-brush-list');
 const extras=el('details',undefined,'pen-legacy'),extraList=el('div',undefined,'pen-brushes');
 extras.open=!penBrush.startsWith('paint-');extras.append(el('summary','其他筆刷'),extraList);
 const preview=el('canvas',undefined,'pen-preview');preview.width=320;preview.height=76;
 preview.setAttribute('aria-hidden','true');
 const drawPreview=configureInkPreview(preview,(g,w,h)=>paintPenSample(g,penBrush,brushWidth(b),$('ink').value,undefined,[w,h]));
 const size=el('label',undefined,'pen-size'),range=el('input'),amount=el('output');
 range.type='range';range.min='1';range.max='64';range.id='penWidth';range.setAttribute('aria-label','筆刷粗細');
 const options=penBrushCatalog.map(([key,name])=>{
  const option=btn(name,()=>{penBrush=key;rememberPen();sync()},'pen-brush');
  option.dataset.brush=key;
  if(key.startsWith('paint-')){
   option.classList.add('paint-brush-row');
   const swatch=el('canvas',undefined,'paint-brush-swatch');swatch.width=140;swatch.height=38;
   swatch.setAttribute('aria-hidden','true');
   const sampleWidth=({'paint-nib-a':8,'paint-nib-b':10,'paint-air':15,'paint-oil':15,'paint-marker':16,'paint-water':15,'paint-pencil':11})[key]??11;
   paintPenSample(swatch.getContext('2d'),key,sampleWidth,'#ffffff');
   option.append(swatch);
  }
  return option;
 });
 const sync=()=>{
  for(const option of options)option.setAttribute('aria-pressed',String(option.dataset.brush===penBrush));
  const width=Math.round(brushWidth(b));
  range.value=String(width);amount.value=width+' px';range.setAttribute('aria-valuetext',amount.value);
  drawPreview();
 };
 range.oninput=()=>{penWidth=Number(range.value);rememberPen();sync()};
 list.append(...options.filter(o=>o.dataset.brush.startsWith('paint-')));
 extraList.append(...options.filter(o=>!o.dataset.brush.startsWith('paint-')));
 size.append(el('span','粗細'),amount,range);panel.append(preview,size,list,extras);
 sync();popBrowse('畫筆',panel);
}
penTool.title='畫筆（拖曳選快捷筆刷）';

const wholeEraserIcon=eraser.innerHTML;
function refreshEraserTool(){
 const brush=eraseStyle==='brush';
 if(eraser.dataset.eraseStyle!==eraseStyle){
  eraser.innerHTML=eraseStyle==='restore'?toolIcon(restoreEraserIcon):effectStyles.has(eraseStyle)?toolIcon(eraserEffectsIcons[eraseStyle]):brush?toolIcon('m8.5 19-5-5a2 2 0 0 1 0-2.8l7.9-7.9a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L12.1 19H8.5Zm-1-11.8 8 8M15 19h1m2 0h1m2 0h1'):wholeEraserIcon;
  eraser.dataset.eraseStyle=eraseStyle;
 }
 eraser.setAttribute('aria-label','橡皮擦：'+eraserStyles.find(([key])=>key===eraseStyle)[1]);
 eraser.title=eraser.getAttribute('aria-label')+'（拖曳選快捷設定）';
}
function showEraserOptions(){
 const b=active();if(!b||dialog.open)return;
 setMode('erase');
 const panel=el('div',undefined,'eraser-options'),types=el('div',undefined,'eraser-types');
 const options=eraserStyles.map(([key,label])=>{
  const option=btn(label,()=>{eraseStyle=key;rememberTool('eraserStyle',key);refreshEraserTool();sync()},'eraser-type');option.dataset.eraseStyle=key;return option;
 });
 function sync(){for(const o of options)o.setAttribute('aria-pressed',String(o.dataset.eraseStyle===eraseStyle))}
 types.append(...options);sync();
 const sizes=el('label',undefined,'eraser-size'),name=el('span','大小'),range=el('input'),value=el('output',eraseSize+' px');
 range.type='range';range.min='6';range.max='72';range.value=String(eraseSize);range.id='eraserSize';range.setAttribute('aria-label','橡皮擦大小');
 range.oninput=()=>{eraseSize=+range.value;rememberTool('eraserSize',eraseSize);value.value=eraseSize+' px';range.setAttribute('aria-valuetext',value.value)};
 range.setAttribute('aria-valuetext',value.value);
 const dot=el('span',undefined,'eraser-size-preview'),bubble=el('i');dot.append(bubble);
 sizes.append(name,value,range,dot);
 const updateSize=range.oninput;range.oninput=()=>{updateSize();bubble.style.setProperty('--diameter',eraseSize+'px')};
 bubble.style.setProperty('--diameter',eraseSize+'px');
 panel.append(types,sizes);
 const lockOption=(id,label,kind,initial=true)=>{
  const key=eraserLockKeys[kind];
  const row=el('label',undefined,'eraser-lock'),lock=el('input');
  lock.type='checkbox';lock.setAttribute('role','switch');lock.id=id;lock.checked=b[key]??initial;
  lock.onchange=()=>{
   if(active()!==b)return;
   const before=b[key]??initial,after=lock.checked;
   if(before===after)return;
   gateBApplyBoardField(b,key,before,after);step(note,{kind,board:b.id,before,after});dirtySinceVersion=true;save();
  };
  row.append(el('span',label),lock);panel.append(row);
 };
 if(boardHasPhoto(b))lockOption('eraserImageLock','圖片鎖定','imageLock');
 lockOption('eraserTextLock','文字鎖定','textLock');
 lockOption('eraserShapeLock','圖形鎖定','shapeLock',false);
 lockOption('eraserPenLock','畫筆鎖定','penLock',false);
 popBrowse('橡皮擦',panel);
}

eraser.title='橡皮擦（拖曳選快捷設定）';

const viewTool=$('viewMode'),viewIcon=viewTool.innerHTML,fixedViewName='固定檢視';
const interactionTools=new Map([
 ['stretch-object',{name:'\u7269\u4ef6\u62c9\u4f38',path:'M4 6h16v12H4z M1 12h5m12 0h5'}],
 ['stretch-region',{name:'\u5340\u57df\u62c9\u4f38',path:'M4 9V6h3m10 0h3v3m0 6v3h-3m-10 0H4v-3m-3-3h5m12 0h5'}],
 ['move',{name:'\u9078\u53d6',path:'M5 3l14 11-7 1-3 6L5 3Z'}],
 ['multi',{name:'多選元素',path:'M3 5h11v11H3z M10 16v3h11V8h-7 M6 10l2 2 3-4'}],
 ['pan',{name:'移動畫布',path:'M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7c-2 0-3.3-1-4.5-2.6L5 14a1.5 1.5 0 0 1 2-2Z'}]
]);
function viewOptions(){
 return [['view',fixedViewName],...['move','pan','stretch-object','stretch-region'].map(key=>[key,interactionTools.get(key).name])];
}
mobileSelection.addEventListener('change',()=>{if(mode==='multi'&&!mobileSelection.matches){setMode('move');refreshElementList()}else refreshViewTool(mode)});
function viewToolIcon(key){
 const tool=interactionTools.get(key);
 return tool?'<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+tool.path+'"/></svg>':viewIcon;
}
function refreshViewTool(next){
 const key=next==='view'||interactionTools.has(next)?next:rememberedView();
 if(viewTool.dataset.viewTool!==key)viewTool.innerHTML=viewToolIcon(key);
 viewTool.dataset.viewTool=key;
 const name=interactionTools.get(key)?.name||fixedViewName;
 viewTool.setAttribute('aria-label',name);
 viewTool.title=name+'（拖曳切換）';
}
function showViewOptions(){
 if(!note||dialog.open)return;
 const options=el('div',undefined,'view-options');
 for(const [key,name] of viewOptions()){
  const item=btn('',()=>{rememberTool('view',key);dialog.close();setMode(key)},'view-option');
  item.dataset.view=key;item.setAttribute('aria-pressed',String(mode===key));
  item.innerHTML=viewToolIcon(key);item.append(el('span',name));options.append(item);
 }
 const layers=btn('圖層',showLayerOrder,'view-option');layers.id='showLayers';options.append(layers);
 if(mobileSelection.matches){
  const item=btn('',()=>{rememberTool('view','multi');dialog.close();setMode('multi')},'view-option view-option-extra');
  item.dataset.view='multi';item.setAttribute('aria-pressed',String(mode==='multi'));
  item.innerHTML=viewToolIcon('multi');item.append(el('span',interactionTools.get('multi').name));options.append(item);
 }
 popBrowse('畫布操作',options);
}


let inlineText=null,selectedText=null,dragText=null,objectDraft=null,formattingDraft=null;
let textFormatDefaults={};
const roundTextSize=n=>Math.round(n*10)/10;
const editTextSize=n=>Math.max(8,Math.min(100,roundTextSize(n)));
try{
 const settings=JSON.parse(localStorage.getItem('notee-text-format')||'null');
 if(settings&&validTextFormat(settings)){
  if(isTextFont(settings.fontFamily))textFormatDefaults.fontFamily=settings.fontFamily;
  if(Number.isFinite(settings.fontSize)&&settings.fontSize>=8&&settings.fontSize<=100)textFormatDefaults.fontSize=roundTextSize(settings.fontSize);
  for(const k of textFlags)if(typeof settings[k]==='boolean')textFormatDefaults[k]=settings[k];
 }
}catch{}
const fontFor=b=>markFont(b.w,b.h);
function pickedText(){
 const b=active(),i=selectedText?.index;
 return b?.id===selectedText?.board&&b?.marks[i]?.kind==='text'?b.marks[i]:null;
}
const sceneIndex=createSceneIndex();
const indexOptions=new URLSearchParams(location.search);
const measureForIndex=indexOptions.get('indexBounds')==='0'?scenePaintBounds:sceneIndexBounds;
const fastIndexBuild=indexOptions.get('indexGrid')!=='0';
let sceneBoard=null,sceneDirty=true,sceneSize='';
function sceneFor(b,sync=false){
 const size=b.w+':'+b.h;
 if(sceneBoard!==b||sceneSize!==size){sceneIndex.clear();sceneBoard=b;sceneSize=size;sceneDirty=true}
 if(sceneDirty||sync){
  sceneIndex.sync(b.marks,m=>measureForIndex(ctx,b,m),fastIndexBuild);
  sceneDirty=false;
 }
 return sceneIndex;
}
const editorQueue=createFrameQueue((b,cameraOnly)=>{if(active()===b)paintEditor(b,cameraOnly)});
let staticFrame=null,previewSession=null,expandedFrame=null,expandedIdle=0,cancelCameraRaster=null;
const fitPaintMode=new URLSearchParams(location.search).get('fitPaint');
const dirtyLayerMode=fitPaintMode==='layer-dirty',layerPatch=dirtyLayerMode?createLayerPatchPainter():null;
const sharedLayerMemo=dirtyLayerMode||fitPaintMode==='layer-shared';
const memoLayerMasks=sharedLayerMemo||fitPaintMode==='layer-memo';
const compactLayerMasks=memoLayerMasks||fitPaintMode==='layer-compact';
const localLayerMasks=compactLayerMasks||fitPaintMode==='layer-local';
const resumeLayerPrefix=localLayerMasks||fitPaintMode==='layer-resume',useIdleLayerPrefix=resumeLayerPrefix||fitPaintMode==='layer-idle';
const useLayerPrefix=useIdleLayerPrefix||fitPaintMode==='layer-prefix',useExpandedPrefix=useLayerPrefix||fitPaintMode==='prefix';
const previewPainter=createPreviewPainter(),viewportPainter=createViewportPainter();
// Keep both backing caches within the existing 8 MiB total RGBA budget.
const sharedMaskBudget=sharedLayerMemo?createMaskMemoBudget():null;
const expandedPrefix=createExpandedPrefixPainter((useLayerPrefix?2:8)*1024*1024,{localPhotoMasks:sharedLayerMemo,memoPhotoMasks:sharedLayerMemo,memoBudget:sharedMaskBudget,memoCeiling:1.5*1024*1024});
const layerPrefix=createExpandedPrefixPainter(6*1024*1024,{resumePrime:resumeLayerPrefix,localPhotoMasks:localLayerMasks,compactPhotoMasks:compactLayerMasks,memoPhotoMasks:memoLayerMasks,memoBudget:sharedMaskBudget,...(sharedLayerMemo?{memoCeiling:1024*1024}:{})});
function clearEditorMaskMemos(){expandedPrefix.clearMaskMemo();layerPrefix.clearMaskMemo();layerPatch?.clear()}
// Explicit fallback for visual comparisons; never changes note data or PNG export.
const useViewportTiles=new URLSearchParams(location.search).get('renderer')!=='reference';
const useExactViewportCulling=new URLSearchParams(location.search).get('viewportCull')!=='0';
const useDetailCulling=useExactViewportCulling&&new URLSearchParams(location.search).get('detailCull')!=='0';
const useOpenCulling=useExactViewportCulling&&new URLSearchParams(location.search).get('openCull')!=='0';
const useFitBoxes=new URLSearchParams(location.search).get('fitBoxes')!=='0';
const useCameraPacking=new URLSearchParams(location.search).get('cameraPack')!=='0';
const useFitLocalMasks=new URLSearchParams(location.search).get('fitPaint')==='local';
function resetEditorPreview(){previewPainter.clear();previewSession=null}
function scheduleEditorPaint(b=active(),cameraOnly=false){if(b)editorQueue.schedule(b,cameraOnly)}
let effectPaint=null;
const commitTextureMode=new URLSearchParams(location.search).get('photoCommit');
const useCommitTexture=['worker','warm','reuse','prewarm'].includes(commitTextureMode);
const reuseCommitWorkers=commitTextureMode==='reuse'||commitTextureMode==='prewarm';
const useCommitMaskRegion=new URLSearchParams(location.search).get('photoMask')==='region';
let residentPhotoBoard=null;
window.addEventListener('pagehide',clearCommittedPhotoWorker);
function effectWorkerCount(outcome){
 if(!useCommitTexture)return;
 const d=document.documentElement.dataset,key='photoCommit'+outcome;
 d[key]=String((+d[key]||0)+1);
}
function cancelEffectPaint(){
 if(!effectPaint)return;
 const old=effectPaint;effectPaint=null;cancelAnimationFrame(old.frame);
 if(old.controller){effectWorkerCount('Cancelled');old.controller.abort()}
}
function queueEffectPaint(owner,board,after,changedPhotos=[]){
 cancelEffectPaint();
 const seq=paintSeq,probe=globalThis.hiresProbe?.photoSettle,queued=probe?performance.now():0;
 const current=()=>note===owner&&active()===board&&seq===paintSeq;
 const present=(job,textures=[])=>{
  try{
   if(effectPaint!==job||!current())return;
   effectPaint=null;
   const start=probe?performance.now():0;
   withPhotoCommitTextures(textures,()=>paintEditor(board),useCommitMaskRegion?ctx:null);after?.();
   if(probe)probe(performance.now()-queued,performance.now()-start);
  }finally{for(const {bitmap} of textures)bitmap.close()}
 };
 const job={board,frame:requestAnimationFrame(()=>{
  if(effectPaint!==job||!current())return;
  const images=boardImage,eligible=useCommitTexture&&changedPhotos.length>0&&changedPhotos.length<=2&&!camera&&overflowBoard.hidden;
  if(!eligible){present(job);return}
  const sources=changedPhotos.map(mark=>({mark,image:images?.layers.get(mark.asset),effects:mark.photoEffects}));
  if(sources.some(({mark,image,effects})=>!image||!effects?.length||mark.photoEdit?.perspectiveX||mark.photoEdit?.perspectiveY)){present(job);return}
  const controller=job.controller=new AbortController(),revision=lastSave;
  effectWorkerCount('Requested');
  const reuse=reuseCommitWorkers&&sources.length===1;
  if(reuseCommitWorkers&&!reuse)clearCommittedPhotoWorker();
  const options={warm:commitTextureMode!=='worker',reuse,readyOnly:commitTextureMode==='prewarm',onTiming:globalThis.hiresProbe?.photoWorkerTiming};
  Promise.all(sources.map(async entry=>({...entry,bitmap:await prepareCommittedPhotoTexture(entry.image,entry.mark.photoEdit,entry.effects,controller.signal,options)}))).then(entries=>{
   const ready=entries.filter(e=>e.bitmap);
   if(effectPaint!==job||!current()){
    for(const {bitmap} of ready)bitmap.close();
    effectWorkerCount('Discarded');return;
   }
   const exact=ready.length===sources.length&&revision===lastSave&&images===boardImage&&
    sources.every(({mark,effects})=>board.marks.includes(mark)&&mark.photoEffects===effects);
   if(exact){effectWorkerCount('Accepted');present(job,ready)}
   else{
    for(const {bitmap} of ready)bitmap.close();
    effectWorkerCount('Fallback');present(job);
   }
  });
 })};
 effectPaint=job;
}
function paintEditor(b=active(),cameraOnly=false,settleZoom=false,layerReorder=false){
 boardPresenter?.invalidate();
 const result=paintEditorRaster(b,cameraOnly,settleZoom,layerReorder);
 if(result)presentSettledBoard(b);
 return result;
}
const usePanFrameWorker=new URLSearchParams(location.search).get('viewportWorker')==='1';
const panFrames=createPanFrameWorker(()=>{const b=active();if(appFullscreen&&camera&&b)scheduleEditorPaint(b,true)});
let displayedPanFrame=null;
window.addEventListener('pagehide',()=>panFrames.clear());
function heavyStretchMark(m){
 return m.stretchOps?.reduce((n,o)=>n+(o.clip?1:0),0)>=4||
  m.kind==='group'&&m.members.some(heavyStretchMark);
}
function positionCameraRaster(region,s){
 overflowBoard.style.left=((region.x-camera.x)*s)+'px';
 overflowBoard.style.top=((region.y-camera.y)*s)+'px';
 overflowBoard.style.width=(region.w*s)+'px';
 overflowBoard.style.height=(region.h*s)+'px';
}
let heavyMovePreview=null,heavyCameraTimer=0;
function isHeavyInteractive(b){return !!b&&b.marks.length>=20&&b.marks.some(heavyStretchMark)&&useViewportTiles&&!boardPresenter}
function releaseHeavyMove(){
 const state=heavyMovePreview;heavyMovePreview=null;
 if(!state)return;
 if(state.frame)cancelAnimationFrame(state.frame);
 state.preview?.release();
}
function cameraArea(scale){return {x:camera.x,y:camera.y,w:boardWorld.clientWidth/scale,h:boardWorld.clientHeight/scale}}
function drawHeavyMove(state){
 if(heavyMovePreview!==state||!state.current())return;
 if(state.frame)return;
 state.frame=requestAnimationFrame(()=>{
  state.frame=0;
  if(!state.current()||!state.g.delta)return;
  const [dx,dy]=state.g.delta;
  if(Math.abs(dx)>state.pad||Math.abs(dy)>state.pad)return;
  if(!state.preview?.paint(overflowBoard,state.view,state.g.delta))return;
  overviewWithoutBase.add(state.b);staticFrame=null;expandedFrame=null;
  overflowBoard.hidden=false;overflowBoard.style.removeProperty('visibility');
  positionCameraRaster(state.view,state.scale);positionViewBox();
 });
}
function queueHeavyMove(g){
 const b=g.board;
 if(g.base||!g.indices?.size||!isHeavyInteractive(b)||pendingBoardFrame?.hold||liveTransformEditing())return false;
 if(!camera){if(!pinCanvasViewport(b))return false;layoutBoard(b)}
 let state=heavyMovePreview;
 if(state?.g===g){
  if(!state.current()){releaseHeavyMove();return false}
  positionViewBox();drawHeavyMove(state);return true;
 }
 releaseHeavyMove();
 const scale=boardScale(b),view=cameraArea(scale),source=b.marks.slice(),images=boardImage,owner=note,cam=camera,revision=paintSeq;
 if(!(scale>0&&view.w>0&&view.h>0)||!images)return false;
 const ratio=devicePixelRatio||1,width=boardWorld.clientWidth,height=boardWorld.clientHeight;
 const pad=100/scale,area={x:view.x-pad,y:view.y-pad,w:view.w+2*pad,h:view.h+2*pad};
 const density=Math.min(scale*ratio,.9,1160/Math.max(area.w,area.h));
 const current=()=>viewGesture===g&&active()===b&&note===owner&&boardImage===images&&camera===cam&&camera.x===view.x&&camera.y===view.y&&
   paintSeq===revision&&boardScale(b)===scale&&(devicePixelRatio||1)===ratio&&boardWorld.clientWidth===width&&boardWorld.clientHeight===height&&b.marks.length===source.length&&source.every((mark,i)=>mark===b.marks[i]);
 state={g,b,view,scale,pad,current,frame:0,preview:null};
 state.preview=createTranslationPreview({...b,marks:source},images,g.indices,area,density,current,()=>drawHeavyMove(state));
 if(!state.preview)return false;
 heavyMovePreview=state;
 editorQueue.cancelFor(b);
 cancelCameraRaster?.();cancelCameraRaster=null;
 positionViewBox();return true;
}
function liveTransformEditing(){return !!(stroke||eraseGesture||dragText||objectDraft||inlineText||selectionRotation||selectionScale||stretchDrag||canvasPinch)}
// The editable model, cuts and undo history remain authoritative. These are
// disposable exact display frames, never used for export or hit testing.
const exactStretchFrames=[];
const exactStretchFrameBudget=12*1024*1024;
const useFrameBounds=new URLSearchParams(location.search).get('frameBounds')!=='0';
function clearExactStretchFrames(){for(const f of exactStretchFrames)f.surface.width=f.surface.height=0;exactStretchFrames.length=0}
function sameStretchContent(f,b,images){
 return f.board===b&&f.width===b.w&&f.height===b.h&&f.images===images&&f.asset===b.asset&&
  f.hidden===b.imageHidden&&f.cuts===b.imageCuts&&f.marks.length===b.marks.length&&f.marks.every((m,i)=>m===b.marks[i]);
}
function cameraMeasure(b,images){
 const f=exactStretchFrames.at(-1);
 if(!f?.measure||f.revision!==paintSeq||f.saved!==lastSave||!sameStretchContent(f,b,images))return null;
 return f.measure;
}
function exactStretchFrame(b,images,region,density){
 const at=exactStretchFrames.findIndex(f=>f.density===density&&['x','y','w','h'].every(k=>region[k]===f.region[k])&&sameStretchContent(f,b,images));
 if(at<0){recordStretchFrame(false);return null}
 const [f]=exactStretchFrames.splice(at,1);exactStretchFrames.push(f);recordStretchFrame(true);return f;
}
function rememberExactStretchFrame(b,images,region,density,source,transform){
 const bytes=source.width*source.height*4;
 if(!bytes||bytes>exactStretchFrameBudget/2||b.baseEffectPreview||b.marks.some(m=>m.kind==='text'||m.kind==='group'&&[...leafMarks([m])].some(x=>x.kind==='text')))return;
 while(exactStretchFrames.length>=6||exactStretchFrames.reduce((n,f)=>n+f.bytes,0)+bytes>exactStretchFrameBudget){
  const f=exactStretchFrames.shift();f.surface.width=f.surface.height=0;
 }
 const surface=document.createElement('canvas');surface.width=source.width;surface.height=source.height;
 surface.getContext('2d').drawImage(source,0,0);
 exactStretchFrames.push({board:b,width:b.w,height:b.h,images,asset:b.asset,hidden:b.imageHidden,cuts:b.imageCuts,marks:b.marks.slice(),region:{...region},density,surface,bytes,transform});
 return exactStretchFrames.at(-1);
}
function cancelHeavyCamera(){clearTimeout(heavyCameraTimer);heavyCameraTimer=0}
window.addEventListener('pagehide',()=>{releaseHeavyMove();cancelHeavyCamera()});
// A disposable edge preview. It is deliberately never stored in exactStretchFrames,
// expandedFrame, hit tests, thumbnails, or output; the ordinary settled paint wins.
const panEdgeEnabled=new URLSearchParams(location.search).get('panEdge')!=='0';
let panEdge=null,panEdgeTimer=0,cancelPanEdgePaint=null,panEdgeBuilt=0,panEdgeUsed=0;
function hidePanEdge(){
 if(!panEdge||panEdge.surface.hidden)return;
 panEdge.surface.hidden=true;boardWorld.classList.remove('pan-edge-active');
}
function cancelPanEdgeBuild(){
 clearTimeout(panEdgeTimer);panEdgeTimer=0;cancelPanEdgePaint?.();cancelPanEdgePaint=null;
}
function releasePanEdge(){
 cancelPanEdgeBuild();hidePanEdge();
 if(panEdge){panEdge.surface.remove();panEdge.surface.width=panEdge.surface.height=0;panEdge=null}
}
function samePanEdgeSource(frame,b,images,scale){
 return frame?.board===b&&frame.images===images&&frame.scale===scale&&frame.owner===note&&frame.revision===paintSeq&&
  frame.w===b.w&&frame.h===b.h&&frame.asset===b.asset&&frame.hidden===b.imageHidden&&frame.cuts===b.imageCuts&&
  frame.marks.length===b.marks.length&&frame.marks.every((m,i)=>m===b.marks[i]);
}
function showPanEdge(b,images,exact,scale){
 const edge=panEdge,view=cameraArea(scale);
 if(!panEdgeEnabled||!exact||coversRegion(exact.region,view)||!samePanEdgeSource(edge,b,images,scale)||!coversRegion(edge.area,view)){
  hidePanEdge();return false
 }
 const {surface,area}=edge;
 if(surface.hidden)panEdgeUsed++;
 surface.hidden=false;boardWorld.classList.add('pan-edge-active');
 surface.style.left=((area.x-camera.x)*scale)+'px';surface.style.top=((area.y-camera.y)*scale)+'px';
 surface.style.width=area.w*scale+'px';surface.style.height=area.h*scale+'px';
 return true;
}
function warmPanEdge(b,images,exact,scale){
 cancelPanEdgeBuild();
 if(!panEdgeEnabled||!camera||!exact||!isHeavyInteractive(b)||exact.density<.82||document.hidden)return;
 const view=cameraArea(scale),density=exact.density,cam=camera;
 if(!coversRegion(exact.region,view)||!(view.w>0&&view.h>0))return;
 if(samePanEdgeSource(panEdge,b,images,scale)){
  const min=24/density,needed={x:view.x-min,y:view.y-min,w:view.w+min*2,h:view.h+min*2};
  if(coversRegion(panEdge.area,needed))return;
 }
 // One resident and one transient raster can overlap during copy; cap each
 // at 4 MiB. If there is no useful margin, skip prefetch on that viewport.
 const pxW=Math.ceil(view.w*density),pxH=Math.ceil(view.h*density);
 let margin=64;
 while(margin>=16&&(pxW+margin*2+2)*(pxH+margin*2+2)*4>4*1024*1024)margin>>=1;
 if(margin<16)return;
 const pad=margin/density,area={x:view.x-pad,y:view.y-pad,w:view.w+2*pad,h:view.h+2*pad};
 const lease={owner:note,board:b,revision:paintSeq,images,scale,w:b.w,h:b.h,asset:b.asset,hidden:b.imageHidden,cuts:b.imageCuts,marks:b.marks.slice()};
 const current=()=>active()===b&&camera===cam&&camera.x===view.x&&camera.y===view.y&&boardScale(b)===scale&&
  boardImage===images&&expandedFrame===exact&&!document.hidden&&!liveTransformEditing()&&!viewGesture&&!heavyCameraTimer&&
  samePanEdgeSource(lease,b,images,scale);
 panEdgeTimer=setTimeout(()=>{
  panEdgeTimer=0;if(!current())return;
  const viewportScene=useExactViewportCulling?sceneFor(b,true):null;
  cancelPanEdgePaint=paintExpandedInSlices({...b,marks:lease.marks},images,area,density,current,(source)=>{
   cancelPanEdgePaint=null;if(!current())return;
   releasePanEdge();
   const surface=el('canvas',undefined,'board-overflow pan-edge-preview');
   surface.width=source.width;surface.height=source.height;surface.hidden=true;surface.setAttribute('aria-hidden','true');
   surface.getContext('2d').drawImage(source,0,0);
   overflowBoard.after(surface);
   panEdge={...lease,area,surface};panEdgeBuilt++;
  },{viewportScene});
 },320);
}
window.addEventListener('pointerdown',()=>{cancelPanEdgeBuild();hidePanEdge()},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releasePanEdge()});
window.addEventListener('pagehide',releasePanEdge);
const useFastPanRelease=new URLSearchParams(location.search).get('panRelease')!=='0';
function reuseHeavyCamera(b,released=false,wheelDelay=145){
 const frame=expandedFrame,view=camera,scale=boardScale(b);
 if(!camera||!isHeavyInteractive(b)||pendingBoardFrame?.hold||liveTransformEditing()||!(scale>0))return false;
 const reusable=frame&&frame.board===b&&frame.images===boardImage&&frame.marksRef===b.marks&&!overflowBoard.hidden;
 // After a brush gesture the previous frame may be invalid. Do not replay a
 // dense scene synchronously merely because the old pixels cannot be reused.

 const rev=paintSeq,owner=note,x=camera.x,y=camera.y,marks=b.marks.slice();
 cancelFitAllJob();editorQueue.cancelFor(b);
 cancelCameraRaster?.();cancelCameraRaster=null;clearTimeout(expandedIdle);expandedIdle=0;
 cancelPanEdgeBuild();
 if(reusable){layoutBoard(b);positionCameraRaster(frame.region,scale)}
 showPanEdge(b,boardImage,reusable?frame:null,scale);
 cancelHeavyCamera();
 const fastRelease=released&&useFastPanRelease;
 const current=()=>active()===b&&note===owner&&camera===view&&view.x===x&&view.y===y&&paintSeq===rev&&
    marks.length===b.marks.length&&marks.every((m,i)=>m===b.marks[i])&&!liveTransformEditing();
 heavyCameraTimer=setTimeout(()=>{
  heavyCameraTimer=0;
  if(!current()||settleMovedBoard(b,{packCamera:useCameraPacking}))return;
  if(!fastRelease){paintEditor(b,true,true);return}
  // If the bounded sliced renderer cannot accept this viewport, do not
  // move a potentially synchronous fallback onto the pointerup fast path.
  heavyCameraTimer=setTimeout(()=>{
   heavyCameraTimer=0;if(current())paintEditor(b,true,true);
  },145);
 },fastRelease?0:wheelDelay);
 return true;
}

const canvasLagTrace=new URLSearchParams(location.search).get('perf')==='1'?(()=>{
 const rows=[],events=[],paintSamples=[],settleSamples=[];
 let stretchStart=stretchPaintStats(),effectStart=inkEffectCacheStats(),sliceStart=slicedViewportStats(),panBuiltStart=panEdgeBuilt,panUsedStart=panEdgeUsed;
 let stopAt=0,started=0,raf=0,modeAt='',previous=0,boardMeta=null;
 const activeNow=()=>stopAt>performance.now();
 const labelFor={pen:'pen',arrow:'arrow',shape:'shape',erase:'erase',view:'view',pan:'pan',move:'select',select:'select',multi:'multi','stretch-region':'region-stretch','stretch-object':'object-stretch',text:'text'};
 const safeMode=()=>labelFor[mode]??'other';
 const noteAction=(event)=>{
  if(!activeNow()||!event.target?.closest?.('#editor')||event.target.closest('.canvas-lag-trace'))return;
  modeAt=event.type==='wheel'?'wheel':safeMode()+':'+event.type;
  events.push({t:Math.round(performance.now()-started),op:modeAt});if(events.length>100)events.shift();
 };
 for(const type of ['pointerdown','pointerup','wheel'])window.addEventListener(type,noteAction,{capture:true,passive:true});
 const add=(kind,start,duration)=>{
  if(!activeNow())return;
  const series=kind==='paint'?paintSamples:kind==='stretch-settle'?settleSamples:null;
  if(series){series.push(duration);if(series.length>1200)series.shift()}
  if(duration<28)return;
  rows.push({kind,op:modeAt||safeMode(),t:Math.round(start-started),ms:Math.round(duration)});
  if(rows.length>120)rows.shift();
 };
 const tick=t=>{
  if(!activeNow()){button.textContent='複製卡頓報告';raf=0;return}
  if(previous)add('animation-gap',previous,t-previous);previous=t;raf=requestAnimationFrame(tick);
 };
 if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
  new PerformanceObserver(l=>{for(const x of l.getEntries())if(x.startTime>=started)add('browser-long-task',x.startTime,x.duration)}).observe({entryTypes:['longtask']});
 }
 const panel=document.createElement('div'),button=document.createElement('button');
 panel.className='canvas-lag-trace';
 panel.style.cssText='position:fixed;right:12px;bottom:12px;z-index:3000';
 button.type='button';button.textContent='開始記錄卡頓';panel.append(button);document.body.append(panel);
 const stop=()=>{
  stopAt=0;if(raf){cancelAnimationFrame(raf);raf=0}
  const totals=stretchPaintStats(),stretch=Object.fromEntries(Object.keys(totals).map(k=>[k,totals[k]-stretchStart[k]]));
  const summary=(values)=>{const v=[...values].sort((a,b)=>a-b),n=v.length;if(!n)return null;
   const at=p=>Math.round(v[Math.max(0,Math.ceil(n*p)-1)]);return {count:n,p50:at(.5),p95:at(.95),max:at(1)}};
  const effects=inkEffectCacheStats();for(const name of ['hits','misses','admitted','evicted','rejected'])effects[name]-=effectStart[name];
  const counts=slicedViewportStats(),slices=Object.fromEntries(Object.keys(counts).map(k=>[k,counts[k]-sliceStart[k]]));
  const report=JSON.stringify({version:1,build:'v239-stable-photo-sampling',stageExtent:useStableStageExtent?'stable':'client',stretch,effects,slices,panEdge:{built:panEdgeBuilt-panBuiltStart,used:panEdgeUsed-panUsedStart},timing:{paint:summary(paintSamples),stretchSettle:summary(settleSamples)},dpr:devicePixelRatio,board:boardMeta,events,slow:rows});
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(report).then(()=>button.textContent='已複製，貼回聊天',()=>show(report));
  else show(report);
 };
 function show(report){
  const field=document.createElement('textarea');field.value=report;field.readOnly=true;field.setAttribute('aria-label','Performance report');field.style.cssText='display:block;width:320px;height:110px';panel.append(field);field.focus();field.select();
 }
 button.onclick=()=>{
  if(stopAt){stop();return}
  panel.querySelector('textarea')?.remove();rows.length=0;events.length=0;paintSamples.length=0;settleSamples.length=0;stretchStart=stretchPaintStats();effectStart=inkEffectCacheStats();sliceStart=slicedViewportStats();panBuiltStart=panEdgeBuilt;panUsedStart=panEdgeUsed;modeAt='';previous=0;started=performance.now();stopAt=started+45000;
  const b=active();boardMeta=b?{width:b.w,height:b.h,marks:b.marks.length,images:imageMarks(b).length+Number(showsOriginal(b)),maxStretch:b.marks.reduce((n,m)=>Math.max(n,m.stretchOps?.length??0),0),zoom:Math.round(boardScale(b)*100)}:null;
  button.textContent='停止並複製報告';raf=requestAnimationFrame(tick);
 };
const sampleBoard=()=>{
  if(boardMeta)return;
  const b=active();if(!b)return;
  boardMeta={width:b.w,height:b.h,marks:b.marks.length,images:imageMarks(b).length+Number(showsOriginal(b)),maxStretch:b.marks.reduce((n,m)=>Math.max(n,m.stretchOps?.length??0),0),zoom:Math.round(boardScale(b)*100)};
 };
 return {activeNow,add,sampleBoard};
})():null;
function watchCanvasLag(name,run){
 if(!canvasLagTrace?.activeNow())return run();
 canvasLagTrace.sampleBoard();
 const start=performance.now();
 try{return run()}finally{canvasLagTrace.add(name,start,performance.now()-start)}
}
const overviewWithoutBase=new WeakSet();
function paddedCameraRegion(view,density){
 const w=Math.ceil(view.w*density),h=Math.ceil(view.h*density);
 const pixels=24*1024*1024/4,primary=canvas.width*canvas.height;
 const available=primary<=pixels?pixels-primary:pixels;
 let margin=Math.min(160,Math.floor((4096-Math.max(w,h))/2));
 while(margin>0&&(w+2*margin)*(h+2*margin)>available)margin=Math.floor(margin/2);
 if(margin<1)return view;
 const pad=margin/density;
 return {x:view.x-pad,y:view.y-pad,w:view.w+2*pad,h:view.h+2*pad};
}
function coversRegion(area,view){
 return area.x<=view.x+1e-6&&area.y<=view.y+1e-6&&
  area.x+area.w>=view.x+view.w-1e-6&&area.y+area.h>=view.y+view.h-1e-6;
}
function alignedCameraFrame(frame,view){
 const x=(frame.region.x-view.x)*frame.density,y=(frame.region.y-view.y)*frame.density;
 return Math.abs(x-Math.round(x))<1e-6&&Math.abs(y-Math.round(y))<1e-6;
}
function openingSurface(b){
 if(!useOpenCulling||staticFrame||lastLayoutKey!==null||camera||b.marks.length<24)return b;
 if(canvas.width!==b.w||canvas.height!==b.h||!ctx.getTransform().isIdentity||b.marks.some(heavyStretchMark))return b;
 // Only the document-sized surface clips to the board. Fit All still needs every mark.
 const marks=detailPaintMarks(b,{x:0,y:0,w:b.w,h:b.h},1,null);
 return marks.length===b.marks.length?b:{...b,marks};
}
function paintEditorRaster(...args){return watchCanvasLag('paint',()=>paintEditorRasterImpl(...args))}
function paintEditorRasterImpl(b,cameraOnly,settleZoom,layerReorder){
 hidePanEdge();cancelPanEdgeBuild();
 if(heavyMovePreview&&!heavyMovePreview.current())releaseHeavyMove();
 cancelHeavyCamera();cancelFitAllJob();
 if(wholeScaleFrame){const f=wholeScaleFrame,g=selectionScale;if(g?.fast===f&&active()===b&&b===f.board&&mode===g.tool&&boardScale(b)===f.z&&camera===f.camera&&camera?.x===f.cameraX&&camera?.y===f.cameraY)return boardBounds;resetWholeScaleFrame();if(g?.fast===f){g.fast=null;g.preview=g.factor&&g.factor!==1?scaleHandlePreview(g,g.factor):null}}
 const drag=stretchDrag;
 if(drag?.board===b&&drag.preview&&drag.proxy&&!drag.proxy.isWarm()&&overviewWithoutBase.has(b)){
  if(!drag.waitingForWarm){
   drag.waitingForWarm=true;
   drag.proxy.warm(boardImage,()=>active()===b&&stretchDrag===drag,()=>{if(stretchDrag===drag)scheduleEditorPaint(b)});
  }
  positionViewBox();
  return boardBounds;
 }
 editorQueue.cancelFor(b);clearTimeout(expandedIdle);expandedIdle=0;cancelCameraRaster?.();cancelCameraRaster=null;
 canvas.style.removeProperty("opacity");overflowBoard.style.removeProperty("visibility");
 if(!b||(pendingBoardFrame?.board===b&&pendingBoardFrame.hold))return;
 if(effectPaint){cancelEffectPaint();cameraOnly=false}
 const moving=dragText?.b===b?dragText:null;
 const editing=objectDraft?.board===b?objectDraft:null;
 const extra=moving?.preview||inlineMark(b)||editing?.preview||stroke||null;
 const replace=moving?.before||editing?.before||null;
 const g=eraseGesture?.board===b&&!eraseGesture.effectKind&&!eraseGesture.selectionOnly?eraseGesture:null;
 let visible=g?{...b,
  imageCuts:g.image?(g.style==='restore'?restoreCuts(b.imageCuts,g.restoreTargets.get(null).found,g.cut):g.style==='brush'?[...(b.imageCuts||[]),g.cut]:b.imageCuts):b.imageCuts,
  imageHidden:b.imageHidden||(g.image&&g.style==='object'),
  marks:b.marks.flatMap((m,i)=>!g.indices.has(i)?[m]:g.style==='restore'?[restoredLayer(g,m)]:g.style==='brush'?[{...m,cuts:[...(m.cuts||[]),cutInMarkSpace(m,g.cut)]}]:[])
 }:b;
 let images=boardImage;
 const effect=eraseGesture?.board===b&&eraseGesture.effectKind?eraseGesture:null;
 const resizing=selectionPreview(b)??(effect?eraseEffectsPreview(effect,true):null);
 if(resizing){
  const base=resizing.get(null),marks=b.marks.map(m=>resizing.get(m)??m);
  if(base){
   if(images)images={base:null,layers:new Map([[base.asset,images.base],...images.layers])};
   visible={...b,asset:null,imageHidden:false,imageCuts:null,marks:[base,...marks]};
  }else visible={...b,marks};
 }
 if(viewGesture?.type==='move'&&viewGesture.board===b&&viewGesture.delta){
  if(viewGesture.base){
   const original=shiftMark(b,originalLayer(b),viewGesture.delta);
   images=images?{base:null,layers:new Map([[original.asset,images.base],...images.layers])}:null;
   visible={...visible,asset:null,imageHidden:false,imageCuts:null,marks:[original,...visible.marks.map((m,i)=>viewGesture.indices.has(i)?shiftMark(b,m,viewGesture.delta):m)]};
  }else visible={...visible,marks:visible.marks.map((m,i)=>viewGesture.indices.has(i)?shiftMark(b,m,viewGesture.delta):m)};
 }
 const reuse=cameraOnly&&visible===b&&!extra&&!replace&&staticFrame?.board===b&&staticFrame.images===images;
 const overview=useViewportTiles&&!boardPresenter&&boardScale(b)*(window.devicePixelRatio||1)<.82&&
  (overviewWithoutBase.has(b)||b.marks.length>=20&&b.marks.some(heavyStretchMark));
 const oneCameraSurface=!!(camera&&isHeavyInteractive(b)&&boardScale(b)*(devicePixelRatio||1)>1.001);
 if(overview||oneCameraSurface)overviewWithoutBase.add(b);
 const gesture=stroke||moving||editing||(resizing&&!eraseGesture?(stretchDrag||selectionRotation||selectionScale||canvasPinch):null)||(viewGesture?.type==='move'&&viewGesture.delta?viewGesture:null);
 const layered=gesture&&(b.marks.length>=24||boardHasPhoto(b)||!!stretchDrag?.proxy||!!staticFrame?.heavyStretch||previewSession?.gesture===gesture);
 if(!layered){if(previewSession)resetEditorPreview()}
 else if(previewSession?.gesture!==gesture||previewSession.board!==b||previewSession.images!==boardImage){
  resetEditorPreview();
  const appendBounds=gesture===stroke&&visible===b&&extra===stroke&&!replace&&staticFrame?.board===b&&staticFrame.images===boardImage?staticFrame.bounds:null;
  const appendRaster=appendBounds&&expandedFrame?.board===b&&expandedFrame.images===boardImage&&!overflowBoard.hidden&&!cancelCameraRaster?expandedFrame:null;
  previewSession={gesture,board:b,images:boardImage,marks:new Set(b.marks),bounds:new WeakMap(),appendBounds,appendRaster};
 }
 const scene=previewSession;
 const renderBase=scene?(g,board,bitmaps,mark,replacement)=>previewPainter.paint(g,board,bitmaps,mark,replacement,scene.marks,b.asset===board.asset&&!resizing?.has(null)&&!viewGesture?.base,(!!scene.appendBounds&&g===ctx&&staticFrame?.board===b)||!!scene.seedExpanded&&g.canvas===overflowBoard):paint;
 const stretchPreview=!!(resizing&&gesture&&gesture===stretchDrag);
 const proxy=stretchPreview?stretchDrag.proxy:null;
 const render=proxy?(...args)=>proxy.use(()=>renderBase(...args)):renderBase;
 if(useLayerPrefix&&layerReorder&&visible===b&&!extra&&!replace&&render===paint){
  layerPrefix.render(ctx,b,images,null,null);
 }else{
  if(useLayerPrefix&&!cameraOnly)layerPrefix.clear();
  if(!overview&&!oneCameraSurface&&!reuse&&!stretchPreview){
   const base=visible===b&&render===paint&&!cameraOnly&&!layerReorder&&!extra&&!replace?openingSurface(b):visible;
   render(ctx,base,images,extra,replace);overviewWithoutBase.delete(b);
  }
 }
 let next;
 if(reuse)next=staticFrame.bounds;
 else if(scene){
  const prev=scene.appendBounds;
  let x=prev?.x??0,y=prev?.y??0,r=prev?prev.x+prev.w:b.w,bottom=prev?prev.y+prev.h:b.h;
  const add=m=>{
   if(!m)return;
   const fixed=scene.marks.has(m);
   let rect=fixed?scene.bounds.get(m):null;
   if(!rect){rect=contentBounds(ctx,{w:b.w,h:b.h,marks:[]},m);if(fixed)scene.bounds.set(m,rect)}
   x=Math.min(x,rect.x);y=Math.min(y,rect.y);r=Math.max(r,rect.x+rect.w);bottom=Math.max(bottom,rect.y+rect.h);
  };
  if(!prev)for(const m of visible.marks)if(m!==replace)add(m);
  add(extra);next={x,y,w:r-x,h:bottom-y};
 }else next=contentBounds(ctx,visible,extra,replace);
  staticFrame=visible===b&&!extra&&!replace?{board:b,images,bounds:next,heavyStretch:reuse&&typeof staticFrame.heavyStretch==='boolean'?staticFrame.heavyStretch:b.marks.some(heavyStretchMark)}:null;
 const key=b.id+':'+b.w+'x'+b.h;
 const grows=(rect,prev)=>rect.x<prev.x||rect.y<prev.y||rect.x+rect.w>prev.x+prev.w||rect.y+rect.h>prev.y+prev.h;
 if(!camera&&boardBounds&&lastLayoutKey===key){
  const d=inlineText?.board===b?inlineText:null,s=boardScale(b),box=d?draftBox(d,s):null;
  if(grows(next,boardBounds)||box&&grows({x:box.x/s,y:box.y/s,w:box.width/s,h:40/s},boardBounds))pinCanvasViewport(b);
 }
 // Keep the current frame when content shrinks. Only Fit All should reframe this board.
 const keepBounds=!camera&&boardBounds&&lastLayoutKey===key&&!grows(next,boardBounds);
 if(!keepBounds)boardBounds=next;
 lastLayoutKey=key;
 const a=boardBounds;
 // Preserve the normal document raster for editing, but redraw what the user
 // sees at display resolution instead of magnifying baked document pixels.
 const s=boardScale(b),pixelRatio=window.devicePixelRatio||1,highDetail=s*pixelRatio>1.001;
 overflowBoard.hidden=!overview&&!highDetail&&next.x===0&&next.y===0&&next.w===b.w&&next.h===b.h;
 // A fitted photo overview already contains the entire scene. At the same
 // scale move that bitmap, rather than switching to separately sampled tiles.
  const photoFrame=expandedFrame,densityNow=pixelRatio*s;
  const samePhotoOverviewScale=photoFrame?.fitSample&&photoFrame.board===b&&
    Math.abs(photoFrame.density-densityNow)<=densityNow*.00002;
  if(camera&&reuse&&samePhotoOverviewScale&&!overflowBoard.hidden&&
     photoFrame.images===images&&photoFrame.revision===paintSeq&&
     photoFrame.asset===b.asset&&photoFrame.hidden===b.imageHidden&&photoFrame.cuts===b.imageCuts&&
     photoFrame.photoMarks.length===b.marks.length&&photoFrame.photoMarks.every((m,i)=>m===b.marks[i])&&
     coversRegion(photoFrame.region,next)){
   layoutBoard(b);positionCameraRaster(photoFrame.region,s);
   return next;
  }
  const panFrame=expandedFrame,panScale=!overview&&useViewportTiles&&!highDetail&&appFullscreen&&camera&&reuse&&!overflowBoard.hidden&&panFrame?.board===b&&
  panFrame.images===images&&panFrame.multiPhotoEffects?boardScale(b):0;
 // The complete, already-masked board covers every region that a pure pan can reveal.
 const placement=panScale&&!displayedPanFrame?settledPanPlacement(panFrame.region,a,camera,panScale,panFrame.density,
  Math.min(1,window.devicePixelRatio*panScale),overflowBoard.width,overflowBoard.height):null;
 let settledPlacement=placement;
 // A capped full raster is safe to translate, but a local worker refresh restores native density.
 if(usePanFrameWorker&&!placement&&panScale&&panFrame&&!eraseGesture&&!stroke&&!canvasPinch){
  const density=Math.min(1,window.devicePixelRatio*panScale);
  const w=Math.ceil(drawingStage.clientWidth/panScale),h=Math.ceil(drawingStage.clientHeight/panScale);
  const level=panRasterLevel(density);
  const margin=Math.max(0,Math.min(128,Math.floor((4094/level-Math.max(w,h))/2)));
  if(w>0&&h>0&&Math.max(w,h)*level<=4094&&Math.abs(panFrame.density-density)<1e-6&&
     ![...leafMarks(b.marks)].some(m=>m.kind==='text')){
   const step=Math.max(1,Math.floor(margin/2));
   const area={x:Math.floor(camera.x/step)*step-margin,y:Math.floor(camera.y/step)*step-margin,w:w+2*margin,h:h+2*margin};
   const shown=displayedPanFrame??panFrame.region;
   const covers=displayedPanFrame&&shown.x<=camera.x&&shown.y<=camera.y&&
    shown.x+shown.w>=camera.x+w&&shown.y+shown.h>=camera.y+h;
   const waiting=covers||panFrames.request(b,images,area,density);
   if(waiting){
    const result=panFrames.take();
    if(result&&!preferPanFrame(result.area,shown,{x:camera.x,y:camera.y,w,h})){result.bitmap.close();}
    else if(result){
     const {bitmap,area,density,originX,originY}=result;
     overflowBoard.width=bitmap.width;overflowBoard.height=bitmap.height;
     const g=overflowBoard.getContext('2d');g.drawImage(bitmap,0,0);bitmap.close();
     g.setTransform(density,0,0,density,-originX,-originY);
     displayedPanFrame=area;
    }
    const r=displayedPanFrame??panFrame.region;
    settledPlacement={left:(r.x-camera.x)*panScale,top:(r.y-camera.y)*panScale,width:r.w*panScale,height:r.h*panScale};
   }
  }
 }
 if(!settledPlacement){panFrames.clear();displayedPanFrame=null;}
 if(overflowBoard.hidden&&(stretchPreview||overviewWithoutBase.has(b))){render(ctx,visible,images,extra,replace);overviewWithoutBase.delete(b)}
 layoutBoard(b,settledPlacement);
 if(settledPlacement)return next;
 let proxyFrame=null,moveFrame=null;
 if(!overflowBoard.hidden){
  let region=camera?{x:camera.x,y:camera.y,w:boardWorld.clientWidth/s,h:boardWorld.clientHeight/s}:a;
  if(overview&&camera){
   // A zoomed-out page contains mostly empty space. The existing canvas
   // background supplies that space; rasterize only the artwork in view.
   const pad=3/(s*pixelRatio),l=Math.max(region.x,next.x-pad),t=Math.max(region.y,next.y-pad);
   const r=Math.min(region.x+region.w,next.x+next.w+pad),bot=Math.min(region.y+region.h,next.y+next.h+pad);
   region={x:l,y:t,w:Math.max(1/s,r-l),h:Math.max(1/s,bot-t)};
   positionCameraRaster(region,s);
  }
  const buffered=!!(!overview&&!usePanFrameWorker&&camera&&staticFrame?.heavyStretch&&visible===b&&!extra&&!replace&&region.w>0&&region.h>0&&useViewportTiles);
  const previous=expandedFrame;
  const cachedAppend=scene?.appendRaster;
  const sameDensity=cachedAppend?.density===pixelRatio*s;
  const coverage=cachedAppend&&coversRegion(cachedAppend.region,region)&&(!camera||alignedCameraFrame(cachedAppend,region));
  if(sameDensity&&coverage){region=cachedAppend.region;if(camera)positionCameraRaster(region,s)}
  const previousValid=previous?.board===b&&previous.images===images&&previous.marksRef===b.marks;
  const detailedCamera=!overview&&highDetail&&camera&&useViewportTiles&&!usePanFrameWorker&&!buffered&&
   visible===b&&!extra&&!replace&&render===paint;
  const sameScale=previous?.density===pixelRatio*s;
  const zoomPreview=b.marks.length>=24&&previous?.density*2>=pixelRatio*s;
  if(detailedCamera&&reuse&&!settleZoom&&previousValid&&previous.camera&&(sameScale||zoomPreview)&&coversRegion(previous.region,region)){
   if(!sameScale||!alignedCameraFrame(previous,region)){
    expandedIdle=setTimeout(()=>{if(active()===b&&camera)paintEditor(b,true,true)},110);
   }
   positionCameraRaster(previous.region,s);
   return next;
  }
  if(detailedCamera){
   region=paddedCameraRegion(region,pixelRatio*s);
   positionCameraRaster(region,s);
  }
  const completeFrame=previousValid&&!previous.camera&&previous.region.x<=next.x&&previous.region.y<=next.y&&previous.region.x+previous.region.w>=next.x+next.w&&previous.region.y+previous.region.h>=next.y+next.h;
  const primaryComplete=!overviewWithoutBase.has(b)&&next.x>=0&&next.y>=0&&next.x+next.w<=b.w&&next.y+next.h<=b.h;
  const showCameraPreview=()=>{
   const old=previousValid?previous.region:null,eps=.01/s;
   const covered=old&&(completeFrame||(region.x>=old.x-eps&&region.y>=old.y-eps&&
    region.x+region.w<=old.x+old.w+eps&&region.y+region.h<=old.y+old.h+eps));
   if(old&&covered){positionCameraRaster(old,s);return true}
   if(primaryComplete){
    canvas.style.opacity='1';overflowBoard.style.visibility='hidden';return true;
   }
   if(old){positionCameraRaster(old,s);return true}
   return false;
  };
  if(buffered&&reuse&&!settleZoom&&showCameraPreview()){
   // Even a fast zoom past the cached border must not trigger a synchronous
   // repaint of every previous stretch. Use the existing image while moving.
   expandedIdle=setTimeout(()=>{if(active()===b&&camera)paintEditor(b,true,true)},110);
   return next;
  }
  if(buffered){
   // Keep a viewport-sized gutter for camera input. It is not part of document data.
   const grow=(pixels)=>Math.max(0,Math.floor((Math.min(pixels*pixelRatio*.32,560,(4094-pixels*pixelRatio)/2))))/pixelRatio;
   const dx=overview?0:grow(region.w*s)/s,dy=overview?0:grow(region.h*s)/s;
   if(dx||dy)region={x:region.x-dx,y:region.y-dy,w:region.w+2*dx,h:region.h+2*dy};
   if(settleZoom&&reuse&&showCameraPreview()){
    const view=camera,camX=camera.x,camY=camera.y,boardMarks=b.marks,density=pixelRatio*s;
    const current=()=>active()===b&&boardImage===images&&b.marks===boardMarks&&camera===view&&view.x===camX&&view.y===camY&&boardScale(b)===s;
    const cancel=paintExpandedInSlices(b,images,region,density,current,(source,transform)=>{
     cancelCameraRaster=null;
     if(!current())return;
     canvas.style.removeProperty('opacity');overflowBoard.style.removeProperty('visibility');
     overflowBoard.width=source.width;overflowBoard.height=source.height;
     const context=overflowBoard.getContext('2d');
     context.drawImage(source,0,0);context.setTransform(transform);
     positionCameraRaster(region,s);
     expandedFrame={board:b,images,region,density,camera:true,marksRef:boardMarks};
    });
    if(cancel){cancelCameraRaster=cancel;return next}
    canvas.style.removeProperty("opacity");overflowBoard.style.removeProperty("visibility");
   }
   positionCameraRaster(region,s);
  }
  // Fullscreen pan with even one brushed photo can repeatedly composite a viewport-sized mask.
  // Reuse existing bounded tiles only for the settled scene; invalidate after content changes.
  const fullscreenEffects=appFullscreen&&camera&&images&&!extra&&!replace&&visible===b
   ?imageMarks(b).filter(m=>m.photoEffects?.length).length:0;
  const tiledEffects=b.marks.length<24&&fullscreenEffects>0;
  viewportPainter.setBudget(fullscreenEffects>=2?24*1024*1024:12*1024*1024);
  if(tiledEffects&&camera&&!reuse)viewportPainter.clear();
  // If an edit invalidated a panned photo overview, rebuild the shared
  // whole-scene raster with the same sampling style (within its budget).
   const stablePhotoOverview=visible===b&&!extra&&!replace&&render===paint;
   const rebuildPhotoOverview=camera&&samePhotoOverviewScale&&stablePhotoOverview&&
      !overview&&!buffered&&photoFitSample(b,images,a,densityNow);
   if(rebuildPhotoOverview>1){region=a;positionCameraRaster(region,s)}
   const viewportRender=rebuildPhotoOverview>1?paint:useViewportTiles&&!overview&&!buffered&&!highDetail&&camera&&visible===b&&!extra&&!replace&&(b.marks.length>=24||tiledEffects)?
   (g,board,images)=>viewportPainter.render(g,board,images,region,!reuse,sceneFor(b,!reuse)):
   useExpandedPrefix&&!camera&&visible===b&&!extra&&!replace&&render===paint?expandedPrefix.render:
   useFitLocalMasks&&!camera&&currentInkFit(b)&&reuse&&render===paint?paintLocalPhotoMasks:render;
  const density=pixelRatio*s,frame=expandedFrame;
  const sameArea=reuse&&!camera&&frame?.board===b&&frame.images===images&&
   ['x','y','w','h'].every(k=>frame.region[k]===region[k]);
  const stable=!camera&&visible===b&&!extra&&!replace;
  const sample=rebuildPhotoOverview>1?rebuildPhotoOverview:fitBoard&&stable&&render===paint&&viewportRender===paint
     ?photoFitSample(b,images,region,density):1;
  // A manual-zoom raster must not bypass the exact sampled Fit All.
  // Keep the existing cheap CSS preview during an active zoom burst.
  if(sameArea&&frame.density===density&&(sample===1||frame.fitSample))return next;
  if(sameArea&&!settleZoom){
   // Let CSS scale the same artwork between zoom inputs. Restore the exact raster after the burst.
   expandedIdle=setTimeout(()=>{if(active()===b)paintEditor(b,true,true)},110);
   return next;
  }
  const patched=stable&&!frame?.fitSample&&sample===1&&render===paint&&typeof layerReorder==='object'&&layerPatch?.render(overflowBoard,b,images,expandedFrame,region,density,layerReorder);
  if(!patched){
   if(!stable||!frame||frame.board!==b||frame.density!==density||['x','y','w','h'].some(k=>frame.region[k]!==region[k]))layerPatch?.clear();
   const seed=!!(sample===1&&scene&&sameDensity&&coverage&&!scene.expandedSeeded&&overflowBoard.width*overflowBoard.height*4<=24*1024*1024);
   if(scene)scene.seedExpanded=seed;
   let display=visible;
   if(useDetailCulling&&detailedCamera&&reuse&&b.marks.length>=24&&!liveTransformEditing()){
    const index=sceneBoard===b&&!sceneDirty&&sceneSize===b.w+':'+b.h?sceneFor(b,true):null;
    const marks=detailPaintMarks(b,region,density,index);
    if(marks.length!==b.marks.length)display={...b,marks};
   }
   const fitBoxes=useFitBoxes&&fitBoard&&stable&&sample===1&&viewportRender===paint&&b.marks.length>=24;
   paintExpanded(overflowBoard,display,images,region,extra,replace,density,fitBoxes?paintFit:viewportRender,4096,seed,sample);
   if(scene){scene.seedExpanded=false;if(seed)scene.expandedSeeded=true;if(scene.gesture===stroke&&scene.appendBounds)scene.lastAppendRaster={board:b,images,region,density,camera:!!camera}}
   if(proxy||overview&&stretchPreview)proxyFrame={region,density};
   if(viewGesture?.type==="move"&&viewGesture.board===b&&viewGesture.delta&&!viewGesture.base)moveFrame={region,density};
  }
  // Expanded raster ready for the next exact display update.
  expandedFrame=buffered||detailedCamera?{board:b,images,region,density,camera:true,marksRef:b.marks}:(stable||sample>1||usePanFrameWorker&&fullscreenEffects>=2)?{board:b,images,region,density,fitSample:sample>1,marksRef:b.marks,...(sample>1?{revision:paintSeq,photoMarks:b.marks.slice(),asset:b.asset,hidden:b.imageHidden,cuts:b.imageCuts}:{}),multiPhotoEffects:fullscreenEffects>=2||appFullscreen&&stable&&imageMarks(b).filter(m=>m.photoEffects?.length).length>=2,...(layerPatch?{marks:b.marks.slice(),asset:b.asset,hidden:b.imageHidden,cuts:b.imageCuts,effect:b.baseEffectPreview,size:[overflowBoard.width,overflowBoard.height]}:{})}:null;
 }else{expandedFrame=null;layerPatch?.clear()}
 if(proxy||overview&&stretchPreview){stretchDrag.painted=stretchDrag.preview;stretchDrag.visibleFrame=proxyFrame}
 if(viewGesture?.type==='move'&&viewGesture.board===b&&viewGesture.delta&&!viewGesture.base)
  viewGesture.paintedMove={delta:viewGesture.delta,bounds:next,frame:moveFrame,images:boardImage,scale:s,camera,cameraX:camera?.x,cameraY:camera?.y};
 return next;
}
function textBox(mark,b){
 const [x,y]=mark.points[0];const {width}=textMetrics(ctx,b,mark);
 return {x,y,w:width/b.w,h:markSize(mark,b.w,b.h)/b.h};
}
function textIndexAt(b,[x,y]){
 const hitX=5/Math.max(1,canvas.clientWidth),hitY=4/Math.max(1,canvas.clientHeight);
 for(let i=b.marks.length-1;i>=0;i--){
  const mark=b.marks[i];if(mark.kind!=='text')continue;
  const a=textBox(mark,b),[lx,ly]=untransformPoint(mark.transform,[x*b.w,y*b.h]);
  if(lx/b.w>=a.x-hitX&&lx/b.w<=a.x+a.w+hitX&&ly/b.h>=a.y-hitY&&ly/b.h<=a.y+a.h+hitY)return i;
 }
 return -1;
}
function revealTextRow(i){
 const b=active();if(!b||mode!=='text'||$('textObjectList').hidden||b.marks[i]?.kind!=='text')return;
 selectElement(b,b.marks[i]);selectedText={board:b.id,index:i};
 for(const field of $('textObjects').querySelectorAll('.text-object-chip'))field.dataset.selected=String(Number(field.dataset.markIndex)===i);
 positionTextSelection();
 $('textObjects').querySelector('.text-object-chip[data-mark-index="'+i+'"]')?.closest('.text-object-item')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function positionMarkBox(o,b,mark,r,s,tight=false){
 const [l,t,right,bottom]=markRect(b,mark);
 const iw=(right-l)*r.width/b.w,ih=(bottom-t)*r.height/b.h;
 const pad=tight?0:5,min=tight?1:24;
 const w=Math.max(min,iw+pad*2),h=Math.max(min,ih+pad*2);
 const x=l*r.width/b.w-(w-iw)/2,y=t*r.height/b.h-(h-ih)/2;
 if(tight){
  o.style.setProperty("--text-hit-x",Math.max(5,(24-w)/2)+"px");
  o.style.setProperty("--text-hit-y",Math.max(5,(24-h)/2)+"px");
 }
 o.style.left=(r.left-s.left+x)+'px';o.style.top=(r.top-s.top+y)+'px';
 o.style.width=w+'px';o.style.height=h+'px';
}
function positionTextSelection(){
 const o=selectionBox,b=active();
 const showTargets=!!b&&mode==='text'&&!inlineText&&!$('textObjectList').hidden;
 textTargetsLayer.hidden=!showTargets;
 if(!showTargets){o.hidden=true;return}
 const mark=pickedText(),r=canvasFrame(b),s=boardWorld.getBoundingClientRect();
 {
  const present=new Set();
  b.marks.forEach((m,i)=>{
   if(m.kind!=='text')return;
   present.add(i);
   let target=textTargets.get(i);
   if(!target){target=btn('',e=>{if(!e.detail)revealTextRow(i)},'canvas-text-target');bindTextPointer(target,()=>i);textTargets.set(i,target);textTargetsLayer.append(target)}
   target.classList.toggle('is-locked',m.locked===true);
   target.setAttribute('aria-label','定位圖片文字：'+m.text);
   target.hidden=selectedText?.index===i&&dragText?.source!==target;
   positionMarkBox(target,b,m,r,s);
  });
  for(const [i,target] of textTargets)if(!present.has(i)){target.remove();textTargets.delete(i)}
 }
 if(!mark){o.hidden=true;return}
 o.classList.toggle('is-locked',mark.locked===true);
 o.setAttribute('aria-label',mark.locked===true?'圖片文字已鎖定，按 Enter 定位':'選取的圖片文字，可拖曳；按 Enter 定位');
 positionMarkBox(o,b,dragText?.preview||objectDraft?.preview||selectionPreview(b)?.get(mark)||mark,r,s,true);
 o.hidden=false;
}
const closedLockIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4 M12 15v2"/></svg>';
const openLockIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7-2.6 M12 15v2"/></svg>';
const elementPreviews=new Map();
let previewCleanupPending=false,thumbnailFrame=0;
const queuedThumbnails=new Map();
const windowPreviews=new URLSearchParams(location.search).get('previewWindow')!=='0';
const recentThumbnails=new Map();
const previewKey=row=>row.mark??row.board.imageCuts??row.board.asset;
function releaseThumbnail(slot){
 const preview=slot.firstElementChild;
 if(!preview)return;
 preview.remove();
 if(!slot.isConnected||dialog.contains(slot))return;
 recentThumbnails.set(slot,preview);
 if(recentThumbnails.size<=8)return;
 const oldest=recentThumbnails.keys().next().value;
 recentThumbnails.delete(oldest);
 const row=elementPreviews.get(oldest);
 if(row)row.drawnKey=row.drawnImages=null;
}
function showThumbnail(slot,row){
 const cached=recentThumbnails.get(slot);
 if(cached){
  recentThumbnails.delete(slot);
  if(active()===row.board&&row.drawnKey===previewKey(row)&&row.drawnImages===boardImage){
   slot.replaceChildren(cached);return;
  }
 }
 queueElementPreview(slot,row);
}
const elementPreviewObserver=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  const row=elementPreviews.get(target);if(!row)continue;
  row.visible=isIntersecting;
  if(isIntersecting)showThumbnail(target,row);
  else{
   queuedThumbnails.delete(target);
   if(windowPreviews)releaseThumbnail(target);
  }
 }
});
function pruneElementPreviews(){
 if(previewCleanupPending)return;
 previewCleanupPending=true;
 queueMicrotask(()=>{
  previewCleanupPending=false;
  for(const slot of elementPreviews.keys())if(!slot.isConnected){
   elementPreviewObserver.unobserve(slot);elementPreviews.delete(slot);
   queuedThumbnails.delete(slot);recentThumbnails.delete(slot);
  }
 });
}
function listPreview(board,mark,className=''){
 const slot=el('span',undefined,'element-preview'+(className?' '+className:''));
 slot.setAttribute('aria-hidden','true');
 observeElementPreview(slot,board,mark);
 return slot;
}
function observeElementPreview(slot,board,mark){
 elementPreviews.set(slot,{board,mark,visible:false});
 elementPreviewObserver.observe(slot);pruneElementPreviews();
}
function queueElementPreview(slot,row){
 queuedThumbnails.set(slot,row);
 if(!thumbnailFrame)thumbnailFrame=requestAnimationFrame(flushElementPreviews);
}
function flushElementPreviews(){
 thumbnailFrame=0;
 if(viewGesture||stroke||eraseGesture||stretchDrag||canvasPinch){thumbnailFrame=requestAnimationFrame(flushElementPreviews);return}
 const begin=performance.now();
 let drawn=0;
 for(const [slot,row] of queuedThumbnails){
  queuedThumbnails.delete(slot);
  if(!row.visible||!slot.isConnected||active()!==row.board)continue;
  const key=previewKey(row);
  if(row.drawnKey===key&&row.drawnImages===boardImage&&slot.firstElementChild)continue;
  watchCanvasLag('list-thumbnail',()=>drawElementPreview(slot,row));
  row.drawnKey=key;row.drawnImages=boardImage;
  if(++drawn>=2||performance.now()-begin>=4)break;
 }
 if(queuedThumbnails.size)thumbnailFrame=requestAnimationFrame(flushElementPreviews);
}
function drawElementPreview(slot,{board,mark}){
 if(!slot.isConnected||active()!==board)return;
 const rect=elementBounds(board,mark);
 if(!rect)return;
 const m=mark??originalLayer(board);
 const [l,t,r,b]=rect,p=Math.max(2,Math.max(r-l,b-t)*.07);
 const region={x:l-p,y:t-p,w:Math.max(1,r-l+2*p),h:Math.max(1,b-t+2*p)};
 const thumb=slot.firstElementChild??el('canvas');
 const images=mark?boardImage:{layers:new Map(boardImage?.base?[[m.asset,boardImage.base]]:[])};
 paintExpanded(thumb,{...board,imageHidden:true,marks:[m]},images,region,null,null,Math.min(2,64/region.w,48/region.h));
 if(!thumb.parentNode)slot.append(thumb);
}
function refreshVisiblePreviews(){
 for(const [slot,row] of elementPreviews)if(row.visible)queueElementPreview(slot,row);
}
function updateElementPreview(slot,mark){
 const row=elementPreviews.get(slot);
 if(row&&mark){row.mark=mark;if(row.visible)queueElementPreview(slot,row)}
}
dialog.addEventListener('close',()=>{
 for(const [slot,row] of elementPreviews)if(dialog.contains(slot)){row.visible=false;slot.replaceChildren()}
 pruneElementPreviews();
});
function makeSwipeHints(){
 const lock=el('div',undefined,'text-swipe-hint text-swipe-lock');lock.setAttribute('aria-hidden','true');
 const trash=el('div',undefined,'text-swipe-hint text-swipe-delete');trash.setAttribute('aria-hidden','true');
 trash.innerHTML=trashIcon;
 return [lock,trash];
}
function showSwipeLock(hint,locked){
 hint.innerHTML=locked?closedLockIcon+openLockIcon:openLockIcon+closedLockIcon;
}
const trashIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16m-10 0V4h4v3m-8 0 1 13h10l1-13m-8 3v6m4-6v6"/></svg>';
function enableRowSwipe(row,field,onSwipe,isLocked=()=>field.readOnly,allowDirection=()=>true){
 let gesture=null,ignoreClick=false;
 row.addEventListener('click',e=>{if(ignoreClick&&e.detail){e.preventDefault();e.stopPropagation()}},true);
 const draw=(distance,ready)=>{
  row.style.setProperty('--swipe-x',distance+'px');
  row.classList.toggle('swipe-ready',ready);
 };
 row.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest?.('.image-row-rename'))return;
  ignoreClick=false;
  if(e.pointerType==='mouse'&&field.matches('input,textarea')&&document.activeElement===field&&!isLocked())return;
  const width=row.getBoundingClientRect().width;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,width,threshold:Math.min(72,width*.22),dir:0,ready:false};
 });
 row.addEventListener('pointermove',e=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;
  const dx=e.clientX-g.x,dy=Math.abs(e.clientY-g.y);
  if(!g.dir){
   if(dy>10&&dy>=Math.abs(dx)){gesture=null;return}
   if(Math.abs(dx)<11||Math.abs(dx)<dy*1.3)return;
   if(!allowDirection(Math.sign(dx))||dx<0&&isLocked()){ignoreClick=true;gesture=null;return}
   ignoreClick=true;g.dir=Math.sign(dx);row.setPointerCapture(e.pointerId);row.classList.add('swipe-dragging');
   row.dataset.swipeSide=g.dir<0?'left':'right';
  }
  if(e.cancelable)e.preventDefault();
  const amount=Math.max(0,dx*g.dir);g.ready=amount>=g.threshold;
  const distance=Math.min(g.width-8,amount>g.threshold?g.threshold+(amount-g.threshold)*.72:amount);
  draw(g.dir*distance,g.ready);
 });
 const finish=(e,commit)=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;
  gesture=null;if(!g.dir)return;
  row.classList.remove('swipe-dragging');draw(0,false);
  if(commit&&g.ready&&(e.clientX-g.x)*g.dir>=g.threshold)onSwipe(g.dir);
 };
 row.addEventListener('pointerup',e=>finish(e,true));
 row.addEventListener('pointercancel',e=>finish(e,false));
 row.addEventListener('lostpointercapture',e=>{if(e.target===row)finish(e,false)});
}
function showTextObjects(){
 const group=$('textObjects'),b=active(),marked=pickedText();
 objectDraft=null;
 if(!marked)selectedText=null;
 if($('textObjectList').hidden)return;
 pruneElementPreviews();
 group.replaceChildren();
 if(b)b.marks.forEach((m,i)=>{
  if(m.kind!=='text')return;
  const item=el('div',undefined,'text-object-item');
  const field=el('input',undefined,'text-object-chip');
  field.type='text';field.maxLength=80;field.value=m.text;field.dataset.markIndex=i;
  field.readOnly=m.locked===true;item.dataset.locked=String(field.readOnly);
  field.setAttribute('aria-label',typeof m.name==='string'&&m.name.trim()?m.name:'圖片文字 '+(group.childElementCount+1));
  field.dataset.selected=String(selectedText?.index===i);
  const select=()=>{
   if(inlineText){finishInlineText(true);group.querySelector('[data-mark-index="'+i+'"]')?.focus();return}
   selectedText={board:b.id,index:i};
   selectElement(b,b.marks[i]);syncElementActions();
   for(const input of group.querySelectorAll('.text-object-chip'))input.dataset.selected=String(input===field);
   positionTextSelection();positionViewBox();
  };
  field.onfocus=select;
  field.onclick=()=>{if(selectedText?.index!==i||!currentElement(b))select()};
  field.oninput=()=>{
   const before=b.marks[i];
   if(active()!==b||before?.kind!=='text')return;
   if(before.locked===true){field.value=before.text;return}
   const text=field.value.trim();
   objectDraft={board:b,before,preview:text?{...before,text}:before};
   updateElementPreview(swatch,objectDraft.preview);paintEditor(b);positionTextSelection();
  };
  field.onblur=()=>{
   if(!field.isConnected)return;
   if(objectDraft?.board===b&&objectDraft.before===b.marks[i])commitTextObjectDraft();
   field.value=b.marks[i]?.text||'';
   updateElementPreview(swatch,b.marks[i]);paintEditor(b);positionTextSelection();
  };
  let composing=false;
  field.addEventListener('compositionstart',()=>{composing=true});field.addEventListener('compositionend',()=>{composing=false});
  field.onkeydown=e=>{
   if(isTextCompositionKey(e,composing))return;
   if(e.key==='Escape'){objectDraft=null;e.preventDefault();field.blur()}
   if(e.key==='Enter'){e.preventDefault();field.blur()}
  };
  const removeText=()=>{
   if(!item.isConnected||active()!==b||b.marks[i]?.kind!=='text'||b.marks[i].locked===true||inlineText)return;
   if(document.activeElement===field)field.blur();
   const mark=b.marks[i];b.marks=gateBMarks(b.marks,b.marks.filter((_,j)=>j!==i));
   if(elementFocus?.mark===mark)elementFocus=null;syncElementActions();
   const prior=selectedText?.board===b.id?selectedText.index:null;
   if(prior===i)selectedText=null;
   else if(prior>i)selectedText={board:b.id,index:prior-1};
   step(note,{kind:'deleteText',board:b.id,index:i,mark});
   dirtySinceVersion=true;save();paintEditor(b);if(mode==='move')syncPickList();else showTextObjects();toast('已刪除文字');
  };
  const toggleLock=()=>{
   if(!item.isConnected||active()!==b||inlineText)return;
   if(document.activeElement===field)field.blur();
   const before=b.marks[i];if(before?.kind!=='text')return;
   if(!recordReplacement(b,i,before,{...before,locked:before.locked!==true}))return;
   syncLock(before.locked!==true);select();
   toast(field.readOnly?'已鎖定文字':'已解鎖文字');
  };
  const status=el('span',undefined,'element-lock-indicator text-object-lock-indicator');status.setAttribute('aria-hidden','true');status.innerHTML=closedLockIcon;
  const [hint,removeHint]=makeSwipeHints();
  const syncLock=locked=>{
   field.readOnly=locked;item.dataset.locked=String(locked);status.hidden=!locked;
   field.setAttribute('aria-description',locked?'已鎖定。右滑或按 Alt 加右方向鍵可解鎖。':'右滑鎖定、左滑刪除；鍵盤可按 Alt 加右或左方向鍵。');
   field.setAttribute('aria-keyshortcuts',locked?'Alt+ArrowRight':'Alt+ArrowRight Alt+ArrowLeft');
   showSwipeLock(hint,locked);
  };
  field.addEventListener('keydown',e=>{
   if(isTextCompositionKey(e,composing)||!e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
   if(e.key==='ArrowRight'){e.preventDefault();toggleLock()}
   if(e.key==='ArrowLeft'&&!field.readOnly){e.preventDefault();removeText()}
  });
  const face=el('div',undefined,'text-object-face');
  const swatch=listPreview(b,m,'text-list-preview');
  face.append(field,swatch,status);item.append(hint,removeHint,face);group.append(item);
  syncLock(field.readOnly);
  enableRowSwipe(item,field,dir=>{if(dir>0)toggleLock();else removeText()});
 });
 group.hidden=!group.childElementCount;positionTextSelection();
}
function commitTextObjectDraft(){
 const d=objectDraft;objectDraft=null;
 if(!d||d.preview===d.before||d.preview.text===d.before.text)return;
 recordReplacement(d.board,d.board.marks.indexOf(d.before),d.before,d.preview);
}
function recordReplacement(b,i,before,after){
 if(!note||active()!==b||b.marks[i]!==before)return false;
 gateBApplyProperties(b,[{index:i,before,after}]);
 b.marks[i]=after;
 if(elementFocus?.mark===before)elementFocus={board:b,mark:after};
 step(note,{kind:'replaceMark',board:b.id,index:i,before,after});
 dirtySinceVersion=true;save();
 return true;
}
const drawingStage=canvas.parentElement;
drawingStage.classList.add('board-viewport');
const boardWorld=el('div',undefined,'board-world'),overflowBoard=el('canvas',undefined,'board-overflow');
overflowBoard.hidden=true;overflowBoard.setAttribute('aria-hidden','true');
drawingStage.append(boardWorld);boardWorld.append(canvas,overflowBoard);
let boardPresenter=null,planGpuPhoto=null;
const presenterMode=null;
const largePhotoMode=presenterMode==='webgpu-uhd-photo'?'tiled':presenterMode==='webgpu-large-photo';
const mixedPhotoMode=presenterMode==='webgpu-mixed-photo';
const photoPresenterMode=largePhotoMode||mixedPhotoMode||presenterMode==='webgpu-photo';
const canPresentBoard=(b,gesture=null)=>active()===b&&overflowBoard.hidden&&!camera&&!stroke&&eraseGesture===gesture&&!viewGesture&&!objectDraft&&!inlineText&&!document.querySelector('#editor').hidden;
function presentLiveMosaic(g){
 if(!boardPresenter)return;
 const b=g.board;
 if(planGpuPhoto&&canPresentBoard(b,g)&&(g.effectKind==='mosaic'||mixedPhotoMode&&g.effectKind==='blur')&&!g.indices.size&&g.photoTracks.size===1){
  const [mark,track]=g.photoTracks.entries().next().value;
  if(track.runs.length===1){
   const photo=planGpuPhoto(b,boardImage,{mark,effect:track.runs[0],raster:track.effectRaster},largePhotoMode,mixedPhotoMode);
   if(photo){
    boardPresenter.present(()=>canPresentBoard(b,g),photo);
    g.gpuMosaicRequested=true;
    return;
   }
  }
 }
 boardPresenter.invalidate();
}
function presentSettledBoard(b){
 if(!boardPresenter||!b||!canPresentBoard(b))return;
 const photo=planGpuPhoto?.(b,boardImage,null,largePhotoMode,mixedPhotoMode);
 if(photoPresenterMode&&!photo)return;
 boardPresenter.present(()=>canPresentBoard(b),photo);
}
if(presenterMode==='webgpu'||photoPresenterMode){
 import('./board-presenter.js').then(({createBoardPresenter,planPhotoBoard})=>{
  if(photoPresenterMode)planGpuPhoto=planPhotoBoard;
  boardPresenter=createBoardPresenter(canvas,{enableMix:mixedPhotoMode,changed:mode=>boardWorld.dataset.presenter=mode});
  const b=active();
  if(b){
   // Opting into the photo backend must not re-rasterize an unsupported
   // document. It already has its reference frame; only publish an eligible view.
   if(planGpuPhoto){boardWorld.dataset.presenter='canvas';presentSettledBoard(b)}
   else paintEditor(b);
  }
 }).catch(()=>boardWorld.dataset.presenter='canvas');
 window.addEventListener('pagehide',()=>boardPresenter?.release());
}
boardWorld.addEventListener('pointerdown',()=>boardPresenter?.invalidate(),true);
const viewBox=el('div',undefined,'canvas-view-selection'),groupOutlines=el('div',undefined,'canvas-group-outlines');
viewBox.hidden=true;viewBox.setAttribute('aria-hidden','true');groupOutlines.setAttribute('aria-hidden','true');boardWorld.append(groupOutlines,viewBox);
const groupTransformFrame=el('div',undefined,'selection-transform-frame');
groupTransformFrame.hidden=true;groupTransformFrame.setAttribute('aria-hidden','true');
const rotationHandle=btn('',e=>{if(!e.detail&&!e.pointerType)resetSelectedRotation()},'selection-handle selection-rotate');
rotationHandle.id='selectionRotateHandle';
rotationHandle.hidden=true;rotationHandle.title='拖曳旋轉，點兩下歸零';
rotationHandle.setAttribute('aria-label','拖曳旋轉');
rotationHandle.setAttribute('aria-description','點兩下或按 Enter 將角度歸零');
rotationHandle.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight');
rotationHandle.innerHTML=toolIcon('M4 10a8 8 0 1 1 1.7 7.5 M4 4v6h6');
const mirrorSelection=btn('',()=>transformSelection(0,true),'selection-handle');
mirrorSelection.id='mirrorSelection';mirrorSelection.hidden=true;mirrorSelection.title='左右鏡像';
mirrorSelection.setAttribute('aria-label','左右鏡像');
mirrorSelection.innerHTML=toolIcon('M12 3v18M9 6l-6 12h6zM15 6l6 12h-6z');
const scaleHandle=btn('',null,'selection-handle selection-scale');
scaleHandle.id='selectionScaleHandle';scaleHandle.hidden=true;
scaleHandle.title='拖曳縮放';
scaleHandle.setAttribute('aria-label','拖曳縮放選取元素');
scaleHandle.setAttribute('aria-description','維持比例，也可用方向鍵調整');
scaleHandle.setAttribute('aria-keyshortcuts','ArrowLeft ArrowDown ArrowRight ArrowUp');
scaleHandle.innerHTML=toolIcon('M15 4h5v5m0-5-6 6M4 15v5h5m-5 0 6-6');
const cropHandle=btn('',()=>{
 const b=active(),item=selectedPhoto(b);
 if(item&&!isElementLocked(b,item.mark))showPhotoEditor(b,item,{initialTab:'crop'});
},'selection-handle');
cropHandle.id='selectionCropHandle';cropHandle.hidden=true;cropHandle.title='裁切圖片';
cropHandle.setAttribute('aria-label','裁切圖片');
cropHandle.innerHTML=toolIcon('M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13');
function selectionAction(id,label,path,act){
 const button=btn('',()=>{
  const b=active();
  if(!b||dialog.open||selectionRotation||selectionScale||canvasPinch||viewGesture)return;
  const items=keyboardSelection(b);
  if(items.length)act(b,items);
 },'selection-handle');
 button.id=id;button.hidden=true;button.title=label;
 button.setAttribute('aria-label',label);button.innerHTML=toolIcon(path);
 return button;
}
const duplicateHandle=selectionAction('selectionDuplicate','複製選取元素','M8 8h12v12H8z M4 16V4h12',duplicateCanvasSelection);
const deleteHandle=selectionAction('selectionDelete','刪除選取元素','M4 7h16m-10 0V4h4v3m-8 0 1 13h10l1-13m-8 3v6m4-6v6',deleteCanvasSelection);
boardWorld.append(groupTransformFrame,rotationHandle,mirrorSelection,duplicateHandle,deleteHandle,cropHandle,scaleHandle);
let selectionRotation=null,selectionScale=null,lastRotationTap=null;

const rotationReadout=el('span',undefined,'selection-angle-readout');
rotationReadout.hidden=true;rotationReadout.setAttribute('aria-hidden','true');boardWorld.append(rotationReadout);
function placeRotationReadout(){
 const g=selectionRotation,shown=g?.moved&&!rotationHandle.hidden;rotationReadout.hidden=!shown;if(!shown)return;
 const deg=Math.round((g.baseAngle+g.previewAngle)*180/Math.PI),normalized=(deg%360+540)%360-180;
 rotationReadout.textContent=normalized+'\u00b0';
 const x=parseFloat(rotationHandle.style.left),y=parseFloat(rotationHandle.style.top),world=boardWorld.getBoundingClientRect(),stage=drawingStage.getBoundingClientRect();
 const left=Math.max(0,stage.left-world.left+drawingStage.clientLeft),right=Math.min(boardWorld.clientWidth,left+drawingStage.clientWidth);
 const offset=19,w=rotationReadout.offsetWidth;
 rotationReadout.style.left=Math.max(left,Math.min(right-w,x+offset+w<=right?x+offset:x-offset-w))+'px';rotationReadout.style.top=y+'px';
}


const ns='http://www.w3.org/2000/svg';
const selectionSvg=document.createElementNS(ns,'svg');
selectionSvg.classList.add('selection-silhouette');
selectionSvg.setAttribute('aria-hidden','true');
boardWorld.append(selectionSvg);

const stretchFrame=el('div',undefined,'canvas-stretch-frame');stretchFrame.hidden=true;boardWorld.append(stretchFrame);
const stretchEdges=[['left','\u5de6'],['top','\u4e0a'],['right','\u53f3'],['bottom','\u4e0b']];
function prepareStretchSelection(state){
 if(state.mode!=='stretch-region'||state.items.some(({mark})=>!mark)||state.proxy!==undefined)return;
 const b=state.board,images=boardImage,density=boardScale(b)*(window.devicePixelRatio||1);
 state.proxy=createStretchProxy(b,state.items,density)??false;
 state.proxyDensity=density;state.proxyImages=images;
 state.proxy?.warm?.(images,()=>active()===b&&stretchSelection===state&&boardImage===images&&boardScale(b)*(window.devicePixelRatio||1)===density);
}
function stretchFrameItems(...args){return watchCanvasLag("stretch-selection",()=>stretchFrameItemsImpl(...args))}
function stretchFrameItemsImpl(b,rect,crossing,screen){
 const intersects=m=>!isElementLocked(b,m)&&(!m||m.kind!=='group'||![...leafMarks([m])].some(child=>child.locked))&&visibleMarqueeMatches(b,m,rect,crossing,screen);
 const items=sceneFor(b).query(rect).filter(({mark})=>intersects(mark)).map(({mark,index})=>({mark,index}));
 if(showsOriginal(b)&&intersects(null))items.unshift({mark:null,index:-1});
 return items;
}
function stretchMoveTarget(rect,side,step){
 const [l,t,r,b]=rect,minW=Math.min(r-l,.1),minH=Math.min(b-t,.1);
 return [side==='left'?Math.min(l+step,r-minW):l,side==='top'?Math.min(t+step,b-minH):t,
  side==='right'?Math.max(r+step,l+minW):r,side==='bottom'?Math.max(b+step,t+minH):b];
}
function stretchView(b){
 const state=stretchSelection?.board===b?stretchSelection:null;
 if(!stretchMode(mode)||!b||!state||viewGesture?.type==='box'||!state.items.length){stretchFrame.hidden=true;return}
 if(state.items.some(({index,mark})=>index>=0&&b.marks[index]!==mark)){stretchSelection=null;stretchFrame.hidden=true;return}
 const bounds=stretchDrag?.target??state.rect, s=boardScale(b), world=boardWorld.getBoundingClientRect(), r=canvasFrame(b);
 const [l,t,x,y]=bounds;
 Object.assign(stretchFrame.style,{left:r.left-world.left+l*s+'px',top:r.top-world.top+t*s+'px',width:Math.max(0,(x-l)*s)+'px',height:Math.max(0,(y-t)*s)+'px'});
 stretchFrame.dataset.kind=state.mode==='stretch-region'?'region':'object';
 stretchFrame.hidden=false;
}
function settleProxyStretch(b,drag){
const low=overviewWithoutBase.has(b)&&boardScale(b)*(window.devicePixelRatio||1)<.82;
 if(!low&&(!drag.proxy||drag.painted!==drag.preview))return false;
 const owner=note,images=boardImage,marks=b.marks.slice();
 const bounds=low?contentBounds(ctx,b):boardBounds;
 const s=boardScale(b),density=s*(window.devicePixelRatio||1),pad=3/density;
 let display=drag.visibleFrame;
 if(low){
  boardBounds=bounds;
  if(camera){
   const w=boardWorld.clientWidth/s,h=boardWorld.clientHeight/s;
   const x=Math.max(camera.x,bounds.x-pad),y=Math.max(camera.y,bounds.y-pad);
   display={region:{x,y,w:Math.max(1/s,Math.min(camera.x+w,bounds.x+bounds.w+pad)-x),
    h:Math.max(1/s,Math.min(camera.y+h,bounds.y+bounds.h+pad)-y)},density};
  }else display={region:bounds,density};
 }
 const main={x:0,y:0,w:b.w,h:b.h};
 const revision=paintSeq,cameraRef=camera,cameraX=camera?.x,cameraY=camera?.y,scale=boardScale(b);
 const current=()=>active()===b&&note===owner&&boardImage===images&&paintSeq===revision&&cameraRef===camera&&cameraX===camera?.x&&cameraY===camera?.y&&scale===boardScale(b)&&
  b.marks.length===marks.length&&marks.every((m,i)=>m===b.marks[i]);
 const board={...b,marks};
 const blit=(node,source,matrix)=>{
  const g=node.getContext('2d');g.resetTransform();g.clearRect(0,0,node.width,node.height);
  g.drawImage(source,0,0);g.setTransform(matrix);
 };
 const ready=()=>{cancelCameraRaster=null;if(low){layoutBoard(b);if(camera&&display)positionCameraRaster(display.region,s)}staticFrame={board:b,images,bounds,heavyStretch:true};presentSettledBoard(b);if(stretchSelection?.board===b)prepareStretchSelection(stretchSelection)};
 const rasterMain=()=>paintExpandedInSlices(board,images,main,1,current,(source,transform)=>{
  if(!current())return;
  blit(canvas,source,transform);ready();
 });
 editorQueue.cancelFor(b);
 if(display){
  cancelCameraRaster=paintExpandedInSlices(board,images,display.region,display.density,current,(source,transform)=>{
   if(!current())return;
   if(low){overflowBoard.width=source.width;overflowBoard.height=source.height;overflowBoard.hidden=false}
   blit(overflowBoard,source,transform);
   expandedFrame={board:b,images,region:display.region,density:display.density,camera:!!camera,marksRef:b.marks};
   if(overviewWithoutBase.has(b)){ready();return}
   cancelCameraRaster=rasterMain();
   if(!cancelCameraRaster&&current())paintEditor(b);
  });
 }else cancelCameraRaster=rasterMain();
 return !!cancelCameraRaster;
}
function stopStretchDrag(commit=false){
 const drag=stretchDrag;if(!drag)return;
 if(commit&&drag.proxy&&drag.preview&&drag.painted!==drag.preview&&active()===drag.board&&!overviewWithoutBase.has(drag.board))paintEditor(drag.board);
 stretchDrag=null;
 if(drag.control.hasPointerCapture(drag.id))drag.control.releasePointerCapture(drag.id);
 const state=drag.state,b=state.board;
 if(commit&&drag.preview?.size&&active()===b&&stretchSelection===state&&state.mode===mode){
  const items=state.items.map(item=>({index:item.index,mark:drag.preview.get(item.mark)??item.mark}));
  commitElementTransform({board:b,items:state.items,preview:drag.preview,settleStretch:drag});
  const hasBase=items.some(x=>x.index===-1);
  const next=hasBase?items.map(i=>({...i,index:i.index+1})):items;
  stretchSelection={...state,items:next,rect:drag.target,proxy:undefined,proxyImages:null};
  elementFocus=null;selectedMarks=null;positionViewBox();return;
 }
 if(active()===b)paintEditor(b);
}
for(const [side,label] of stretchEdges){
 const control=btn('',null,'canvas-stretch-side');control.dataset.stretchEdge=side;
 control.setAttribute('aria-label','\u62c9\u4f38'+label+'\u908a');stretchFrame.append(control);
 control.onpointerdown=e=>{
  const state=stretchSelection,b=active();if(!state||state.board!==b||!e.isPrimary||e.button!==0||stretchDrag)return;
  // Do not mutate the authored mark on pointer-down; the compact recipe
  // becomes part of the ordinary undoable transform only on commit.
  const sourceItems=state.items.map(item=>({...item,source:item.mark?compactStretchMark(ctx,b,item.mark):originalLayer(b)}));
  if(state.mode==='stretch-region'&&sourceItems.some(({source})=>source.stretchOps?.filter(op=>op.clip).length>=regionLimit)){
   toast('\u9019\u500b\u5143\u7d20\u7684\u5340\u57df\u62c9\u4f38\u6b21\u6578\u5df2\u9054\u4e0a\u9650');return;
  }
  e.preventDefault();e.stopPropagation();freezeFit(b);
  stretchDrag={id:e.pointerId,control,state,sourceItems,sourceRect:state.rect.slice(),board:b,tool:mode,side,x:e.clientX,y:e.clientY,scale:boardScale(b),target:state.rect,preview:null};control.setPointerCapture(e.pointerId);
 };
 control.onpointermove=e=>{
  const g=stretchDrag;if(g?.id!==e.pointerId||g.control!==control)return;
  const horizontal=side==='left'||side==='right',delta=horizontal?e.clientX-g.x:e.clientY-g.y;
  if(Math.abs(delta)<2&&!g.preview)return;
  const target=stretchMoveTarget(g.sourceRect,side,delta/g.scale);
  if(Math.abs(delta)<.1){g.target=g.state.rect;g.preview=null;scheduleEditorPaint(g.board);return}
  if(g.preview&&target.every((v,i)=>v===g.target[i]))return;
  const changes=g.sourceItems.map(({mark,source})=>[mark,makeStretch(source,g.sourceRect,target,g.tool==='stretch-region')]);
  if(changes.some(entry=>!entry[1]))return;
  g.target=target;g.preview=new Map(changes); if(g.tool==='stretch-region'&&!g.preview.has(null)){const density=g.scale*(window.devicePixelRatio||1);g.proxy??=(g.state.proxyImages===boardImage&&g.state.proxyDensity===density?g.state.proxy:createStretchProxy(g.board,g.state.items,density))??false;g.proxy?.map(changes)} scheduleEditorPaint(g.board);
 };
 control.onpointerup=e=>{if(stretchDrag?.id===e.pointerId&&stretchDrag.control===control){control.onpointermove(e);stopStretchDrag(true)}};
 control.onpointercancel=control.onlostpointercapture=e=>{if(stretchDrag?.id===e.pointerId&&stretchDrag.control===control)stopStretchDrag()};
}
window.addEventListener('blur',()=>{if(stretchDrag)stopStretchDrag()});
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||!stretchMode(mode))return;
 if(stretchDrag){e.preventDefault();e.stopImmediatePropagation();stopStretchDrag();return}
 if(stretchSelection){e.preventDefault();e.stopImmediatePropagation();stretchSelection=null;positionViewBox()}
},true);

const outlineMemo=new WeakMap();
const isEditLine=m=>m?.kind==='shape'&&!usableStretchOps(m)&&m.shape==='line'&&!m.cuts?.length&&!m.inkEffects?.length&&m.points?.length===2;
function outlineGeometry(b,m){
 if(!m||m.kind==='group'||usableStretchOps(m)||m.cuts?.length||m.inkEffects?.length||m.shape===VECTOR_SHAPE)return null;
 const old=outlineMemo.get(m);if(old?.w===b.w&&old.h===b.h)return old;
 const box=m.kind==='image'||m.kind==='text'||m.kind==='shape'&&['rectangle','square'].includes(m.shape);
 let paths;
 if(box){
  const r=localMarkRect(b,m);if(!r)return null;
  const [x,y,u,v]=r;paths=[[[x,y],[u,y],[u,v],[x,v],[x,y]]];
 }else paths=markPaths(m,b.w,b.h);
 if(!paths.some(path=>path.length))return null;
 const data=curvePathData(shapeCurveGeometry(m,b.w,b.h))||paths.map(path=>path.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join('')).join('');
 const result={w:b.w,h:b.h,data,box};
 outlineMemo.set(m,result);return result;
}
function lineEnds(b,m){
 return isEditLine(m)?m.points.map(([x,y])=>transformPoint(m.transform,[x*b.w,y*b.h])):null;
}
function orientedCorners(b,m){
 if(!m?.transform||!outlineGeometry(b,m)?.box)return null;
 const r=localMarkRect(b,m);if(!r)return null;
 const pad=m.kind==='shape'?markStrokeWidth(m,b.w,b.h)/2:0, [x,y,u,v]=r;
 return [[x-pad,y-pad],[u+pad,v+pad]].map(pt=>transformPoint(m.transform,pt));
}
function drawSelectionSilhouette(b,m,[dx,dy]){
 const info=outlineGeometry(b,m);if(!info)return false;
 const s=boardScale(b),ox=parseFloat(canvas.style.left),oy=parseFloat(canvas.style.top);
 if(!Number.isFinite(ox+oy+s))return false;
 const [a,c,d,v,e,f]=m.transform??[1,0,0,1,0,0];
 const node=document.createElementNS(ns,'path');
 node.dataset.outline=info.box?'box':isEditLine(m)?'line':'path';
 node.setAttribute('d',info.data);
 node.setAttribute('transform','matrix('+[a*s,c*s,d*s,v*s,ox+(e+dx)*s,oy+(f+dy)*s].join(' ')+')');
 if(!info.box&&!isEditLine(m)){
  node.style.strokeWidth=Math.max(2,Math.min(12,markStrokeWidth(m,b.w,b.h)*s+1.5))+'px';
  node.style.opacity='.7';
 }
 selectionSvg.append(node);return true;
}
let endpointGesture=null;
const endpointControls=[0,1].map(index=>{
 const handle=btn('',null,'selection-handle selection-endpoint');handle.hidden=true;
 handle.id='selectionLineEndpoint'+index;
 handle.title=index===0?'拖曳線段起點':'拖曳線段終點';handle.setAttribute('aria-label',handle.title);
 const finish=(e,commit)=>{
  const g=endpointGesture;if(g?.id!==e.pointerId||g.handle!==handle)return;
  endpointGesture=null;
  if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
  if(commit&&g.preview&&g.board===active()&&g.tool===mode)commitElementTransform(g);
  else if(active())paintEditor();
 };
 handle.onpointerdown=e=>{
  const b=active(),items=transformEntries(b),mark=items[0]?.mark;
  if(!e.isPrimary||e.button!==0||dialog.open||selectionRotation||selectionScale||canvasPinch||endpointGesture||items.length!==1||!isEditLine(mark))return;
  e.preventDefault();e.stopPropagation();freezeFit(b);
  const start=viewPoint(b,canvasFrame(b),e);
  const [x,y]=lineEnds(b,mark)[index];
  endpointGesture={id:e.pointerId,handle,board:b,tool:mode,items,mark,offset:[x-start[0],y-start[1]],start:[x,y]};
  handle.setPointerCapture(e.pointerId);
 };
 handle.onpointermove=e=>{
  const g=endpointGesture;if(g?.id!==e.pointerId||g.handle!==handle||g.board!==active()||g.tool!==mode)return;
  const b=g.board,mark=g.mark,[x,y]=viewPoint(b,canvasFrame(b),e);
  const target=[x+g.offset[0],y+g.offset[1]];
  if(Math.hypot(target[0]-g.start[0],target[1]-g.start[1])*boardScale(b)<2&&!g.preview)return;
  const [u,v]=untransformPoint(mark.transform,target);
  if(!Number.isFinite(u+v))return;
  const points=mark.points.slice();points[index]=[u/b.w,v/b.h];
  g.preview=new Map([[mark,{...mark,points}]]);scheduleEditorPaint(b);
 };
 handle.onpointerup=e=>{handle.onpointermove(e);finish(e,true)};
 handle.onpointercancel=handle.onlostpointercapture=e=>finish(e,false);
 handle.onkeydown=e=>{
  const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  const d=moves[e.key],b=active(),items=transformEntries(b),m=items[0]?.mark;
  if(!d||items.length!==1||!isEditLine(m)||endpointGesture||selectionRotation||selectionScale||dialog.open)return;
  e.preventDefault();e.stopPropagation();
  const [x,y]=lineEnds(b,m)[index],step=e.shiftKey?10:1,[u,v]=untransformPoint(m.transform,[x+step*d[0],y+step*d[1]]);
  if(!Number.isFinite(u+v))return;
  const points=m.points.slice();points[index]=[u/b.w,v/b.h];
  commitElementTransform({board:b,items,preview:new Map([[m,{...m,points}]])});
 };
 boardWorld.append(handle);return handle;
});
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||!endpointGesture)return;
 const g=endpointGesture;endpointGesture=null;
 if(g.handle.hasPointerCapture(g.id))g.handle.releasePointerCapture(g.id);
 e.preventDefault();e.stopImmediatePropagation();if(active())paintEditor();
},true);

function selectionPreview(b){
 const gesture=stretchDrag??canvasShapeDraft??endpointGesture??selectionRotation??selectionScale??canvasPinch;
 return gesture&&gesture.board===b&&gesture.tool===mode?gesture.preview:null;
}
function rotationAngle(g,e){
 const r=canvasFrame(g.board),[x,y]=viewPoint(g.board,r,e);
 return Math.atan2(y-g.pivot[1],x-g.pivot[0]);
}
function stopSelectionRotation(commit=false){
 const g=selectionRotation;if(!g)return;
 selectionRotation=null;rotationReadout.hidden=true;rotationHandle.classList.remove('is-rotating');
 if(rotationHandle.hasPointerCapture(g.id))rotationHandle.releasePointerCapture(g.id);
 if(commit&&g.preview&&active()===g.board&&mode===g.tool)commitElementTransform(g);
 else if(active())paintEditor();
}
rotationHandle.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||selectionScale||canvasPinch||dialog.open)return;
 const b=active(),items=transformEntries(b),bounds=selectionBounds(b,items);
 if(!bounds)return;
 e.preventDefault();e.stopPropagation();
 freezeFit(b);
 const [x,y,r,bottom]=bounds;
 const g={id:e.pointerId,board:b,tool:mode,items,pivot:[(x+r)/2,(y+bottom)/2],x:e.clientX,y:e.clientY,started:performance.now(),moved:false};
 g.start=rotationAngle(g,e);
 const mark=items.length===1?items[0].mark:null,matrix=mark?.transform,flip=matrix?elementReflection(mark)[0]:1;
 g.baseAngle=matrix?Math.atan2(matrix[1]*flip,matrix[0]*flip):0;g.previewAngle=0;
 selectionRotation=g;rotationHandle.classList.add('is-rotating');
 rotationHandle.setPointerCapture(e.pointerId);
};
rotationHandle.onpointermove=e=>{
 const g=selectionRotation;if(g?.id!==e.pointerId)return;
 if(active()!==g.board||mode!==g.tool){stopSelectionRotation();return}
 g.moved||=Math.hypot(e.clientX-g.x,e.clientY-g.y)>5;
 let a=rotationAngle(g,e)-g.start;a=Math.atan2(Math.sin(a),Math.cos(a));
 if(e.shiftKey)a=Math.round(a/(Math.PI/12))*(Math.PI/12);
 g.preview=!g.moved||Math.abs(a)<.004?null:selectionTransformPreview(g.board,g.items,pivotTransform(g.pivot,a));
 g.previewAngle=g.preview?a:0;placeRotationReadout();
 scheduleEditorPaint(g.board);
};
rotationHandle.onpointerup=e=>{
 const g=selectionRotation;if(g?.id!==e.pointerId)return;
 rotationHandle.onpointermove(e);
 const tap=!g.moved&&!g.preview&&performance.now()-g.started<430;
 stopSelectionRotation(!tap);
 if(!tap){lastRotationTap=null;return}
 const at=performance.now(),last=lastRotationTap;
 const same=last?.board===g.board&&last.items.length===g.items.length&&last.items.every((mark,i)=>mark===g.items[i].mark);
 if(same&&at-last.at<=420&&Math.hypot(last.x-e.clientX,last.y-e.clientY)<=26){
  lastRotationTap=null;resetSelectedRotation();
 }else lastRotationTap={at,board:g.board,items:g.items.map(({mark})=>mark),x:e.clientX,y:e.clientY};
};
rotationHandle.ondblclick=e=>{e.preventDefault();lastRotationTap=null;resetSelectedRotation()};
rotationHandle.onpointercancel=rotationHandle.onlostpointercapture=e=>{if(selectionRotation?.id===e.pointerId)stopSelectionRotation()};
rotationHandle.onkeydown=e=>{
 if(e.repeat||!['ArrowLeft','ArrowRight'].includes(e.key)||selectionRotation)return;
 e.preventDefault();transformSelection((e.key==='ArrowLeft'?-1:1)*(e.shiftKey?15:1)*Math.PI/180);
};
// A document-space limit: camera zoom must not change how far a mark can shrink.
function minimumMarkScale(b,m){
 if(!m)return 0;
 if(m.kind==='group')return (m.members??[]).reduce((limit,child)=>Math.max(limit,minimumMarkScale(b,child)),0);
 const w=b.w,h=b.h,points=m.points??[];
 if(points.length<2||!['pen','shape','arrow'].includes(m.kind)||m.shape===VECTOR_SHAPE)return 0;
 const paths=markPaths(m,w,h);
 const measure=paths.length?paths:[points.map(([x,y])=>[x*w,y*h])];
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const points of measure)for(const [x,y] of points){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 const wide=x1-x0,tall=y1-y0,length=Math.max(wide,tall);
 if(!(length>0))return 0;
 if(m.kind==='pen'&&!points.some(([x,y])=>x!==points[0][0]||y!==points[0][1]))return 0;
 const loop=m.kind==='pen'&&measure.some(path=>path.length>3&&pathIsClosed(path));
 const hollow=(loop||(m.kind==='shape'&&m.filled!==true&&supportsShapeFill(m)&&measure.some(pathIsClosed)));
 const gap=Math.min(wide,tall)-markStrokeWidth(m,w,h);
 // Existing microscopic elements are not enlarged automatically.
 return Math.min(1,Math.max(.1/length,hollow&&gap>0?.1/gap:0));
}
function limitSelectionScale(g,requested,initial=null){
 if(requested>=1)return requested;
 if(g.minScaleFor!==initial||g.minScale===undefined){g.minScaleFor=initial;g.minScale=g.items.reduce((limit,{mark})=>Math.max(limit,minimumMarkScale(g.board,initial?.get(mark)??mark)),0)}
 return g.minScale>=1-1e-9?1:Math.max(requested,g.minScale);
}
// Only transform an already-complete composited frame when every visible
// object belongs to the same gesture. Keep the document geometry untouched.
let wholeScaleFrame=null;
function resetWholeScaleFrame(){
 const old=wholeScaleFrame;if(!old)return;wholeScaleFrame=null;
 old.surface.style.transform=old.transform;old.surface.style.transformOrigin=old.origin;
 if(old.surface!==canvas)canvas.style.visibility=old.primaryVisibility;
}
function beginWholeScaleFrame(g,bounds){
 const b=g.board;
 if(!useViewportTiles||boardPresenter||g.items.length<20||g.items.length!==b.marks.length||
    showsOriginal(b)||g.items.some(({index,mark})=>index<0||mark!==b.marks[index])||
    staticFrame?.board!==b||staticFrame.images!==boardImage||pendingBoardFrame||cancelCameraRaster||
    !b.marks.some(heavyStretchMark))return null;
 const surface=overflowBoard.hidden?canvas:overflowBoard;
 if(surface.style.visibility==='hidden'||surface.style.opacity==='0'||surface.style.transform)return null;
 const f=surface===canvas?null:expandedFrame,region=f?.region;
 if(surface!==canvas&&(f?.board!==b||f.images!==boardImage||!region||f.marksRef!==b.marks&&(!Array.isArray(f.marks)||f.marks.length!==b.marks.length||f.marks.some((m,i)=>m!==b.marks[i]))))return null;
 const a=staticFrame.bounds;
 if(!a)return null;
 if(region?(region.x>a.x+1e-6||region.y>a.y+1e-6||
    region.x+region.w<a.x+a.w-1e-6||region.y+region.h<a.y+a.h-1e-6):
    (a.x<0||a.y<0||a.x+a.w>b.w||a.y+a.h>b.h))return null;
 const z=boardScale(b),boardX=parseFloat(canvas.style.left),boardY=parseFloat(canvas.style.top);
 const left=parseFloat(surface.style.left),top=parseFloat(surface.style.top);
 if(![z,left,top,boardX,boardY].every(Number.isFinite))return null;
 return {board:b,surface,left,top,z,boardX,boardY,bounds,camera,cameraX:camera?.x,cameraY:camera?.y,
  handleLeft:parseFloat(scaleHandle.style.left),handleTop:parseFloat(scaleHandle.style.top),transform:surface.style.transform,
  origin:surface.style.transformOrigin,primaryVisibility:canvas.style.visibility};
}
function paintWholeScaleFrame(g,factor){
 const f=g.fast;if(!f)return;
 if(factor===1&&wholeScaleFrame!==f)return;
 wholeScaleFrame=f;
 const [cx,cy]=g.pivot;
 f.surface.style.transformOrigin=(f.boardX+cx*f.z-f.left)+'px '+(f.boardY+cy*f.z-f.top)+'px';
 f.surface.style.transform='scale('+factor+')';
 if(f.surface!==canvas)canvas.style.visibility='hidden';
 const [x,y,r,b]=f.bounds;
 Object.assign(groupTransformFrame.style,{left:f.boardX+(cx+(x-cx)*factor)*f.z-4+'px',
  top:f.boardY+(cy+(y-cy)*factor)*f.z-4+'px',width:(r-x)*factor*f.z+8+'px',height:(b-y)*factor*f.z+8+'px'});
 if(Number.isFinite(f.handleLeft+f.handleTop)){
  const px=f.boardX+cx*f.z,py=f.boardY+cy*f.z;
  scaleHandle.style.left=(px+(f.handleLeft-px)*factor)+'px';
  scaleHandle.style.top=(py+(f.handleTop-py)*factor)+'px';
 }
 groupOutlines.replaceChildren();selectionSvg.replaceChildren();
}
function scaleHandlePreview(g,factor){
 return new Map(g.items.map(({mark})=>[mark,scaleSelectedMark(g.board,mark??originalLayer(g.board),g.pivot,factor)]));
}
function stopSelectionScale(commit=false){
 const g=selectionScale;if(!g)return;
 selectionScale=null;scaleHandle.classList.remove('is-scaling');
 if(scaleHandle.hasPointerCapture(g.id))scaleHandle.releasePointerCapture(g.id);
 if(commit&&g.fast&&g.factor&&g.factor!==1&&active()===g.board&&mode===g.tool)g.preview=scaleHandlePreview(g,g.factor);
 if(commit&&g.preview&&active()===g.board&&mode===g.tool)commitElementTransform(g);
 else {const fast=!!wholeScaleFrame;resetWholeScaleFrame();if(active()){if(fast)positionViewBox();else paintEditor()}}
}
scaleHandle.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||selectionRotation||selectionScale||canvasPinch||dialog.open)return;
 const b=active(),items=transformEntries(b),bounds=selectionBounds(b,items);
 if(!bounds)return;
 e.preventDefault();e.stopPropagation();
 freezeFit(b);
 const [x,y,r,bottom]=bounds,s=boardScale(b),corners=items.length===1&&orientedCorners(b,items[0].mark);
 const [pivot,corner]=corners||[[x,y],[r,bottom]];
 let dx=(corner[0]-pivot[0])*s,dy=(corner[1]-pivot[1])*s;
 if(Math.hypot(dx,dy)<12){dx=12;dy=12}
 selectionScale={id:e.pointerId,board:b,tool:mode,items,pivot,x:e.clientX,y:e.clientY,dx,dy};
 selectionScale.fast=beginWholeScaleFrame(selectionScale,bounds);
 scaleHandle.classList.add('is-scaling');scaleHandle.setPointerCapture(e.pointerId);
};
scaleHandle.onpointermove=e=>{
 const g=selectionScale;if(g?.id!==e.pointerId)return;
 if(active()!==g.board||mode!==g.tool){stopSelectionScale();return}
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 g.moved||=Math.hypot(dx,dy)>4;
 const factor=limitSelectionScale(g,Math.max(.01,Math.min(10,1+(dx*g.dx+dy*g.dy)/(g.dx*g.dx+g.dy*g.dy))));
 if(g.fast){g.factor=g.moved&&Math.abs(factor-1)>.005?factor:1;paintWholeScaleFrame(g,g.factor);return}
 g.preview=g.moved&&Math.abs(factor-1)>.005?scaleHandlePreview(g,factor):null;
 scheduleEditorPaint(g.board);
};
scaleHandle.onpointerup=e=>{
 if(selectionScale?.id!==e.pointerId)return;
 scaleHandle.onpointermove(e);stopSelectionScale(true);
};
scaleHandle.onpointercancel=scaleHandle.onlostpointercapture=e=>{if(selectionScale?.id===e.pointerId)stopSelectionScale()};
scaleHandle.onkeydown=e=>{
 if(e.repeat||selectionScale||selectionRotation||canvasPinch||!['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key))return;
 const board=active(),items=transformEntries(board),bounds=selectionBounds(board,items);
 if(!bounds)return;
 e.preventDefault();
 const shrink=['ArrowLeft','ArrowDown'].includes(e.key),step=e.shiftKey?1.1:1.02;
 const g={board,items,pivot:(items.length===1&&orientedCorners(board,items[0].mark)?.[0])||bounds.slice(0,2)};
 const factor=limitSelectionScale(g,shrink?1/step:step);
 if(factor!==1)commitElementTransform({...g,preview:scaleHandlePreview(g,factor)});
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&(selectionRotation||selectionScale)){
  e.preventDefault();e.stopImmediatePropagation();stopSelectionRotation();stopSelectionScale();
 }
},true);
window.addEventListener('blur',()=>{stopSelectionRotation();stopSelectionScale()});
drawingStage.addEventListener('scroll',()=>{if(active())positionViewBox()},{passive:true});

// Keep the pointer an arrow over drag targets until a gesture starts.
let dragCursorPointer=null,pendingDragCursor=null;
function clearDragCursor(e){
 if(e?.pointerId!==undefined&&dragCursorPointer!==e.pointerId&&pendingDragCursor!==e.pointerId)return;
 pendingDragCursor=null;
 dragCursorPointer=null;delete document.documentElement.dataset.dragCursor;
}
window.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='mouse'||!e.isPrimary||(e.button!==0&&e.button!==1))return;
 const hit=e.target;
 const surface=hit.closest?.('[data-shape-node-preview] [data-handle],[data-canvas-shape-editor] [data-handle],.selection-rotate,.selection-scale,.selection-endpoint,.fullscreen-grip,.shortcut-geometry-handle,.shortcut-sector[data-shortcut],.canvas-text-target:not(.is-locked),.text-selection:not(.is-locked),.layer-row-button,.photo-editor-preview[data-tab=crop],.mask-picker,input[type=range]');
 const inline=hit.matches?.('.inline-canvas-text');
 const board=hit.closest?.('.board-world');
 if(!surface&&!inline&&!board)return;
 pendingDragCursor=e.pointerId;
 setTimeout(()=>{
  if(pendingDragCursor!==e.pointerId)return;
  const boardDrag=board&&viewGesture?.board===active()&&viewGesture.type==='pan';
  if(!(surface&&e.button===0&&!surface.disabled||inline&&e.button===0||boardDrag))return;
  dragCursorPointer=e.pointerId;document.documentElement.dataset.dragCursor='active';
 });
},true);
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,clearDragCursor,true);
window.addEventListener('pointermove',e=>{if(e.buttons===0&&dragCursorPointer!==null)clearDragCursor(e)},true);
window.addEventListener('blur',()=>clearDragCursor());
window.addEventListener('keydown',e=>{if(e.key==='Escape')clearDragCursor()},true);
let boardBounds=null,lastLayoutKey=null,zoomFactor=1,fitBoard=false,fitInkFrame=null,strokeBounds=null,eraseGesture=null,viewGesture=null,selectedMarks=null;
// The camera is stored in world coordinates; no giant scroll container or bitmap is needed.
let camera=null,navigationBoard=null,spacePan=false;
function resetEraseGesture(){const g=eraseGesture;eraseGesture=null;if(g?.frame)cancelAnimationFrame(g.frame);g?.cancelBrushRaster?.();if(g?.gpuMosaicRequested)boardPresenter?.invalidate()}
const boardSurface=e=>e.target===boardWorld||e.target===canvas;
let canvasTransfer=null;
const boardbar=$('boards').parentElement;
function resetBoardNavigation(){
 camera=null;navigationBoard=null;fitBoard=false;zoomFactor=1;lastLayoutKey=null;fitInkFrame=null;
 drawingStage.classList.remove('free-pan');
 drawingStage.scrollTo(0,0);
}
function canvasFrame(b=active()){
 if(!b)return canvas.getBoundingClientRect();
 const r=boardWorld.getBoundingClientRect();
 if(camera){
  const s=boardScale(b);
  return {left:r.left-camera.x*s,top:r.top-camera.y*s,width:b.w*s,height:b.h*s};
 }
 // The browser rounds measured CSS rectangles and can return zero for a tiny fit.
 const width=parseFloat(canvas.style.width),height=parseFloat(canvas.style.height);
 const left=parseFloat(canvas.style.left),top=parseFloat(canvas.style.top);
 return width>0&&height>0&&Number.isFinite(left)&&Number.isFinite(top)?
  {left:r.left+left,top:r.top+top,width,height}:canvas.getBoundingClientRect();
}
function pinCanvasViewport(b,minHeight=1){
 if(camera)return false;
 const r=canvasFrame(b),s=r.width/b.w;
 if(!(s>0))return false;
 const v=drawingStage.getBoundingClientRect(),css=getComputedStyle(drawingStage);
 const left=v.left+drawingStage.clientLeft+parseFloat(css.paddingLeft);
 const top=v.top+drawingStage.clientTop+parseFloat(css.paddingTop);
 const height=Math.max(minHeight,drawingStage.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom));
 drawingStage.classList.add('free-pan');
 drawingStage.scrollTo(0,0);
 fitBoard=false;zoomFactor=1;zoomFactor=s/boardScale(b);
 camera={x:(left-r.left)/s,y:(top-r.top)/s,height};
 return true;
}
function enterFreePan(b,defer=false){
 if(!pinCanvasViewport(b,180))return;
 if(defer){layoutBoard(b);scheduleEditorPaint(b,true)}
 else paintEditor(b,true);
}
const wheelZoomCadence=createWheelZoomCadence();
const useAdaptiveWheelZoom=new URLSearchParams(location.search).get("wheelCadence")!=="0";
function schedulePan(released=false,wheelDelay=null){
 if(wheelDelay===null)wheelZoomCadence.reset();
 const b=active();if(b&&!reuseHeavyCamera(b,released,wheelDelay??145))scheduleEditorPaint(b,true)
}
drawingStage.addEventListener('wheel',e=>{
 const wheelAt=performance.now();
 const b=active(),control=e.target.closest?.('input,textarea,select,button,[contenteditable=true]');
 // Handles over the artwork belong to the canvas, not to page controls.
 const canvasHandle=control?.matches('button.selection-handle')&&boardWorld.contains(control);
 if(!b||mode==='view'||dialog.open||!e.cancelable||e.ctrlKey||e.metaKey||
   stroke||eraseGesture||viewGesture||dragText||canvasTransfer||canvasPinch||selectionRotation||selectionScale||
   control&&!canvasHandle){wheelZoomCadence.reset();return;}
 const unit=e.deltaMode===1?16:e.deltaMode===2?drawingStage.clientHeight:1;
 let {deltaX:x,deltaY:y}=e;
 if(e.shiftKey&&!x){x=y;y=0}
 if(!x&&!y){wheelZoomCadence.reset();return;}
 e.preventDefault();
 // Retain horizontal trackpad movement and explicit Shift-wheel panning.
 if(e.shiftKey||Math.abs(x)>Math.abs(y)){
  enterFreePan(b,true);
  if(!camera)return;
  const s=boardScale(b);
  camera.x+=x*unit/s;camera.y+=y*unit/s;schedulePan();
  return;
 }
 if(!y)return;
 const oldScale=boardScale(b),base=boardScale(b,1,false),prior=oldScale/base;
 if(!(oldScale>0&&base>0))return;
 const exponent=Math.max(-4,Math.min(4,-y*unit/120));
 const factor=clampViewportZoom(b,prior*1.25**exponent,prior);
 if((y<0&&factor<=prior)||(y>0&&factor>=prior)){wheelZoomCadence.reset();return;}
 // Measure in world coordinates before switching fit/layout to a free viewport.
 const before=canvasFrame(b);
 const worldX=(e.clientX-before.left)/oldScale,worldY=(e.clientY-before.top)/oldScale;
 enterFreePan(b,true);
 if(!camera)return;
 zoomFactor=factor;
 const s=boardScale(b),world=boardWorld.getBoundingClientRect();
 camera.x=worldX-(e.clientX-world.left)/s;
 camera.y=worldY-(e.clientY-world.top)/s;
 schedulePan(false,useAdaptiveWheelZoom?wheelZoomCadence.record(b,y,wheelAt):145);
},{passive:false});
// Own the entire Space gesture, including auto-repeat during a drag and outside the viewport.
let spaceUsesPointer=false;
const spaceControlSelector='button,a,summary,[role="button"],[role="slider"]';
// Programmatic focus restoration does not change how the user reached a control.
document.addEventListener('pointerdown',()=>{spaceUsesPointer=true;wheelZoomCadence.reset()},true);
document.addEventListener('keydown',e=>{if(e.key==='Tab')spaceUsesPointer=false},true);
function captureCanvasSpace(e){
 if(e.code!=='Space')return;
 if(!spacePan){
  if(mode==='view'||e.defaultPrevented||dialog.open||!active()||$('editor').inert||
     e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.isComposing||e.keyCode===229)return;
  const path=e.composedPath();
  if(path.some(node=>node.isContentEditable||node.matches?.('input,textarea,select,[role="textbox"]')))return;
  const overCanvas=drawingStage.matches(':hover');
  const control=path.find(node=>node.matches?.('button,a,summary,[role="button"],[role="slider"]'));
  // Do not re-activate a pointer-focused button when Space is used to pan.
  // Keyboard-focused controls still keep their native Space activation.
  if(!spaceUsesPointer&&control?.matches(':focus-visible'))return;
  if(!overCanvas&&!drawingStage.contains(e.target)&&!(control&&$('editor').contains(control)))return;
  spacePan=true;
 }
 e.preventDefault();e.stopPropagation();
}
document.addEventListener('keydown',captureCanvasSpace,true);
document.addEventListener('keyup',e=>{
 if(e.code!=='Space'||!spacePan)return;
 spacePan=false;e.preventDefault();e.stopPropagation();
},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)spacePan=false});
let sprayHold=null;
function stopSpray(){
 if(!sprayHold)return;
 clearInterval(sprayHold.timer);sprayHold=null;
}
function updateSpray(){
 const s=sprayHold;
 if(!s)return false;
 if(stroke!==s.mark||active()!==s.board||document.hidden){stopSpray();return false}
 const ticks=Math.min(20,Math.floor((performance.now()-s.since)/75));
 const add=Math.min(ticks-s.count,480-s.total);
 if(add<=0)return false;
 s.count+=add;s.total+=add;
 const deposits=s.mark.spray??=[];
 if(deposits.at(-1)?.[0]===s.index)deposits.at(-1)[1]=s.count;
 else deposits.push([s.index,s.count]);
 return true;
}
window.addEventListener('blur',()=>{spacePan=false;stopSpray();cancelCanvasTransfer()});
let canvasPasteHold=null;
function cancelCanvasPasteHold(e){
 const hold=canvasPasteHold;
 if(hold&&(!e||e.pointerId===hold.id)){clearTimeout(hold.timer);canvasPasteHold=null}
}
boardWorld.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch')return;
 if(!e.isPrimary){cancelCanvasPasteHold();return}
 const b=active();
 if(!b||dialog.open||!boardSurface(e)||!['pan','view','move','multi'].includes(mode))return;
 cancelCanvasPasteHold();
 const hold={id:e.pointerId,board:b,tool:mode,x:e.clientX,y:e.clientY};
 canvasPasteHold=hold;
 hold.timer=setTimeout(()=>{
  if(canvasPasteHold!==hold)return;
  cancelCanvasPasteHold();
  if(active()!==hold.board||mode!==hold.tool||dialog.open||canvasPinch)return;
  if(viewGesture?.pointer===hold.id||viewGesture?.board===hold.board){
   clearTimeout(viewGesture.hold);viewGesture=null;strokeBounds=null;positionViewBox();
  }
  if(boardWorld.hasPointerCapture(hold.id))boardWorld.releasePointerCapture(hold.id);
  popBrowse('畫布',btn('貼上',()=>pasteBox(true)));
 },480);
},true);
window.addEventListener('pointermove',e=>{
 const h=canvasPasteHold;
 if(h?.id===e.pointerId&&Math.hypot(e.clientX-h.x,e.clientY-h.y)>8)cancelCanvasPasteHold(e);
},true);
for(const event of ['pointerup','pointercancel'])window.addEventListener(event,cancelCanvasPasteHold,true);
window.addEventListener('blur',()=>cancelCanvasPasteHold());
boardWorld.addEventListener('contextmenu',e=>{
 if(boardSurface(e)&&(e.pointerType==='touch'||canvasPasteHold))e.preventDefault();
});


boardWorld.onpointerdown=e=>{
 if(pendingBoardFrame?.initial&&pendingBoardFrame.board===active())return;
 const b=active();
 if(!boardSurface(e)||!b||!e.isPrimary)return;
 if(mode==='view')return;
 if(e.button===1||(e.button===0&&spacePan)){startViewGesture(b,e,true);return}
 if(e.button!==0||mode==='text')return;
 if(expandedIdle&&camera&&expandedFrame?.camera&&!staticFrame?.heavyStretch&&mode!=='pan')paintEditor(b,true,true);
 const scoped=currentElement(b);
 const drawsNewMark=['pen','arrow','shape'].includes(mode);
 if(interactionTools.has(mode)||(scoped&&!drawsNewMark&&mode!=='erase')){startViewGesture(b,e);return}
 if(!drawsNewMark&&mode!=='erase')return;
 // Drawing tools start a new mark even when an existing list item is selected.
 if(drawsNewMark&&scoped)clearElement();
 e.preventDefault();boardWorld.setPointerCapture(e.pointerId);
 freezeFit(b);strokeBounds=boardBounds;
 if(mode==='erase'){
  if(cancelCameraRaster)paintEditor(b);
  const r=canvasFrame(b);
  const tap=scoped&&!pickElementsAt(b,viewPoint(b,r,e),5*b.w/r.width).length?{x:e.clientX,y:e.clientY}:null;
  const effectKind=effectStyles.has(eraseStyle)?eraseStyle:null;
  const index=sceneFor(b),targets=new Map();
  const targetFor=m=>{
   if((scoped&&scoped.mark!==m)||(effectKind&&(m.kind==='image'||m.inkEffects?.length>=128)))return null;
   if(!effectKind&&usableStretchOps(m)){
    const footprint=erasedFootprint(b,boardImage,m,Infinity,true);
    const protectedType=m.kind==='group'&&[...leafMarks([m])].some(child=>eraserProtected(b,child)||child.locked===true);
    return footprint?{footprint,photo:m.kind==='image',protected:m.locked===true||eraserProtected(b,m)||protectedType}:null;
   }
   if(m.kind==='group'){
    const rect=markRect(b,m);if(!rect)return null;
    const protectedType=[...leafMarks([m])].some(child=>eraserProtected(b,child)||child.locked===true);
    return {protected:m.locked===true||protectedType,rect:rect.map((v,i)=>v*(i%2?r.height/b.h:r.width/b.w))};
   }
   if(m.kind==='text'||m.kind==='image'){
    const [l,t,right,bottom]=markRect(b,m);
    return {photo:m.kind==='image',protected:m.locked===true||eraserProtected(b,m),rect:[l*r.width/b.w,t*r.height/b.h,right*r.width/b.w,bottom*r.height/b.h]};
   }
   return {protected:m.locked===true||eraserProtected(b,m),filled:m.filled===true&&supportsShapeFill(m),paths:markPaths(m,b.w,b.h).map(p=>p.map(p=>transformPoint(m.transform,p)).map(([x,y])=>[x*r.width/b.w,y*r.height/b.h])),
    width:markStrokeWidth(m,b.w,b.h)*r.width/b.w};
  };
  eraseGesture={board:b,indices:new Set(),last:null,r,index,targets,targetFor,style:effectKind?'brush':eraseStyle,brush:eraseSize/2,tap,effectKind,photoTracks:effectKind?new Map():null,radius:eraseSize*b.w/(2*r.width),scoped,
   allowImage:!effectKind&&showsOriginal(b)&&b.imageObjectLocked!==true&&b.imageLocked===false&&(!scoped||scoped.mark===null),image:false,cut:{radius:eraseSize*b.w/(2*r.width),points:[]},restoreTargets:eraseStyle==='restore'?new Map():null};
  cancelEffectPaint();
  eraseAt(e);if(effectKind)photoEffectAt(e,eraseGesture);return
 }
 stroke={kind:mode,color:$('ink').value,points:[point(e)],...(mode==='pen'?{smoothInk:true}:{}),...(['arrow','shape'].includes(mode)?{filled:shapeFilled}:{}),...(mode==='shape'?(chosenShape.id===heavyDoubleArrow.id?{shape:'blockArrow',shapeVariant:heavyDoubleArrow.id}:{shape:chosenShape.id}):{})};
 if(mode==='pen'){
  setLiveInk(stroke,true);
 }
 if(mode==='shape'||mode==='arrow'){
  const paths=shapeDrafts.get(mode==='shape'?chosenShape.id:'arrow-basic')??(mode==='shape'&&chosenShape.id===heavyDoubleArrow.id?heavyDoubleArrow.paths:null);
  if(paths)stroke.shapePaths=paths;
  else if(mode==='shape'&&curveDrafts.has(chosenShape.id))stroke.shapeCurve={...curveDrafts.get(chosenShape.id)};
 }
 const documentUnitsPerScreenPixel=1/boardScale(b);
 Object.assign(stroke,strokeWidthFields(brushWidth(b)*documentUnitsPerScreenPixel));
 if(mode==='pen'){
  stroke.brush=penBrush;
  if(brushesWithScreenPattern(penBrush))stroke.brushScale=documentUnitsPerScreenPixel;
  if(penBrush.startsWith('paint-'))stroke.texture=penBrush==='paint-water'?3:2;
  if(penBrush==='paint-air'){
   stopSpray();
   sprayHold={mark:stroke,board:b,x:e.clientX,y:e.clientY,since:performance.now(),index:0,count:0,total:0,
    timer:setInterval(()=>{if(updateSpray())scheduleEditorPaint(b)},75)};
  }
 }
 paintEditor(b);
};
function appendPenSamples(mark,b,e){
 if(mark.penDynamics){appendStylusSamples(mark.points,mark.penDynamics,canvasFrame(b),e);return}
 appendInkSamples(mark.points,canvasFrame(b),e,sprayHold?(sample,index)=>{
  if(!sprayHold||Math.hypot(sample.clientX-sprayHold.x,sample.clientY-sprayHold.y)<2)return;
  updateSpray();
  if(sprayHold)Object.assign(sprayHold,{x:sample.clientX,y:sample.clientY,since:performance.now(),index,count:0});
 }:null);
}
boardWorld.onpointermove=e=>{
 if(canvasTransfer?.pointer===e.pointerId){trackCanvasTransfer(e);return}
 const b=active();if(!b||!boardWorld.hasPointerCapture(e.pointerId))return;
 if(viewGesture){moveViewGesture(e);return}
 if(eraseGesture){
  if(eraseGesture.tap&&!isEraseTap(eraseGesture,e))eraseGesture.tap=null;
  if(eraseGesture.selectionOnly)return;
  eraseAt(e);
  if(eraseGesture.effectKind){
   // Keep the actual intermediate points a browser bundled into this move.
   const samples=e.getCoalescedEvents?.()??[];
   for(const sample of samples)photoEffectAt(sample,eraseGesture,e);
   const last=samples.at(-1);
   if(!last||last.clientX!==e.clientX||last.clientY!==e.clientY||last.timeStamp!==e.timeStamp)photoEffectAt(e,eraseGesture);
  }
  return;
 }
 if(!stroke)return;
 if(stroke.kind==='pen')appendPenSamples(stroke,b,e);
 if(stroke.kind==='arrow'||stroke.kind==='shape')stroke.points[1]=point(e);
 scheduleEditorPaint(b);
};
function restoreLocalRadius(matrix,radius){
 return matrix?Math.min(100000,radius/(Math.hypot(matrix[0],matrix[1])||1)):radius;
}
function restoredLayer(g,mark){
 const hit=g.restoreTargets.get(mark);
 let cuts=mark.cuts,members=mark.members;
 if(hit){
  if(hit.matrices?.size){
   cuts=mark.cuts.map(cut=>hit.matrices.has(cut)?{...cut,restores:[...(cut.restores??[]),affineMaskToLocal(g.cut,hit.matrices.get(cut))]}:cut);
  }else{
   const stamp={radius:restoreLocalRadius(hit.matrix,g.cut.radius),points:g.cut.points.map(p=>untransformPoint(hit.matrix,p))};
   cuts=restoreCuts(mark.cuts,hit.found,stamp);
  }
 }
 if(mark.kind==='group')members=mark.members.map(child=>restoredLayer(g,child));
 return hit||members?.some((child,i)=>child!==mark.members[i])?
  {...mark,...(cuts!==undefined?{cuts}:{}),...(members?{members}:{})}:mark;
}
function sampleRestore(g,e){
 if(!g||g.board!==active()||g.cut.points.length>=5000)return;
 const b=g.board,at=viewPoint(b,g.r,e),prior=g.cut.points.at(-1);
 if(prior&&Math.hypot((at[0]-prior[0])*g.r.width/b.w,(at[1]-prior[1])*g.r.height/b.h)<.25)return;
 g.cut.points.push(at);
 const worldPair=[prior??at,at];
 const apply=(mark,cuts,matrix)=>{
  if(!cuts?.length)return false;
  const found=g.restoreTargets.get(mark)?.found??new Set();
  intersectedCuts(cuts,worldPair.map(p=>untransformPoint(matrix,p)),restoreLocalRadius(matrix,g.cut.radius),found);
  if(found.size)g.restoreTargets.set(mark,{found,matrix});
  return !!found.size;
 };
 const visit=(mark,parent)=>{
  if(isElementLocked(b,mark)||eraserProtected(b,mark))return false;
  const matrix=parent&&mark.transform?composeTransforms(parent,mark.transform):parent??mark.transform;
  const group=mark.kind==='group';
  const canRestoreOwn=!group||![...leafMarks([mark])].some(child=>eraserProtected(b,child)||child.locked);
  const ops=usableStretchOps(mark);
  let changed=false;
  if(canRestoreOwn&&ops&&mark.cuts?.length){
   const found=g.restoreTargets.get(mark)?.found??new Set();
   const matrices=g.restoreTargets.get(mark)?.matrices??new Map();
   for(const cut of mark.cuts){
    if(found.has(cut))continue;
    const tail=ops.slice(cut.afterStretch??0);if(tail.some(o=>o.clip))continue;
    const adjusted=tail.reduceRight((m,o)=>m?composeTransforms(m,o.matrix):o.matrix,matrix);
    const local=affineMaskToLocal({radius:g.cut.radius,points:worldPair},adjusted);
    const reach=local.radius*Math.max(1,Math.hypot(...(local.brushAxes??[1,0,0,1])));
    intersectedCuts([cut],local.points,reach,found);
    if(found.has(cut))matrices.set(cut,adjusted);
   }
   if(found.size){g.restoreTargets.set(mark,{found,matrices});changed=true}
  }else if(canRestoreOwn)changed=apply(mark,mark.cuts,matrix);
  if(group&&(!ops||!ops.some(o=>o.clip))){
   const childMatrix=ops?ops.reduceRight((m,o)=>m?composeTransforms(m,o.matrix):o.matrix,matrix):matrix;
   for(const child of mark.members)if(visit(child,childMatrix))changed=true;
  }
  return changed;
 };
 const bounds=expandEraseRect(twoPointRect(...worldPair),g.cut.radius);
 for(const {mark,index} of g.index.query(bounds)){
  if(g.scoped&&g.scoped.mark!==mark)continue;
  if(visit(mark,null))g.indices.add(index);
 }
 if(g.allowImage)apply(null,b.imageCuts,null);
 g.image=g.restoreTargets.has(null);
 if(g.indices.size||g.image){
  g.dirty=g.dirty?rectUnion([g.dirty,bounds]):bounds;
  if(!g.frame)g.frame=requestAnimationFrame(()=>previewErase(g));
 }
}
function finishRestore(b,e){
 const g=eraseGesture;sampleRestore(g,e);
 if(g.frame)cancelAnimationFrame(g.frame);
 if(g.indices.size||g.image)previewErase(g);
 const base=g.image?{before:b.imageCuts,after:restoreCuts(b.imageCuts,g.restoreTargets.get(null).found,g.cut)}:null;
 const changes=[...g.indices].sort((a,b)=>a-b).map(index=>{
  const before=b.marks[index];
  return {index,before,after:restoredLayer(g,before)};
 });
 resetEraseGesture();strokeBounds=null;
 if(changes.length||base){
  if(changes.length)b.marks=gateBChanges(b,changes,true);
  for(const {before,after} of changes)if(elementFocus?.mark===before)elementFocus={board:b,mark:after};
  if(base)gateBApplyBoardField(b,'imageCuts',base.before,base.after);
  step(note,{kind:'eraseChanges',board:b.id,changes,image:base});dirtySinceVersion=true;
  refreshElementList();paintEditor(b);save().catch(()=>{});
 }else if(isEraseTap(g,e))clearElement();
}

const isEraseTap=(g,e)=>g.tap&&Math.hypot(e.clientX-g.tap.x,e.clientY-g.tap.y)<8;
boardWorld.onpointerup=e=>{
 if(canvasTransfer?.pointer===e.pointerId){finishCanvasTransfer(e);return}
 boardbar.classList.remove('transfer-dragging');
 const b=active();if(!b||!boardWorld.hasPointerCapture(e.pointerId))return;
 updateSpray();stopSpray();
 if(viewGesture){endViewGesture(e);return}
 if(eraseGesture?.style==='restore'){finishRestore(b,e);return}
 if(eraseGesture?.selectionOnly){
  const g=eraseGesture;eraseGesture=null;strokeBounds=null;
  if(isEraseTap(g,e))clearElement();
  return;
 }
 if(eraseGesture?.effectKind){
  const g=eraseGesture;eraseAt(e);photoEffectAt(e,g);
  const probe=g.photoTracks.size&&globalThis.hiresProbe?.photoSubmit,start=probe?performance.now():0;
  // Only postpone the exact repaint if the complete live stroke is already on screen.
  const deferEffectPaint=!g.gpuMosaicRequested&&!g.dirty&&g.photoTracks.size>0&&[...g.photoTracks.values()].every(t=>t.effectRaster)&&!pendingBoardFrame;
  const timing=probe?{deferred:deferEffectPaint}:null;
  const preview=eraseEffectsPreview(g),items=[...Array.from(g.photoTracks.values(),t=>t.item),...[...g.indices].map(index=>({index,mark:b.marks[index]}))];
  resetEraseGesture();strokeBounds=null;
  if(preview.size&&g.board===b){commitElementTransform({board:b,items,preview,fromEffect:true,deferEffectPaint,timing});if(!g.scoped&&currentElement(b))clearElement()}
  else{if(isEraseTap(g,e))clearElement();paintEditor(b)}
  if(probe)probe('release',0,performance.now()-start,e.timeStamp,timing);
  return;
 }
 if(eraseGesture){
  eraseAt(e);
  const g=eraseGesture,{indices,board,style,cut,image}=g;
  const deselect=!indices.size&&!image&&isEraseTap(g,e);
  const settleInPlace=style==='brush'&&board===b&&(indices.size||image);
   const settleBrush=settleInPlace&&(g.progressiveBrush||canSliceBrush(g));
   if(settleInPlace&&!settleBrush){
   if(g.frame)cancelAnimationFrame(g.frame);
   previewErase(g);
  }
  resetEraseGesture();strokeBounds=null;
  const changes=Array.from(indices).sort((a,b)=>a-b).map(index=>{
   const before=board.marks[index];
   return {index,before,after:style==='brush'?{...before,cuts:[...(before.cuts||[]),cutInMarkSpace(before,cut)]}:null};
  });
  if((changes.length||image)&&board===b){
   const committed=changes.length?gateBChanges(b,changes,true):b.marks;
   for(const {index,before,after} of changes.slice().reverse()){
    if(elementFocus?.mark===before)elementFocus=after?{board:b,mark:after}:null;
   }
   b.marks=committed;
   const base=image&&style==='brush'?{before:b.imageCuts||[],after:[...(b.imageCuts||[]),cut]}:null;
   const imageHidden=image&&style==='object'?{before:b.imageHidden===true,after:true}:null;
   if(base)gateBApplyBoardField(b,'imageCuts',base.before,base.after);
   if(imageHidden){gateBApplyBoardField(b,'imageHidden',imageHidden.before,true);if(elementFocus?.mark===null)elementFocus=null}
   if(style==='object'&&changes.length)showTextObjects();
   const op={kind:'eraseChanges',board:b.id,changes,image:base,imageHidden};
   step(note,op);dirtySinceVersion=true;refreshElementList();save(note,{eraseOp:style==='brush'?op:null});
  }
  if(deselect)clearElement();
   if(settleBrush){if(!settleMovedBoard(b,{brushCommit:true}))paintEditor(b);return}
   if(settleInPlace){
  staticFrame={board:b,images:boardImage,bounds:boardBounds,heavyStretch:b.marks.some(heavyStretchMark)};
  if(expandedFrame?.board===b&&expandedFrame.images===boardImage)expandedFrame={...expandedFrame,marksRef:b.marks};
  else expandedFrame=null;
 }
  else if(style==='object'&&(indices.size||image))paintEditor(b);
  return;
 }
 if(!stroke)return;
 if(stroke.kind==='arrow'||stroke.kind==='shape')stroke.points[1]=point(e);
 if(stroke.kind==='shape'){
  const r=canvasFrame(b),[a,z]=stroke.points;
  if(Math.hypot((a[0]-z[0])*r.width,(a[1]-z[1])*r.height)<2){
   const size=shapeTapScreenSize(b);stroke.points[1]=[a[0]+size/r.width,a[1]+size/r.height];
  }
 }
 if(stroke.kind==='pen'){appendPenSamples(stroke,b,e);setLiveInk(stroke,false)}
 // Finish the exact stroke on the preview layer before committing it. The
 // existing painted background is still valid; do not redraw the entire board.
 const added=stroke;strokeBounds=null;
 const settled=paintEditor(b),paintedAppend=previewSession?.lastAppendRaster;
 const index=b.marks.length;
 b.marks=gateBMarks(b.marks,[...b.marks,added]);step(note,{kind:'mark',board:b.id,mark:added});
 if(sceneBoard===b&&!sceneDirty)sceneIndex.upsert(index,added,measureForIndex(ctx,b,added));
 dirtySinceVersion=true;stroke=null;
 resetEditorPreview();
 if(settled){staticFrame={board:b,images:boardImage,bounds:settled,heavyStretch:b.marks.some(heavyStretchMark)};if(paintedAppend)expandedFrame={...paintedAppend,marksRef:b.marks}}
 if(settled)presentSettledBoard(b);
 else paintEditor(b);
 refreshElementList(added);save(note,{sceneChanged:false});
};
boardWorld.onpointercancel=boardWorld.onlostpointercapture=e=>{
 if(canvasTransfer){if(e.target===boardWorld&&canvasTransfer.pointer===e.pointerId)cancelCanvasTransfer();return}
 boardbar.classList.remove('transfer-dragging');
 stopSpray();
 if(!stroke&&!eraseGesture&&!viewGesture)return;
 if(!stroke&&!eraseGesture&&viewGesture?.type==='pan'){viewGesture=null;strokeBounds=null;return}
 clearTimeout(viewGesture?.hold);stroke=null;
 if(commitTextureMode==='prewarm'&&eraseGesture?.photoPrimeQueued)clearCommittedPhotoWorker();
 resetEraseGesture();viewGesture=null;strokeBounds=null;if(mode==='move')syncPickList();if(active())paintEditor();
};
// Pinch over a selection resizes it; navigation elsewhere changes only the camera.
const canvasTouches=new Map();
let canvasPinch=null,pinchClaimed=false,selectionBeforePinch=null;
const readPinch=(pointers=canvasTouches.keys())=>pinchGeometry(...Array.from(pointers,id=>canvasTouches.get(id)));
document.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'||!drawingStage.contains(e.target)||dialog.open||!active()||mode==='view'||selectionRotation||selectionScale||e.target.closest?.('.selection-handle'))return;
 if(!canvasTouches.size)selectionBeforePinch={board:active(),elementFocus,selectedText,selectedMarks};
 canvasTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(canvasTouches.size<2&&!pinchClaimed)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(canvasTouches.size!==2)return;
 if(pinchClaimed){
  const g=canvasPinch;
  if(!g?.pivot||g.pointers.size||g.board!==active()||g.tool!==mode)return;
  g.pointers=new Set(canvasTouches.keys());g.start=readPinch(g.pointers);
  g.initial=g.preview??g.initial;g.hadChange=g.changed;g.single=null;
  const bounds=selectionBounds(g.board,g.items,g.initial);
  if(bounds)g.pivot=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2];
  g.intent=null;g.grabbed=true;
  return;
 }
 pinchClaimed=true;
 const b=active(),first=[...canvasTouches.keys()][0],draftPanel=inlineText?.panel;
 const drag=viewGesture?.board===b&&viewGesture.type==='move'?viewGesture:null;
 // Preserve the element chosen by the first finger before cancelling its one-finger drag.
 const held=drag?{elementFocus,selectedText,selectedMarks,items:transformEntries(b),delta:drag.delta}:null;
 const cancel={pointerId:first,target:boardWorld};
 dragText?.source.onpointercancel?.(cancel);
 if(draftPanel?.hasPointerCapture(first))draftPanel.onpointercancel?.(cancel);
 fullscreenTap=null;textTap=null;boardWorld.onpointercancel(cancel);
 const selection=held?.items.length?{...held,board:b}:selectionBeforePinch;
 if(selection?.board===b){
  const changed=elementFocus!==selection.elementFocus||selectedText!==selection.selectedText||selectedMarks!==selection.selectedMarks;
  if(changed){({elementFocus,selectedText,selectedMarks}=selection);showTextObjects();refreshElementList()}
 }
 const start=readPinch(),anchor=viewPoint(b,canvasFrame(b),{clientX:start.x,clientY:start.y});
 const items=transformEntries(b),grabbed=held?.items.length>0;
 const initial=grabbed&&held.delta?new Map(items.map(({mark})=>[mark,shiftMark(b,mark??originalLayer(b),held.delta)])):null;
 const bounds=selectionBounds(b,items,initial);
 enterFreePan(b,true);
 if(camera)canvasPinch={board:b,tool:mode,start,anchor,zoom:zoomFactor,items,pointers:new Set(canvasTouches.keys()),grabbed,initial,
  ...(initial?{preview:initial,initialDrag:true,changed:true}:{}),
  pivot:bounds&&(grabbed||inRect(anchor,bounds,8/boardScale(b)))?[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2]:null};
},true);
document.addEventListener('pointermove',e=>{
 if(!canvasTouches.has(e.pointerId))return;
 canvasTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(!pinchClaimed)return;
 e.stopImmediatePropagation();
 const g=canvasPinch;
 if(!g||active()!==g.board||!camera||mode!==g.tool)return;
 if(g.single){
  if(e.pointerId!==g.single.id)return;
  const p=viewPoint(g.board,canvasFrame(g.board),e),[x,y]=g.single.start;
  const dx=p[0]-x,dy=p[1]-y;
  if(!g.single.moving&&Math.hypot(dx,dy)*boardScale(g.board)<3)return;
  g.single.moving=true;
  g.preview=new Map(g.items.map(({mark})=>{
   const item=g.single.initial?.get(mark)??mark??originalLayer(g.board);
   return [mark,shiftMark(g.board,item,[dx,dy])];
  }));
  g.changed=!!g.single.hadChange||Math.hypot(dx,dy)>1e-8;scheduleEditorPaint(g.board);return;
 }
 if(g.pointers.size!==2||!g.pointers.has(e.pointerId))return;
 const p=readPinch(g.pointers),r=boardWorld.getBoundingClientRect();
 if(g.pivot){
  const {angle,intent}=measurePinch(g.start,p);
  if(g.grabbed&&!g.intent){
   // The second finger may land outside the element. Do not turn that motion into a canvas pan.
   const change=Math.max(Math.abs(p.distance-g.start.distance),Math.abs(angle)*g.start.distance/2);
   if(change<7)return;
   g.intent='resize';
  }else {
   if(!g.intent&&!intent)return;
   g.intent??=intent;
  }
  if(g.intent==='resize'){
   const factor=limitSelectionScale(g,Math.max(.01,Math.min(10,p.distance/g.start.distance)),g.initial);
   const rotate=Math.abs(angle)>.008?pivotTransform(g.pivot,angle):null;
   g.preview=new Map(g.items.map(({mark})=>{
    const item=g.initial?.get(mark)??mark??originalLayer(g.board);
    const scaled=Math.abs(factor-1)>.005?scaleSelectedMark(g.board,item,g.pivot,factor):item;
    return [mark,rotate?withElementTransform(scaled,rotate):scaled];
   }));
   g.changed=!!g.hadChange||!!g.initialDrag||!!rotate||Math.abs(factor-1)>.005;scheduleEditorPaint(g.board);return;
  }
 }
 zoomFactor=clampViewportZoom(g.board,g.zoom*(g.intent==='pan'?1:p.distance/g.start.distance),g.zoom);
 const s=boardScale(g.board);
 camera.x=g.anchor[0]-(p.x-r.left)/s;camera.y=g.anchor[1]-(p.y-r.top)/s;
 schedulePan();
},true);
function endCanvasPinchPointer(e){
 if(!canvasTouches.delete(e.pointerId))return;
 if(pinchClaimed){
  e.stopImmediatePropagation();
  const g=canvasPinch;

  const participates=g?.pointers.has(e.pointerId)||g?.single?.id===e.pointerId;
  if(g&&canvasTouches.size&&!participates)return;
  if(g?.pivot&&(g.grabbed||g.intent==='resize')&&canvasTouches.size===1&&participates&&e.type==='pointerup'&&mode===g.tool&&active()===g.board){
   // Keep the same edit open while one contact remains. Rebase each new pair on the current preview.
   const [id,p]=canvasTouches.entries().next().value;
   g.pointers.clear();g.single={id,initial:g.preview??g.initial,hadChange:g.changed,
    start:viewPoint(g.board,canvasFrame(g.board),{clientX:p.x,clientY:p.y})};
   return;
  }
  canvasPinch=null;
  if(g?.preview){
   if(e.type==='pointerup'&&mode===g.tool&&active()===g.board&&g.changed)commitElementTransform(g);
   else paintEditor();
  }
 }
 if(!canvasTouches.size){pinchClaimed=false;selectionBeforePinch=null}
}
document.addEventListener('pointerup',endCanvasPinchPointer,true);
document.addEventListener('pointercancel',endCanvasPinchPointer,true);
window.addEventListener('blur',()=>{
 const preview=canvasPinch?.preview;
 canvasTouches.clear();canvasPinch=null;pinchClaimed=false;selectionBeforePinch=null;
 if(preview)paintEditor();
});
function scaleSelectedMark(b,m,[cx,cy],factor){
 const scaled=(x,y)=>[cx+(x-cx)*factor,cy+(y-cy)*factor];
 const cuts=Object.fromEntries(['cuts','inkEffects'].filter(k=>m[k]).map(k=>[k,m[k].map(c=>mapCutPath(c,([x,y])=>scaled(x,y),factor))]));
 const space={...reframeTransform(m.transform,factor,cx*(1-factor),cy*(1-factor)),...rebaseStretchOps(m.stretchOps,factor,cx*(1-factor),cy*(1-factor))};
 if(m.kind==='group')return {...m,...cuts,...space,members:m.members.map(child=>scaleSelectedMark(b,child,[cx,cy],factor))};
 const points=m.points.map(([x,y])=>{const [u,v]=scaled(x*b.w,y*b.h);return [u/b.w,v/b.h]});
 const size=m.kind==='text'?{fontSize:Math.max(1,Math.min(100,markSize(m,b.w,b.h)*factor))}:
  m.kind==='image'?{}:{...strokeWidthFields(markStrokeWidth(m,b.w,b.h)*factor),
   ...(m.kind==='pen'&&brushesWithScreenPattern(m.brush)?{brushScale:(m.brushScale??1)*factor}:{}),
   ...(m.shape===VECTOR_SHAPE&&m.vectorStrokeWidth!==undefined?{vectorStrokeWidth:Math.max(.01,Math.min(64,m.vectorStrokeWidth*factor))}:{})};
 return {...m,...cuts,...space,...size,points};
}
function transformEntries(b){
 if(!b)return [];
 if(groupModes())return groupElements(b);
 const focus=currentElement(b);
 return focus&&mode!=='view'&&mode!=='pan'&&!isElementLocked(b,focus.mark)?
  [{mark:focus.mark,index:focus.mark?b.marks.indexOf(focus.mark):-1}]:[];
}
const selectionBounds=(b,items,preview)=>rectUnion(items.map(({mark})=>visibleElementBounds(b,preview?.get(mark)??mark)).filter(Boolean));
const selectionTransformPreview=(b,items,transform,mirror=false)=>new Map(items.map(({mark})=>{
 const element=mark??originalLayer(b),after=withElementTransform(element,transform);
 if(mirror){const [x,y]=elementReflection(element);rememberReflection(after,[-x,y])}
 return [mark,after];
}));
function pivotTransform([x,y],angle=0,mirror=false){
 const c=Math.cos(angle),s=Math.sin(angle),a=mirror?-c:c,b=mirror?-s:s;
 return [a,b,-s,c,x-a*x+s*y,y-b*x-c*y];
}
function withElementTransform(m,transform){
 return {...m,transform:m.transform?composeTransforms(transform,m.transform):transform};
}
function elementReflection(mark){
 if(mark.reflection)return mark.reflection;
 const m=mark.transform;
 if(!m||m[0]*m[3]-m[1]*m[2]>=0)return [1,1];
 return m[0]>0?[1,-1]:[-1,1];
}
function rememberReflection(mark,[x,y]){
 if(x===1&&y===1)delete mark.reflection;
 else mark.reflection=[x,y];
 return mark;
}
function resetSelectedRotation(){
 const b=active();
 if(!b||selectionRotation)return;
 const items=transformEntries(b).filter(({mark})=>mark?.transform);
 const preview=new Map(),changed=[];
 for(const entry of items){
  const mark=entry.mark,rect=localMarkRect(b,mark);
  if(!rect)continue;
  const [sx,sy]=elementReflection(mark),[a,c,d,f]=mark.transform;
  if(Math.max(Math.abs(a-sx),Math.abs(c),Math.abs(d),Math.abs(f-sy))<1e-6)continue;
  const [x,y]=[(rect[0]+rect[2])/2,(rect[1]+rect[3])/2],world=transformPoint(mark.transform,[x,y]);
  const after={...mark,transform:[sx,0,0,sy,world[0]-x*sx,world[1]-y*sy]};
  if(sx===1&&sy===1&&Math.abs(after.transform[4])<1e-8&&Math.abs(after.transform[5])<1e-8)delete after.transform;
  preview.set(mark,rememberReflection(after,[sx,sy]));changed.push(entry);
 }
 if(changed.length)commitElementTransform({board:b,items:changed,preview});
}
function transformSelection(angle,mirror=false){
 const b=active(),items=transformEntries(b),r=selectionBounds(b,items);
 if(!r)return;
 const transform=pivotTransform([(r[0]+r[2])/2,(r[1]+r[3])/2],angle,mirror);
 commitElementTransform({board:b,items,preview:selectionTransformPreview(b,items,transform,mirror)});
}
function commitElementTransform(g){
 const measure=(key,run)=>{if(!g.timing)return run();const before=performance.now(),val=run();g.timing[key]=+(performance.now()-before).toFixed(2);return val};
 const b=g.board,base=g.preview.get(null);
 if(g.items.some(({index,mark})=>index<0?!showsOriginal(b)||isElementLocked(b,null):b.marks[index]!==mark||isElementLocked(b,mark))){paintEditor();return}
 const changes=g.items.filter(({index})=>index>=0).map(({index,mark})=>({index,before:mark,after:g.preview.get(mark)})).sort((a,b)=>a.index-b.index);
 const effectPhotos=g.deferEffectPaint?[base,...changes.map(c=>c.after)].filter(m=>m?.kind==='image'&&m.photoEffects?.length):[];
 if(base){
  const previous=selectedMarks;
  const combinedMode=groupModes();
  gateBBoardTransition(b,b);
  base._coreLayerId=b._coreBaseLayerId;
  const adjusted=b.marks.slice();for(const {index,after} of changes)adjusted[index]=after;
  const dest={...b,asset:null,marks:[base,...adjusted]};gateBBoardTransition(b,dest);
  measure('baseTransition',()=>changeBoards(note,()=>{
   delete b._coreBaseLayerId;
   b.canvasTitle??=boardTitle(b);b.asset=null;delete b.imageHidden;delete b.imageCuts;delete b.imageObjectLocked;
   b.marks=dest.marks;
  },{deferEffectPaint:g.deferEffectPaint,effectPhotos,topologyBoard:b.id}));
  if(combinedMode)selectedMarks={board:b,base:false,indices:new Set([0,...Array.from(previous?.indices??[],i=>i+1)]),...(previous?.filter?{filter:previous.filter}:{})};
  else selectElement(b,base);
 }else{
  gateBApplyProperties(b,changes);
  for(const {index,before,after} of changes){
   b.marks[index]=after;
   if(elementFocus?.mark===before)elementFocus={board:b,mark:after};
  }
  step(note,{kind:'markChanges',board:b.id,changes,keepGroup:true});dirtySinceVersion=true;measure('saveStart',()=>save());
 }
 measure('list',()=>{if(mode==='move')syncPickList();else refreshElementList()});
 // Converting the background already rendered the board in changeBoards().
 if(base&&g.fromEffect){positionTextSelection();positionViewBox()}
 else if(g.deferEffectPaint)queueEffectPaint(note,b,null,effectPhotos);
 else if(g.fast&&settleMovedBoard(b)){}
 else if(!g.settleStretch||!settleProxyStretch(b,g.settleStretch)){resetWholeScaleFrame();measure('paint',()=>paintEditor(b))}
}
function preventPagePinch(e){
 if(e.cancelable&&(pinchClaimed||e.touches.length>1))e.preventDefault();
}
document.addEventListener('touchstart',preventPagePinch,{passive:false,capture:true});
document.addEventListener('touchmove',preventPagePinch,{passive:false,capture:true});
// WebKit also reports native magnification as a gesture event.
for(const type of ['gesturestart','gesturechange'])
 document.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false,capture:true});
function markRect(b,m){
 if(usableStretchOps(m))return scenePaintBounds(ctx,b,m);
 const rect=localMarkRect(b,m);
 if(!rect||!m.transform||['text','image','group'].includes(m.kind)||m.shape===VECTOR_SHAPE)return rect?transformRect(m.transform,rect):null;
 let l=Infinity,t=Infinity,r=-Infinity,z=-Infinity;
 for(const path of markPaths(m,b.w,b.h))for(const pt of path){const [x,y]=transformPoint(m.transform,pt);l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);z=Math.max(z,y)}
 return l===Infinity?null:[l,t,r,z];
}
function localMarkRect(b,m){
 if(m.kind==='group')return rectUnion(m.members.map(child=>elementBounds(b,child)).filter(Boolean));
 if(m.kind==='image')return photoRect(m,b.w,b.h);
 if(m.kind==='text')return textInkBounds(ctx,b,m);
 if(m.shape===VECTOR_SHAPE)return vectorBounds(m,b.w,b.h);
 let l=Infinity,t=Infinity,r=-Infinity,bt=-Infinity;
 for(const p of markPaths(m,b.w,b.h))for(const [x,y] of p){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);bt=Math.max(bt,y)}
 return l===Infinity?null:[l,t,r,bt];
}
const isCrossingBox=g=>g.last[0]<g.start[0];
const movable=m=>m&&m.locked!==true;
let uncheckedGroup=null;
function fullGroupEntries(b){
 if(!b||selectedMarks?.board!==b)return [];
 const entries=[...selectedMarks.indices].sort((a,b)=>b-a).flatMap(i=>b.marks[i]?[{mark:b.marks[i],index:i}]:[]);
 if(selectedMarks.base&&showsOriginal(b))entries.push({mark:null,index:-1});
 return entries;
}
// Selection filtering is a view of the existing cohort, not a new drawing tool.
const selectionKindMatches=(mark,kind)=>!kind||(kind==='shape'?mark?.kind==='shape'||mark?.kind==='arrow':(mark?.kind??'image')===kind);
const cohortFilter=b=>b&&selectedMarks?.board===b?selectedMarks.filter:null;
function checkedGroupEntries(b){
 const entries=fullGroupEntries(b),filter=cohortFilter(b);
 return filter?entries.filter(({mark})=>selectionKindMatches(mark,filter)):entries;
}
function groupElements(b){return checkedGroupEntries(b).filter(({mark})=>!isElementLocked(b,mark))}
function filterSelectedCohort(kind){
 const b=active(),s=selectedMarks;
 if(!b||!['move','multi'].includes(mode)||s?.board!==b)return false;
 if(!s.base&&!s.indices.size&&!(uncheckedGroup?.board===b&&uncheckedGroup.marks.size)){selectedMarks=null;refreshElementList();return false}
 if(!kind&&!s.filter)return false;
 // Invalidate an in-flight marquee rather than allowing its result to replace this filter.
 boxSelectRevision++;
 if(kind)s.filter=kind;else delete s.filter;
 elementFocus=null;selectedText=null;
 refreshElementList();positionViewBox();
 return true;
}
function syncSelectionFilterButtons(){
 const filter=cohortFilter(active());
 if(filter&&['move','multi'].includes(mode)){
  for(const [id,kind] of [['viewMode',null],['pen','pen'],['arrow','shape'],['label','text'],['imageMode','image'],['erase','erase']])
   $(id).setAttribute('aria-pressed',String(kind===filter));
 }else{
  for(const [id,key] of [['viewMode','view'],['pen','pen'],['arrow','arrow'],['erase','erase'],['imageMode','image']])
   $(id).setAttribute('aria-pressed',String(mode===key||(key==='arrow'&&mode==='shape')||(key==='view'&&interactionTools.has(mode))));
  $('label').removeAttribute('aria-pressed');
 }
}
function elementBounds(b,mark){
 if(!mark)return [0,0,b.w,b.h];
 const rect=markRect(b,mark);
 if(!rect||['text','image','group'].includes(mark.kind))return rect;
 const p=mark.shape===VECTOR_SHAPE?vectorStrokePad(mark):markStrokeWidth(mark,b.w,b.h)/2;
 return [rect[0]-p,rect[1]-p,rect[2]+p,rect[3]+p];
}
const erasedFootprint=createErasedFootprints({
 pooled:new URLSearchParams(location.search).get('fitScratch')==='pooled',
 svgJoins:new URLSearchParams(location.search).get('svgJoins')!=='0'
});
const footprintFor=(b,m)=>erasedFootprint(b,boardImage,m);
const footprintBoundsFor=(b,m)=>erasedFootprint.bounds(b,boardImage,m);

const primeFitIdle=new URLSearchParams(location.search).get('fitPrime')==='idle'&&typeof requestIdleCallback==='function';
let fitPrimeHandle=0,fitPrimeJob=null,fitPrimeLastInput=-Infinity;
if(primeFitIdle){
 for(const type of ['pointerdown','wheel','keydown','touchstart'])window.addEventListener(type,()=>{fitPrimeLastInput=performance.now()},{capture:true,passive:true});
 window.addEventListener('pagehide',cancelFitPrime);
}
function cancelFitPrime(){
 if(fitPrimeHandle)cancelIdleCallback(fitPrimeHandle);
 fitPrimeHandle=0;fitPrimeJob=null;
}
function primeVisibleFit(b,images,seq){
 if(!primeFitIdle||b.marks.length<100)return;
 cancelFitPrime();
 const job={b,images,seq,index:0,processed:0};fitPrimeJob=job;
 const queue=()=>{fitPrimeHandle=requestIdleCallback(slice)};
 function slice(deadline){
  fitPrimeHandle=0;
  if(fitPrimeJob!==job||active()!==b||images!==boardImage||seq!==paintSeq){cancelFitPrime();return}
  if(document.hidden||performance.now()-fitPrimeLastInput<250||stroke||eraseGesture||viewGesture||inlineText){queue();return}
  const started=performance.now();
  while(job.index<b.marks.length&&job.index<1536&&job.processed<384&&deadline.timeRemaining()>2&&performance.now()-started<3){
   const mark=b.marks[job.index++];
   if(mark.kind!=='image'||!mark.cuts?.length)continue;
   job.processed++;
   erasedFootprint(b,images,mark,65536);
  }
  if(job.index<b.marks.length&&job.index<1536&&job.processed<384)queue();
  else cancelFitPrime();
 }
 queue();
}

function visibleElementBounds(b,m){
 const fp=compactSelection?footprintBoundsFor(b,m):footprintFor(b,m);return fp?fp.bounds:elementBounds(b,m);
}
let preciseMarqueeCanvas;
const useSvgMarquee=new URLSearchParams(location.search).get('svgMarquee')!=='0';
const useSvgCrossing=new URLSearchParams(location.search).get('svgCrossing')!=='0';
function preciseMarqueeBounds(b,m){
 if(m.kind==='group'){
  const children=m.members.map(child=>preciseMarqueeBounds(b,child));if(children.some(v=>!v))return null;
  const merged=rectUnion(children);return merged&&transformRect(m.transform,merged);
 }
 if(usableStretchOps(m)||!['pen','shape','arrow'].includes(m.kind))return null;
 let x=Infinity,y=Infinity,r=-Infinity,z=-Infinity;
 const linear=useSvgMarquee&&m.kind==='shape'&&m.shape===VECTOR_SHAPE&&m.vector.commands.length>=128&&linearVectorBounds(m,b.w,b.h);
 if(linear)[x,y,r,z]=linear;
 else for(const path of markPaths(m,b.w,b.h))for(const p of path){x=Math.min(x,p[0]);y=Math.min(y,p[1]);r=Math.max(r,p[0]);z=Math.max(z,p[1])}
 if(!Number.isFinite(x))return null;
 const width=markStrokeWidth(m,b.w,b.h);
 const pad=Math.max(width*(m.kind==='pen'?4:1),m.brushScale?2*m.brushScale:0);
 return transformRect(m.transform,[x-pad,y-pad,r+pad,z+pad]);
}
function displayMarqueeMatch(b,m,crossing,screenRect){
 const bound=preciseMarqueeBounds(b,m);if(!bound)return null;
 const t=overflowBoard.getContext('2d').getTransform(),s=overflowBoard.getBoundingClientRect();
 const [x,y,r,z]=transformRect([t.a,t.b,t.c,t.d,t.e,t.f],bound);
 const l=Math.floor(x)-2,top=Math.floor(y)-2,w=Math.ceil(r)+2-l,h=Math.ceil(z)+2-top;
 if(!s.width||!s.height||w<1||h<1||w*h>65536)return null;
 const [left,upper,right,bottom]=screenRect;
 const ax=(left-s.left)*overflowBoard.width/s.width,bx=(right-s.left)*overflowBoard.width/s.width;
 const ay=(upper-s.top)*overflowBoard.height/s.height,by=(bottom-s.top)*overflowBoard.height/s.height;
 if(bx<l||ax>l+w||by<top||ay>top+h)return false;
 const canvas=preciseMarqueeCanvas??=document.createElement('canvas');
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 const g=canvas.getContext('2d',{willReadFrequently:true});
 g.resetTransform();g.clearRect(0,0,w,h);g.setTransform(t.a,t.b,t.c,t.d,t.e-l,t.f-top);
 paint(g,{...b,imageHidden:true,marks:[m]},boardImage);
 const {data}=g.getImageData(0,0,w,h);let ink=false;
 for(let row=0;row<h;row++)for(let col=0;col<w;col++){
  if(!data[(row*w+col)*4+3])continue;
  const px=l+col+.5,py=top+row+.5,inside=px>=ax&&px<=bx&&py>=ay&&py<=by;
  if(crossing&&inside)return true;
  if(!crossing&&!inside)return false;
  ink=true;
 }
 return !crossing&&ink;
}
function visibleMarqueeMatches(b,m,rect,crossing,screenRect=null){
 if(screenRect&&needsDisplayPixelHit(b,m)){
  const exact=displayMarqueeMatch(b,m,crossing,screenRect);
  if(exact!==null)return exact;
 }
 const painted=m&&(!!usableStretchOps(m)||m.kind!=='text'&&(m.kind!=='image'||m.transform));
 const round=m&&!usableStretchOps(m)&&!m.cuts?.length&&!m.inkEffects?.length&&(
  m.kind==='pen'&&!m.penDynamics?.length&&[undefined,null,'round','marker','felt','paint-round'].includes(m.brush)||
  m.kind==='shape'&&m.shape!==VECTOR_SHAPE||m.kind==='arrow');
 if(round){
  const analytic=shapeCurveGeometry(m,b.w,b.h);
  const paths=analytic?curveSamples(analytic,boardScale(b)*(window.devicePixelRatio||1)):markPaths(m,b.w,b.h);
  const filled=m.filled===true&&supportsShapeFill(m);
  return paintedPathsMatch(paths,markStrokeWidth(m,b.w,b.h)/2,rect,crossing,m.transform,filled?p=>isInsidePaths(paths,p):null);
 }
 const broad=painted?scenePaintBounds(ctx,b,m):elementBounds(b,m);
 if(!broad||!marqueeMatches(broad,rect,true))return false;
 // Brushes with non-round caps, SVGs and groups use the renderer's visible footprint.
 if(painted&&marqueeMatches(broad,rect,false)&&!usableStretchOps(m)&&!m.cuts?.length&&m.kind!=='group')return true;
 if(useSvgCrossing&&m?.kind==='shape'&&m.shape===VECTOR_SHAPE){
  if(crossing){
   const hit=erasedFootprint.svgCrossing(b,m,broad,rect);
   if(hit!==null)return hit;
  }else{
   const envelope=erasedFootprint.svgEnvelope(b,m);
   if(envelope&&marqueeMatches(envelope,rect,false))return true;
  }
 }
 const fp=erasedFootprint(b,boardImage,m,Infinity,painted);
 if(fp)return crossing?fp.intersects(rect):!!fp.bounds&&marqueeMatches(fp.bounds,rect,false);
 return !painted&&marqueeMatches(broad,rect,crossing);
}
let fitAllJob=null,lastFitBounds=null;
function cancelFitAllJob(){
 if(!fitAllJob)return;
 cancelAnimationFrame(fitAllJob.frame);fitAllJob=null;
}
function fitAllView(b,tight){
 camera=null;lastLayoutKey=null;drawingStage.classList.remove('free-pan');
 fitBoard=true;zoomFactor=1;fitInkFrame=tight;
}
function beginFitAll(b){
 cancelHeavyCamera();cancelFitAllJob();cancelFitPrime();
 if(!isHeavyInteractive(b)||pendingBoardFrame||wholeScaleFrame||
    stroke||viewGesture||stretchDrag||selectionScale||canvasPinch||inlineText||objectDraft||eraseGesture){
  fitAllView(b,visibleArtworkFit(b));paintEditor(b,true,true);drawingStage.scrollTo(0,0);return;
 }
 const owner=note,images=boardImage,marks=b.marks.slice(),complete=staticFrame?.board===b&&staticFrame.images===images,
   sceneBounds=(complete?staticFrame.bounds:boardBounds)??{x:0,y:0,w:b.w,h:b.h};
 const base=b.asset,cuts=b.imageCuts,hidden=b.imageHidden;
 const memo=lastFitBounds;
 const retained=memo?.board===b&&memo.images===images&&memo.width===b.w&&memo.height===b.h&&memo.base===base&&memo.cuts===cuts&&memo.hidden===hidden&&memo.marks.length===marks.length&&memo.marks.every((m,i)=>m===marks[i])?memo:null;
 if(complete&&retained&&fitBoard&&!camera&&currentInkFit(b)===retained.tight&&staticFrame===retained.exact&&boardScale(b)===retained.scale){drawingStage.scrollTo(0,0);return}
 const old=expandedFrame, coverage=a=>a&&a.x<=sceneBounds.x+1e-6&&a.y<=sceneBounds.y+1e-6&&
  a.x+a.w>=sceneBounds.x+sceneBounds.w-1e-6&&a.y+a.h>=sceneBounds.y+sceneBounds.h-1e-6;
 const reuseExpanded=complete&&!overflowBoard.hidden&&overflowBoard.style.visibility!=='hidden'&&
   old?.board===b&&old.images===images&&
   (old.marksRef===b.marks||(old.marks?.length===marks.length&&old.marks.every((m,i)=>m===marks[i])))&&coverage(old.region);
 const reuseBase=complete&&!overviewWithoutBase.has(b)&&canvas.style.opacity!=='0'&&canvas.style.visibility!=='hidden'&&
  coverage({x:0,y:0,w:b.w,h:b.h});
 clearTimeout(expandedIdle);expandedIdle=0;cancelCameraRaster?.();cancelCameraRaster=null;editorQueue.cancelFor(b);
 const job={frame:0, index:0, entries:[...(showsOriginal(b)?[null]:[]),...marks], boxes:[], masked:false};
 fitAllJob=job;
 const showTight=(tight)=>{
  fitAllView(b,tight);boardBounds=sceneBounds;lastLayoutKey=b.id+':'+b.w+'x'+b.h;
  canvas.style.removeProperty('opacity');overflowBoard.style.removeProperty('visibility');
  overflowBoard.hidden=!reuseExpanded;layoutBoard(b);
  if(reuseExpanded){
   const {x,y,w,h}=old.region,s=boardScale(b),cx=parseFloat(canvas.style.left),cy=parseFloat(canvas.style.top);
   Object.assign(overflowBoard.style,{left:cx+x*s+'px',top:cy+y*s+'px',width:w*s+'px',height:h*s+'px'});
   expandedFrame={...old,camera:false};
  }else expandedFrame=null;
  drawingStage.scrollTo(0,0);
 };
 if(reuseExpanded||reuseBase)showTight(retained?.tight??null);
 const valid=()=>fitAllJob===job&&note===owner&&active()===b&&boardImage===images&&
  b.asset===base&&b.imageCuts===cuts&&b.imageHidden===hidden&&b.marks.length===marks.length&&
  marks.every((m,i)=>m===b.marks[i])&&!stroke&&!viewGesture&&!stretchDrag&&!selectionScale&&!canvasPinch&&!eraseGesture;
 const slice=()=>{
  if(!valid()){if(fitAllJob===job)cancelFitAllJob();return}
  const start=performance.now();let count=0;
  while(!retained&&job.index<job.entries.length){
   const m=job.entries[job.index++], fp=footprintBoundsFor(b,m);
   if(fp)job.masked=true;
   const box=fp?fp.bounds:elementBounds(b,m);
   if(box)job.boxes.push(box);
   if(++count>=96||performance.now()-start>=4)break;
  }
  if(!retained&&job.index<job.entries.length){job.frame=requestAnimationFrame(slice);return}
  fitAllJob=null;
  const bounds=job.masked&&job.boxes.length?rectUnion(job.boxes):null;
  const tight=retained?retained.tight:bounds?{board:b,x:bounds[0],y:bounds[1],w:Math.max(1,bounds[2]-bounds[0]),h:Math.max(1,bounds[3]-bounds[1])}:null;
  lastFitBounds={board:b,images,width:b.w,height:b.h,base,cuts,hidden,marks,tight,exact:null,scale:null};
  if(reuseExpanded||reuseBase)showTight(tight);
  else {fitAllView(b,tight);drawingStage.scrollTo(0,0)}
  if(!settleMovedBoard(b))paintEditor(b,true,true);
 };
 job.frame=requestAnimationFrame(slice);
}
function visibleArtworkFit(b){
 const entries=[...(showsOriginal(b)?[null]:[]),...b.marks],boxes=[];
 let masked=false;
 for(const mark of entries){
  const fp=footprintBoundsFor(b,mark);
  if(fp)masked=true;
  const rect=fp?fp.bounds:elementBounds(b,mark);
  if(rect)boxes.push(rect);
 }
 if(!masked||!boxes.length)return null;
 const [x,y,r,z]=rectUnion(boxes);
 return {board:b,x,y,w:Math.max(1,r-x),h:Math.max(1,z-y)};
}
const currentInkFit=b=>fitBoard&&fitInkFrame?.board===b?fitInkFrame:null;
function toggleGroupElement(b,entry,fromList=false){
 if(!entry){selectedMarks=null;uncheckedGroup=null;syncGroupList();positionViewBox();return}
 if(!fromList&&isElementLocked(b,entry.mark)){toast('此元素已鎖定');return}
 if(selectedMarks?.board!==b)selectedMarks={board:b,indices:new Set(),base:false};
 if(uncheckedGroup?.board!==b)uncheckedGroup={board:b,marks:new Set()};
 const s=selectedMarks,checked=entry.index<0?s.base:s.indices.has(entry.index);
 if(checked)uncheckedGroup.marks.add(entry.mark);else uncheckedGroup.marks.delete(entry.mark);
 if(entry.index<0)s.base=!checked;
 else if(checked)s.indices.delete(entry.index);
 else s.indices.add(entry.index);
 syncGroupList();positionViewBox();
}
function shiftMark(b,m,[x,y]){return rebaseLayer(m,b,b,x,y)}
const elementList=$('canvasElementList');
let elementFocus=null;

const stackingActions=[['raise','上移一層','M6 15l6-6 6 6'],['lower','下移一層','M6 9l6 6 6-6'],['front','移到最上','M5 5h14 M6 15l6-6 6 6'],['back','移到最下','M5 19h14 M6 9l6 6 6-6']];
const baseLayerKeys=['asset','imageHidden','imageCuts','imageObjectLocked'];
const layerKeys=b=>[...(showsOriginal(b)?[-1]:[]),...b.marks.keys()];
function layerSelection(b){
 if(groupModes())return checkedGroupEntries(b).map(e=>e.index);
 const focus=currentElement(b);
 return focus?[focus.mark?b.marks.indexOf(focus.mark):-1]:[];
}
function applyLayerOrder(b,op,forward){
 const filter=cohortFilter(b),selection=groupModes()?fullGroupEntries(b).map(e=>e.index):layerSelection(b),picked=selection.map(i=>i<0?null:b.marks[i]);
 let remap=null;
 if(forward){
  const base=op.original?originalLayer(b):null;
  if(base&&b._coreBaseLayerId!==undefined)base._coreLayerId=b._coreBaseLayerId;
  const desired=op.order.filter(i=>i>=0||op.original).map(i=>i<0?base:b.marks[i]);
  b.marks=gateBReorder(base?[base,...b.marks]:b.marks,desired,base);
  if(base){delete b._coreBaseLayerId;globalThis.gateBLastBackgroundMove={direction:"forward",id:base._coreLayerId};}
  if(op.original){
   for(const k of baseLayerKeys)delete b[k];
   b.asset=null;remap=m=>m??base;
  }
 }else{
  const keys=op.order.filter(i=>i>=0||op.original);
  const marks=[];keys.forEach((before,i)=>{if(before>=0)marks[before]=b.marks[i]});
  if(op.original){
   const promoted=b.marks[keys.indexOf(-1)];
   const ordered=gateBReorder(b.marks,[promoted,...marks],promoted);
   b._coreBaseLayerId=ordered[0]._coreLayerId;
   b.marks=ordered.slice(1);
   globalThis.gateBLastBackgroundMove={direction:"undo",id:ordered[0]._coreLayerId};
   remap=m=>m===promoted?null:m;
   for(const k of baseLayerKeys){if(Object.hasOwn(op.original,k))b[k]=op.original[k];else delete b[k]}
  }
  if(!op.original)b.marks=gateBReorder(b.marks,marks);
 }
 const next=remap?picked.map(remap):picked;
 if(groupModes()){
  selectedMarks={board:b,base:next.includes(null)&&showsOriginal(b),indices:new Set(next.filter(Boolean).map(m=>b.marks.indexOf(m)).filter(i=>i>=0)),...(filter?{filter}:{})};
  uncheckedGroup=null;
 }else if(next.length)selectElement(b,next[0]);
 selectedText=null;
}
function layerOrder(b,selected,action,target,above){
 const order=layerKeys(b),available=new Set(order),chosen=new Set(selected.filter(i=>available.has(i)&&!isElementLocked(b,i<0?null:b.marks[i])));
 if(!chosen.size)return order;
 if(action==='raise'){
  for(let i=order.length-2;i>=0;i--)if(chosen.has(order[i])&&!chosen.has(order[i+1]))[order[i],order[i+1]]=[order[i+1],order[i]];
 }else if(action==='lower'){
  for(let i=1;i<order.length;i++)if(chosen.has(order[i])&&!chosen.has(order[i-1]))[order[i],order[i-1]]=[order[i-1],order[i]];
 }else{
  if(action==='drop'&&(chosen.has(target)||!order.includes(target)))return order;
  const moved=order.filter(i=>chosen.has(i)),remaining=order.filter(i=>!chosen.has(i));
  const at=action==='front'?remaining.length:action==='back'?0:remaining.indexOf(target)+Number(above);
  remaining.splice(at,0,...moved);return remaining;
 }
 return order;
}
function reorderCanvasLayers(b,order,selected){
 const before=layerKeys(b);
 if(active()!==b||order.length!==before.length||!order.some((n,i)=>n!==before[i]))return false;
 const original=showsOriginal(b)&&order[0]!==-1?Object.fromEntries(baseLayerKeys.filter(k=>Object.hasOwn(b,k)).map(k=>[k,b[k]])):null;
 const op={kind:'layerOrder',board:b.id,order,original};
 const movedMark=dirtyLayerMode&&!original&&selected.length===1?b.marks[selected[0]]:null;
 applyLayerOrder(b,op,true);
 step(note,op);dirtySinceVersion=true;boards({layerReorder:movedMark||true});save();
 return true;
}
function showLayerOrder(){
 const b=active();if(!b||!note)return;
 if(!['move','multi'].includes(mode))setMode('move');
 const panel=el('section',undefined,'layer-panel'),actions=el('div',undefined,'layer-panel-actions'),list=el('div',undefined,'layer-order-list');
 panel.append(actions,list);list.setAttribute('aria-label','圖層清單（最上層在前）');
 let drag=null;
 function choose(i,event){
  const mark=i<0?null:b.marks[i];
  if(mode==='multi'||event.ctrlKey||event.metaKey||event.shiftKey){selectedMarks??=groupSelectionSeed(b);toggleGroupElement(b,{index:i,mark})}
  else {uncheckedGroup=null;selectElement(b,mark);syncPickList();positionViewBox()}
 }
 function change(action,selected=layerSelection(b),target,above){
  if(active()!==b||!dialog.contains(panel))return;
  const ok=reorderCanvasLayers(b,layerOrder(b,selected,action,target,above),selected);
  if(ok)refresh();
 }
 const controls=stackingActions.map(([key,name,path])=>{
  const button=btn('',()=>change(key),'quiet icon-button');
  button.type='button';button.dataset.layerAction=key;button.title=name;button.setAttribute('aria-label',name);button.innerHTML=toolIcon(path);
  actions.append(button);return button;
 });
 function dragAt(g){
  const r=list.getBoundingClientRect(),scroller=list;
  let step=0;
  if(g.y<r.top+28)step=-9;
  else if(g.y>r.bottom-28)step=9;
  if(step)scroller.scrollTop+=step;
  const y=Math.min(r.bottom-2,Math.max(r.top+2,g.y));
  const hit=document.elementFromPoint(Math.min(r.right-2,Math.max(r.left+2,g.x)),y)?.closest('[data-layer-row]');
  g.target?.classList.remove('drop-above','drop-below');
  g.target=hit&&list.contains(hit)&&g.y>=r.top-28&&g.y<=r.bottom+28&&g.x>=r.left-30&&g.x<=r.right+30?hit:null;
  if(g.target){
   const box=g.target.getBoundingClientRect();g.above=y<box.top+box.height/2;
   g.target.classList.add(g.above?'drop-above':'drop-below');
  }
  if(step&&drag===g&&g.active)g.frame=requestAnimationFrame(()=>{g.frame=0;dragAt(g)});
 }
 function stop(g,commit){
  if(drag!==g)return;
  drag=null;clearTimeout(g.hold);if(g.frame)cancelAnimationFrame(g.frame);
  g.row.classList.remove('layer-grabbed');g.target?.classList.remove('drop-above','drop-below');
  if(g.button.hasPointerCapture(g.id))g.button.releasePointerCapture(g.id);
  if(commit&&g.active&&g.target)change('drop',g.indices,Number(g.target.dataset.layerRow),g.above);
 }
 function bindDrag(row,button,i){
  let suppress=false;
  button.addEventListener('click',e=>{if(suppress&&e.detail){e.stopImmediatePropagation();e.preventDefault();suppress=false}},true);
  row.oncontextmenu=e=>e.preventDefault();
  button.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||drag)return;
   const mark=i<0?null:b.marks[i],locked=isElementLocked(b,mark);
   suppress=false;
   const selected=layerSelection(b),g={id:e.pointerId,row,button,startY:e.clientY,x:e.clientX,y:e.clientY,active:false,indices:selected.includes(i)?selected:[i]};
   drag=g;
   const lift=()=>{
    if(drag!==g||locked||g.scrolling)return;g.active=true;suppress=true;g.row.classList.add('layer-grabbed');
    try{g.button.setPointerCapture(g.id)}catch{stop(g,false);return}
    dragAt(g);
   };
   g.lift=lift;g.mouse=e.pointerType==='mouse';
   if(!g.mouse)try{button.setPointerCapture(g.id)}catch{stop(g,false);return}
   if(!locked)g.hold=setTimeout(lift,330);
  };
  button.onpointermove=e=>{
   const g=drag;if(g?.id!==e.pointerId||g.button!==button)return;
   const previousY=g.y;g.x=e.clientX;g.y=e.clientY;
   if(!g.active&&Math.abs(g.y-g.startY)>9){
    if(g.mouse)g.lift();
    else if(!g.scrolling){clearTimeout(g.hold);g.scrolling=true;suppress=true;list.scrollTop+=g.startY-g.y;return}
   }
   if(g.scrolling){list.scrollTop+=previousY-g.y;return}
   if(g.active){if(g.frame)cancelAnimationFrame(g.frame);g.frame=0;dragAt(g)}
  };
  button.onpointerup=e=>{if(drag?.id===e.pointerId)stop(drag,true)};
  button.onpointercancel=button.onlostpointercapture=e=>{if(drag?.id===e.pointerId)stop(drag,false)};
 }
 function refresh(){
  const selected=layerSelection(b),keys=layerKeys(b),y=list.scrollTop;
  controls.forEach((button,i)=>{button.disabled=!layerOrder(b,selected,stackingActions[i][0]).some((k,j)=>k!==keys[j])});
  const rows=keys.reverse().map(i=>{
   const mark=i<0?null:b.marks[i],locked=isElementLocked(b,mark),row=el('div',undefined,'layer-row');
   row.dataset.layerRow=i;
   const button=btn('',e=>{choose(i,e);refresh();list.querySelector('[data-layer-row="'+i+'"] button')?.focus({preventScroll:true})},'layer-row-button');
   button.setAttribute('aria-pressed',String(selected.includes(i)));
   button.append(listPreview(b,mark),el('span',pickLabel(b,mark),'element-name'));
   if(locked){const tag=el('span',undefined,'element-lock-indicator');tag.innerHTML=closedLockIcon;button.append(tag)}
   button.onkeydown=e=>{
    const map={ArrowUp:'raise',ArrowDown:'lower',Home:'front',End:'back'};
    if(!e.altKey||!map[e.key])return;
    e.preventDefault();
    change(map[e.key],selected.includes(i)?selected:[i]);
    const at=layerSelection(b).at(-1);list.querySelector('[data-layer-row="'+at+'"] button')?.focus({preventScroll:true});
   };
   row.append(button);bindDrag(row,button,i);return row;
  });
  list.replaceChildren(...(rows.length?rows:[el('p','還沒有元素','element-empty')]));list.scrollTop=y;
 }
 dialog.addEventListener('close',()=>{if(drag)stop(drag,false);if(useIdleLayerPrefix)layerPrefix.cancelPrime()},{once:true});
 popBrowse('圖層',panel);refresh();
 if(useIdleLayerPrefix&&!pendingBoardFrame){
  const images=boardImage,seq=paintSeq,marks=b.marks;
  layerPrefix.prime(ctx,b,images,()=>active()===b&&boardImage===images&&paintSeq===seq&&b.marks===marks&&
   !document.hidden&&dialog.open&&dialog.contains(panel)&&!drag);
 }
}
function currentElement(b=active()){
 if(!b||elementFocus?.board!==b)return null;
 const {mark}=elementFocus;
 return (mark?b.marks.includes(mark):showsOriginal(b))?elementFocus:null;
}
const isElementLocked=(b,mark)=>mark?mark.locked===true:b.imageObjectLocked===true;
function selectElement(b,mark){
 elementFocus={board:b,mark};selectedMarks=null;
}
function clearElement(){
 if(!elementFocus)return;
 elementFocus=null;selectedText=null;selectedMarks=null;
 for(const field of $('textObjects').querySelectorAll('[data-selected=true]'))field.dataset.selected='false';
 if(mode==='move')syncPickList();else refreshElementList();
 positionTextSelection();positionViewBox();
}
function elementAction(b,mark,remove){
 if(active()!==b||(mark?!b.marks.includes(mark):!showsOriginal(b)))return;
 const wasSelected=currentElement(b)?.mark===mark;
 const locked=isElementLocked(b,mark);if(remove&&locked)return;
 if(mark){
  const index=b.marks.indexOf(mark);if(index<0)return;
  const after=remove?null:{...mark,locked:!locked};
  b.marks=gateBChanges(b,[{index,before:mark,after}],true);
  if(wasSelected){elementFocus=after?{board:b,mark:after}:null;if(remove)selectedText=null}
  else if(remove&&selectedText?.board===b.id&&selectedText.index>index)selectedText={board:b.id,index:selectedText.index-1};
  step(note,{kind:'markChanges',board:b.id,changes:[{index,before:mark,after}]});
 }else{
  if(remove){gateBApplyBoardField(b,'imageHidden',false,true);if(wasSelected)elementFocus=null;step(note,{kind:'markChanges',board:b.id,changes:[],imageHidden:{before:false,after:true}})}
  else{gateBApplyBoardField(b,'imageObjectLocked',locked,!locked);step(note,{kind:'markChanges',board:b.id,changes:[],objectLock:{before:locked,after:!locked}})}
 }
 dirtySinceVersion=true;if(mode==='move')syncPickList();else{showTextObjects();refreshElementList()}paintEditor(b);save();
}
function syncElementActions(){
 boardWorld.classList.toggle('element-scoped',!!currentElement()&&mode!=='view');
}
function elementListMode(){
 if(mode!=='move')return mode==='text'?'':mode;
 const focus=currentElement();
 return focus?(focus.mark?.kind??'image'):'';
}
const showsElementList=()=>['arrow','shape','pen','image','group','text'].includes(elementListMode());
function syncPickList(){
 setTextListOpen(false);
 selectedText=null;
 refreshElementList();
}
let preciseHitContext;
function needsDisplayPixelHit(b,mark){
 if(!mark||overflowBoard.hidden||overflowBoard.style.visibility==='hidden'||boardScale(b)*(window.devicePixelRatio||1)<=1.001)return false;
 const small=m=>['pen','shape','arrow'].includes(m.kind)&&markStrokeWidth(m,b.w,b.h)<1;
 return mark.kind==='group'?leafMarks(mark.members).some(small):small(mark);
}
function hitsDisplayPixel(b,mark,[x,y],screen){
 const display=overflowBoard.getContext('2d'),m=display.getTransform();
 const r=screen?overflowBoard.getBoundingClientRect():null;
 const px=Math.floor(r?.width?(screen[0]-r.left)*overflowBoard.width/r.width:m.a*x+m.c*y+m.e);
 const py=Math.floor(r?.height?(screen[1]-r.top)*overflowBoard.height/r.height:m.b*x+m.d*y+m.f);
 if(px<0||py<0||px>=overflowBoard.width||py>=overflowBoard.height)return false;
 if(!preciseHitContext){const tile=document.createElement('canvas');tile.width=tile.height=9;preciseHitContext=tile.getContext('2d',{willReadFrequently:true})}
 const g=preciseHitContext;
 g.resetTransform();g.clearRect(0,0,9,9);
 // Test the actual device pixel under the pointer, not a radius around it.
 g.setTransform(m.a,m.b,m.c,m.d,m.e-px+4,m.f-py+4);
 paint(g,{...b,imageHidden:true,marks:[mark]},boardImage);
 return g.getImageData(4,4,1,1).data[3]>0;
}
let pickTile;
function hitAtDocumentPixel(b,m,[px,py]){
 const rect=m?scenePaintBounds(ctx,b,m):[0,0,b.w,b.h];
 if(!rect||!inRect([px,py],rect))return false;
 const [l,t,r,z]=rect,x=Math.floor(l)-1,y=Math.floor(t)-1;
 const width=Math.ceil(r)+1-x,height=Math.ceil(z)+1-y,scale=Math.min(1,2048/Math.max(width,height));
 if(!(scale>0))return false;
 const i=Math.floor((px-x)*scale),j=Math.floor((py-y)*scale);
 if(!pickTile){
  pickTile=document.createElement('canvas');pickTile.width=pickTile.height=9;
 }
 const g=pickTile.getContext('2d',{willReadFrequently:true});
 g.resetTransform();g.clearRect(0,0,9,9);
 g.setTransform(scale,0,0,scale,-x*scale-i+4,-y*scale-j+4);
 paint(g,m?{...b,imageHidden:true,marks:[m]}:{...b,marks:[]},boardImage);
 const alpha=g.getImageData(4,4,1,1).data[3];
 // Resolve a nearly transparent edge with the original selection raster.
 return alpha>2||(alpha>0&&!!erasedFootprint(b,boardImage,m,Infinity,true)?.containsPoint([px,py]));
}
function hitsPaintedElement(b,mark,point,screen){
 if(needsDisplayPixelHit(b,mark))return hitsDisplayPixel(b,mark,point,screen);
 const needsPixels=!mark||usableStretchOps(mark)||['text','image','group'].includes(mark.kind)||mark.cuts?.length||mark.inkEffects?.length||
  mark.kind==='pen'&&(mark.penDynamics?.length||![undefined,null,'round','marker','felt','paint-round'].includes(mark.brush));
 if(needsPixels)return hitAtDocumentPixel(b,mark,point);
 const local=untransformPoint(mark.transform,point);
 if(!local.every(Number.isFinite))return false;
 const analytic=hitsCurvedShape(ctx,mark,b.w,b.h,local,markStrokeWidth(mark,b.w,b.h));
 if(analytic!==null)return analytic;
 if(mark.shape===VECTOR_SHAPE)return hitsVectorPath(ctx,mark,b.w,b.h,local,0);
 const paths=markPaths(mark,b.w,b.h),radius=markStrokeWidth(mark,b.w,b.h)/2;
 const near=(a,z)=>{
  const dx=z[0]-a[0],dy=z[1]-a[1],d=dx*dx+dy*dy;
  const t=d?Math.max(0,Math.min(1,((local[0]-a[0])*dx+(local[1]-a[1])*dy)/d)):0;
  return Math.hypot(local[0]-a[0]-dx*t,local[1]-a[1]-dy*t)<=radius;
 };
 return paths.some(path=>path.length&&(near(path[0],path[0])||path.slice(1).some((pt,j)=>near(path[j],pt))))||
  mark.filled===true&&supportsShapeFill(mark)&&isInsidePaths(paths,local);
}
function pickElementsAt(b,start,pad,strict=false,screen=null,first=false){
 const hits=[];
 const [x,y]=start,candidates=sceneFor(b).query([x-pad,y-pad,x+pad,y+pad]);
 for(let at=candidates.length-1;at>=0;at--){
  const {mark:m,index:i}=candidates[at];
  if(strict){if(hitsPaintedElement(b,m,start,screen)){hits.push({mark:m,index:i});if(first)return hits}continue}
  const local=untransformPoint(m.transform,start);
  if(m.shape===VECTOR_SHAPE){if(hitsVectorPath(ctx,m,b.w,b.h,local,pad))hits.push({mark:m,index:i});continue;}
  if(['text','image','group'].includes(m.kind)){
   if(inRect(local,localMarkRect(b,m),pad))hits.push({mark:m,index:i});
  }else{
   const radius=pad+markStrokeWidth(m,b.w,b.h)/2;
   const near=(a,z)=>{
    const dx=z[0]-a[0],dy=z[1]-a[1],d=dx*dx+dy*dy;
    const t=d?Math.max(0,Math.min(1,((local[0]-a[0])*dx+(local[1]-a[1])*dy)/d)):0;
    return Math.hypot(local[0]-a[0]-dx*t,local[1]-a[1]-dy*t)<=radius;
   };
   const paths=markPaths(m,b.w,b.h);
   const onStroke=paths.some(path=>path.length&&(near(path[0],path[0])||path.slice(1).some((pt,j)=>near(path[j],pt))));
   if(onStroke||m.filled===true&&supportsShapeFill(m)&&isInsidePaths(paths,local))hits.push({mark:m,index:i});
  }
 }
 if(showsOriginal(b)&&inRect(start,[0,0,b.w,b.h])&&(!strict||hitsPaintedElement(b,null,start)))hits.push({mark:null,index:-1});
 return hits;
}
const elementNames={pen:'筆畫',arrow:'箭頭',text:'文字',shape:'圖形',group:'群組'};
const shapeNames=new Map([...shapeCatalog,heavyDoubleArrow].map(({id,label})=>[id,label]));
function pickLabel(b,mark){
 if(!mark)return photoDisplayName(b.name);
 if(mark.kind==='image')return photoDisplayName(mark.name);
 if(typeof mark.name==='string'&&mark.name.trim())return mark.name.trim();
 if(mark.kind==='group')return elementNames.group;
 if(mark.kind==='text')return mark.text||elementNames.text;
 return mark.shape===VECTOR_SHAPE?'\u5411\u91cf\u8def\u5f91':mark.kind==='shape'?shapeNames.get(mark.shapeVariant??mark.shape)||'圖形':elementNames[mark.kind];
}
const groupList=el('div',undefined,'selected-element-list');
const selectionCount=el('div',undefined,'selection-count');
selectionCount.hidden=true;selectionCount.setAttribute('role','status');
const compactSelection=new URLSearchParams(location.search).get('bulkSelection')!=='0';
const selectionWindowThreshold=80;
groupList.hidden=true;groupList.setAttribute('role','group');groupList.setAttribute('aria-label','已選取元素清單');
const selectionListSlot=el('div',undefined,'canvas-selection-list-slot');
elementList.before(selectionListSlot);selectionListSlot.append(elementList,selectionCount,groupList);
function groupToolbarButton(id,label,action,path){
 const button=btn('',action,'icon-button group-tool');
 button.id=id;
 button.title=label;
 button.setAttribute('aria-label',label);
 button.innerHTML=toolIcon(path);
 button.hidden=true;
 return button;
}
const combineButton=groupToolbarButton('combineElements','\u5efa\u7acb\u7fa4\u7d44',combineSelectedElements,'M4 4h16v16H4z M8 12h8m-4-4v8');
const ungroupButton=groupToolbarButton('ungroupElements','\u53d6\u6d88\u7fa4\u7d44',ungroupSelection,'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5 M8 12h8');
const arrangeButton=groupToolbarButton('arrangeElements','排列元素',showElementArrangement,'M4 4v16 M8 5h6v5H8z M8 14h10v5H8z');
inkMenu.after(combineButton,ungroupButton,arrangeButton);
const joinGroupButton=btn('\u52a0\u5165\u7fa4\u7d44',showJoinGroup,'quiet');joinGroupButton.id='joinGroup';joinGroupButton.hidden=true;
const selectionActions=el('div',undefined,'selection-actions');
selectionActions.hidden=true;
selectionActions.append(joinGroupButton);groupList.before(selectionActions);
function syncGroupList(){
 pruneElementPreviews();
 const b=active(),inGroup=b&&groupModes(),checked=inGroup?checkedGroupEntries(b):[];
 const selected=new Set(checked.map(e=>e.mark)),items=[...checked];
 // A multi-selection is a cohort: turning off one row should not erase it from the list.
 const unselected=[];
 if(inGroup&&uncheckedGroup?.board===b)for(const mark of uncheckedGroup.marks){
  if(selected.has(mark)||!selectionKindMatches(mark,cohortFilter(b)))continue;
  const index=mark?b.marks.indexOf(mark):-1;
  if(mark?index>=0:showsOriginal(b))unselected.push({mark,index});
 }
 if(items.length+unselected.length>1||cohortFilter(b))items.push(...unselected);
 items.sort((a,b)=>b.index-a.index);
 groupList.hidden=!items.length;
 updateGroupActions(b);
 inkMenu.setAttribute('aria-label',colorEntries(b).length?'選取元素顏色':'筆色');
 const y=groupList.scrollTop,allLocked=checked.every(({mark})=>isElementLocked(b,mark));
 const windowed=compactSelection&&items.length>selectionWindowThreshold;
 selectionCount.hidden=!windowed&&!cohortFilter(b);
 if(!selectionCount.hidden)selectionCount.textContent='已選取 '+checked.length+' 個元素';
 groupList.onscroll=null;
 groupList.classList.toggle('selected-element-list-windowed',windowed);
 const createRow=entry=>{
  const checked=selected.has(entry.mark);
  const batchAction=remove=>actOnCheckedGroup(b,remove);
  return {
   label:pickLabel(b,entry.mark),checked,locked:isElementLocked(b,entry.mark),
   toggle:()=>toggleGroupElement(b,entry,true),onBatchAction:batchAction,
   attachPreview:slot=>observeElementPreview(slot,b,entry.mark),
   attachSwipe:(shell,button)=>enableRowSwipe(shell,button,dir=>batchAction(dir<0),()=>allLocked,()=>checked),
  };
 };
 const icons={closedLock:closedLockIcon,openLock:openLockIcon,trash:trashIcon};
 if(!windowed){
  groupList.style.removeProperty('grid-template-rows');
  renderSelectionList(groupList,items.map(createRow),allLocked,icons);
  groupList.scrollTop=y;return;
 }
 const height=44,gap=parseFloat(getComputedStyle(groupList).rowGap)||0,pitch=height+gap;
 groupList.style.gridTemplateRows='repeat('+items.length+', '+height+'px)';
 groupList.scrollTop=y;
 let previous='';
 const moveFocus=(rank,back)=>{
  const next=rank+(back?-1:1);if(next<0||next>=items.length)return false;
  const top=next*pitch;
  if(top<groupList.scrollTop)groupList.scrollTop=top;
  else if(top+height>groupList.scrollTop+groupList.clientHeight)groupList.scrollTop=top+height-groupList.clientHeight;
  update();
  groupList.querySelector('[data-selection-rank="'+next+'"] button')?.focus({preventScroll:true});
  return true;
 };
 const update=()=>{
  const first=Math.floor(groupList.scrollTop/pitch),start=Math.max(0,first-4);
  const end=Math.min(items.length,first+Math.ceil(groupList.clientHeight/pitch)+5);
  const focused=Number(document.activeElement?.closest('[data-selection-rank]')?.dataset.selectionRank);
  const pinned=Number.isInteger(focused)&&focused>=0&&focused<items.length&&(focused<start||focused>=end)?focused:null;
  const key=start+':'+end+':'+pinned;if(key===previous)return;previous=key;
  const ranks=Array.from({length:end-start},(_,i)=>i+start);
  if(pinned!==null){ranks.push(pinned);ranks.sort((a,b)=>a-b)}
  renderSelectionList(groupList,ranks.map(rank=>({...createRow(items[rank]),rank,moveFocus})),allLocked,icons);
  if(Number.isInteger(focused))groupList.querySelector('[data-selection-rank="'+focused+'"] button')?.focus({preventScroll:true});
 };
 groupList.onscroll=update;
 update();
}
function actOnCheckedGroup(b,remove){
 if(active()!==b||!groupModes())return;
 const checked=checkedGroupEntries(b),full=fullGroupEntries(b),filter=cohortFilter(b),targets=remove?checked.filter(({mark})=>!isElementLocked(b,mark)):checked;
 if(!targets.length)return;
 const lock=!checked.every(({mark})=>isElementLocked(b,mark)),base=targets.some(e=>e.index<0);
 const changes=targets.filter(e=>e.index>=0&&(remove||isElementLocked(b,e.mark)!==lock)).map(({mark,index})=>({index,before:mark,after:remove?null:{...mark,locked:lock}})).sort((a,b)=>a.index-b.index);
 const op={kind:'markChanges',board:b.id,changes,keepGroup:!remove};
 if(base&&remove){op.imageHidden={before:false,after:true};gateBApplyBoardField(b,'imageHidden',false,true)}
 if(base&&!remove&&isElementLocked(b,null)!==lock){op.objectLock={before:!lock,after:lock};gateBApplyBoardField(b,'imageObjectLocked',!lock,lock)}
 const removed=new Set(remove?targets.map(({mark})=>mark):[]),remaining=remove?checked.filter(({mark})=>!removed.has(mark)):[],retained=remove?full.filter(({mark})=>!removed.has(mark)):[];
 if(changes.length)b.marks=gateBChanges(b,changes,true);
 if(remove){const ranks=new Map(b.marks.map((mark,index)=>[mark,index]));selectedMarks={board:b,base:retained.some(e=>e.index<0)&&showsOriginal(b),indices:new Set(retained.filter(e=>e.mark&&ranks.has(e.mark)).map(e=>ranks.get(e.mark))),...(filter?{filter}:{})};}
 if(changes.length||op.imageHidden||op.objectLock){step(note,op);dirtySinceVersion=true;save()}
 refreshElementList();paintEditor(b);
 toast(remove?'已刪除 '+targets.length+' 個元素'+(remaining.length?'，保留已鎖定元素':''):lock?'已鎖定勾選元素':'已解鎖勾選元素');
}
function colorEntries(b){
 const target=mode==='text'?pickedText():currentElement(b)?.mark;
 const items=groupModes()?groupElements(b):target?[{mark:target,index:b.marks.indexOf(target)}]:[];
 return items.filter(({mark,index})=>index>=0&&movable(mark)&&[...leafMarks([mark])].some(m=>typeof m.color==='string'&&!m.locked));
}
function recolorMark(m,color){
 if(m.locked)return m;
 if(m.kind==='group'){
  const members=m.members.map(child=>recolorMark(child,color));
  return members.some((child,i)=>child!==m.members[i])?{...m,members}:m;
 }
 return typeof m.color==='string'&&m.color!==color?{...m,color}:m;
}
$('ink').addEventListener('change',e=>{
 const b=active(),color=e.currentTarget.value;
 if(mode==='text'&&inlineText?.board===b){
  inlineText.color=color;inlineText.field.style.caretColor=color;positionInlineText();return;
 }
 if(mode==='text')commitTextObjectDraft();
 const changes=colorEntries(b).map(({mark,index})=>({index,before:mark,after:recolorMark(mark,color)})).filter(x=>x.before!==x.after);
 if(!changes.length)return;
 gateBApplyProperties(b,changes);
 for(const {index,before,after} of changes){
  b.marks[index]=after;
  if(elementFocus?.mark===before)elementFocus={board:b,mark:after};
 }
 step(note,{kind:'markChanges',board:b.id,changes,keepGroup:true});
 dirtySinceVersion=true;
 if(pickedText())showTextObjects();
 refreshElementList();paintEditor(b);save();
});
function groupDepth(m){return m.kind==='group'?1+m.members.reduce((max,child)=>Math.max(max,groupDepth(child)),0):0}

const groupMatrix=[1,0,0,1,0,0];
function inverseGroupMatrix(value){
 const [a,b,c,d,e,f]=value,det=a*d-b*c;
 if(!Number.isFinite(det)||Math.abs(det)<1e-10)return null;
 const inverse=[d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det];
 return inverse.every(Number.isFinite)?inverse:null;
}
function inGroupCoordinates(mark,matrix){
 if(!matrix)return mark;
 const transform=composeTransforms(matrix,mark.transform??groupMatrix);
 return {...mark,transform};
}
function editableGroup(mark){
 return mark?.kind==='group'&&!mark.locked&&mark.members.length>0&&
  !mark.animation&&!mark.cuts?.length&&!mark.inkEffects?.length&&(!mark.transform||!!inverseGroupMatrix(mark.transform));
}
const groupModes=()=>mode==='multi'||mode==='move'&&!!selectedMarks&&selectedMarks.board===active();
function groupActionItems(b){
 if(!b)return [];
 if(groupModes())return groupElements(b);
 const entry=mode==='move'?currentElement(b):null;
 return entry&&!isElementLocked(b,entry.mark)?[{mark:entry.mark,index:entry.mark?b.marks.indexOf(entry.mark):-1}]:[];
}
function joinGroupTargets(b,items){
 if(!items.length)return [];
 return b.marks.filter(target=>editableGroup(target)&&
  items.some(item=>item.mark!==target)&&
  items.every(item=>item.mark===target||!item.mark||groupDepth(item.mark)<maxGroupDepth));
}
function updateGroupActions(b){
 const items=groupActionItems(b);
 combineButton.hidden=!groupModes()||items.length<2;
 arrangeButton.hidden=!groupModes()||items.filter(({mark})=>canArrangeElement(b,mark)).length<2;
 const candidate=items.length===1?items[0].mark:null;
 ungroupButton.hidden=candidate?.kind!=='group';
 ungroupButton.disabled=!editableGroup(candidate);
 ungroupButton.title=ungroupButton.disabled?'\u6709\u7fa4\u7d44\u7279\u6548\u3001\u906e\u7f69\u6216\u52d5\u756b\u6642\uff0c\u4e0d\u80fd\u5728\u4fdd\u6301\u5916\u89c0\u7684\u60c5\u6cc1\u4e0b\u53d6\u6d88\u7fa4\u7d44':ungroupButton.getAttribute('aria-label');
 joinGroupButton.hidden=!joinGroupTargets(b,items).length;
 selectionActions.hidden=joinGroupButton.hidden;
}
function commitGroupMarks(b,next,{promoteBase=false}={}){
 const dest={...b,asset:promoteBase?null:b.asset,marks:next};gateBBoardTransition(b,dest);
 changeBoards(note,()=>{
  if(promoteBase){b.canvasTitle??=boardTitle(b);b.asset=null;delete b._coreBaseLayerId;delete b.imageHidden;delete b.imageCuts;delete b.imageObjectLocked}
  b.marks=dest.marks;
 },{topologyBoard:b.id});
}
function ungroupSelection(){
 const b=active(),items=groupActionItems(b);
 if(items.length!==1||!editableGroup(items[0].mark))return;
 gateBBoardTransition(b,b);
 const {mark,index}=items[0],children=mark.members.map(child=>inGroupCoordinates(child,mark.transform));
 const next=b.marks.slice();next.splice(index,1,...children);
 elementFocus=null;
 commitGroupMarks(b,next);
 // The group no longer exists after commit; explicitly select the new top-level members.
 uncheckedGroup=null;
 selectedMarks={board:b,base:false,indices:new Set(children.map((_,i)=>index+i))};
 if(mode==='move')syncPickList();else refreshElementList();
 positionViewBox();
}
function showJoinGroup(){
 const b=active(),owner=note;
 const available=joinGroupTargets(b,groupActionItems(b));
 if(!available.length)return;
 const list=el('div',undefined,'layer-order-list');
 for(const target of available){
  const name=pickLabel(b,target);
  const row=btn('',()=>{
   if(note!==owner||active()!==b)return;
   const items=groupActionItems(b);
   if(!joinGroupTargets(b,items).includes(target))return;
   gateBBoardTransition(b,b);
   const index=b.marks.indexOf(target),inverse=target.transform?inverseGroupMatrix(target.transform):null;
   const sources=items.filter(({mark})=>mark!==target).sort((a,z)=>a.index-z.index);
   const inTarget=({mark})=>inGroupCoordinates(mark??gateBImplicitPhoto(b),inverse);
   const under=sources.filter(entry=>entry.index<index).map(inTarget);
   const over=sources.filter(entry=>entry.index>index).map(inTarget);
   const removed=new Set(sources.map(({mark})=>mark));
   const joined={...target,members:[...under,...target.members,...over]};
   const next=b.marks.filter(mark=>!removed.has(mark)).map(mark=>mark===target?joined:mark);
   const selected=next.indexOf(joined);
   dismissDialog();
   elementFocus=null;
   commitGroupMarks(b,next,{promoteBase:sources.some(entry=>entry.index<0)});
   if(groupModes())selectedMarks={board:b,indices:new Set([selected])};
   else selectElement(b,b.marks[selected]);
   if(mode==='move')syncPickList();else refreshElementList();
   positionViewBox();
  },'canvas-element-row');
  row.dataset.joinGroupIndex=String(b.marks.indexOf(target));
  row.append(listPreview(b,target),el('span',name+' '+(b.marks.indexOf(target)+1),'element-name'));
  list.append(row);
 }
 popBrowse('\u52a0\u5165\u7fa4\u7d44',list);
}
function combineSelectedElements(){
 const b=active(),owner=note,items=groupElements(b).slice().reverse();
 if(items.length<2)return;
 const selected=new Set(items.map(({index})=>index)),top=items.at(-1).index;
 gateBBoardTransition(b,b);
 const members=items.map(({mark})=>mark??gateBImplicitPhoto(b));
 if(members.some(m=>groupDepth(m)>=maxGroupDepth)){toast('合併層數已達上限');return}
 const combined={kind:'group',members};
 const dest={...b,asset:selected.has(-1)?null:b.asset,marks:b.marks.flatMap((m,index)=>index===top?[combined]:selected.has(index)?[]:[m])};
 gateBBoardTransition(b,dest);
 changeBoards(owner,()=>{
  if(selected.has(-1)){b.canvasTitle??=boardTitle(b);b.asset=null;delete b.imageHidden;delete b.imageCuts;delete b.imageObjectLocked}
  if(!dest.asset)delete b._coreBaseLayerId;
  b.marks=dest.marks;
 },{topologyBoard:b.id});
 elementFocus=null;
 selectedMarks={board:b,indices:new Set([b.marks.indexOf(combined)])};
 refreshElementList();positionViewBox();
}
function showOverlapOptions(g){
 const b=g.board;
 if(viewGesture!==g||active()!==b||mode!=='move'||dialog.open)return;
 viewGesture=null;strokeBounds=null;
 if(boardWorld.hasPointerCapture(g.pointer))boardWorld.releasePointerCapture(g.pointer);
 const list=el('div',undefined,'overlap-element-list');
 for(const {mark,index} of g.hits){
  const row=btn('',()=>{
   if(active()!==b||(index>=0?b.marks[index]!==mark:!showsOriginal(b)))return;
   dialog.close();selectElement(b,mark);syncPickList(true);positionViewBox();
  },'canvas-element-row');
  row.append(listPreview(b,mark),el('span',pickLabel(b,mark),'element-name'));
  if(isElementLocked(b,mark)){
   const lock=el('span',undefined,'element-lock-indicator');lock.innerHTML=closedLockIcon;row.append(lock);
   row.setAttribute('aria-description','已鎖定');
  }
  list.append(row);
 }
 popBrowse('選取重疊元素',list,btn('貼上',()=>pasteBox(true)));
}
function focusedElementRect(b){
 const focus=currentElement(b);if(!focus)return null;
 const m=focus.mark;
 if(!m)return showsOriginal(b)?visibleElementBounds(b,null):null;
 if(!b.marks.includes(m))return null;
 const visible=footprintFor(b,m);if(visible)return visible.bounds;
 const rect=markRect(b,m);
 if(!rect||['text','image','group'].includes(m.kind))return rect;
 const pad=markStrokeWidth(m,b.w,b.h)/2;
 return [rect[0]-pad,rect[1]-pad,rect[2]+pad,rect[3]+pad];
}
function focusElement(b,mark,row){
 if(active()!==b||!showsElementList())return;
 selectElement(b,mark);
 if(mode!=='text')selectedText=null;
 syncElementActions();
 const r=focusedElementRect(b);if(!r)return;
 for(const option of elementList.querySelectorAll('.canvas-element-row'))option.setAttribute('aria-pressed',String(option===row));
 enterFreePan(b,true);
 const s=boardScale(b);
 camera.x=(r[0]+r[2])/2-boardWorld.clientWidth/(2*s);
 camera.y=(r[1]+r[3])/2-boardWorld.clientHeight/(2*s);
 paintEditor(b,true);
 drawingStage.scrollIntoView({block:'nearest'});
}
let elementWindow=null;
// Keep the native scrollbar and DOM order, mounting just the visible uniform rows.
function windowElementList(indices,createRow,scroll){
 const nodes=new Map(),height=44,pitch=height+parseFloat(getComputedStyle(elementList).rowGap);
 elementList.style.gridTemplateRows='repeat('+indices.length+', '+height+'px)';
 elementList.style.overflowAnchor='none';
 const update=()=>{
  const first=Math.floor(elementList.scrollTop/pitch),start=Math.max(0,first-6);
  const end=Math.min(indices.length,first+Math.ceil(elementList.clientHeight/pitch)+7);
  for(const [i,node] of nodes){
   if(i>=start&&i<end||node.contains(document.activeElement))continue;
   node.remove();nodes.delete(i);
  }
  let next=elementList.firstElementChild;
  for(let i=start;i<end;i++){
   if(nodes.has(i))continue;
   const row=createRow(indices[i]);
   row.style.gridRowStart=String(i+1);
   while(next&&Number(next.style.gridRowStart)<i+1)next=next.nextElementSibling;
   elementList.insertBefore(row,next);nodes.set(i,row);
  }
  pruneElementPreviews();
 };
 elementList.replaceChildren();
 elementList.scrollTop=scroll;
 elementList.onscroll=update;
 elementWindow={focus(rank,tab=false,last=false){
  if(!indices.length||tab&&(rank<0||rank>=indices.length))return false;
  const index=Math.max(0,Math.min(rank,indices.length-1)),y=index*pitch;
  if(y<elementList.scrollTop||y+height>elementList.scrollTop+elementList.clientHeight){
   elementList.scrollTop=y<elementList.scrollTop?y:y+height-elementList.clientHeight;
   update();
  }else if(!nodes.has(index))update();
  const shell=nodes.get(index),control=(last&&shell?.querySelector('.image-row-rename:not(:disabled)'))||shell?.querySelector('.canvas-element-row');
  if(!control)return false;
  control.focus({preventScroll:!tab});
  return true;
 }};
 update();
}
function elementRowKey(e,row,action){
 const pos=Number(row.closest('.element-swipe-row').style.gridRowStart);
 if(pos&&e.key==='Tab'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
  const rename=row.closest('.element-swipe-row').querySelector('.image-row-rename:not(:disabled)');
  if(!e.shiftKey&&rename){e.preventDefault();rename.focus();return}
  if(elementWindow?.focus(pos-1+(e.shiftKey?-1:1),true,e.shiftKey))e.preventDefault();
  return;
 }
 if(!e.altKey||e.ctrlKey||e.metaKey||e.repeat||!['ArrowRight','ArrowLeft'].includes(e.key))return;
 e.preventDefault();
 const remove=e.key==='ArrowLeft';
 if(remove&&row.dataset.locked==='true')return;
 const rank=pos?pos-1:Array.from(elementList.querySelectorAll('.canvas-element-row')).indexOf(row);
 action(remove);
 if(elementWindow){elementWindow.focus(rank);return}
 const controls=elementList.querySelectorAll('.canvas-element-row');
 controls[Math.min(rank,controls.length-1)]?.focus({preventScroll:true});
}
function refreshElementList(appended=null){
 if(!appended)syncGroupList();
 syncSelectionFilterButtons();
 const b=active(),listMode=elementListMode(),show=!!b&&showsElementList();
 selectionListSlot.dataset.selecting=String(!!b&&['move','multi','select'].includes(mode));
 elementList.hidden=!show;
 arrowTool.setAttribute('aria-expanded',String(show&&['arrow','shape'].includes(mode)));
 penTool.setAttribute('aria-expanded',String(show&&mode==='pen'));
 imageTool.setAttribute('aria-expanded',String(show&&mode==='image'));
 if(!currentElement(b))elementFocus=null;
 syncElementActions();
 const windowed=!!elementWindow;
 const scroll=elementList.scrollTop;
 if(windowed){
  elementWindow=null;
  elementList.onscroll=null;
  elementList.style.removeProperty('grid-template-rows');
  elementList.style.removeProperty('overflow-anchor');
 }
 if(!show){if(elementList.childElementCount)elementList.replaceChildren();delete elementList.dataset.listKey;return}
 const listKey=b.id+':'+listMode;
 elementList.setAttribute('aria-label',listMode==='pen'?'筆畫清單':listMode==='image'?'圖片清單':listMode==='group'?'合併元素清單':listMode==='text'?'文字清單':'圖形與箭頭清單');
 const rows=[];
 const createRow=(mark,index)=>{
  const kind=mark?.kind??'image',name=pickLabel(b,mark);
  const row=btn('',()=>focusElement(b,mark,row),'canvas-element-row');
  const locked=isElementLocked(b,mark),shell=el('div',undefined,'element-swipe-row');
  row.dataset.elementKind=kind;row.dataset.locked=shell.dataset.locked=String(locked);
  row.setAttribute('aria-pressed',String(elementFocus?.mark===mark));
  const swatch=listPreview(b,mark);
  row.append(swatch,el('span',name,'element-name'));
  if(locked){
   const status=el('span',undefined,'element-lock-indicator');status.innerHTML=closedLockIcon;row.append(status);
  }else if(mark&&kind!=='image')row.append(el('span',mark.kind==='text'?'文字':String(index+1),'element-meta'));
  row.setAttribute('aria-description',locked?'已鎖定。右滑或按 Alt 加右方向鍵可解鎖。':'右滑鎖定、左滑刪除；鍵盤可按 Alt 加右或左方向鍵。');
  row.setAttribute('aria-keyshortcuts',locked?'Alt+ArrowRight':'Alt+ArrowRight Alt+ArrowLeft');
  row.onkeydown=e=>elementRowKey(e,row,remove=>elementAction(b,mark,remove));
  const [hint,trash]=makeSwipeHints(),face=el('div',undefined,'text-object-face');
  showSwipeLock(hint,locked);
  face.append(row);
  if(kind==='image'&&listMode==='image'){
   row.classList.add('photo-rename-space');
   const rename=btn('',()=>renameBoardItem(note,b,'image',mark),'quiet image-row-rename');
   rename.innerHTML=toolIcon('M4 20l5-1L20 8l-4-4L5 15l-1 5Zm10-14 4 4');
   rename.setAttribute('aria-label','改名：'+name);rename.title='改名';rename.disabled=locked;face.append(rename);
    rename.onkeydown=e=>{
     const rank=Number(shell.style.gridRowStart);
     if(!rank||e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
     if(elementWindow?.focus(rank-(e.shiftKey?1:0),true))e.preventDefault();
    };
  }
  shell.append(hint,trash,face);
  enableRowSwipe(shell,row,dir=>elementAction(b,mark,dir<0),()=>isElementLocked(b,mark));
  return shell;
 };
 const matches=m=>['pen','image','group','text'].includes(listMode)?m.kind===listMode:m.kind==='shape'||m.kind==='arrow';
 if(appended&&!windowed&&elementList.dataset.listKey===listKey&&elementList.childElementCount<80){
  if(matches(appended)){
   const y=elementList.scrollTop;
   elementList.querySelector('.element-empty')?.remove();
   elementList.prepend(createRow(appended,b.marks.length-1));elementList.scrollTop=y;
  }
  return;
 }
 elementList.dataset.listKey=listKey;
 if(mode==='move'){
  const picked=currentElement(b);
  if(picked)rows.push(createRow(picked.mark,picked.mark?b.marks.indexOf(picked.mark):-1));
 }else{
  const indices=[];
  for(let i=b.marks.length-1;i>=0;i--)if(matches(b.marks[i]))indices.push(i);
  if(listMode==='image'&&showsOriginal(b))indices.push(-1);
  const create=i=>createRow(i<0?null:b.marks[i],i);
  if(indices.length>80&&['pen','arrow','shape','image'].includes(listMode))return windowElementList(indices,create,scroll);
  for(const i of indices)rows.push(create(i));
 }
 elementList.replaceChildren(...(rows.length?rows:[el('p',listMode==='pen'?'尚無筆畫':listMode==='image'?'尚無圖片':listMode==='text'?'尚無文字':'尚無圖形或箭頭','element-empty')]));
 elementList.scrollTop=scroll;
}
function positionTransformHandles(b,items,preview,g){
 const bounds=selectionBounds(b,items,preview);
 const hide=()=>{rotationHandle.hidden=mirrorSelection.hidden=scaleHandle.hidden=cropHandle.hidden=duplicateHandle.hidden=deleteHandle.hidden=groupTransformFrame.hidden=true};
 endpointControls.forEach(button=>{button.hidden=true});
 if(!bounds||g?.type==='box'||canvasPinch||canvasTransfer){hide();return}
 const s=boardScale(b),world=boardWorld.getBoundingClientRect(),stage=drawingStage.getBoundingClientRect();
 const vx=stage.left-world.left+drawingStage.clientLeft,vy=stage.top-world.top+drawingStage.clientTop;
 const l=Math.max(0,vx),t=Math.max(0,vy),r=Math.min(boardWorld.clientWidth,vx+drawingStage.clientWidth),bottom=Math.min(boardWorld.clientHeight,vy+drawingStage.clientHeight);
 const [dx,dy]=g?.type==='move'&&g.delta?g.delta:[0,0],ox=parseFloat(canvas.style.left),oy=parseFloat(canvas.style.top);
 const x=ox+(bounds[0]+dx)*s-4,y=oy+(bounds[1]+dy)*s-4,right=ox+(bounds[2]+dx)*s+4,base=oy+(bounds[3]+dy)*s+4;
 if(right<l||x>r||base<t||y>bottom||r-l<44||bottom-t<44){if(!selectionRotation&&!selectionScale)hide();return}
 groupTransformFrame.hidden=items.length<2;
 if(items.length>=2)Object.assign(groupTransformFrame.style,{left:x+'px',top:y+'px',width:right-x+'px',height:base-y+'px'});
 const middle=(x+right)/2;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 const size=32,gap=3,half=size/2;
 function place(control,cx,cy,reach=half){
  const px=clamp(cx,l+reach,r-reach),py=clamp(cy,t+reach,bottom-reach);
  Object.assign(control.style,{left:px+'px',top:py+'px'});
  control.hidden=false;return [px,py];
 }
 const [rotateX,rotateY]=place(rotationHandle,middle,y-half-gap);
 const scaleHalf=22,apart=half+scaleHalf+gap;
 const scaleY=clamp(base,t+scaleHalf,bottom-scaleHalf);
 const safeX=(preferred,other,reach,distance)=>{
  const left=other-distance,right=other+distance;
  const legal=x=>x>=l+reach&&x<=r-reach;
  if(legal(preferred)&&Math.abs(preferred-other)>=distance)return preferred;
  return legal(right)&&(!legal(left)||preferred>=other)?right:legal(left)?left:preferred;
 };
 const scaleX=Math.abs(scaleY-rotateY)<apart?safeX(right,rotateX,scaleHalf,apart):right;
 const single=items.length===1?(preview?.get(items[0].mark)??items[0].mark):null;
 const ends=lineEnds(b,single),corners=orientedCorners(b,single);
 // On a tiny selection the scale knob must not cover a mark that can be toggled.
 const reach=scaleHalf+gap;
 const outsideX=right+reach<=r-scaleHalf?right+reach:x-reach>=l+scaleHalf?x-reach:scaleX;
 const outsideY=base+reach<=bottom-scaleHalf?base+reach:y-reach>=t+scaleHalf?y-reach:scaleY;
 const tiny=right-x<2*scaleHalf||base-y<2*scaleHalf||canvasNodeSession?.mark===single;
 const [sx,sy]=ends?(scaleHandle.hidden=true,[Infinity,Infinity]):tiny?place(scaleHandle,outsideX,outsideY,scaleHalf):corners?place(scaleHandle,ox+(corners[1][0]+dx)*s,oy+(corners[1][1]+dy)*s,scaleHalf):place(scaleHandle,scaleX,scaleY,scaleHalf);
 ends?.forEach(([ex,ey],i)=>{
  const button=endpointControls[i],px=ox+(ex+dx)*s,py=oy+(ey+dy)*s;
  if(px<l||px>r||py<t||py>bottom)return;
  Object.assign(button.style,{left:px+'px',top:py+'px'});button.hidden=false;
 });
 const photo=selectedPhoto(b);
 const actions=[mirrorSelection,duplicateHandle,deleteHandle];
 if(photo&&!isElementLocked(b,photo.mark))actions.push(cropHandle);
 for(const button of [mirrorSelection,cropHandle,duplicateHandle,deleteHandle])button.hidden=true;
 const step=size+gap,rowMin=t+half,rowMax=bottom-half;
 const blockers=[[rotateX,rotateY,step],[sx,sy,apart]];
 const preferredY=clamp(base+half+gap,rowMin,rowMax);
 function placeRow(buttons){
  const span=(buttons.length-1)*step,min=l+half,max=r-half-span;
  if(min>max)return false;
  const start=clamp(middle-span/2,min,max);
  // Try every centered row before shifting sideways to avoid another handle.
  const rows=[preferredY,base+half+gap,y-half-gap,rowMin,rowMax,...blockers.flatMap(([,y,d])=>[y-d,y+d])]
   .filter(cy=>cy>=rowMin&&cy<=rowMax).sort((a,b)=>rowRank(a)-rowRank(b)||Math.abs(a-preferredY)-Math.abs(b-preferredY));
  function rowRank(cy){return cy>=base+half?0:cy<=y-half?1:2}
  for(const centered of [true,false])for(const y of rows){
   const near=blockers.filter(([,by,d])=>Math.abs(y-by)<d);
   const candidates=centered?[start]:[min,max,...near.flatMap(([bx,,d])=>buttons.flatMap((_,i)=>[bx-d-i*step,bx+d-i*step]))];
   const x=candidates.filter(x=>x>=min&&x<=max&&buttons.every((_,i)=>near.every(([bx,,d])=>Math.abs(x+i*step-bx)>=d)))
    .sort((a,b)=>Math.abs(a-start)-Math.abs(b-start))[0];
   if(x===undefined)continue;
   buttons.forEach((button,i)=>{
    const [bx,by]=place(button,x+i*step,y);
    blockers.push([bx,by,step]);
   });
   return true;
  }
  return false;
 }
 // Keep the commands alongside the mirror; let crop wrap first on narrow canvases.
 if(!placeRow(actions)){
  const primary=actions.slice(0,3);
  if(!placeRow(primary))for(const button of primary)placeRow([button]);
  if(actions.length===4)placeRow([cropHandle]);
 }
}
function positionViewBox(){
 const b=active(),g=viewGesture;stretchView(b);
 imageTool.setAttribute('aria-label',!groupModes()&&selectedPhoto(b)?'編輯選取圖片':'畫布圖片');
 imageTool.title=imageTool.getAttribute('aria-label');
 const items=transformEntries(b),preview=selectionPreview(b);
 positionCanvasShapeEditor(b,items,g);positionTransformHandles(b,items,preview,g);placeRotationReadout();
 groupOutlines.replaceChildren();selectionSvg.replaceChildren();
 if(b&&groupModes()&&(!compactSelection||items.length<=selectionWindowThreshold)){
  const s=boardScale(b),delta=g?.type==='move'&&g.delta?g.delta:[0,0];
  const ox=parseFloat(canvas.style.left),oy=parseFloat(canvas.style.top);
  for(const {mark} of groupElements(b)){
   const m=preview?.get(mark)??mark;
   if(drawSelectionSilhouette(b,m,delta))continue;
   const r=visibleElementBounds(b,m);if(!r)continue;
   const [x,y,right,bottom]=r,node=el('div',undefined,'canvas-group-outline');
   const pad=m?.kind==="text"?0:3;
   Object.assign(node.style,{left:ox+(x+delta[0])*s-pad+"px",top:oy+(y+delta[1])*s-pad+"px",width:Math.max(1,(right-x)*s+2*pad)+"px",height:Math.max(1,(bottom-y)*s+2*pad)+"px"});
   groupOutlines.append(node);
  }
 }
 const focus=currentElement(b),resized=focus&&preview?.get(focus.mark);
 if(b&&focus?.mark&&g?.type!=='box'&&mode!=='text'&&drawSelectionSilhouette(b,resized??focus.mark,g?.type==='move'&&g.delta?g.delta:[0,0])){viewBox.hidden=true;return}
 const layer=resized?visibleElementBounds(b,resized):mode==='text'&&focus?.mark?.kind==='text'?null:focusedElementRect(b);
 const rect=g?.type==='box'&&g.board===b?twoPointRect(g.start,g.last):layer;
 if(!rect||(!layer&&g?.type!=='box'&&!['move','multi'].includes(mode)&&!stretchMode(mode))){viewBox.hidden=true;return}
 const s=boardScale(b),pad=g?.type==='box'||focus?.mark?.kind==='text'?0:4,delta=g?.type==='move'&&g.delta?g.delta:[0,0];
 const [x,y,right,bottom]=rect;
 viewBox.style.left=((camera?(x+delta[0]-camera.x)*s:parseFloat(canvas.style.left)+(x+delta[0])*s)-pad)+'px';
 viewBox.style.top=((camera?(y+delta[1]-camera.y)*s:parseFloat(canvas.style.top)+(y+delta[1])*s)-pad)+'px';
 viewBox.style.width=Math.max(1,(right-x)*s+pad*2)+'px';viewBox.style.height=Math.max(1,(bottom-y)*s+pad*2)+'px';
 viewBox.dataset.preview=String(g?.type==='box');
 viewBox.dataset.crossing=String(g?.type==='box'&&(g.stretch==='stretch-region'||!g.stretch&&isCrossingBox(g)));
 viewBox.hidden=false;
}
function viewPoint(b,r,e){return [(e.clientX-r.left)*b.w/r.width,(e.clientY-r.top)*b.h/r.height]}
function insideActiveMoveFrame(b,items,point,pad){
 if(!items.length)return false;
 if(items.length>1)return inRect(point,selectionBounds(b,items),pad);
 const mark=items[0].mark,outline=outlineGeometry(b,mark);
 if(outline&&!outline.box)return false; // Lines and circular/brush outlines are not rectangular drag frames.
 if(outline?.box){
  const stroke=mark.kind==='shape'?markStrokeWidth(mark,b.w,b.h)/2:0;
  return inRect(untransformPoint(mark.transform,point),localMarkRect(b,mark),pad+stroke);
 }
 const bounds=visibleElementBounds(b,mark);
 return inRect(point,bounds,pad);
}
function startViewGesture(...args){return watchCanvasLag("selection-start",()=>startViewGestureImpl(...args))}
let boxSelectRevision=0;
function startViewGestureImpl(b,e,forcePan=false){
 boxSelectRevision++;
 const r=canvasFrame(b);
 if(!(r.width>0&&r.height>0))return;
 e.preventDefault();boardWorld.setPointerCapture(e.pointerId);
 if(mode==='pan'||forcePan){
  enterFreePan(b,true);
  if(camera)viewGesture={type:'pan',board:b,x:e.clientX,y:e.clientY,left:camera.x,top:camera.y,scale:boardScale(b)};return;
 }
 const start=viewPoint(b,r,e),screen=[e.clientX,e.clientY];
 if(stretchMode(mode)){stretchSelection=null;viewGesture={type:'box',board:b,r,start,screen,last:start,stretch:mode};positionViewBox();return}
 const pad=6*b.w/r.width,scoped=currentElement(b);
 let hitsAtStart;
 const firstHit=()=>hitsAtStart??=pickElementsAt(b,start,pad,true,screen,true);
 // Paint is required for picking an unselected element; its active frame is a drag target.
 if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&['move','multi','select'].includes(mode)){
  const items=transformEntries(b),framePad=2*b.w/r.width;
  if(insideActiveMoveFrame(b,items,start,framePad)){
   const frameHit=firstHit()[0];
   if(!frameHit||!items.some(item=>item.index===frameHit.index)){
    const multiple=groupModes();
    freezeFit(b);strokeBounds=boardBounds;
    viewGesture={type:'move',board:b,r,start,indices:new Set(items.filter(item=>item.index>=0).map(item=>item.index)),base:items.some(item=>item.index<0),delta:null,frameGrab:true,frameHit,combined:multiple,marquee:multiple};
    return;
   }
  }
 }
 if(mode==='move'||mode==='multi'){
  const hits=firstHit(),top=hits[0];
  const isMulti=mode==='multi',mod=e.ctrlKey||e.metaKey||e.shiftKey;
  const hitsSelection=selectedMarks?.board===b&&top&&selectionKindMatches(top.mark,cohortFilter(b))&&(top.index<0?selectedMarks.base:selectedMarks.indices.has(top.index));
  if(!top||mod&&e.shiftKey){
   viewGesture={type:'box',board:b,r,start,screen,pad,last:start,picked:top,append:isMulti||mod,modified:mod,toggle:e.shiftKey&&e.pointerType!=='touch'};
   positionViewBox();return;
  }
  if(mod||isMulti&&(!hitsSelection||isElementLocked(b,top.mark))){
   viewGesture={type:'multiTap',board:b,r,start,screen,pad,picked:top,append:isMulti||mod,modified:mod,toggle:e.shiftKey&&e.pointerType!=='touch'};return;
  }
  if(hitsSelection&&!isElementLocked(b,top.mark)){
   freezeFit(b);strokeBounds=boardBounds;
   const moving=groupElements(b);
   viewGesture={type:'move',board:b,r,start,indices:new Set(moving.filter(e=>e.index>=0).map(e=>e.index)),base:moving.some(e=>e.index<0),delta:null,combined:true,multi:isMulti,picked:top};
   positionViewBox();return;
  }
  const scopedIndex=scoped?.mark?b.marks.indexOf(scoped.mark):-1;
  const picked=scoped&&scoped.mark!==top.mark&&hitsPaintedElement(b,scoped.mark,start,screen)?{mark:scoped.mark,index:scopedIndex}:top;
  selectElement(b,picked.mark);uncheckedGroup=null;syncPickList();positionViewBox();
  const locked=isElementLocked(b,picked.mark);
  if(!locked){freezeFit(b);strokeBounds=boardBounds}
  const g={type:locked?'pick':'move',board:b,r,start,indices:new Set(picked.index>=0?[picked.index]:[]),base:picked.index<0,delta:null,hits,picked,pointer:e.pointerId};
  viewGesture=g;
  if(mode==="move")g.hold=setTimeout(()=>{
   if(viewGesture!==g||active()!==b)return;
   g.hits=pickElementsAt(b,start,pad,true,screen);
   if(g.hits.length>1)showOverlapOptions(g);
  },430);
  return;
 }
 if(scoped){
  if(isElementLocked(b,scoped.mark)||!inRect(start,focusedElementRect(b),pad))return;
  freezeFit(b);strokeBounds=boardBounds;
  viewGesture={type:'move',board:b,r,start,indices:new Set(scoped.mark?[b.marks.indexOf(scoped.mark)]:[]),base:!scoped.mark,delta:null};
 }
}
function moveViewGesture(e,allowTransfer=true,panReleased=false){
 const g=viewGesture;if(!g)return;
 if(g.type==='pan'){camera.x=g.left+(g.x-e.clientX)/g.scale;camera.y=g.top+(g.y-e.clientY)/g.scale;schedulePan(panReleased);return}
 const p=viewPoint(g.board,g.r,e);
 const distance=Math.hypot(p[0]-g.start[0],p[1]-g.start[1])*g.r.width/g.board.w;
 if(distance>=3)clearTimeout(g.hold);
 if(g.type==='pick'){g.moved=distance>=6;return}
 if(g.type==='multiTap'){if(distance<6)return;g.type='box'}
 if(g.type==='box'){g.last=p;positionViewBox();return}
 const delta=[p[0]-g.start[0],p[1]-g.start[1]];
 if(!g.delta&&distance<3)return;
 if(allowTransfer&&maybeTransfer(e,g.board,g.start,g.indices,g.base))return;
 g.delta=delta;
 if(e.type==='pointermove'&&e.pointerId===pendingDragCursor){
  dragCursorPointer=e.pointerId;document.documentElement.dataset.dragCursor='active';
 }
 if(!allowTransfer||!queueHeavyMove(g))scheduleEditorPaint(g.board);
}
function groupSelectionSeed(b){
 const current=selectedMarks?.board===b?selectedMarks:null;
 if(current)return {board:b,indices:new Set(current.indices),base:current.base};
 const focus=currentElement(b);
 return {board:b,indices:new Set(focus?.mark?[b.marks.indexOf(focus.mark)]:[]),base:!!focus&&!focus.mark};
}
function addCanvasSelection(b,picked){
 if(!picked)return;
 if(isElementLocked(b,picked.mark)){toast('此元素已鎖定');return}
 selectedMarks=groupSelectionSeed(b);elementFocus=null;selectedText=null;
 toggleGroupElement(b,picked);refreshElementList();
}
function settleMovedBoard(b,{brushCommit=false,packCamera=false}={}){
 if(!useViewportTiles||b.marks.length<20||!b.marks.some(heavyStretchMark))return false;
 const owner=note,images=boardImage,marks=b.marks.slice(),rev=paintSeq;
 // A retained layout can be larger than the artwork. Only reuse an actual content measurement.
 const saved=lastSave,canReuse=useFrameBounds&&camera&&!brushCommit&&!b.baseEffectPreview&&!liveTransformEditing();
 const previous=boardBounds,measure=(canReuse&&cameraMeasure(b,images))||contentBounds(ctx,b);
 const keepMeasure=frame=>{
  if(!frame||!canReuse||saved!==lastSave)return;
  frame.measure=measure;frame.revision=rev;frame.saved=saved;
 };
 if(!camera&&previous&&(measure.x<previous.x||measure.y<previous.y||
    measure.x+measure.w>previous.x+previous.w||measure.y+measure.h>previous.y+previous.h))pinCanvasViewport(b);
 const view=camera,x=view?.x,y=view?.y,s=boardScale(b),density=s*(window.devicePixelRatio||1);
 const bounds=!camera&&previous&&measure.x>=previous.x&&measure.y>=previous.y&&
   measure.x+measure.w<=previous.x+previous.w&&measure.y+measure.h<=previous.y+previous.h?previous:measure;
 const visible=!!(density>1.001||overviewWithoutBase.has(b)||measure.x!==0||measure.y!==0||measure.w!==b.w||measure.h!==b.h);
 // Keep the last coherent drag frame on screen while the final pointer
 // position is rendered. Neither history nor PNG output depend on this frame.
 let region=visible?(camera?{x,y,w:boardWorld.clientWidth/s,h:boardWorld.clientHeight/s}:bounds):{x:0,y:0,w:b.w,h:b.h};
 if(visible&&camera&&density<.82&&region.w>0&&region.h>0){
  const pad=3/density,l=Math.max(region.x,measure.x-pad),t=Math.max(region.y,measure.y-pad);
  const right=Math.min(region.x+region.w,measure.x+measure.w+pad),bottom=Math.min(region.y+region.h,measure.y+measure.h+pad);
  if(right>l&&bottom>t)region={x:l,y:t,w:right-l,h:bottom-t};
 }
 const rasterDensity=visible?density:1;
 const current=()=>active()===b&&note===owner&&rev===paintSeq&&boardImage===images&&camera===view&&view?.x===x&&view?.y===y&&boardScale(b)===s&&
    b.marks.length===marks.length&&marks.every((mark,i)=>mark===b.marks[i]);
 const present=(source,transform)=>{
  cancelCameraRaster=null;
  if(!current())return;
  hidePanEdge();
  resetWholeScaleFrame();
  const surface=visible?overflowBoard:canvas;
  if(surface.width!==source.width)surface.width=source.width;
  if(surface.height!==source.height)surface.height=source.height;
  const g=surface.getContext('2d');g.resetTransform();g.clearRect(0,0,surface.width,surface.height);
  g.drawImage(source,0,0);g.setTransform(transform);
  boardBounds=bounds;lastLayoutKey=b.id+':'+b.w+'x'+b.h;
  overflowBoard.hidden=!visible;
  canvas.style.removeProperty('opacity');overflowBoard.style.removeProperty('visibility');
  if(visible)overviewWithoutBase.add(b);else overviewWithoutBase.delete(b);
  staticFrame={board:b,images,bounds,heavyStretch:true};
  expandedFrame=visible?{board:b,images,region,density,camera:!!camera,marksRef:b.marks}:null;
  layoutBoard(b);if(camera&&visible)positionCameraRaster(region,boardScale(b));
  if(fitBoard&&!camera&&lastFitBounds?.board===b&&currentInkFit(b)===lastFitBounds.tight){lastFitBounds.exact=staticFrame;lastFitBounds.scale=boardScale(b)}
  presentSettledBoard(b);
  warmPanEdge(b,images,expandedFrame,s);
 };
 const settleStart=canvasLagTrace?.activeNow()?performance.now():null;
 const recordSettle=()=>{if(settleStart!==null)canvasLagTrace.add('stretch-settle',settleStart,performance.now()-settleStart)};
 const cached=exactStretchFrame(b,images,region,rasterDensity);
 if(cached){
  editorQueue.cancelFor(b);resetEditorPreview();cancelCameraRaster?.();cancelCameraRaster=null;
  keepMeasure(cached);
  present(cached.surface,cached.transform);recordSettle();return true;
 }
 const viewportScene=useExactViewportCulling&&visible&&camera?sceneFor(b,true):null;
 const cancel=paintExpandedInSlices({...b,marks},images,region,rasterDensity,current,(source,transform)=>{
  if(!current())return;
  keepMeasure(rememberExactStretchFrame(b,images,region,rasterDensity,source,transform));
  present(source,transform);recordSettle();
 },{viewportScene,packCamera,packPlain:brushCommit&&new URLSearchParams(location.search).get("erasePack")!=="0"});
 if(!cancel)return false;
 editorQueue.cancelFor(b);resetEditorPreview();cancelCameraRaster?.();cancelCameraRaster=cancel;
 staticFrame=null;positionTextSelection();positionViewBox();return true;
}
function endViewGesture(e){return watchCanvasLag("gesture-release",()=>endViewGestureImpl(e))}
function endViewGestureImpl(e){
 const g=viewGesture;if(!g)return;
 const released=g.type==='pan'&&e.type==='pointerup'&&(e.clientX!==g.x||e.clientY!==g.y);
 // Pointerup uses the same guarded, sliced render job as navigation. Only
 // remove its idle delay; the final pointer position still gets sampled here.
 clearTimeout(g.hold);moveViewGesture(e,false,released);viewGesture=null;strokeBounds=null;
 if(heavyMovePreview?.g===g)releaseHeavyMove();
 const b=g.board;
 if(g.frameGrab&&!g.delta){
  if(g.frameHit){
   if(mode==='multi')addCanvasSelection(b,g.frameHit);
   else{selectElement(b,g.frameHit.mark);uncheckedGroup=null;syncPickList()}
  }
  positionViewBox();return;
 }
 if(g.type==='multiTap'||g.multi&&!g.delta){if(!g.moved)addCanvasSelection(b,g.picked);return}
 if(g.combined&&!g.delta||g.hits&&!g.delta){
  selectElement(b,g.picked.mark);uncheckedGroup=null;syncPickList(true);positionViewBox();return;
 }
 if(g.type==='box'){
  const rect=twoPointRect(g.start,g.last),[x,y,r,bt]=rect;
  if(g.stretch){
   if((r-x)*g.r.width/b.w>=4&&(bt-y)*g.r.height/b.h>=4){
    const screen=twoPointRect(g.screen,[e.clientX,e.clientY]);
    const items=stretchFrameItems(b,rect,g.stretch==='stretch-region'||isCrossingBox(g),screen);
    const frame=g.stretch==='stretch-region'?rect:selectionBounds(b,items);
    if(frame&&items.length){stretchSelection={board:b,mode:g.stretch,items,rect:frame};prepareStretchSelection(stretchSelection)}
   }
   positionViewBox();return;
  }
  if(Math.hypot(r-x,bt-y)*g.r.width/b.w<4){
   if(g.modified&&g.picked)addCanvasSelection(b,g.picked);
   else if(!g.append)keyboardClearSelection();
   positionViewBox();return;
  }
  const crossing=isCrossingBox(g),screenRect=g.screen?twoPointRect(g.screen,[e.clientX,e.clientY]):null;
  const result=g.append?groupSelectionSeed(b):{board:b,indices:new Set(),base:false};
  elementFocus=null;selectedText=null;
  if(!g.append)uncheckedGroup=null;
  const apply=(index,mark)=>{
   const wasSelected=index<0?result.base:result.indices.has(index);
   if(g.toggle&&wasSelected){
    if(index<0)result.base=false;
    else result.indices.delete(index);
    if(uncheckedGroup?.board!==b)uncheckedGroup={board:b,marks:new Set()};
    uncheckedGroup.marks.add(mark);
   }else{
    if(index<0)result.base=true;
    else result.indices.add(index);
    uncheckedGroup?.marks.delete(mark);
   }
  };
  const candidates=watchCanvasLag('selection-candidates',()=>sceneFor(b).query(rect));
  // Plain photos already use this cropped rectangle in visibleMarqueeMatches. Keep
  // the exact footprint path for every mixed, masked or transformed batch.
  const plainBatch=compactSelection&&candidates.every(({mark})=>mark?.kind==='image'&&!mark.transform&&!mark.cuts?.length&&!mark.stretchOps?.length);
  const accepts=({mark})=>movable(mark)&&(plainBatch?marqueeMatches(photoRect(mark,b.w,b.h),rect,crossing):visibleMarqueeMatches(b,mark,rect,crossing,screenRect));
  const finish=rows=>{
   watchCanvasLag('selection-apply',()=>{for(const {index,mark} of rows)apply(index,mark)});
   if(showsOriginal(b)&&!isElementLocked(b,null)&&visibleMarqueeMatches(b,null,rect,crossing))apply(-1,null);
   selectedMarks=result.base||result.indices.size||g.append&&uncheckedGroup?.marks.size?result:null;
   watchCanvasLag('selection-list',()=>refreshElementList());
   watchCanvasLag('selection-outlines',()=>positionViewBox());
  };
  if(compactSelection&&candidates.length>=128||candidates.length>=20&&candidates.some(({mark})=>usableStretchOps(mark)||mark.cuts?.length)){
   const token=++boxSelectRevision,owner=note,tool=mode,raster=boardImage,marks=b.marks.slice();
   const view=camera,vx=camera?.x,vy=camera?.y,scale=boardScale(b),rows=[],selectionAtStart=selectedMarks,focusAtStart=elementFocus;
   let index=0;
   const valid=()=>boxSelectRevision===token&&selectedMarks===selectionAtStart&&elementFocus===focusAtStart&&active()===b&&note===owner&&mode===tool&&boardImage===raster&&
      marks.length===b.marks.length&&marks.every((m,i)=>m===b.marks[i])&&view===camera&&vx===camera?.x&&vy===camera?.y&&scale===boardScale(b);
   const slice=()=>{
    if(!watchCanvasLag('selection-validity',valid))return;
    const start=performance.now();
    let count=0;
    watchCanvasLag('selection-exact-hits',()=>{
     do{const item=candidates[index++];if(accepts(item))rows.push(item)}while(index<candidates.length&&++count<(plainBatch?65536:compactSelection?512:4)&&performance.now()-start<5);
    });
    if(index<candidates.length)requestAnimationFrame(slice);
    else finish(rows);
   };
   positionViewBox();requestAnimationFrame(slice);return;
  }
  finish(watchCanvasLag('selection-exact-hits',()=>candidates.filter(accepts)));return;
 }
 if(g.type==='move'){
  if(g.delta&&g.base){
   const previous=selectedMarks;
   const original=boardContent(b,b)[0];
   gateBBoardTransition(b,b);
   const target=shiftMark(b,{...original,_coreLayerId:b._coreBaseLayerId},g.delta);
   const adjusted=b.marks.slice();for(const i of g.indices)adjusted[i]=shiftMark(b,adjusted[i],g.delta);
   const dest={...b,asset:null,marks:[target,...adjusted]};gateBBoardTransition(b,dest);
   changeBoards(note,()=>{
    delete b._coreBaseLayerId;
    b.canvasTitle??=boardTitle(b);b.asset=null;delete b.imageHidden;delete b.imageCuts;delete b.imageObjectLocked;
    b.marks=dest.marks;
   },{topologyBoard:b.id});
   if(g.multi||g.combined)selectedMarks={board:b,indices:new Set([0,...Array.from(previous?.indices??g.indices,i=>i+1)]),...(previous?.filter?{filter:previous.filter}:{})};
   else selectElement(b,target);
   if(mode==='move')syncPickList();else refreshElementList();positionViewBox();return;
  }
  if(g.delta){
   const changes=[...g.indices].sort((a,b)=>a-b).map(index=>{const before=b.marks[index];return {index,before,after:shiftMark(b,before,g.delta)}});
   gateBApplyProperties(b,changes);
   for(const {index,before,after} of changes){b.marks[index]=after;if(elementFocus?.mark===before)elementFocus={board:b,mark:after}}
   if(mode!=='move')refreshElementList();
   step(note,{kind:'markChanges',board:b.id,changes});dirtySinceVersion=true;save();
  }
  if(mode==='move')syncPickList(!g.delta);
  if(!g.delta){positionViewBox();return}
  const done=g.paintedMove;
  if(done&&done.delta.every((n,i)=>n===g.delta[i])&&done.images===boardImage&&done.scale===boardScale(b)&&
     done.camera===camera&&done.cameraX===camera?.x&&done.cameraY===camera?.y){
   editorQueue.cancelFor(b);resetEditorPreview();
   staticFrame={board:b,images:boardImage,bounds:done.bounds,heavyStretch:b.marks.some(heavyStretchMark)};
   expandedFrame=done.frame?{board:b,images:boardImage,...done.frame,camera:!!camera,marksRef:b.marks}:null;
   if(expandedFrame&&camera)positionCameraRaster(expandedFrame.region,done.scale);
   positionTextSelection();positionViewBox();presentSettledBoard(b);return;
  }
  if(!settleMovedBoard(b))paintEditor(b);
 }
}
function tabAt(e){
 return document.elementFromPoint(e.clientX,e.clientY)?.closest('#boards [data-board-id]');
}
function maybeTransfer(e,source,anchor,indices,base=false){
 if(note.boards.length<2)return false;
 boardbar.classList.add('transfer-dragging');
 const tab=tabAt(e);
 if(!tab||tab.dataset.boardId===source.id)return false;
 const selected=[...indices].sort((a,b)=>a-b).map(i=>source.marks[i]).filter(movable);
 const layers=base?[originalLayer(source),...selected]:selected;
 if(!layers.length||base&&isElementLocked(source,null))return false;
 const bounds=rectUnion(layers.map(m=>markRect(source,m)).filter(Boolean));
 if(!bounds)return false;
 const pad=layers.reduce((p,m)=>['image','text','group'].includes(m.kind)?p:Math.max(p,markStrokeWidth(m,source.w,source.h)),5);
 const [x,y,r,b]=bounds,region={x:x-pad,y:y-pad,w:Math.max(1,r-x+2*pad),h:Math.max(1,b-y+2*pad)};
 const ghost=el('canvas',undefined,'canvas-transfer-ghost');
 ghost.setAttribute('aria-hidden','true');
 const images={base:null,layers:new Map(boardImage?.layers??[])};
 if(base&&boardImage?.base&&!images.layers.has(source.asset))images.layers.set(source.asset,boardImage.base);
 paintExpanded(ghost,{...source,imageHidden:true,marks:layers},images,region);
 document.body.append(ghost);
 boardWorld.setPointerCapture(e.pointerId);
 canvasTransfer={owner:note,source,anchor,selected,layers,base,ghost,region,pointer:e.pointerId};
 viewGesture=null;dragText=null;strokeBounds=null;selectedText=null;selectedMarks=null;elementFocus=null;
 trackCanvasTransfer(e);
 return true;
}
function trackCanvasTransfer(e){
 const t=canvasTransfer;if(!t||note!==t.owner)return;
 const dest=tabAt(e)?.dataset.boardId;
 if(dest&&dest!==boardId){boardId=dest;boards();enterFreePan(active())}
 const scale=boardScale(active());
 const {x,y,w,h}=t.region;
 Object.assign(t.ghost.style,{left:e.clientX+(x-t.anchor[0])*scale+'px',top:e.clientY+(y-t.anchor[1])*scale+'px',
  width:w*scale+'px',height:h*scale+'px'});
}
function clearCanvasTransfer(){
 const t=canvasTransfer;if(!t)return;
 canvasTransfer=null;t.ghost.remove();boardbar.classList.remove('transfer-dragging');
 if(boardWorld.hasPointerCapture(t.pointer))boardWorld.releasePointerCapture(t.pointer);
 return t;
}
function cancelCanvasTransfer(){
 boardbar.classList.remove('transfer-dragging');
 const t=clearCanvasTransfer();if(!t||note!==t.owner)return;
 boardId=t.source.id;boards();
}
function finishCanvasTransfer(e){
 const t=canvasTransfer,target=active();
 const hit=document.elementFromPoint(e.clientX,e.clientY);
 if(!t||note!==t.owner||!target||target===t.source||!drawingStage.contains(hit)){cancelCanvasTransfer();return}
 const {source,base,selected,layers,anchor}=t;
 if(!note.boards.includes(source)||(base&&(!showsOriginal(source)||isElementLocked(source,null)))||
  selected.some(m=>!source.marks.includes(m)||!movable(m))){cancelCanvasTransfer();return}
 const [x,y]=viewPoint(target,canvasFrame(target),e);
 gateBReserve(note.boards);gateBBoardTransition(source,source);gateBBoardTransition(target,target);
 const moved=layers.map((m,index)=>rebaseLayer(base&&index===0?{...m,_coreLayerId:source._coreBaseLayerId}:m,source,target,x-anchor[0],y-anchor[1]));
 clearCanvasTransfer();
 const before=copyBoards(note),removed=new Set(selected);
 const src={...source,asset:base?null:source.asset,marks:source.marks.filter(m=>!removed.has(m))};
 const dst={...target,marks:[...target.marks,...moved]};
 gateBBoardTransition(source,src);gateBBoardTransition(target,dst);
 if(base){delete source._coreBaseLayerId;source.canvasTitle??=boardTitle(source);source.asset=null;delete source.imageCuts;delete source.imageHidden;delete source.imageObjectLocked}
 source.marks=src.marks;
 target.marks=dst.marks;
 if(mode==='move'&&moved.length===1)selectElement(target,moved[0]);
 else if(['move','multi'].includes(mode))selectedMarks={board:target,indices:new Set(moved.map((_,i)=>target.marks.length-moved.length+i))};
 step(note,{kind:'boards',before,after:copyBoards(note),transfer:{from:source.id,to:target.id},topologyBoards:[source.id,target.id]});
 dirtySinceVersion=true;boards();save().catch(()=>toast('變更尚未儲存'));
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&canvasTransfer){e.preventDefault();cancelCanvasTransfer()}
});
function affineMaskToLocal(cut,matrix){
 if(!matrix)return cut;
 const o=untransformPoint(matrix,[0,0]),x=untransformPoint(matrix,[1,0]),y=untransformPoint(matrix,[0,1]);
 return stretchCutMask(cut,[x[0]-o[0],x[1]-o[1],y[0]-o[0],y[1]-o[1],...o]);
}
function cutInMarkSpace(mark,cut,eraser=true){
 const ops=eraser&&usableStretchOps(mark);
 if(ops)return {...affineMaskToLocal(cut,mark.transform),afterStretch:ops.length};
 return mark.transform?{...cut,points:cut.points.map(p=>untransformPoint(mark.transform,p))}:cut;
}
function eraseEffectsPreview(g,live=false){
 const preview=new Map();
 for(const [mark,track] of g.photoTracks){
  if(!track.runs.length)continue;
  const layer=live?photoEffectPreviewMark(track):null;
  preview.set(mark,layer??{...track.initial,photoEffects:[...(track.initial.photoEffects??[]),...track.runs]});
 }
 for(const i of g.indices){
  const mark=g.board.marks[i];
  preview.set(mark,{...mark,inkEffects:[...(mark.inkEffects||[]),{...cutInMarkSpace(mark,g.cut,false),kind:g.effectKind}]});
 }
 return preview;
}
// Clip each segment to an image's padded local crop. A fast input sample
// can cross an entire image, and a re-entry must not connect across a gap.
function clipPhotoSegment(a,b,rect,pad){
 let enter=0,exit=1;
 for(let axis=0;axis<2;axis++){
  const lo=rect[axis]-pad,hi=rect[axis+2]+pad,d=b[axis]-a[axis];
  if(!d){if(a[axis]<lo||a[axis]>hi)return null;continue}
  const u=(lo-a[axis])/d,v=(hi-a[axis])/d;
  enter=Math.max(enter,Math.min(u,v));exit=Math.min(exit,Math.max(u,v));
  if(enter>exit)return null;
 }
 return [enter,exit];
}
function photoEffectAt(e,g,input=e){
 const b=g.board;
 if(active()!==b||mode!=='erase'||b.imageLocked!==false)return;
 const p=viewPoint(b,g.r,e),prior=g.photoLast??p;
 g.photoLast=p;
 const pad=g.radius,segment=twoPointRect(prior,p),bounds=segment.map((v,i)=>v+(i<2?-pad:pad));
 const candidates=g.index.query(bounds).filter(({mark})=>mark.kind==='image');
 if(showsOriginal(b))candidates.push({mark:null,index:-1});
 let added=false;
 for(const item of candidates){
  const {mark}=item;
  if((g.scoped&&g.scoped.mark!==mark)||isElementLocked(b,mark))continue;
  const track=g.photoTracks.get(mark);
  const initial=track?.initial??mark??originalLayer(b);
  const from=untransformPoint(initial.transform,prior),to=untransformPoint(initial.transform,p);
  const localPad=initial.transform?Math.max(pad,Math.hypot(...untransformPoint(initial.transform,[p[0]+pad,p[1]]).map((v,i)=>v-to[i])),Math.hypot(...untransformPoint(initial.transform,[p[0],p[1]+pad]).map((v,i)=>v-to[i]))):pad;
  const clip=clipPhotoSegment(from,to,photoRect(initial,b.w,b.h),localPad);
  if(!clip)continue;
  const [x,y,right,bottom]=track?.rect??photoRect(initial,b.w,b.h,true),w=right-x,h=bottom-y;
  if(!(w>0&&h>0))continue;
  const warped=!!(initial.photoEdit?.perspectiveX||initial.photoEdit?.perspectiveY);
  const sourcePoint=t=>{
   const raw=[(from[0]+(to[0]-from[0])*t-x)/w,(from[1]+(to[1]-from[1])*t-y)/h];
   const q=warped?unwarpPhotoPoint(initial.photoEdit,raw):raw;
   return q?.every(n=>Number.isFinite(n)&&Math.abs(n)<=1000)?q:null;
  };
  const [enter,exit]=clip,mid=(enter+exit)/2;
  const first=sourcePoint(enter)??sourcePoint(mid),last=sourcePoint(exit)??sourcePoint(mid);
  if(!first&&!last)continue;
  const sourceImage=track?.sourceImage??(mark?boardImage?.layers.get(initial.asset):boardImage?.base);
  const state=track??{item,initial,sourceImage,rect:[x,y,right,bottom],radius:Math.min(16,localPad/w),runs:[],count:0,tail:null};
  let run=enter===0&&state.tail===prior?state.runs.at(-1):null;
  if(!run){
   if((initial.photoEffects?.length??0)+state.runs.length>=256||state.count>=2500)continue;
   run={kind:g.effectKind,radius:state.radius,points:[]};
   state.runs.push(run);g.photoTracks.set(mark,state);
  }
  state.tail=exit===1&&sourcePoint(1)?p:null;
  let changed=false;
  for(const q of run.points.length?[last??first]:[first??last,last??first]){
   const prev=run.points.at(-1);
   if(state.count>=2500||prev&&Math.hypot((q[0]-prev[0])*w,(q[1]-prev[1])*h)<.75)continue;
   run.points.push(q);state.count++;changed=true;
  }
  if(!changed)continue;
  added=true;
  const at=t=>[prior[0]+(p[0]-prior[0])*t,prior[1]+(p[1]-prior[1])*t];
  const ar=sourceImage?sourceImage.naturalWidth/sourceImage.naturalHeight:w/h;
  const pixels=state.radius*Math.max(w,h*ar);
  const dirty=warped?transformRect(initial.transform,[x-pixels,y-pixels,right+pixels,bottom+pixels]):expandEraseRect(twoPointRect(at(enter),at(exit)),Math.max(pad,pixels*(initial.transform?Math.max(1,Math.hypot(...initial.transform.slice(0,4))):1)));
  g.dirty=g.dirty?rectUnion([g.dirty,dirty]):dirty;
 }
 if(added){globalThis.hiresProbe?.photoSample?.(input,e);scheduleEffectPreview(g)}
}
const repaintErasePatch=createPatchPainter();
const useHeldEraseSlices=new URLSearchParams(location.search).get("heldErase")!=="0";
function photoEffectPreviewMark(track){
 if(!track.runs.length||!track.sourceImage)return null;
 // The filter depends on the photo and brush size, not the pointer path.
 track.effectRaster??=preparePhotoEffect(track.sourceImage,track.initial.photoEdit,track.runs[0]);
 return {...track.initial,livePhotoEffect:{raster:track.effectRaster,effects:track.runs}};
}
function scheduleEffectPreview(g){
 if(!g.frame)g.frame=requestAnimationFrame(()=>previewEffectPatch(g));
}
function previewEffectPatch(g){
 g.frame=0;
 if(eraseGesture!==g||active()!==g.board||!g.dirty)return;
 const probe=g.photoTracks.size&&globalThis.hiresProbe?.photoSubmit,start=probe?performance.now():0;
 const b=g.board,bounds=g.dirty,marks=eraseEffectsPreview(g,true),base=marks.get(null);
 const prepare=probe?performance.now()-start:0;
 g.dirty=null;staticFrame=null;
 const preview=base?{...b,baseEffectPreview:base}:b;
 const query=rect=>g.index.query(rect).map(({mark})=>marks.get(mark)??mark);
 if(!overviewWithoutBase.has(b)||overflowBoard.hidden)repaintErasePatch(ctx,preview,boardImage,bounds,query);
 if(!overflowBoard.hidden){if(layerPatch){expandedFrame=null;layerPatch.clear()}repaintErasePatch(overflowBoard.getContext('2d'),preview,boardImage,bounds,query)}
 presentLiveMosaic(g);
 if(probe)probe('drag',prepare,performance.now()-start-prepare);
 if(commitTextureMode==='prewarm'&&!g.photoPrimeQueued&&!camera&&overflowBoard.hidden&&g.photoTracks.size===1){
  const track=g.photoTracks.values().next().value;
  if(track.effectRaster&&!track.initial.photoEdit?.perspectiveX&&!track.initial.photoEdit?.perspectiveY){
   g.photoPrimeQueued=true;
   setTimeout(()=>{if(eraseGesture===g&&active()===b&&g.photoTracks.size===1)primeCommittedPhotoWorker(track.sourceImage,track.initial.photoEdit,ms=>{
    effectWorkerCount('Primed');globalThis.hiresProbe?.photoPrime?.(ms);
   })},0);
  }
 }
}
const expandEraseRect=([l,t,r,b],d)=>[l-d,t-d,r+d,b+d];
// A disk entirely covering a conservative paint rectangle leaves no foreground pixels.
function fullyCut(bounds,cut,gridScale){
 if(!bounds||!(gridScale>0))return false;
 const radius=cut.radius-2/gridScale;
 if(!(radius>0))return false;
 const [l,t,r,b]=bounds,halfW=(r-l)/2,halfH=(b-t)/2;
 if(halfW*halfW+halfH*halfH>=radius*radius)return false;
 const x=(l+r)/2,y=(t+b)/2;
 return cut.points.some(([u,v])=>{
  const dx=Math.abs(u-x)+halfW,dy=Math.abs(v-y)+halfH;
  return dx*dx+dy*dy<=radius*radius;
 });
}
function canSliceBrush(g){
 return g.style==='brush'&&camera&&!overflowBoard.hidden&&overflowBoard.style.visibility!=='hidden'&&isHeavyInteractive(g.board);
}
const useInlineHeldErase = new URLSearchParams(location.search).get("heldEraseLead")!=="0";
function queueHeldErasePatch(g,preview,bounds,query){
 if(!useHeldEraseSlices||g.noHeldEraseSlice||!canSliceBrush(g)||g.indices.size<2||boardImage?.base&&!preview.imageHidden)return false;
 const b=g.board,owner=note,view=camera,images=boardImage,revision=paintSeq,target=overflowBoard;
 const ctx=target.getContext('2d'),t=ctx.getTransform(),width=target.width,height=target.height,cx=view.x,cy=view.y;
 const current=()=>{
  if(eraseGesture!==g||active()!==b||note!==owner||boardImage!==images||camera!==view||view.x!==cx||view.y!==cy||
     paintSeq!==revision||target.width!==width||target.height!==height||target.hidden)return false;
  const m=ctx.getTransform();return m.a===t.a&&m.d===t.d&&m.e===t.e&&m.f===t.f&&!m.b&&!m.c;
 };
 const job=queueExactErasePatch(ctx,preview,images,bounds,query,current,(patch,left,top,w,h)=>{
  g.cancelBrushRaster=null;
  if(!current())return;
  ctx.save();try{ctx.resetTransform();ctx.clearRect(left,top,w,h);ctx.drawImage(patch,0,0,w,h,left,top,w,h)}finally{ctx.restore()}
  if(g.dirty&&!g.frame)g.frame=requestAnimationFrame(()=>previewErase(g));
 },()=>{
  g.cancelBrushRaster=null;
  if(eraseGesture!==g||active()!==b||note!==owner)return;
  g.noHeldEraseSlice=true;
  g.dirty=g.dirty?rectUnion([g.dirty,bounds]):bounds;
  if(!g.frame)g.frame=requestAnimationFrame(()=>previewErase(g));
 },useInlineHeldErase);
 if(!job)return false;
 g.cancelBrushRaster=job;g.progressiveBrush=true;overviewWithoutBase.add(b);expandedFrame=null;
 cancelHeavyCamera();cancelCameraRaster?.();cancelCameraRaster=null;
 return true;
}


function queueBrushRaster(g,preview,bounds,query){
 if(!canSliceBrush(g))return false;
 const b=g.board,owner=note,view=camera,images=boardImage,revision=paintSeq,target=overflowBoard;
 const ctx=target.getContext('2d'),t=ctx.getTransform(),width=target.width,height=target.height;
 if(!(t.a>0&&t.d===t.a&&!t.b&&!t.c))return false;
 const [x,y,r,z]=bounds,scale=t.a;
 const left=Math.max(0,Math.floor(x*scale+t.e)-3),top=Math.max(0,Math.floor(y*scale+t.f)-3);
 const right=Math.min(width,Math.ceil(r*scale+t.e)+3),bottom=Math.min(height,Math.ceil(z*scale+t.f)+3);
 const w=right-left,h=bottom-top;
 if(!(w>0&&h>0))return true;
 if(w*h*4>24*1024*1024||Math.max(w,h)>4096)return false;
 const area={x:(left-t.e)/scale,y:(top-t.f)/scale,w:w/scale,h:h/scale};
 const rect=[area.x,area.y,area.x+area.w,area.y+area.h],marks=query(rect,scale);
 const cx=view.x,cy=view.y;
 const current=()=>{
  if(eraseGesture!==g||active()!==b||note!==owner||boardImage!==images||camera!==view||view.x!==cx||view.y!==cy||
     paintSeq!==revision||target.width!==width||target.height!==height||target.hidden)return false;
  const m=ctx.getTransform();
  return m.a===t.a&&m.d===t.d&&m.e===t.e&&m.f===t.f&&!m.b&&!m.c;
 };
 const outside=rect[0]>=b.w||rect[2]<=0||rect[1]>=b.h||rect[3]<=0;
 const job=paintExpandedInSlices({...preview,imageHidden:outside||preview.imageHidden,marks},images,area,scale,current,
  (patch)=>{
   g.cancelBrushRaster=null;if(!current())return;
   ctx.save();ctx.resetTransform();ctx.clearRect(left,top,w,h);ctx.drawImage(patch,0,0,w,h,left,top,w,h);ctx.restore();
   if(g.dirty&&!g.frame)g.frame=requestAnimationFrame(()=>previewErase(g));
  },{fastPreview:true});
 if(!job)return false;
 g.cancelBrushRaster=job;g.progressiveBrush=true;overviewWithoutBase.add(b);expandedFrame=null;
 cancelHeavyCamera();cancelCameraRaster?.();cancelCameraRaster=null;
 return true;
}

function previewErase(g){return watchCanvasLag("erase-preview",()=>previewEraseImpl(g))}
function previewEraseImpl(g){
 g.frame=0;
 if(eraseGesture!==g||active()!==g.board||!g.dirty||g.cancelBrushRaster)return;
 boardPresenter?.invalidate();
 const b=g.board,bounds=g.dirty;g.dirty=null;staticFrame=null;
 const restore=g.style==='restore',partial=g.style==='brush';
 const preview={...b,
  imageCuts:g.image?(restore?restoreCuts(b.imageCuts,g.restoreTargets.get(null).found,g.cut):partial?[...(b.imageCuts||[]),g.cut]:b.imageCuts):b.imageCuts,
  imageHidden:b.imageHidden||(g.image&&!partial&&!restore)};
 const liveCut=useHeldEraseSlices&&partial&&g.indices.size>=2?{...g.cut,points:g.cut.points.slice()}:g.cut;
 const masked=new Map();
 const query=(rect,gridScale)=>g.index.query(rect).flatMap(({mark,index,bounds})=>{
  if(!g.indices.has(index))return [mark];
  if(restore){
   if(!masked.has(mark))masked.set(mark,restoredLayer(g,mark));
   return [masked.get(mark)];
  }
  if(!partial||(mark.kind==='shape'&&!mark.transform&&fullyCut(bounds,g.cut,gridScale)))return [];
  if(!masked.has(mark))masked.set(mark,{...mark,cuts:[...(mark.cuts||[]),cutInMarkSpace(mark,liveCut)]});
  return [masked.get(mark)];
 });
 // Paint the presented surface first; hidden document pixels can be rebuilt on demand.
 if(queueHeldErasePatch(g,preview,bounds,query)||queueBrushRaster(g,preview,bounds,query))return;
 const onlyVisible=!!(camera&&!overflowBoard.hidden&&isHeavyInteractive(b));
 if(onlyVisible)overviewWithoutBase.add(b);
 if(!onlyVisible&&(!overviewWithoutBase.has(b)||overflowBoard.hidden))repaintErasePatch(ctx,preview,boardImage,bounds,query);
 if(!overflowBoard.hidden){if(layerPatch){expandedFrame=null;layerPatch.clear()}repaintErasePatch(overflowBoard.getContext('2d'),preview,boardImage,bounds,query)}
}
function eraseAt(e){
 const g=eraseGesture;if(!g||g.board!==active()||(g.style==='object'&&(g.image||g.photo)))return;
 if(g.style==='restore'){sampleRestore(g,e);return}
 if(expandedIdle){clearTimeout(expandedIdle);expandedIdle=0}
 const point=[e.clientX-g.r.left,e.clientY-g.r.top],start=g.last||point;
 const length=Math.hypot(point[0]-start[0],point[1]-start[1]);
 if(g.last&&length<.25)return;
 if(g.cut.points.length>=5000)return;
 g.last=point;
 const world=p=>[p[0]*g.board.w/g.r.width,p[1]*g.board.h/g.r.height];
 const current=world(point),segment=twoPointRect(world(start),current);
 g.cut.points.push(current);
 g.pathBounds=g.pathBounds?rectUnion([g.pathBounds,segment]):segment;
 const addDirty=rect=>{g.dirty=g.dirty?rectUnion([g.dirty,rect]):rect};
 const addMark=(i,mark,paintBounds)=>{
  g.indices.add(i);
  if(g.style==='brush'){
   const t=mark.transform,scale=t?Math.max(1,Math.hypot(t[0],t[2]),Math.hypot(t[1],t[3])):1;
   const reach=g.cut.radius*scale;
   g.cutReach=Math.max(g.cutReach||0,reach);
   // The earlier path may become active for a newly touched element, but never outside its paint bounds.
   const path=expandEraseRect(g.pathBounds,reach);
   const dirty=paintBounds?[Math.max(path[0],paintBounds[0]),Math.max(path[1],paintBounds[1]),Math.min(path[2],paintBounds[2]),Math.min(path[3],paintBounds[3])]:path;
   if(dirty[2]>=dirty[0]&&dirty[3]>=dirty[1])addDirty(dirty);
  }else{
   const a=boardBounds;
   addDirty(scenePaintBounds(ctx,g.board,mark)??[a.x,a.y,a.x+a.w,a.y+a.h]);
  }
 };
 const n=Math.max(1,Math.ceil(length/Math.max(1,Math.min(5,g.brush/2))));
 const samples=Array.from({length:n+1},(_,i)=>[start[0]+(point[0]-start[0])*i/n,start[1]+(point[1]-start[1])*i/n]);
 const d2=(x,y,a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.min(1,Math.max(0,((x-a[0])*dx+(y-a[1])*dy)/den)):0;
  return (x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2;
 };
 let changed=false,foregroundHit=false,photoIndex=null;
 const reachX=(g.brush+2)*g.board.w/g.r.width,reachY=(g.brush+2)*g.board.h/g.r.height;
 const box=[Math.min(start[0],point[0])*g.board.w/g.r.width-reachX,Math.min(start[1],point[1])*g.board.h/g.r.height-reachY,
  Math.max(start[0],point[0])*g.board.w/g.r.width+reachX,Math.max(start[1],point[1])*g.board.h/g.r.height+reachY];
 for(const {mark,index:i,bounds} of g.index.query(box)){
  if(g.indices.has(i)||(g.style==='brush'&&(mark.locked===true||eraserProtected(g.board,mark))))continue;
  if(!g.targets.has(i))g.targets.set(i,g.targetFor(mark));
  const target=g.targets.get(i);if(!target)continue;
  const reach=g.brush+Math.max(1,(target.width||0)/2);
  const hits=(a,b)=>samples.some(([x,y])=>d2(x,y,a,b)<=reach*reach);
  const hit=target.footprint? samples.some(([x,y])=>{const [u,v]=world([x,y]);return target.footprint.intersectsDisk(u,v,g.cut.radius);}):target.rect?samples.some(([x,y])=>{
   const [l,t,r,b]=target.rect,dx=Math.max(l-x,0,x-r),dy=Math.max(t-y,0,y-b);
   return dx*dx+dy*dy<=g.brush*g.brush;
  }):target.paths.some(p=>p.length&&(hits(p[0],p[0])||p.slice(1).some((q,j)=>hits(p[j],q))))||target.filled&&samples.some(p=>isInsidePaths(target.paths,p));
  if(hit){
   if(target.photo&&g.style==='object'){photoIndex=i;continue}
   foregroundHit=true;
   if(!target.protected){addMark(i,mark,bounds);changed=true}
  }
 }
 if(g.style==='object'&&!foregroundHit&&!g.indices.size&&photoIndex!==null){
  foregroundHit=true;
  if(!g.targets.get(photoIndex).protected){addMark(photoIndex,g.board.marks[photoIndex]);changed=true;g.photo=true}
 }
 // In object mode, a stroke that has already hit an annotation never falls through to the photo.
 if(g.allowImage&&!g.image&&(g.style==='brush'||(!foregroundHit&&!g.indices.size))&&samples.some(([x,y])=>{
  const dx=x<0?-x:Math.max(0,x-g.r.width),dy=y<0?-y:Math.max(0,y-g.r.height);
  return dx*dx+dy*dy<g.brush*g.brush;
 })){
  g.image=true;changed=true;
  addDirty(g.style==='brush'?expandEraseRect(g.pathBounds,g.cut.radius):[0,0,g.board.w,g.board.h]);
 }
 if(g.style==='brush'&&(g.indices.size||g.image))addDirty(expandEraseRect(segment,Math.max(g.cutReach||0,g.cut.radius)));
 if(g.effectKind){
  if(changed||g.indices.size)scheduleEffectPreview(g);
 }else if((changed||g.dirty)&&!g.frame)g.frame=requestAnimationFrame(()=>previewErase(g));
}
const zoomOut=btn('−',()=>zoomBoard(-1)),zoomIn=btn('+',()=>zoomBoard(1));
zoomOut.setAttribute('aria-label','縮小畫布');zoomIn.setAttribute('aria-label','放大畫布');
const zoomReadout=el('output','100%'),zoomFit=btn('符合全部',()=>{
 const b=active();if(!b)return;
 beginFitAll(b);
});
zoomFit.title='縮放到全部元素';
const activeFullscreen=()=>document.fullscreenElement??document.webkitFullscreenElement;
const fullscreenRoot=document.documentElement;
let appFullscreen=false,fullscreenPending=false,normalCanvasView=null,fullscreenTap=null;
let fullscreenResizeFrame=0,fullscreenViewport=null;
function measureFullscreenViewport(){
 return [drawingStage.clientWidth,drawingStage.clientHeight,window.devicePixelRatio].join(':');
}
function queueFullscreenResize(){
 if(!appFullscreen||fullscreenResizeFrame)return;
 fullscreenResizeFrame=requestAnimationFrame(()=>{
  fullscreenResizeFrame=0;
  const b=active();if(!appFullscreen||!b||!drawingStage.clientWidth||!drawingStage.clientHeight)return;
  const next=measureFullscreenViewport();
  if(next===fullscreenViewport)return;
  fullscreenViewport=next;
  // A change to the viewport should not invalidate the document raster.
  paintEditor(b,true,true);
 });
}
function setAppFullscreen(on){
 if(appFullscreen===on)return;
 if(fullscreenResizeFrame)cancelAnimationFrame(fullscreenResizeFrame);
 fullscreenResizeFrame=0;fullscreenViewport=null;
 const restoreBoard=!on&&normalCanvasView.board===active();
 if(on){
  normalCanvasView={board:active(),key:lastLayoutKey,bounds:boardBounds,fit:fitBoard,zoom:zoomFactor,camera,
   scrollX:drawingStage.scrollLeft,scrollY:drawingStage.scrollTop,pageY:window.scrollY};
  camera=null;fitBoard=true;zoomFactor=1;drawingStage.classList.remove('free-pan');
 }else{
  if(restoreBoard){
   const v=normalCanvasView;
   camera=v.camera;zoomFactor=v.zoom;fitBoard=v.fit;boardBounds=v.bounds;lastLayoutKey=v.key;
   drawingStage.classList.toggle('free-pan',!!camera);
  }else resetBoardNavigation();
 }
 if(!on){panFrames.clear();displayedPanFrame=null;viewportPainter.setBudget(12*1024*1024);}
 appFullscreen=on;fullscreenRoot.classList.toggle('app-fullscreen',on);
 for(const {sync} of fullscreenBars)sync();
 fullscreenTap=null;
 syncFullscreenButton();paintEditor();
 if(on)fullscreenViewport=measureFullscreenViewport();
 drawingStage.scrollTo(restoreBoard?normalCanvasView.scrollX:0,restoreBoard?normalCanvasView.scrollY:0);
 if(!on){window.scrollTo(0,normalCanvasView.pageY);normalCanvasView=null}
 (on?canvas:fullscreenButton).focus({preventScroll:true});
}
const fullscreenButton=btn('',async()=>{
 if(fullscreenPending)return;
 if(appFullscreen&&!activeFullscreen()){setAppFullscreen(false);return}
 fullscreenPending=true;
 const leaving=!!activeFullscreen();
 try{
  if(leaving){
   const exit=document.exitFullscreen??document.webkitExitFullscreen;
   if(!exit)throw Error('Fullscreen exit unavailable');
   await exit.call(document);
  }else{
   const enter=fullscreenRoot.requestFullscreen??fullscreenRoot.webkitRequestFullscreen;
   if(!enter)throw Error('Fullscreen unavailable');
   await enter.call(fullscreenRoot);
   if(note&&activeFullscreen())setAppFullscreen(true);
  }
 }catch{
  if(leaving)toast('無法退出全螢幕');
  else if(note)setAppFullscreen(true);
 }finally{fullscreenPending=false}
},'icon-button quiet');
fullscreenButton.id='canvasFullscreen';
function blankFullscreenPoint(e){
 const b=active();if(!b||(!boardSurface(e)&&e.target!==drawingStage))return null;
 const frame=canvasFrame(b);if(!frame.width)return null;
 const p=viewPoint(b,frame,e),inside=inRect(p,[0,0,b.w,b.h]);
 // Inside the artwork, editing taps still make dots, shapes or text.
 if(inside&&['pen','arrow','shape','text','erase'].includes(mode))return null;
 return pickElementsAt(b,p,5*b.w/frame.width).length?null:{inside};
}
drawingStage.addEventListener('pointerdown',e=>{
 if(!appFullscreen||!e.isPrimary||e.button!==0||dialog.open||spacePan||e.target.closest?.('.selection-handle'))return;
 const blank=blankFullscreenPoint(e);
 fullscreenTap=blank?{id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),outside:!blank.inside}:null;
},true);
document.addEventListener('pointermove',e=>{
 const g=fullscreenTap;
 if(g?.id===e.pointerId&&Math.hypot(g.x-e.clientX,g.y-e.clientY)>8)fullscreenTap=null;
},true);
document.addEventListener('pointercancel',e=>{if(fullscreenTap?.id===e.pointerId)fullscreenTap=null},true);
drawingStage.addEventListener('pointerup',e=>{
 const g=fullscreenTap;
 if(g?.id!==e.pointerId)return;
 fullscreenTap=null;
 if(!appFullscreen||performance.now()-g.at>350||Math.hypot(g.x-e.clientX,g.y-e.clientY)>8)return;
 if(g.outside&&(stroke||eraseGesture||textTap)){
  // A brief tap in the fullscreen margin is navigation, not a new mark.
  const deselect=eraseGesture&&isEraseTap(eraseGesture,e);
  textTap=null;boardWorld.onpointercancel(e);if(deselect)clearElement();
  e.preventDefault();e.stopImmediatePropagation();
 }
},true);
function syncFullscreenButton(){
 const on=appFullscreen||!!activeFullscreen();
 const name=on?'退出全螢幕':'全螢幕';
 fullscreenButton.title=name;fullscreenButton.setAttribute('aria-label',name);
 fullscreenButton.setAttribute('aria-pressed',String(on));
 fullscreenButton.innerHTML=toolIcon(on?'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6':'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6');
}
let nativeCanvasFullscreen=false;
function onCanvasFullscreenChange(){
 if(activeFullscreen()===fullscreenRoot&&note){nativeCanvasFullscreen=true;setAppFullscreen(true)}
 else if(nativeCanvasFullscreen){nativeCanvasFullscreen=false;setAppFullscreen(false)}
 else syncFullscreenButton();
}
document.addEventListener('fullscreenchange',onCanvasFullscreenChange);
document.addEventListener('webkitfullscreenchange',onCanvasFullscreenChange);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&appFullscreen&&!activeFullscreen()&&!dialog.open&&!e.defaultPrevented){e.preventDefault();setAppFullscreen(false)}
});
syncFullscreenButton();
const zoomTools=el('div',undefined,'canvas-zoom');zoomTools.setAttribute('role','group');zoomTools.setAttribute('aria-label','畫布操作');
const compactButton=(button,path)=>{
 const label=el('span',button.textContent,'toolbar-word');
 const icon=el('span',undefined,'toolbar-compact-icon');icon.innerHTML=toolIcon(path);
 button.replaceChildren(icon,label);
};
zoomOut.id='zoomOut';zoomIn.id='zoomIn';zoomFit.id='zoomFit';
zoomFit.setAttribute('aria-label','符合全部');
photoTool.setAttribute('aria-label','新增圖片');
compactButton(photoTool,'M3 7h12v13H3z M4 17l4-4 3 3 3-3 M6 10h.01 M19 4v8 M15 8h8');
compactButton(zoomFit,'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M8 9h8v6H8z');
const boardMenuTool=$('boardMenu'),boardMenuName=el('span',undefined,'current-board-name');
boardMenuTool.innerHTML=toolIcon('M3 8h14v13H3z M7 5V3h14v13h-2 M4 18l4-4 3 3 3-3 2 2 M7 11h.01');
boardMenuTool.append(boardMenuName);
boardMenuTool.setAttribute('aria-haspopup','dialog');
zoomTools.append(photoTool,boardMenuTool,$('editSteps'),zoomOut,zoomReadout,zoomIn,zoomFit,fullscreenButton);drawingStage.before(zoomTools);
const fullscreenBars=[];
function makeFullscreenBarMovable(bar,key,name){
 const storageKey='notee-fullscreen-bar-'+key;
 let saved=null,gesture=null;
 try{
  const point=JSON.parse(localStorage.getItem(storageKey));
  if(point&&Number.isFinite(point.x)&&Number.isFinite(point.y))saved=point;
 }catch{}
 const grip=btn('',()=>{},'fullscreen-grip');
 grip.title=name;grip.setAttribute('aria-label',name);
 grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown ArrowLeft ArrowRight Home');
 grip.innerHTML='<span aria-hidden="true"></span>';
 bar.prepend(grip);
 const update=point=>{
  const {width,height}=bar.getBoundingClientRect();
  const limit=(value,min,max)=>Math.max(min,Math.min(Math.max(min,max),value));
  const pad=name=>parseFloat(getComputedStyle(grip)[name])||0;
  const x=limit(point.x,6+pad('scrollMarginLeft'),innerWidth-width-6-pad('scrollMarginRight'));
  const y=limit(point.y,(key==='canvas'?6:23)+pad('scrollMarginTop'),innerHeight-height-(key==='canvas'?23:6)-pad('scrollMarginBottom'));
  bar.style.setProperty('--floating-x',x+'px');
  bar.style.setProperty('--floating-y',y+'px');
  bar.classList.add('floating-moved');
  return {x,y};
 };
 const clear=()=>bar.classList.remove('floating-moved');
 const sync=()=>{if(appFullscreen&&(gesture?.point||saved))update(gesture?.point??saved);else clear()};
 const save=point=>{
  saved=point;
  try{if(point)localStorage.setItem(storageKey,JSON.stringify(point));else localStorage.removeItem(storageKey)}catch{}
 };
 const raise=()=>{for(const other of fullscreenBars)other.bar.classList.toggle('floating-raised',other.bar===bar)};
 const dragTarget=e=>{
  // Touch adjustment may target a nearby button even when the finger lands
  // in toolbar padding. Use the actual coordinate for touch blank hit testing.
  const hit=e.pointerType==='touch'?document.elementFromPoint(e.clientX,e.clientY):e.target;
  if(!hit||!bar.contains(hit))return null;
  if(grip.contains(hit))return 'grip';
  return hit.closest?.('button,input,select,textarea,a,output,[contenteditable],[role=button],[role=slider],[role=combobox]')?null:'blank';
 };
 bar.addEventListener('pointerdown',e=>{
  if(!appFullscreen||!e.isPrimary||e.button!==0||gesture)return;
  const target=dragTarget(e);if(!target)return;
  const r=bar.getBoundingClientRect(),fromGrip=target==='grip';
  gesture={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top,startX:e.clientX,startY:e.clientY,fromGrip};
  if(!fromGrip){e.preventDefault();e.stopPropagation()}
  bar.setPointerCapture(e.pointerId);raise();
 },true);
 bar.addEventListener('pointermove',e=>{
  if(gesture?.id!==e.pointerId)return;
  if(!gesture.point&&!gesture.fromGrip&&Math.hypot(e.clientX-gesture.startX,e.clientY-gesture.startY)<2)return;
  bar.classList.add('floating-dragging');
  gesture.point=update({x:e.clientX-gesture.x,y:e.clientY-gesture.y});
 });
 const end=(e,commit)=>{
  if(gesture?.id!==e.pointerId)return;
  if(commit&&gesture.point)save(gesture.point);
  gesture=null;bar.classList.remove('floating-dragging');sync();
 };
 bar.addEventListener('pointerup',e=>end(e,true));
 bar.addEventListener('pointercancel',e=>end(e,false));
 bar.addEventListener('lostpointercapture',e=>end(e,false));
 grip.onkeydown=e=>{
  if(!appFullscreen)return;
  if(e.key==='Home'){e.preventDefault();save(null);sync();return}
  const axis={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!axis)return;
  e.preventDefault();raise();
  const r=bar.getBoundingClientRect(),step=e.shiftKey?1:12;
  save(update({x:r.left+axis[0]*step,y:r.top+axis[1]*step}));
 };
 fullscreenBars.push({bar,sync:()=>{gesture=null;bar.classList.remove('floating-dragging');sync()}});
 new ResizeObserver(sync).observe(bar);
 window.addEventListener('resize',sync);
}
makeFullscreenBarMovable(zoomTools,'canvas','移動畫布工具列');
makeFullscreenBarMovable($('inkMenu').parentElement,'draw','移動繪圖工具列');
const useStableStageExtent=new URLSearchParams(location.search).get('selectionRepaint')!=='0';
if(new URLSearchParams(location.search).get('perf')==='1')document.documentElement.dataset.noteeBuild='v239-stable-photo-sampling';
// Scale is a function of the layout box, not of the scrollbar that zoom itself creates.
// Keep actual client dimensions for viewport clipping, scroll and placement.
function boardScale(b,factor=zoomFactor,fitted=fitBoard){
 const width=useStableStageExtent?drawingStage.offsetWidth-2*drawingStage.clientLeft:drawingStage.clientWidth;
 const height=useStableStageExtent?drawingStage.offsetHeight-2*drawingStage.clientTop:drawingStage.clientHeight;
 const w=Math.max(1,width-(appFullscreen?20:72));
 const h=Math.max(1,appFullscreen?height-78:window.innerHeight*.60-60);
 const a=(stroke||eraseGesture||viewGesture?.type==='move')&&strokeBounds?strokeBounds:(currentInkFit(b)??boardBounds);
 const limit=appFullscreen?5:1,base=Math.min(limit,w/b.w,h/b.h);
 return fitted&&a?Math.min(limit,w/a.w,h/a.h):base*factor;
}
// Zoom in document-pixel units, not just multiples of the fitted view.
// Limit the view to 100 screen CSS pixels per document pixel.
const maxViewportZoom=b=>100/boardScale(b,1,false);
// Fit All may legitimately be smaller than 1%; allow zooming in from that
// fit without jumping, but never manually zoom it out even farther.
const minViewportZoom=(b,from)=>Math.min(from,.01/boardScale(b,1,false));
function clampViewportZoom(b,factor,from=zoomFactor){
 return Math.min(maxViewportZoom(b),Math.max(minViewportZoom(b,from),Number.isFinite(factor)?factor:from));
}
function viewportZoomLabel(scale){
 const p=scale*100;
 return p<.1?'<0.1%':p<1?p.toFixed(1)+'%':Math.round(p)+'%';
}
function freezeFit(b){
 if(!fitBoard)return;
 // A tight visible fit may have shifted the origin; preserve it when editing resumes.
 if(currentInkFit(b)&&pinCanvasViewport(b))return;
 const scale=boardScale(b);fitBoard=false;zoomFactor=1;zoomFactor=scale/boardScale(b);
}
function zoomBoard(direction){
 const b=active();if(!b)return;
 cancelFitAllJob();
 const oldScale=boardScale(b);
 // At high magnification allocate a raster for the visible area, not the zoomed board.
 const growsPastDocumentPixels=direction>0&&oldScale*1.25*(window.devicePixelRatio||1)>1.001;
 if(camera||currentInkFit(b)||growsPastDocumentPixels||Math.max(boardBounds?.w||0,boardBounds?.h||0)*oldScale*1.25>20000){
  enterFreePan(b,true);
  if(!camera)return;
  const w=boardWorld.clientWidth,h=boardWorld.clientHeight;
  zoomFactor=clampViewportZoom(b,zoomFactor*1.25**direction);
  const s=boardScale(b);
  camera.x+=w/2*(1/oldScale-1/s);camera.y+=h/2*(1/oldScale-1/s);
  paintEditor(b,true);return;
 }
 const w=Math.max(1,boardWorld.offsetWidth),h=Math.max(1,boardWorld.offsetHeight);
 const x=(drawingStage.scrollLeft+drawingStage.clientWidth/2)/w;
 const y=(drawingStage.scrollTop+drawingStage.clientHeight/2)/h;
 const reference=oldScale/boardScale(b,1,false);
 fitBoard=false;
 zoomFactor=clampViewportZoom(b,reference*1.25**direction,reference);
 paintEditor(b,true);
 drawingStage.scrollLeft=x*boardWorld.offsetWidth-drawingStage.clientWidth/2;
 drawingStage.scrollTop=y*boardWorld.offsetHeight-drawingStage.clientHeight/2;
}
function layoutBoard(b,placement=null){
 const a=boardBounds,inkFit=currentInkFit(b),basis=(stroke||eraseGesture||viewGesture?.type==='move')&&strokeBounds?strokeBounds:(inkFit??a),s=boardScale(b),pad=28,d=inlineText?.board===b?inlineText:null;
 boardWorld.classList.toggle('fit-visible-ink',!!inkFit);
 let left=basis.x*s,top=basis.y*s,right=(basis.x+basis.w)*s,bottom=(basis.y+basis.h)*s;
 if(d){
  const box=draftBox(d,s);
  left=Math.min(left,box.x);top=Math.min(top,box.y);
  right=Math.max(right,box.x+box.width);bottom=Math.max(bottom,box.y+40);
 }
 const available=Math.max(1,drawingStage.clientWidth-(appFullscreen?0:12));
 const width=camera?available:Math.max(available,right-left+(appFullscreen?0:pad*2));
 const height=appFullscreen?Math.max(drawingStage.clientHeight,camera?0:bottom-top):camera?Math.min(camera.height,Math.max(180,window.innerHeight*.66-14)):bottom-top+pad*2;
 const ox=camera?-camera.x*s:(width-(right-left))/2-left;
 const oy=camera?-camera.y*s:appFullscreen?Math.max(0,(height-58-(bottom-top))/2)-top:pad-top;
 boardWorld.style.width=width+'px';boardWorld.style.height=height+'px';
 const phase=v=>((v%14)+14)%14;
 boardWorld.style.backgroundPosition=camera&&!placement?phase(ox)+'px '+phase(oy)+'px':'';
 canvas.style.width=b.w*s+'px';canvas.style.height=b.h*s+'px';
 canvas.style.left=(placement?0:ox)+'px';canvas.style.top=(placement?0:oy)+'px';
 canvas.style.transform=placement?'translate3d('+ox+'px,'+oy+'px,0)':'';
 overflowBoard.style.left=(camera?0:ox+a.x*s)+'px';overflowBoard.style.top=(camera?0:oy+a.y*s)+'px';
 overflowBoard.style.transform=placement?'translate3d('+placement.left+'px,'+placement.top+'px,0)':'';
 overflowBoard.style.width=(placement?placement.width:camera?boardWorld.clientWidth:a.w*s)+'px';
 overflowBoard.style.height=(placement?placement.height:camera?boardWorld.clientHeight:a.h*s)+'px';
 zoomReadout.value=viewportZoomLabel(s);
 zoomFit.setAttribute('aria-pressed',String(fitBoard));
 const reference=s/boardScale(b,1,false);
 zoomOut.disabled=s<=.01||reference<=minViewportZoom(b,reference);
 zoomIn.disabled=reference>=maxViewportZoom(b)-1e-8;
 placeInlineText();positionTextSelection();positionViewBox();
}
window.addEventListener('resize',()=>{
 if(appFullscreen){queueFullscreenResize();return}
 if(!fullscreenPending&&active()&&drawingStage.clientWidth)paintEditor();
});
const textTargetsLayer=el('div',undefined,'canvas-text-targets');textTargetsLayer.hidden=true;
const textTargets=new Map();
const selectionBox=btn('',e=>{if(!e.detail&&pickedText())revealTextRow(selectedText.index)},'text-selection');
selectionBox.id='selectedCanvasText';selectionBox.hidden=true;
boardWorld.append(textTargetsLayer,selectionBox);
selectionBox.onkeydown=e=>{
 if(e.key==='Escape'){selectedText=null;showTextObjects()}
};
function bindTextPointer(source,pickIndex){
 let down=null;
 source.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||inlineText)return;
  const i=pickIndex(),b=active(),before=b?.marks[i];
  if(mode!=='text'||before?.kind!=='text')return;
  down={id:e.pointerId,i,x:e.clientX,y:e.clientY};
  if(before.locked===true)return;
  const r=canvasFrame();if(!r.width||!r.height)return;
  freezeFit(b);e.preventDefault();source.setPointerCapture(e.pointerId);
  selectElement(b,before);selectedText={board:b.id,index:i};
  dragText={b,i,source,before,preview:before,px:e.clientX,py:e.clientY,r};
  positionTextSelection();
 };
 source.onpointermove=e=>{
  const d=dragText;if(!d||d.source!==source||!source.hasPointerCapture(e.pointerId))return;
  if(!d.dragged&&Math.hypot(e.clientX-d.px,e.clientY-d.py)<6)return;
  d.dragged=true;
  if(maybeTransfer(e,d.b,viewPoint(d.b,d.r,{clientX:d.px,clientY:d.py}),new Set([d.i])))return;
  d.preview=shiftMark(d.b,d.before,[(e.clientX-d.px)*d.b.w/d.r.width,(e.clientY-d.py)*d.b.h/d.r.height]);
  scheduleEditorPaint(d.b);
 };
 const finish=(e,commit)=>{
  if(down?.id!==e.pointerId)return;
  const start=down;down=null;
  const d=dragText?.source===source?dragText:null;
  if(!canvasTransfer)boardbar.classList.remove('transfer-dragging');
  if(d){
   dragText=null;
   if(commit&&d.dragged&&d.preview.points[0].some((v,i)=>Math.abs(v-d.before.points[0][i])>.00001))
    recordReplacement(d.b,d.i,d.before,d.preview);
   paintEditor();positionTextSelection();
  }
  if(commit&&!d?.dragged&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<6)revealTextRow(start.i);
 };
 source.onpointerup=e=>finish(e,true);
 source.onpointercancel=e=>finish(e,false);
 source.onlostpointercapture=e=>finish(e,false);
}
bindTextPointer(selectionBox,()=>selectedText?.index);
function positionInlineText(){
 const d=inlineText;if(d&&d.board===active())paintEditor(d.board);
}
function draftBox(d,s){
 const b=d.board,px=markSize(d.format,b.w,b.h)*s,measured=textMetrics(ctx,b,{...d.format,text:d.field.value}).width*s;
 return {px,width:Math.max(48,Math.min(drawingStage.clientWidth-4,measured+24)),x:d.x*b.w*s-9,y:d.y*b.h*s-Math.max(0,(40-px)/2)};
}
function placeInlineText(){
 const d=inlineText;if(!d||d.board!==active())return;
 const box=draftBox(d,boardScale(d.board));
 d.panel.style.width=box.width+'px';d.field.style.font=textFontStyle(d.format,d.board.w,d.board.h,boardScale(d.board));
 d.panel.style.left=(parseFloat(canvas.style.left)+box.x)+'px';
 d.panel.style.top=(parseFloat(canvas.style.top)+box.y)+'px';
}
function inlineMark(board){
 const d=inlineText;if(!d||d.board!==board)return;
 const text=d.field.value.trim();if(!text)return;
 return {kind:'text',objectId:d.objectId,color:d.color,points:[[d.x,d.y]],text,...d.format};
}
function finishInlineText(commit=true){
 const d=inlineText;if(!d)return;
 const mark=commit?inlineMark(d.board):null;
 inlineText=null;d.panel.remove();
 if(note!==d.owner||active()!==d.board)return;
 if(mark){
  d.board.marks=gateBMarks(d.board.marks,[...d.board.marks,mark]);step(note,{kind:'mark',board:d.board.id,mark});
  dirtySinceVersion=true;save();
 }
 paintEditor(d.board);showTextObjects();
}
function startInlineText(anchor){
 if(inlineText){inlineText.field.focus({preventScroll:true});return}
 const b=active();if(!b)return;
 commitTextObjectDraft();
 elementFocus=null;selectedText=null;selectedMarks=null;setMode('text');freezeFit(b);
 const panel=el('div',undefined,'inline-canvas-text'),field=el('input');
 field.type='text';field.maxLength=80;field.setAttribute('aria-label','圖片上的文字');
 field.enterKeyHint='done';
 field.onblur=()=>{if(inlineText?.field===field&&formattingDraft!==inlineText)finishInlineText(true)};
 const color=$('ink').value;field.style.caretColor=color;
 panel.append(field);
 inlineText={owner:note,board:b,panel,field,color,format:{...textFormatDefaults},objectId:id(),x:anchor[0],y:anchor[1]};
 boardWorld.append(panel);positionInlineText();showTextObjects();field.focus({preventScroll:true});field.oninput=positionInlineText;
 let composing=false;
 field.addEventListener('compositionstart',()=>{composing=true});field.addEventListener('compositionend',()=>{composing=false});
 field.onkeydown=e=>{if(isTextCompositionKey(e,composing))return;if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();finishInlineText(e.key==='Enter')}};
 let draftDrag=null;
 panel.onpointerdown=e=>{
  if(e.target!==panel||!e.isPrimary||e.button!==0||inlineText?.panel!==panel)return;
  const r=canvasFrame();if(!r.width||!r.height)return;
  e.preventDefault();
  draftDrag={id:e.pointerId,x:inlineText.x,y:inlineText.y,px:e.clientX,py:e.clientY,w:r.width,h:r.height};
  panel.setPointerCapture(e.pointerId);panel.classList.add('draft-dragging');
 };
 panel.onpointermove=e=>{
  const d=draftDrag;if(!d||d.id!==e.pointerId||inlineText?.panel!==panel)return;
  inlineText.x=d.x+(e.clientX-d.px)/d.w;
  inlineText.y=d.y+(e.clientY-d.py)/d.h;
  positionInlineText();
 };
 const stopDraftDrag=(e,cancel)=>{
  if(draftDrag?.id!==e.pointerId)return;
  const d=draftDrag;draftDrag=null;
  panel.classList.remove('draft-dragging');
  if(cancel&&inlineText?.panel===panel){inlineText.x=d.x;inlineText.y=d.y;positionInlineText()}
 };
 panel.onpointerup=e=>stopDraftDrag(e,false);
 panel.onpointercancel=panel.onlostpointercapture=e=>stopDraftDrag(e,true);
}
function setTextListOpen(open){
 const panel=$('textObjectList');
 const opening=open&&panel.hidden;
 if(!open&&!panel.hidden){
  if(inlineText)finishInlineText(true);
  if(panel.contains(document.activeElement))document.activeElement.blur();
  selectedText=null;
  $('textObjects').replaceChildren();
  textTargetsLayer.replaceChildren();textTargets.clear();pruneElementPreviews();
 }
 panel.hidden=!open;
 if(opening)showTextObjects();else positionTextSelection();
 canvas.classList.toggle('text-placement',open);
 canvas.tabIndex=0;
 $('label').setAttribute('aria-expanded',String(open));
}
function holdInlineForDialog(draft){
 formattingDraft=draft;
 const restore=()=>{
  if(dialog.open)return;
  dialog.removeEventListener('close',restore);
  if(formattingDraft===draft)formattingDraft=null;
  if(inlineText===draft&&active()===draft.board&&mode==='text')draft.field.focus({preventScroll:true});
 };
 dialog.addEventListener('close',restore);
}
function selectedTextElement(b=active()){
 const mark=mode==='text'?pickedText():currentElement(b)?.mark;
 return mark?.kind==='text'?mark:null;
}
function activateTextEditor(){
 if(mode==='text'){showTextFormatting();return}
 const b=active(),mark=selectedTextElement(b);
 setMode('text');
 if(!mark)return;
 selectedText={board:b.id,index:b.marks.indexOf(mark)};
 showTextObjects();positionViewBox();showTextFormatting();
}
function showTextFormatting(){
 const b=active(),owner=note;if(!b||dialog.open)return;
 commitTextObjectDraft();
 const draft=inlineText?.board===b?inlineText:null;
 const mark=draft?null:selectedTextElement(b),index=mark?b.marks.indexOf(mark):-1;
 if(mark?.locked){toast('這段文字已鎖定');return}
 const stored=draft?.format??mark??textFormatDefaults;
 const current={fontFamily:stored.fontFamily??'system',fontSize:markSize(stored,b.w,b.h),
  bold:stored.bold!==false,italic:stored.italic===true,underline:stored.underline===true,strike:stored.strike===true};
 const initialColor=draft?.color??mark?.color??$('ink').value;

 const next={...current};
 const sample=el('div',draft?.field.value.trim()||mark?.text||'文字預覽','text-format-sample');
 sample.setAttribute('aria-label','文字樣式預覽');
 const controls=el('div',undefined,'text-format-controls');
 const label=(name,control)=>{const item=el('label',name);control.setAttribute('aria-label',name);item.append(control);return item};
 const family=el('select'),size=el('input'),content=mark?el('input'):null;
 if(content){
  content.type='text';content.maxLength=80;content.value=mark.text;
  const contentLabel=label('文字內容',content);contentLabel.className='text-format-content';controls.append(contentLabel);
  content.addEventListener('input',()=>{sample.textContent=content.value||'文字預覽'});
 }
 for(const [value,name] of textFontOptions){const option=el('option',name);option.value=value;family.append(option)}
 family.value=next.fontFamily;size.type='number';size.min='8';size.max='100';size.step='0.1';size.value=roundTextSize(current.fontSize);
 controls.append(label('字型',family),label('字級 (px)',size));
 const toggles=el('div',undefined,'text-format-toggles');
 const update=()=>{
  next.fontFamily=family.value;
  next.fontSize=size.value===''?current.fontSize:editTextSize(Number(size.value));
  sample.style.font=textFontStyle(next,b.w,b.h);sample.style.textDecoration=textDecoration(next);sample.style.color=initialColor;
 };
 for(const [key,symbol,title] of [['bold','B','粗體'],['italic','I','斜體'],['underline','U','底線'],['strike','S','刪除線']]){
  const button=btn(symbol,()=>{next[key]=!next[key];button.setAttribute('aria-pressed',String(next[key]));update()});
  button.dataset.textFormat=key;button.title=title;button.setAttribute('aria-label',title);button.setAttribute('aria-pressed',String(next[key]));toggles.append(button);
 }
 family.onchange=update;size.oninput=update;size.onchange=()=>{if(size.value!=='')size.value=editTextSize(Number(size.value));update()};update();
 const saveTextEdits=()=>{
  if(note!==owner||active()!==b)return;
  update();
  if(draft){
   if(inlineText!==draft)return;
   draft.format={...next};positionInlineText();
  }else if(mark){
   if(b.marks[index]!==mark||mark.locked)return;
   const text=content.value.trim()||mark.text;
   if(text!==mark.text||Object.keys(next).some(k=>next[k]!==current[k])){
    recordReplacement(b,index,mark,{...mark,...next,text});
    if(mode==='text')showTextObjects();else refreshElementList();
    paintEditor();
   }
  }else{
   textFormatDefaults={...next};
   try{localStorage.setItem('notee-text-format',JSON.stringify(next))}catch{}
  }
 };
 if(content)content.onkeydown=e=>{if(e.key==='Enter'&&!isTextCompositionKey(e)){e.preventDefault();dismissDialog()}};
 const onClosed=()=>{if(!dialog.open)flush()};
 const flush=()=>{
  if(pendingTextEdits!==flush)return;
  pendingTextEdits=null;
  dialog.removeEventListener('close',onClosed);
  saveTextEdits();
 };
 pendingTextEdits=flush;
 dialog.addEventListener('close',onClosed);
 if(draft)holdInlineForDialog(draft);
 popBrowse('文字設定',controls,toggles,sample);
}
const shortcutKey='notee-tool-shortcuts';
const shortcutAnchorKey='notee-shortcut-anchor';
const shortcutArcs=[[360,'整圓'],[180,'半圓'],[90,'1/4 圓'],[270,'3/4 圓']];
let shortcutButtonCenter=false;
try{shortcutButtonCenter=localStorage.getItem(shortcutAnchorKey)==='button'}catch{}
let shortcutPrefs={};
try{const saved=JSON.parse(localStorage.getItem(shortcutKey)||'null');if(saved&&typeof saved==='object'&&!Array.isArray(saved))shortcutPrefs=saved}catch{}
const shortcutTools=[
 {id:'viewMode',name:'畫布操作',count:3,items:viewOptions,defaults:()=>['view','move','pan'],run:id=>{rememberTool('view',id);setMode(id)}},
 {id:'pen',name:'畫筆',count:6,items:()=>penBrushCatalog,defaults:()=>['paint-round','paint-pencil','fountain','paint-marker','paint-water','paint-air'],run:id=>{penBrush=id;rememberPen();setMode('pen')}},
 {id:'arrow',name:'圖形',count:6,items:()=>[['arrow-basic','一般箭頭'],...shapeChoices.map(s=>[s.id,s.label])],defaults:()=>['arrow-basic','triangle','circle','rectangle','star','line'],run:id=>pickShape(shapeChoice(id))},
 {id:'erase',name:'橡皮擦',count:5,max:5,defaultAngle:-90,items:()=>eraserStyles,defaults:()=>eraserStyles.map(([id])=>id),run:id=>{eraseStyle=id;rememberTool('eraserStyle',id);setMode('erase')}},
 {id:'label',name:'文字',count:3,max:3,items:()=>textFontOptions,defaults:()=>['system','sans-tc','serif-tc'],run:applyQuickFont},
 {id:'imageMode',name:'圖片',count:3,items:()=>photoShortcuts,defaults:()=>['paste','camera','photos'],run:runPhotoShortcut},
 {id:'inkMenu',name:'顏色',count:6,items:()=>[...new Set([...starterColors,...savedColors])].map(hex=>[hex,hex]),defaults:()=>starterColors,run:id=>{inkField.value=id;inkField.dispatchEvent(new Event('change',{bubbles:true}))}}
];
const shortcutSizes={min:100,max:220,standard:156};
function shortcutHex(raw){
 return typeof raw==='string'&&/^#?[0-9a-f]{6}$/i.test(raw.trim())?'#'+raw.trim().replace(/^#/,'').toLowerCase():null;
}
function shortcutItems(tool,config){
 const items=tool.items();
 if(tool.id!=='inkMenu')return items;
 const colors=new Map(items);
 for(const hex of config.slots)if(hex)colors.set(hex,hex);
 return [...colors];
}
function shortcutConfig(tool){
 let saved=shortcutPrefs[tool.id];
 const items=tool.items(),available=new Set(items.map(([id])=>id));
 // Upgrade only the old, unmodified factory configuration.
 if(tool.id==='erase'&&saved?.count===2&&saved.angle===-90&&saved.arc===360&&saved.diameter===156&&
    Array.isArray(saved.slots)&&saved.slots[0]==='object'&&saved.slots[1]==='brush'&&saved.slots.slice(2).every(id=>!id))saved=null;
 const max=tool.max??6,count=Number.isInteger(saved?.count)?Math.max(1,Math.min(max,saved.count)):tool.count;
 const used=new Set(),defaultIds=new Set(tool.defaults()),defaults=items.map(([id])=>id).filter(id=>defaultIds.has(id));
 const slots=Array.from({length:max},(_,i)=>{
  let raw=Array.isArray(saved?.slots)&&i<saved.slots.length?saved.slots[i]:defaults[i];
  if(tool.id==='viewMode'&&raw==='select')raw='move';
  const value=tool.id==='inkMenu'?shortcutHex(raw):available.has(raw)?raw:null;
  if(!value||used.has(value))return null;
  used.add(value);return value;
 });
 const angle=Number.isFinite(saved?.angle)?Math.max(-180,Math.min(180,Math.round(saved.angle))):(tool.defaultAngle??0);
 const arc=shortcutArcs.some(([n])=>n===saved?.arc)?saved.arc:360;
 const diameter=Number.isFinite(saved?.diameter)?Math.max(shortcutSizes.min,Math.min(shortcutSizes.max,Math.round(saved.diameter/2)*2)):shortcutSizes.standard;
 return {count,angle,slots,arc,diameter};
}
function storeShortcut(tool,config){
 shortcutPrefs[tool.id]=config;
 try{localStorage.setItem(shortcutKey,JSON.stringify(shortcutPrefs))}catch{}
}
const shortcutWheel=el('div',undefined,'tool-shortcut-wheel');
shortcutWheel.hidden=true;shortcutWheel.setAttribute('aria-hidden','true');document.body.append(shortcutWheel);
const circle=Math.PI*2,radians=d=>d*Math.PI/180;
const polar=(radius,a)=>[radius*Math.cos(a),radius*Math.sin(a)];
const shortcutGeometry=(tool,config)=>({
 middle:radians(config.angle)-(tool.id==='viewMode'&&config.arc!==360?0:Math.PI/2),
 span:radians(config.arc)
});
function wheelLayout(tool,config,x,y){
 const edge=7,w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;
 const outer=Math.max(1,Math.min(config.diameter/2,(w-edge*2)/2,(h-edge*2)/2));
 return {x,y,outer,...shortcutGeometry(tool,config)};
}
const wheelGlyphPaths={
 'imageMode:paste':'M8 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M8 3h8v4H8z M7 18l4-4 2 2 2-3 3 5',
 'imageMode:camera':'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
 'imageMode:photos':'M2 5h16v13H2z M6 21h15V9 M3 16l5-5 3 3 2-2 4 4 M6 8h.01',
 'erase:mosaic':eraserEffectsIcons.mosaic,
 'erase:blur':eraserEffectsIcons.blur,
 'erase:restore':restoreEraserIcon,
 'erase:object':'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5 M8 8l8 8m0-8-8 8',
 'erase:brush':'m9 19-5-5a2 2 0 0 1 0-3l7-7a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-7 7H9Zm-1-12 8 8 M15 19h1m2 0h1m2 0h1',
 'inkMenu:palette':'M12 3c1 4 6 7 6 12a6 6 0 0 1-12 0c0-5 5-8 6-12Zm-3 12a3 3 0 0 0 3 3'
};
const wheelFontGlyphs={system:'A','sans-tc':'字','serif-tc':'字',arial:'Aa',times:'Aa',mono:'A_'};
function shortcutGlyph(tool,id,x,y,svgEl,size){
 if(tool.id==='label'){
  const sample=svgEl('text',{x,y,class:'shortcut-font'});
  sample.style.font=textFontStyle({fontFamily:id,fontSize:Math.round(size*.84),bold:id==='sans-tc'},1,1);
  sample.textContent=wheelFontGlyphs[id]??'A';
  return sample;
 }
 const shape=tool.id==='arrow'?shapeChoice(id):null;
 const path=tool.id==='pen'?brushIcons[equivalentBrush[id]??id]:wheelGlyphPaths[tool.id+':'+id];
 const holder=el('template');
 holder.innerHTML=tool.id==='viewMode'?viewToolIcon(id):tool.id==='arrow'?arrowIcon:path?toolIcon(path):penIcon;
 const glyph=shape?shapeIcon(shape):holder.content.firstElementChild;
 for(const [key,value] of Object.entries({x:x-size/2,y:y-size/2,width:size,height:size,class:'shortcut-glyph'}))glyph.setAttribute(key,value);
 return glyph;
}
function makeWheel(tool,config,layout){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),parts=[];
 const {outer,middle,span}=layout,inner=Math.min(24,outer*.37),step=span/config.count;
 // In a full ring the first slot is centered at the configured angle from twelve o'clock.
 const origin=middle-(span===circle?step:span)/2;
 const names=new Map(shortcutItems(tool,config));
 const svgEl=(type,attrs={})=>{const node=document.createElementNS(ns,type);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);return node};
 svg.setAttribute('viewBox',[-outer-3,-outer-3,2*outer+6,2*outer+6].join(' '));
 svg.setAttribute('width',2*outer+6);svg.setAttribute('height',2*outer+6);svg.setAttribute('aria-hidden','true');
 svg.dataset.arcDegrees=String(Math.round(span*180/Math.PI));
 const iconSize=Math.min(20,Math.max(10,Math.round((outer+inner)*Math.sin(Math.min(step,Math.PI)/2)-3)));
 for(let i=0;i<config.count;i++){
  const id=config.slots[i],a=origin+i*step,b=origin+(i+1)*step;
  const pos=(r,t)=>polar(r,t).join(' ');
  // Use two arcs for a 360° sector; a single SVG arc cannot close a full circle.
  const arc=(r,from,to)=>Math.abs(to-from)>Math.PI+.001
   ?arc(r,from,(from+to)/2)+arc(r,(from+to)/2,to)
   :' A '+r+' '+r+' 0 0 '+Number(to>from)+' '+pos(r,to);
  const [tx,ty]=polar((outer+inner)/2,(a+b)/2);
  const g=svgEl('g',{'class':'shortcut-sector','data-slot':i,'data-x':tx,'data-y':ty});
  const name=names.get(id),swatch=tool.id==='inkMenu'&&name&&id!=='palette';
  if(!name)g.classList.add('empty');
  if(name)g.setAttribute('data-shortcut',id);
  const outerArc='M '+pos(outer,a)+arc(outer,a,b);
  // A one-slot full circle is an annulus, not a wedge: joining the two rings draws a radial seam.
  const d=config.count===1&&config.arc===360
   ?outerArc+' Z M '+pos(inner,b)+arc(inner,b,a)+' Z'
   :outerArc+' L '+pos(inner,b)+arc(inner,b,a)+' Z';
  const outline=svgEl('path',{class:'shortcut-face',d,'fill-rule':'evenodd'});
  if(swatch){g.classList.add('swatch');outline.style.fill=id}
  const title=svgEl('title');title.textContent=name??'無';
  g.append(title,outline);
  if(name&&!swatch)g.append(shortcutGlyph(tool,id,tx,ty,svgEl,iconSize));
  svg.append(g);parts.push({id:name?id:null,g});
 }
 svg.append(svgEl('circle',{cx:0,cy:0,r:4,class:'shortcut-center'}));
 function slotAt(dx,dy){
  const distance=Math.hypot(dx,dy);
  if(distance<inner||distance>outer)return -1;
  const a=((Math.atan2(dy,dx)-origin)%circle+circle)%circle;
  return a<span?Math.floor(a/step):-1;
 }
 return {svg,parts,slotAt,hit(dx,dy){
  const item=parts[slotAt(dx,dy)];
  return item?.id?item:null;
 }};
}
function showToolShortcuts(){
 const controls=el('div',undefined,'shortcut-settings');
 const toolRow=el('div',undefined,'shortcut-tool-row');
 toolRow.setAttribute('role','group');toolRow.setAttribute('aria-label','工具');
 const toolsById=new Map(shortcutTools.map(t=>[t.id,t]));
 const orderedTools=[...document.querySelector('.tools').children].map(button=>toolsById.get(button.id)).filter(Boolean);
 const toolButtons=new Map();
 for(const t of orderedTools){
  const button=btn('',()=>loadTool(t),'icon-button quiet shortcut-editor-tool');
  button.dataset.tool=t.id;button.title=t.name;button.setAttribute('aria-label',t.name);
  if(t.id==='inkMenu'){
   button.style.setProperty('--shortcut-tool-color',inkField.value);
  }else button.append(...Array.from($(t.id).childNodes,node=>node.cloneNode(true)));
  toolButtons.set(t.id,button);toolRow.append(button);
 }
 const count=el('select'),arc=el('select'),slots=el('div',undefined,'shortcut-slots');
 const preview=el('div',undefined,'shortcut-preview'),face=el('div',undefined,'shortcut-wheel-face');
 const shape=el('div',undefined,'shortcut-arc-control'),center=el('div',undefined,'shortcut-count-control');
 const angle=el('button',undefined,'shortcut-geometry-handle shortcut-rotate');
 const size=el('button',undefined,'shortcut-geometry-handle shortcut-resize');
 count.setAttribute('aria-label','格數');arc.setAttribute('aria-label','圓弧範圍');
 for(const [degrees,name] of shortcutArcs){const option=el('option',name);option.value=degrees;arc.append(option)}
 center.append(count);shape.append(el('span','圓弧'),arc);
 preview.append(face,shape,center,angle,size);
 const anchor=el('input'),anchorControl=el('label',undefined,'shortcut-anchor');
 anchor.type='checkbox';anchor.setAttribute('role','switch');anchor.checked=shortcutButtonCenter;
 anchor.onchange=()=>{shortcutButtonCenter=anchor.checked;try{localStorage.setItem(shortcutAnchorKey,anchor.checked?'button':'press')}catch{}};
 anchorControl.append(el('span','從按鈕中心展開'),anchor);
 controls.append(toolRow,anchorControl,preview,slots,btn('還原此工具預設',()=>{delete shortcutPrefs[tool.id];try{localStorage.setItem(shortcutKey,JSON.stringify(shortcutPrefs))}catch{};loadTool(tool,true)},'quiet'));
 let tool,config,slot=-1;
 function geometryHandle(handle,key,label,glyph,min,max,step,unit){
  const icon=el('span',glyph),value=el('output');
  icon.setAttribute('aria-hidden','true');handle.append(icon,value);
  handle.type='button';handle.title=label+'（可拖曳）';
  handle.setAttribute('role','slider');handle.setAttribute('aria-label',label);
  handle.setAttribute('aria-valuemin',min);handle.setAttribute('aria-valuemax',max);
  const normalize=n=>key==='angle'?(n>180?n-360:n< -180?n+360:n):n;
  const update=n=>{config[key]=Math.max(min,Math.min(max,n));draw()};
  let gesture=null;
  function finish(commit){
   if(!gesture)return;
   const {id,original,owner}=gesture;gesture=null;
   handle.classList.remove('adjusting');
   if(handle.hasPointerCapture(id))handle.releasePointerCapture(id);
   if(config!==owner)return;
   if(commit){if(config[key]!==original)storeShortcut(tool,config)}
   else update(original);
  }
  handle.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0||gesture)return;
   const r=face.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
   gesture={id:e.pointerId,owner:config,original:config[key],y:e.clientY,cx,cy,last:Math.atan2(e.clientY-cy,e.clientX-cx),delta:0};
   handle.setPointerCapture(e.pointerId);handle.classList.add('adjusting');
  };
  handle.onpointermove=e=>{
   if(!gesture||gesture.id!==e.pointerId||gesture.owner!==config)return;
   let delta=(e.clientY-gesture.y)*2;
   if(key==='angle'){
    const x=e.clientX-gesture.cx,y=e.clientY-gesture.cy;
    if(Math.hypot(x,y)<26)return;
    const now=Math.atan2(y,x),d=now-gesture.last;
    gesture.delta+=Math.atan2(Math.sin(d),Math.cos(d))*180/Math.PI;
    gesture.last=now;delta=gesture.delta;
   }
   update(normalize(Math.round((gesture.original+delta)/step)*step));
  };
  handle.onpointerup=e=>{if(gesture?.id===e.pointerId)finish(true)};
  handle.onpointercancel=handle.onlostpointercapture=e=>{if(gesture?.id===e.pointerId)finish(false)};
  handle.onkeydown=e=>{
   if(e.key==='Escape'&&gesture){e.preventDefault();e.stopPropagation();finish(false);return}
   if(gesture)return;
   let target;
   if(e.key==='Home')target=min;
   else if(e.key==='End')target=max;
   else if(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){
    const direction=['ArrowUp','ArrowRight'].includes(e.key)?1:-1;
    target=normalize(config[key]+direction*step);
   }else return;
   e.preventDefault();update(target);storeShortcut(tool,config);
  };
  return n=>{value.value=n+unit;handle.setAttribute('aria-valuenow',n);handle.setAttribute('aria-valuetext',value.value)};
 }
 const showAngle=geometryHandle(angle,'angle','轉盤角度','↻',-180,180,5,'°');
 const showSize=geometryHandle(size,'diameter','轉盤大小','↕',shortcutSizes.min,shortcutSizes.max,2,' px');
 function indicateSlot(){
  for(const g of preview.querySelectorAll('.shortcut-sector')){
   const active=+g.dataset.slot===slot;
   g.classList.toggle('hot',active);g.setAttribute('aria-pressed',String(active));
  }
 }
 function draw(){
  showAngle(config.angle);showSize(config.diameter);
  const {svg,parts,slotAt}=makeWheel(tool,config,{outer:config.diameter/2,...shortcutGeometry(tool,config)});
  svg.removeAttribute('aria-hidden');svg.setAttribute('role','group');svg.setAttribute('aria-label','快捷轉盤');
  const names=new Map(shortcutItems(tool,config));
  const select=(i,keyboard=false)=>{
   slot=i;indicateSlot();drawSlots();
   if(keyboard)slots.querySelector('[aria-pressed=true]')?.focus();
  };
  for(const [i,{id,g}] of parts.entries()){
   g.setAttribute('role','button');g.setAttribute('tabindex','0');
   g.setAttribute('aria-label','第 '+(i+1)+' 格：'+(names.get(id)??'無'));
   g.onclick=()=>select(i);
   g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i,true)}};
  }
  // Capture only real drags, so a tap still opens the slot picker.
  let drag=null,suppressTap=false;
  const at=e=>{
   const matrix=svg.getScreenCTM();
   if(!matrix)return -1;
   const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
   return slotAt(p.x,p.y);
  };
  svg.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   suppressTap=false;
   const from=at(e);
   if(from<0)return;
   drag={pointer:e.pointerId,from,x:e.clientX,y:e.clientY,active:false};
  };
  svg.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.pointer)return;
   if(!drag.active){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
    drag.active=true;suppressTap=true;
    if(!parts[drag.from].id)return;
    svg.setPointerCapture(e.pointerId);
    parts[drag.from].g.classList.add('drag-source');
   }
   if(!parts[drag.from].id)return;
   const target=at(e);
   for(const [i,part] of parts.entries())part.g.classList.toggle('drop-target',i===target&&i!==drag.from);
  };
  const end=(e,apply)=>{
   if(!drag||e.pointerId!==drag.pointer)return;
   const {from,active}=drag;drag=null;
   for(const part of parts)part.g.classList.remove('drag-source','drop-target');
   if(!apply)return;
   const to=at(e);
   if(!active){
    if(to===from){suppressTap=true;select(from)}
    return;
   }
   if(to<0||to===from||!parts[from].id)return;
   [config.slots[to],config.slots[from]]=[config.slots[from],config.slots[to]];
   slot=to;storeShortcut(tool,config);draw();drawSlots();
  };
  svg.onpointerup=e=>end(e,true);
  svg.onpointercancel=e=>end(e,false);
  // Touch starts with implicit capture on the pressed SVG path.
  svg.onlostpointercapture=e=>{if(e.target===svg)end(e,false)};
  svg.onpointerleave=e=>{if(!drag?.active)end(e,false)};
  svg.addEventListener('click',e=>{if(suppressTap&&e.isTrusted){e.stopPropagation();suppressTap=false}},true);
  face.replaceChildren(svg);indicateSlot();
 }
 function assignSlot(id,restoreFocus=false){
  if(id){
   const previous=config.slots.indexOf(id);
   if(previous>=0&&previous!==slot)config.slots[previous]=config.slots[slot];
  }
  config.slots[slot]=id;storeShortcut(tool,config);draw();drawSlots();
  if(restoreFocus)slots.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 }
 function colorSlotPicker(){
  const form=el('form',undefined,'shortcut-color-picker'),picker=el('input'),hex=el('input');
  picker.type='color';picker.value=config.slots[slot]??inkField.value;picker.setAttribute('aria-label','挑選顏色');
  hex.type='text';hex.value=picker.value.toUpperCase();hex.maxLength=7;hex.autocomplete='off';hex.spellcheck=false;
  hex.setAttribute('aria-label','HEX 色碼');hex.pattern='#?[0-9A-Fa-f]{6}';hex.required=true;
  picker.oninput=picker.onchange=()=>{hex.value=picker.value.toUpperCase()};
  hex.oninput=()=>{const value=shortcutHex(hex.value);if(value)picker.value=value};
  const apply=el('button','套用','quiet');apply.type='submit';
  form.onsubmit=e=>{e.preventDefault();const value=shortcutHex(hex.value);if(value)assignSlot(value,!e.submitter?.matches(':active'))};
  form.append(picker,hex,apply);return form;
 }
 function drawSlots(){
  if(slot<0){slots.replaceChildren(el('p','點轉盤上的格子','shortcut-hint'));return}
  const items=shortcutItems(tool,config),choices=el('div',undefined,'shortcut-slot-options');
  choices.setAttribute('role','group');choices.setAttribute('aria-label','第 '+(slot+1)+' 格');
  for(const [id,name] of [...items,[null,'無']]){
   const option=btn(name,e=>assignSlot(id,!e.detail),'quiet shortcut-slot-option');
   option.dataset.choice=id??'';option.setAttribute('aria-pressed',String(config.slots[slot]===id));
   if(tool.id==='inkMenu'&&id){const swatch=el('span');swatch.style.backgroundColor=id;swatch.setAttribute('aria-hidden','true');option.prepend(swatch)}
   choices.append(option);
  }
  const label=el('div','第 '+(slot+1)+' 格','shortcut-slot-label');
  slots.replaceChildren(label,...(tool.id==='inkMenu'?[colorSlotPicker(),choices]:[choices]));
 }
 function loadTool(next,force=false){
  if(tool===next&&!force)return;
  slot=-1;tool=next;config=shortcutConfig(tool);
  for(const [id,button] of toolButtons)button.setAttribute('aria-pressed',String(id===tool.id));
  count.replaceChildren(...Array.from({length:tool.max??6},(_,i)=>{const option=el('option',(i+1)+' 格');option.value=i+1;return option}));
  count.value=config.count;arc.value=config.arc;drawSlots();draw();
 }
 count.onchange=()=>{config.count=+count.value;if(slot>=config.count)slot=-1;storeShortcut(tool,config);drawSlots();draw()};
 arc.onchange=()=>{config.arc=+arc.value;storeShortcut(tool,config);draw()};
 loadTool(orderedTools[0]);popBrowse('自訂快捷選單',controls);
}
function withToolWheel(button,tap,open,first,protectInline=false){
 let ignore=false;
 const tool=()=>shortcutTools.find(t=>t.id===button.id)||(button.id==='addPhoto'?shortcutTools.find(t=>t.id==='imageMode'):null);
 const fullMenu=()=>{if(!dialog.open){open();box.querySelector(first)?.focus({preventScroll:true})}};
 button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-keyshortcuts','ArrowDown');
 button.classList.add('shortcut-tool');button.oncontextmenu=e=>e.preventDefault();
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||dialog.open||!note)return;
  ignore=false;
  if(protectInline&&inlineText&&e.cancelable)e.preventDefault();
  const owner=note,x=e.clientX,y=e.clientY,id=e.pointerId,controller=new AbortController(),{signal}=controller;
  const rect=shortcutButtonCenter?button.getBoundingClientRect():null;
  const anchorX=rect?rect.left+rect.width/2:x,anchorY=rect?rect.top+rect.height/2:y;
  const openOnHold=button.id==='addPhoto';
  let menu=null,layout=null,hot=null,timer;
  const end=()=>{
   clearTimeout(timer);controller.abort();
   if(menu){shortcutWheel.hidden=true;shortcutWheel.replaceChildren()}
   if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  };
  const reveal=()=>{
   if(note!==owner||dialog.open){ignore=true;end();return}
   ignore=true;
   const t=tool(),config=shortcutConfig(t);
   const empty=t.id==='inkMenu'&&!shortcutItems(t,config).length;
   const options=empty?{...t,items:()=>[['palette','選色']]}:t;
   const usable=empty?{...config,slots:['palette',...config.slots.slice(1)]}:config;
   layout=wheelLayout(options,usable,anchorX,anchorY);menu=makeWheel(options,usable,layout);
   shortcutWheel.style.left=layout.x+'px';shortcutWheel.style.top=layout.y+'px';
   shortcutWheel.replaceChildren(menu.svg);shortcutWheel.hidden=false;
   try{button.setPointerCapture(id)}catch{}
  };
  if(openOnHold)timer=setTimeout(reveal,420);
  const read=p=>menu&&Math.hypot(p.clientX-x,p.clientY-y)>14?menu.hit(p.clientX-layout.x,p.clientY-layout.y):null;
  window.addEventListener('pointermove',p=>{
   if(p.pointerId!==id)return;
   if(!menu){
    if(Math.hypot(p.clientX-x,p.clientY-y)<8)return;
    clearTimeout(timer);
    reveal();if(!menu)return;
   }
   if(p.cancelable)p.preventDefault();
   const next=read(p);
   if(next===hot)return;
   hot?.g.classList.remove('hot');hot=next;hot?.g.classList.add('hot');
  },{signal,capture:true,passive:false});
  window.addEventListener('pointerup',p=>{
   if(p.pointerId!==id)return;
   const picked=read(p),plainRelease=!menu&&!ignore&&note===owner&&!dialog.open&&button.contains(document.elementFromPoint(p.clientX,p.clientY));
   ignore=true;
   if(menu&&p.cancelable)p.preventDefault();
   end();
   if(plainRelease){tap();return}
   if(!picked||note!==owner)return;
   if(picked.id==='palette'&&tool().id==='inkMenu')showInkMenu();
   else tool().run(picked.id);
  },{signal,capture:true});
  window.addEventListener('pointercancel',p=>{if(p.pointerId===id){ignore=true;end()}},{signal});
  button.addEventListener('lostpointercapture',p=>{if(p.target===button&&p.pointerId===id&&menu)end()},{signal});
  window.addEventListener('resize',end,{signal});
  window.addEventListener('scroll',end,{signal,capture:true,passive:true});
  window.addEventListener('blur',end,{signal});
  window.addEventListener('keydown',p=>{if(p.key==='Escape'){ignore=true;if(menu)p.preventDefault();end()}},{signal,capture:true});
 };
 button.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();fullMenu()}};
 button.onclick=e=>{if(ignore&&e.isTrusted&&(e.detail||e.pointerType)){ignore=false;return}if(!dialog.open)tap()};
}
function applyQuickFont(fontFamily){
 const b=active();if(!b)return;
 if(inlineText?.board===b){inlineText.format={...inlineText.format,fontFamily};positionInlineText();return}
 commitTextObjectDraft();
 const mark=selectedTextElement(b);
 if(mark){
  if(mark.locked){toast('這段文字已鎖定');return}
  if((mark.fontFamily??'system')!==fontFamily){recordReplacement(b,b.marks.indexOf(mark),mark,{...mark,fontFamily});if(mode==='text')showTextObjects();else refreshElementList();paintEditor()}
 }else{
  textFormatDefaults={...textFormatDefaults,fontFamily};
  try{localStorage.setItem('notee-text-format',JSON.stringify(textFormatDefaults))}catch{}
  if(mode!=='text')setMode('text');
 }
}
withToolWheel(viewTool,()=>{if(filterSelectedCohort(null))return;return viewTool.getAttribute('aria-pressed')==='true'?showViewOptions():setMode(rememberedView())},showViewOptions,'.view-option');
withToolWheel(penTool,()=>{if(filterSelectedCohort('pen'))return;return mode==='pen'?showPenOptions():setMode('pen')},showPenOptions,'.paint-brush-row');
withToolWheel(arrowTool,()=>{if(filterSelectedCohort('shape'))return;return ['arrow','shape'].includes(mode)||shapeFillTargets(active()).length?showShapes():selectShapeTool()},showShapes,'.shape-fill-toggle button:not(:disabled),.shape-option');
withToolWheel(eraser,()=>mode==='erase'?showEraserOptions():setMode('erase'),showEraserOptions,'.eraser-type');
withToolWheel($('label'),()=>{if(!filterSelectedCohort('text'))activateTextEditor()},showTextFormatting,'select',true);
function selectedPhoto(b=active()){
 if(!b||mode==='pan'||mode==='view')return null;
 if(groupModes()){
  const selected=checkedGroupEntries(b);
  if(selected.length!==1)return null;
  const item=selected[0];return item.mark?.kind==='image'||item.index<0?item:null;
 }
 const focus=currentElement(b);
 return focus&&(focus.mark?.kind==='image'||focus.mark===null)?{mark:focus.mark,index:focus.mark?b.marks.indexOf(focus.mark):-1}:null;
}
function imageToolAction(){
 const b=active(),item=selectedPhoto(b);
 if(item){showPhotoEditor(b,item);return}
 if(mode==='image')showPhotoSources();
 else setMode('image');
}
function editedPhoto(b,initial,{edit,angle,clearEffects}){
 let after={...initial,photoEdit:edit};
 if(!Object.keys(edit).length)delete after.photoEdit;
 if(clearEffects)delete after.photoEffects;
 if(Math.abs(angle%(Math.PI*2))>.0001){
  const [x,y,r,t]=photoRect(after,b.w,b.h),cx=(x+r)/2,cy=(y+t)/2;
  const local=pivotTransform([cx,cy],angle);
  after.transform=initial.transform?composeTransforms(initial.transform,local):local;
  rememberReflection(after,elementReflection(initial));
 }
 return after;
}
async function exportPhoto(b,layer,assets){
 const [x,y,r,t]=markRect(b,layer),area={x,y,w:Math.max(1,r-x),h:Math.max(1,t-y)};
 const target={...b,asset:null,imageHidden:true,marks:[layer]};
 const fast=await renderPngInWorker(target,assets,area);if(fast){saveAs(fast,'NOTEE-圖片.png');return}
 const image=await loadBoardImages(target,assets),output=el('canvas');
 paintExpanded(output,target,image,area);
 return new Promise((ok,no)=>output.toBlob(blob=>{if(!blob){no(Error('PNG'));return}saveAs(blob,'NOTEE-圖片.png');ok()},'image/png'));
}
function showPhotoEditor(b,item,{initialTab='color'}={}){
 const owner=note,initial=item.mark??originalLayer(b);
 if(isElementLocked(b,item.mark)){toast('請先解鎖這張圖片');return}
 const panel=createPhotoEditor({
  initial,initialTab,load:()=>loadImage(owner.assets[initial.asset]),close:()=>dismissDialog(),
  exportPng:config=>exportPhoto(b,editedPhoto(b,initial,config),owner.assets),
  save:({edit,angle,clearEffects})=>{
   if(note!==owner||active()!==b||!dialog.open||!box.contains(panel)||isElementLocked(b,item.mark)||
    (item.mark?b.marks[item.index]!==item.mark:!showsOriginal(b)||b.asset!==initial.asset))return;
   const changed=JSON.stringify(edit)!==JSON.stringify(initial.photoEdit??{})||clearEffects||Math.abs(angle%(Math.PI*2))>.0001;
   if(!changed){dismissDialog();return}
   const after=editedPhoto(b,initial,{edit,angle,clearEffects});
   dismissDialog();
   commitElementTransform({board:b,items:[item],preview:new Map([[item.mark,after]])});
  },
 });
 popBrowse('編輯圖片',panel);
}
withToolWheel(imageTool,()=>{if(!filterSelectedCohort('image'))imageToolAction()},()=>{const b=active(),item=selectedPhoto(b);if(item)showPhotoEditor(b,item);else showPhotoSources()},'.photo-editor-tabs button,.photo-source-option');
withToolWheel(photoTool,showPhotoSources,showPhotoSources,'.photo-source-option');
withToolWheel(inkMenu,showInkMenu,showInkMenu,'input',true);
let textTap=null;
const textToolActive=()=>!!active()&&!$('textObjectList').hidden&&mode==='text';
const textSurface=e=>boardSurface(e)||e.target===drawingStage;
drawingStage.addEventListener('pointerup',e=>{
 const down=textTap;if(down?.id!==e.pointerId)return;
 textTap=null;
 if(!textToolActive()||inlineText||active()!==down.board||Math.hypot(e.clientX-down.x,e.clientY-down.y)>=10)return;
 const index=textIndexAt(down.board,down.anchor);
 if(index>=0)revealTextRow(index);
 else startInlineText(down.anchor);
});
document.addEventListener('pointermove',e=>{
 if(textTap?.id===e.pointerId&&Math.hypot(e.clientX-textTap.x,e.clientY-textTap.y)>=10)textTap=null;
},true);
document.addEventListener('pointercancel',e=>{if(textTap?.id===e.pointerId)textTap=null},true);
boardWorld.addEventListener('contextmenu',e=>{if(mode==='move'&&boardSurface(e))e.preventDefault()});
canvas.addEventListener('keydown',e=>{
 if(textToolActive()&&!inlineText&&(e.key==='Enter'||e.key===' ')){e.preventDefault();startInlineText([.5,.5])}
});
document.addEventListener('pointerdown',e=>{
 textTap=textSurface(e)&&e.isPrimary&&e.button===0&&!spacePan&&textToolActive()?
  {id:e.pointerId,x:e.clientX,y:e.clientY,board:active(),anchor:point(e)}:null;
 if(textTap){
  // Keep the compatibility mouse event from refocusing the canvas after a touch tap.
  if(e.cancelable)e.preventDefault();
  commitTextObjectDraft();
 }
 const focused=document.activeElement;
 const row=focused?.closest('.text-object-item');
 // Touching a non-focusable area (or the canvas drag handle) need not blur an input.
 if(row&&!row.contains(e.target))focused.blur();
 if(inlineText&&!inlineText.panel.contains(e.target)&&!$('label').contains(e.target)&&!$('textObjectList').contains(e.target)&&!(formattingDraft&&dialog.contains(e.target)))finishInlineText(true);
},true);
if('ResizeObserver' in window){
 let priorWidth=0;
 new ResizeObserver(()=>{
  const w=drawingStage.clientWidth,changed=w!==priorWidth;
  priorWidth=w;
  if(appFullscreen){queueFullscreenResize();return}
  if(!fullscreenPending&&changed&&w&&active()&&!fitAllJob)paintEditor();
 }).observe(drawingStage);
}
const exportBoardImage=async()=>{const b=active();if(!b)return;try{const frame=clone(b),assets={...note.assets},fast=await renderPngInWorker(frame,assets);if(fast){saveAs(fast,'NOTEE.png');return}const c=await renderSnapshot(frame,assets);c.toBlob(blob=>{if(blob)saveAs(blob,'NOTEE.png')},'image/png')}catch{toast('圖片匯出失敗')}};
// Keyboard bindings run through the editor's existing commands and history.
const canvasKeyboardEditable='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
function canvasKeyboardAvailable(e){
 return !!active()&&!$('editor').inert&&!dialog.open&&!inlineText&&!e.defaultPrevented&&!e.isComposing&&e.keyCode!==229&&
  !e.composedPath().some(node=>node.matches?.(canvasKeyboardEditable))&&
  !stroke&&!eraseGesture&&!viewGesture&&!dragText&&!canvasPinch&&!canvasTransfer&&!selectionRotation&&!selectionScale;
}
function keyboardSelection(b){
 if(groupModes())return checkedGroupEntries(b);
 const mark=mode==='text'?pickedText():null,focus=currentElement(b);
 const selected=mark?{mark}:focus;
 return selected?[{mark:selected.mark,index:selected.mark?b.marks.indexOf(selected.mark):-1}]:[];
}
function keyboardSelect(b,entries,multiple=true){
 elementFocus=null;selectedText=null;uncheckedGroup=null;
 if(multiple){
  if(!['move','multi'].includes(mode))setMode('move');
  selectedMarks={board:b,base:entries.some(e=>e.index===-1),indices:new Set(entries.filter(e=>e.index>=0).map(e=>e.index))};
  refreshElementList();
 }else{
  if(mode!=='move')setMode('move');
  selectElement(b,entries[0].mark);syncPickList();
 }
 positionTextSelection();positionViewBox();
}
function keyboardClearSelection(){
 if(!selectedMarks&&!currentElement()&&!selectedText)return false;
 selectedMarks=null;uncheckedGroup=null;elementFocus=null;selectedText=null;
 if(mode==='move')syncPickList();else{showTextObjects();refreshElementList()}
 positionTextSelection();positionViewBox();
 return true;
}
function deleteCanvasSelection(b,items){
 if(!items.some(({mark})=>!isElementLocked(b,mark)))return;
 if(groupModes())actOnCheckedGroup(b,true);
 else elementAction(b,items[0].mark,true);
}
function keyboardLock(b,items){
 if(!items.length)return;
 if(groupModes())actOnCheckedGroup(b,false);else elementAction(b,items[0].mark,false);
}

function canArrangeElement(b,mark){
 if(isElementLocked(b,mark))return false;
 const stack=mark?.kind==='group'?[...mark.members]:[];
 while(stack.length){const child=stack.pop();if(child.locked===true)return false;if(child.kind==='group')stack.push(...child.members)}
 return true;
}
function arrangeEntries(b){
 return keyboardSelection(b).filter(({mark})=>canArrangeElement(b,mark));
}
function showElementArrangement(){
 const b=active(),owner=note;if(!b||dialog.open)return;
 const selected=arrangeEntries(b);
 if(selected.length<2)return;
 // Snapshot bounds once, in document units. Only the explicit Apply mutates the board.
 const entries=selected.map(e=>({...e,bounds:visibleElementBounds(b,e.mark)})).filter(e=>e.bounds);
 if(entries.length<2){toast('至少需要兩個可見且未鎖定的元素');return}
 const panel=el('div',undefined,'arrangement-panel');
 const direction=el('div',undefined,'arrangement-directions');
 direction.setAttribute('role','group');direction.setAttribute('aria-label','排列方式');
 let mode='horizontal';
 const choices=[['horizontal','水平'],['vertical','垂直'],['grid','網格']];
 const gap=el('input');gap.id='arrangeGap';gap.type='number';gap.min='0';gap.step='any';gap.inputMode='decimal';gap.value='0';
 const columns=el('input');columns.id='arrangeColumns';columns.type='number';columns.min='1';columns.max=String(entries.length);columns.step='1';columns.inputMode='numeric';columns.value=String(Math.ceil(Math.sqrt(entries.length)));
 const align=el('select');align.id='arrangeAlign';
 const row=(label,input)=>{const wrapper=el('label',undefined,'arrangement-field');wrapper.append(el('span',label),input);return wrapper};
 const gapRow=row('間隔（畫布 px）',gap),columnsRow=row('每列元素數',columns),alignRow=row('對齊',align);
 const setAlignment=()=>{
  const keep=align.value||'start',names=mode==='vertical'?['靠左','置中','靠右']:['靠上','置中','靠下'];
  align.replaceChildren(...['start','center','end'].map((value,i)=>{const option=el('option',names[i]);option.value=value;return option}));
  align.value=keep;columnsRow.hidden=mode!=='grid';
 };
 for(const [value,label] of choices){
  const button=btn(label,()=>{mode=value;for(const child of direction.children)child.setAttribute('aria-pressed',String(child.dataset.arrangeDirection===value));setAlignment();validate()});
  button.dataset.arrangeDirection=value;button.setAttribute('aria-pressed',String(value===mode));direction.append(button);
 }
 const message=el('p','', 'muted arrangement-status');message.setAttribute('role','status');
 const apply=btn('排列',()=>{
  if(active()!==b||note!==owner||selected.some(({index,mark})=>index<0?!showsOriginal(b)||!canArrangeElement(b,null):b.marks[index]!==mark||!canArrangeElement(b,mark))){dismissDialog();toast('選取元素已變更，請重新選取');return}
  const settings=options();if(!settings)return;
  const plan=planElementArrangement(entries,settings);if(!plan){message.textContent='間隔或位置超出可用範圍';return}
  const byIndex=new Map(entries.map(e=>[e.index,e])),items=[],preview=new Map();
  for(const {index,delta} of plan){
   if(delta[0]===0&&delta[1]===0)continue;
   const item=byIndex.get(index);
   items.push(item);preview.set(item.mark,shiftMark(b,item.mark??originalLayer(b),delta));
  }
  dismissDialog();
  if(!items.length)return;
  commitElementTransform({board:b,items,preview});
 },'primary');apply.id='applyElementArrangement';
 const options=()=>{
  const n=gap.valueAsNumber,c=mode==='grid'?columns.valueAsNumber:1;
  return gap.value!==''&&Number.isFinite(n)&&n>=0&&Number.isSafeInteger(c)&&c>=1&&c<=entries.length?{direction:mode,gap:n,columns:c,align:align.value}:null;
 };
 function validate(){
  apply.disabled=!options();
  message.textContent=apply.disabled?'請輸入有效的非負間隔及每列數量':entries.length+' 個元素'+(entries.length!==keyboardSelection(b).length?'（鎖定或不可見元素不移動）':'');
 }
 setAlignment();gap.addEventListener('input',validate);columns.addEventListener('input',validate);align.addEventListener('change',validate);
 panel.append(direction,gapRow,columnsRow,alignRow,message,apply);
 validate();popBrowse('排列元素',panel);
}

function keyboardNudge(b,items,dx,dy){
 const editable=items.filter(({mark})=>!isElementLocked(b,mark));
 if(!editable.length)return;
 commitElementTransform({board:b,items:editable,preview:new Map(editable.map(({mark})=>[mark,shiftMark(b,mark??originalLayer(b),[dx,dy])]))});
}
function keyboardFitSelection(b,items){
 const bounds=rectUnion(items.map(({mark})=>visibleElementBounds(b,mark)).filter(Boolean));
 if(!bounds)return;
 enterFreePan(b);if(!camera)return;
 const w=boardWorld.clientWidth,h=boardWorld.clientHeight;
 if(!w||!h)return;
 const [x,y,r,d]=bounds,margin=Math.min(32,w/5,h/5),base=boardScale(b,1,false);
 const fit=Math.min((w-margin*2)/Math.max(1,r-x),(h-margin*2)/Math.max(1,d-y));
 zoomFactor=clampViewportZoom(b,fit/base,fit/base);
 const scale=boardScale(b);
 camera.x=(x+r)/2-w/(2*scale);camera.y=(y+d)/2-h/(2*scale);
 schedulePan();
}
function keyboardCopyLayers(b,items){
 const layers=items.slice().sort((a,z)=>a.index-z.index).map(({mark})=>clone(mark??originalLayer(b)));
 return {noteId:note.id,w:b.w,h:b.h,layers};
}
function createElementCopyNamer(owner){
 const allNames=new Set();
 const counters=new Map(Object.entries(owner.elementCopySerials??{}).filter(([,n])=>Number.isSafeInteger(n)&&n>0));
 const hasImageSerial=Number.isSafeInteger(owner.originalSerial)&&owner.originalSerial>=0;
 let usedImageSerial=false;
 let imageSerial=hasImageSerial?owner.originalSerial:Object.values(owner.assets).filter(src=>typeof src==='string'&&src.startsWith('data:image/')).length;
 function claim(name,isImage){
  if(typeof name!=='string'||!name.trim())return;
  const label=isImage?photoDisplayName(name.trim()):name.trim();
  allNames.add(label);
  const imageNumber=isImage?Number(defaultPhotoNumber.exec(name.trim())?.[1]):NaN;
  if(Number.isSafeInteger(imageNumber))imageSerial=Math.max(imageSerial,imageNumber);
 }
 function scanMark(mark,current){
  if(current||mark.kind==='image')claim(mark.name,mark.kind==='image');
  if(mark.kind==='group')for(const child of mark.members)scanMark(child,current);
 }
 function scanBoards(boards,current){
  for(const board of boards){
   if(board.asset)claim(board.name,true);
   for(const mark of board.marks)scanMark(mark,current);
  }
 }
 scanBoards(owner.boards,true);
 if(!hasImageSerial){
  for(const version of owner.versions)scanBoards(version.boards,false);
  for(const draft of owner.versionDrafts??[])scanBoards(draft.boards,false);
 }
 function reserve(key,format,min=0){
  let n=Math.max(counters.get(key)??0,min);
  if(n>=Number.MAX_SAFE_INTEGER-1)n=0;
  let name;
  do{name=format(++n)}while(allNames.has(name));
  allNames.add(name);counters.set(key,n);
  return name;
 }
 function copyName(board,mark){
  const current=typeof mark.name==='string'?mark.name.trim():'',label=pickLabel(board,{...mark,name:undefined})||'元素';
  const defaultImage=mark.kind==='image'&&(!current||defaultPhotoNumber.test(current));
  if(defaultImage&&imageSerial<Number.MAX_SAFE_INTEGER-1){
   let name;
   do{name='圖片 '+(++imageSerial)}while(allNames.has(name)&&imageSerial<Number.MAX_SAFE_INTEGER-1);
   if(!allNames.has(name)){allNames.add(name);usedImageSerial=true;return name}
  }
  const serialPrefix=label+' ';
  const hasNumberedName=current.startsWith(serialPrefix)&&/^\d+$/.test(current.slice(serialPrefix.length));
  if(mark.kind!=='image'&&mark.kind!=='text'&&(!current||hasNumberedName)){
   return reserve('number:'+label,n=>serialPrefix+n,hasNumberedName?Number(current.slice(serialPrefix.length))||0:0);
  }
  const priorCopy=/^(.+?) 副本(?: (\d+))?$/s.exec(current);
  const base=Array.from((priorCopy?.[1]||current||label).trim()).slice(0,80).join('')||'元素';
  return reserve('copy:'+base,n=>base+' 副本'+(n===1?'':' '+n),priorCopy?Number(priorCopy[2]??1)||0:0);
 }
 return {copyName,commit(){
  if(usedImageSerial)owner.originalSerial=imageSerial;
  if(counters.size)owner.elementCopySerials=Object.fromEntries(counters);
 }};
}
function keyboardFreshLayer(mark,board,names,nested=false){
 delete mark._coreLayerId;delete mark.locked;
 if(mark.objectId!==undefined)mark.objectId=id();
 if(names)mark.name=names.copyName(board,mark);
 if(mark.kind==='group')mark.members=mark.members.map(child=>keyboardFreshLayer(child,board,names,true));
 return compactStretchMark(ctx,board,mark,nested);
}
function keyboardInsertLayers(b,source){
 if(!source||!source.layers.length)return;
 const portable=!!source.assets;
 if(!portable&&source.noteId!==note.id)return;
 const {layers,assets}=portable?remapCanvasClipboard(source,note.assets,id):{layers:source.layers,assets:null};
 const offset=16/Math.max(boardScale(b),.1),start=b.marks.length;
 let dx=offset,dy=offset;
 if(portable&&source.noteId!==note.id){
  const rect=canvasCopyBounds(source);
  if(rect){const scale=boardScale(b),want=camera?[camera.x+boardWorld.clientWidth/(2*scale),camera.y+boardWorld.clientHeight/(2*scale)]:[b.w/2,b.h/2];
   dx=want[0]-(rect[0]+rect[2])/2;dy=want[1]-(rect[1]+rect[3])/2;}
 }
 const names=source.preserveNames?null:createElementCopyNamer(note);
 const added=layers.map(m=>keyboardFreshLayer(rebaseLayer(clone(m),source,b,dx,dy),b,names));
 const target={...b,marks:[...b.marks,...added]};
 gateBBoardTransition(b,target);
 changeBoards(note,()=>{if(assets)Object.assign(note.assets,assets);b.marks=target.marks;names?.commit()},{topologyBoard:b.id});
 source.preserveNames=false;
 keyboardSelect(b,b.marks.slice(start).map((mark,index)=>({mark,index:start+index})),added.length>1);
}
function duplicateCanvasSelection(b,items){
 if(items.length)keyboardInsertLayers(b,keyboardCopyLayers(b,items));
}
const canvasLayerClipboard='application/x-notee-canvas-elements';
let keyboardClipboard=null;
function canvasCopyBounds(source){
 const board={w:source.w,h:source.h,marks:source.layers};
 const rect=rectUnion(source.layers.map(m=>scenePaintBounds(ctx,board,m)).filter(Boolean));
 return rect?.every(Number.isFinite)?rect:null;
}
async function copySelectionPng(){
 const b=active(),items=b?keyboardSelection(b):[];
 if(!items.length)return;
 if(typeof ClipboardItem!=='function'||!navigator.clipboard?.write){toast('這個瀏覽器不支援複製 PNG');return}
 const source=keyboardCopyLayers(b,items),rect=canvasCopyBounds(source);
 if(!rect)return;
 const [l,t,r,z]=rect,area={x:l-2,y:t-2,w:Math.max(1,r-l+4),h:Math.max(1,z-t+4)};
 const target={w:b.w,h:b.h,marks:source.layers,asset:null},assets=note.assets;
 const png=async()=>{
  const fast=await renderPngInWorker(target,assets,area,{maxSide:2048});if(fast)return fast;
  const images=await loadBoardImages(target,assets),surface=document.createElement('canvas');
  paintExpanded(surface,target,images,area,null,null,Math.min(1,2048/Math.max(area.w,area.h)));
  return new Promise((ok,no)=>surface.toBlob(blob=>blob?ok(blob):no(Error('PNG failed')),'image/png'));
 };
 try{await navigator.clipboard.write([new ClipboardItem({'image/png':png()})]);keyboardClipboard=null;void clearLocalCanvasClipboard().catch(()=>{});toast('已複製 PNG')}
 catch{toast('無法複製 PNG，可改用匯出圖片')}
}

const localClipboardPattern=/^NOTEE local clipboard: ([0-9a-f-]{36}) \((\d+) elements\)$/i;
const copyFailedMarker='NOTEE (copy failed)';
function localClipboardLabel(token,count){return 'NOTEE local clipboard: '+token+' ('+count+' elements)'}
function replaceClipboardText(clip,text){
 clip.clearData();clip.setData('text/plain',text);
 if(clip.getData('text/plain')!==text)throw Error('Clipboard write unavailable');
}
function rejectCanvasCopy(clip){
 keyboardClipboard=null;
 try{replaceClipboardText(clip,copyFailedMarker)}catch{}
 toast('複製未完成，請重新複製或分批處理');
}
function pasteLocalCanvasClipboard(token){
 const b=active(),owner=note;
 const insert=source=>{
  if(active()!==b||note!==owner||mode==='view'||!source?.layers?.length||!source.assets)return false;
  try{keyboardInsertLayers(b,source);return true}catch{toast('無法貼上這組元素');return false}
 };
 if(keyboardClipboard?.token===token&&keyboardClipboard.source?.assets){insert(keyboardClipboard.source);return}
 // Another tab can request the token just after the copy event; wait briefly
 // for its IndexedDB transaction. Never fall back to an older clipboard.
 void (async()=>{
  try{
   let source=null;
   for(let attempt=0;attempt<12;attempt++){
    if(active()!==b||note!==owner)return;
    source=await readLocalCanvasClipboard(token);
    if(source)break;
    await new Promise(ok=>setTimeout(ok,100));
   }
   if(active()!==b||note!==owner)return;
   if(!source){toast('此大量剪貼簿僅能在原 NOTEE 網站使用，請重新複製');return}
   insert(source);
  }catch{if(active()===b&&note===owner)toast('無法讀取本機剪貼簿，請重新複製')}
 })();
}
for(const type of ['copy','cut'])document.addEventListener(type,e=>{
 if(!canvasKeyboardAvailable(e)||!e.clipboardData||mode==='view'||getSelection()?.toString())return;
 const b=active(),items=keyboardSelection(b).filter(({mark})=>type==='copy'||!isElementLocked(b,mark));
 if(!items.length)return;
 e.preventDefault();
 const token=id(),clip=e.clipboardData;
 let source,portableReady=false;
 try{
  const raw={...keyboardCopyLayers(b,items),preserveNames:type==='cut'};
  source=snapshotCanvasClipboard(raw,note.assets);
 }catch{rejectCanvasCopy(clip);return}
 try{
  const item=packCanvasClipboard(source,source.assets);
  replaceClipboardText(clip,item.plain);
  clip.setData('text/html',item.html);
  if(clip.getData('text/html')!==item.html)throw Error('HTML clipboard unavailable');
  try{clip.setData(canvasClipboardType,item.token);clip.setData(canvasLayerClipboard,token)}catch{}
  keyboardClipboard={token,source,portable:item.token};
  void clearLocalCanvasClipboard().catch(()=>{});
  portableReady=true;
 }catch{
  // Only Copy falls back to the local store. A failed portable Cut must not
  // delete the source before a durable clipboard is confirmed.
  if(type==='cut'){rejectCanvasCopy(clip);return}
  try{
   const label=localClipboardLabel(token,items.length);
   replaceClipboardText(clip,label);
   try{clip.setData(canvasLayerClipboard,token)}catch{}
   keyboardClipboard={token,source};
   toast('已複製 '+items.length+' 個元素');
   void saveLocalCanvasClipboard(token,source).catch(()=>{
    if(keyboardClipboard?.token===token)toast('只暫存於目前分頁，瀏覽器空間不足或無法儲存');
   });
  }catch{rejectCanvasCopy(clip)}
 }
 if(type==='cut'&&portableReady)deleteCanvasSelection(b,items);
});
document.addEventListener('paste',e=>{
 const clip=e.clipboardData;if(!clip)return;
 const available=canvasKeyboardAvailable(e)&&mode!=='view';
 if(available){
  const local=clip.getData(canvasLayerClipboard),custom=clip.getData(canvasClipboardType),html=clip.getData('text/html'),plain=clip.getData('text/plain');
  const ref=localClipboardPattern.exec(plain);
  if(ref){e.preventDefault();pasteLocalCanvasClipboard(ref[1]);return}
  if(plain===copyFailedMarker){e.preventDefault();toast('\u8907\u88fd\u672a\u5b8c\u6210\uff0c\u8acb\u91cd\u65b0\u8907\u88fd');return}
  if(local&&keyboardClipboard?.token===local){
   e.preventDefault();
   try{keyboardInsertLayers(active(),keyboardClipboard.source)}catch{toast('\u7121\u6cd5\u8cbc\u4e0a\u9019\u7d44\u5143\u7d20')}
   return;
  }
  if(custom||html.includes('data-notee-canvas="')){
   e.preventDefault();
   try{
    const source=unpackCanvasClipboard(custom,html);
    if(source)keyboardInsertLayers(active(),source);
   }catch{toast('這份剪貼簿資料無法貼上')}
   return;
  }
 }
 const imgs=pastedImageFiles(clip);
 if(imgs.length){++pasteRequest;e.preventDefault();if(dialog.open)dialog.close();importImages(imgs);return}
 if(!available)return;
 const plain=clip.getData('text/plain');
 if(!plain.trim())return;
 if(/^NOTEE \(\d+ elements\)$/.test(plain)){e.preventDefault();toast('剪貼簿沒有可編輯的元素資料');return}
 if(plain.length>50000){e.preventDefault();toast('文字太長，請分批貼上');return}
 const b=active(),s=boardScale(b),anchor=camera?[camera.x+boardWorld.clientWidth/(2*s),camera.y+boardWorld.clientHeight/(2*s)]:[b.w*.4,b.h*.4];
 e.preventDefault();
 const text={kind:'text',objectId:id(),points:[[anchor[0]/b.w,anchor[1]/b.h]],text:plain,color:inkField.value};
 keyboardInsertLayers(b,{noteId:note.id,w:b.w,h:b.h,layers:[text]});
});
function keyboardChooseShape(name){
 const shape=shapeChoice(name);
 if(shape)pickShape(shape);
}
const canvasKeys=[
 ['Mod+Z','復原',()=> $('undo').click(),'Mod+Shift+Z','重做',()=> $('redo').click()],
 ['Mod+Y','重做（替代鍵）',()=> $('redo').click()],
 ['Mod+C','複製元素'],['Mod+X','剪下未鎖定元素'],['Mod+V','貼上剪貼簿的元素、文字或圖片'],
 ['Mod+D','建立副本',duplicateCanvasSelection],
 ['Mod+A','全選',(b)=>keyboardSelect(b,layerKeys(b).flatMap(index=>{
  const mark=index<0?null:b.marks[index];return visibleElementBounds(b,mark)?[{mark,index}]:[];
 }))],
 ['Escape','取消選取'],['Delete','刪除未鎖定元素',deleteCanvasSelection,'Backspace','刪除（替代鍵）',deleteCanvasSelection],
 ['Mod+S','儲存版本',()=> $('saveVersion').click()],
 ['V','選取元素',()=>{if(!filterSelectedCohort(null))setMode('move')},'H','移動畫布',()=>setMode('pan')],
 ['P','畫筆',()=>setMode('pen'),'E','橡皮擦',()=>setMode('erase')],
 ['T','文字',()=>activateTextEditor(),'R','矩形',()=>keyboardChooseShape('rectangle')],
 ['O','圓形',()=>keyboardChooseShape('circle'),'L','線條',()=>keyboardChooseShape('line')],
 ['Space','按住並拖曳以平移畫布'],
 [']','移到最上層',null,'[','移到最下層',null],
 ['Mod+]','上移一層',null,'Mod+[','下移一層',null],
 ['Mod+Shift+L','鎖定／解鎖',keyboardLock],
 ['Mod+G','群組',()=>combineSelectedElements(),'Mod+Shift+G','取消群組',()=>ungroupSelection()],
 ['方向鍵','微調 1 px'],['Shift+方向鍵','微調 10 px'],['Ctrl+方向鍵','微調 0.1 px'],
 ['+','放大畫布',()=>zoomBoard(1),'-','縮小畫布',()=>zoomBoard(-1)],
 ['Mod++','放大畫布（替代鍵）',()=>zoomBoard(1),'Mod+-','縮小畫布（替代鍵）',()=>zoomBoard(-1)],
 ['Shift+1','符合全部',()=>zoomFit.click(),'Shift+2','縮放到選取元素',keyboardFitSelection],
 ['Mod+Shift+E','匯出 PNG',exportBoardImage],
 ['Mod+Shift+K','匯入圖片檔案',()=>selectImageFiles('photos')],
 ['?','查看鍵盤快捷鍵',()=>showCanvasKeyboardShortcuts()]
];
const canvasKeyboardRows=canvasKeys.flatMap(row=>Array.from({length:row.length>3?2:1},(_,i)=>row.slice(i*3,i*3+3)));
const canvasKeyboardActions=new Map(canvasKeyboardRows.filter(([, ,run])=>run).map(([key,,run])=>[key,run]));
const keyboardStacking={']':'front','[':'back','Mod+]':'raise','Mod+[':'lower'};
function showCanvasKeyboardShortcuts(){
 const list=el('dl',undefined,'canvas-keyboard-list');
 const mac=/Mac|iPad|iPhone/.test(navigator.platform);
 for(const [key,label] of canvasKeyboardRows){
  const row=el('div'),name=el('dt',label),description=el('dd');
  description.append(el('kbd',key.replace('Mod',mac?'⌘':'Ctrl').replace('Escape','Esc')));
  row.append(name,description);list.append(row);
 }
 popBrowse('鍵盤快捷鍵',list);
}
function canvasKeyboardKey(e){
 const mod=e.ctrlKey||e.metaKey,prefix=mod?'Mod+':'',key=e.key;
 if(!mod&&e.shiftKey&&(e.code==='Digit1'||e.code==='Digit2'))return 'Shift+'+e.code.at(-1);
 if(key==='?'&&!mod)return '?';
 if(key==='+'||key==='='||e.code==='NumpadAdd')return prefix+'+';
 if(key==='-'||e.code==='NumpadSubtract')return prefix+'-';
 return prefix+(e.shiftKey?'Shift+':'')+(key.length===1?key.toUpperCase():key);
}
document.addEventListener('keydown',e=>{
 if(!canvasKeyboardAvailable(e)||e.altKey||e.getModifierState('AltGraph'))return;
 const b=active(),key=canvasKeyboardKey(e);
 const button=e.target.closest?.('button,a,[role="button"],[role="slider"]');
 if(e.code==='Space')return;
 if(key==='Escape'){boxSelectRevision++;if(keyboardClearSelection())e.preventDefault();return}
 if(!e.metaKey&&!(e.ctrlKey&&e.shiftKey)&&e.key.startsWith('Arrow')){
  if(button)return;
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  const items=keyboardSelection(b);
  if(delta&&items.length&&mode!=='view'){
   const step=e.ctrlKey ? 0.1 : (e.shiftKey ? 10 : 1);
   e.preventDefault();keyboardNudge(b,items,...delta.map(n=>n*step));
  }
  return;
 }
 const stacking=Object.hasOwn(keyboardStacking,key)?keyboardStacking[key]:null;
 const run=canvasKeyboardActions.get(key);
 if(!run&&!stacking)return;
 if(mode==='view'&&!['H','V','?','Mod+S','Mod+Shift+E'].includes(key))return;
 if((key==='Delete'||key==='Backspace')&&button&&!drawingStage.contains(button))return;
 const items=keyboardSelection(b);
 // Without a selection, leave browser shortcuts such as Ctrl+D untouched.
 if(['Mod+D','Mod+G','Mod+Shift+G','Mod+Shift+L','Shift+2','Delete','Backspace'].includes(key)&&!items.length)return;
 if(stacking&&!items.length)return;
 e.preventDefault();
 if(e.repeat&&!['+','-','Mod++','Mod+-'].includes(key))return;
 if(stacking){const selected=items.map(e=>e.index);reorderCanvasLayers(b,layerOrder(b,selected,stacking),selected)}
 else run(b,items);
},true);
let nativePngPending=false;
async function exportNativePng(){
 const owner=note,b=active();if(!b||nativePngPending)return;
 finishInlineText(true);commitTextObjectDraft();
 dialog.close();nativePngPending=true;
 try{
  const current=active();if(!current||note!==owner)return;
  const frame=clone(current),assets={...owner.assets};
  toast('\u6b63\u5728\u532f\u51fa PNG');
  const blob=await renderPngInWorker(frame,assets,null,{nativeSize:true});
  if(note!==owner||active()?.id!==frame.id)return;
  if(!blob){toast('\u7121\u6cd5\u4ee5\u539f\u5c3a\u5bf8\u532f\u51fa\uff0c\u8acb\u8a66\u7528\u4e00\u822c\u532f\u51fa');return}
  saveAs(blob,'NOTEE-native.png');
 }catch{if(note===owner)toast('\u7121\u6cd5\u4ee5\u539f\u5c3a\u5bf8\u532f\u51fa\uff0c\u8acb\u8a66\u7528\u4e00\u822c\u532f\u51fa')}
 finally{nativePngPending=false;for(const id of ['menuExportImage','exportNativePng']){const button=$(id);if(button)button.disabled=false}}
}
$('settings').onclick=showSettings;
function openAnimationTimeline(){
 const owner=note,b=active();if(!b)return;
 finishInlineText(true);commitTextObjectDraft();
 if(!b.marks.length){toast('\u8acb\u5148\u65b0\u589e\u4e00\u500b\u5143\u7d20');return}
 const current=mode==='move'?currentElement(b)?.mark:null;
 const panel=createAnimationPanel({board:b,assets:owner.assets,label:m=>pickLabel(b,m),initial:b.marks.indexOf(current),
  save:(index,track)=>{
   if(note!==owner||active()!==b||!dialog.open||!box.contains(panel.root))return false;
   const mark=b.marks[index];if(!mark||mark.locked)return false;
   const next={...mark};if(track)next.animation=track;else delete next.animation;
   commitElementTransform({board:b,items:[{index,mark}],preview:new Map([[mark,next]])});
   return b.marks[index]===next;
  }
 });
 popBrowse('\u52d5\u756b\u6642\u9593\u8ef8',panel.root);disposeAnimationPreview=panel.dispose;
}
$('noteMenu').onclick=()=>{
 const owner=note;if(!owner)return;
 popBrowse('筆記操作',Object.assign(btn('匯出圖片',()=>{dismissDialog();void exportBoardImage()}),{id:'menuExportImage',disabled:nativePngPending}),...(keyboardSelection(active()).length?[btn('複製選取為 PNG',()=>{dismissDialog();void copySelectionPng()})]:[]),btn('自訂快捷選單',showToolShortcuts),btn('鍵盤快捷鍵',showCanvasKeyboardShortcuts),Object.assign(btn('動畫時間軸',openAnimationTimeline),{id:'openAnimation'}),Object.assign(btn('\u539f\u5c3a\u5bf8 PNG\uff08\u6700\u9ad8 8K\uff09',exportNativePng),{id:'exportNativePng',disabled:nativePngPending}),btn('刪除筆記',()=>confirmTrash(owner),'danger'));
};
function confirmTrash(owner){
 const move=btn('移到最近刪除',async()=>{
  if(note!==owner||owner.deletedAt||move.disabled)return;
  move.disabled=true;
  const next={...owner,deletedAt:stamp()};
  try{
   await put(next);
   Object.assign(owner,next);
   dirtySinceVersion=false;
   goHome();
   toast('已移到最近刪除');
  }catch{move.disabled=false;toast('無法刪除，筆記仍保留')}
 },'danger');
 popConfirm('刪除筆記？',titleNode(owner)??el('span',when(owner.updated)),btn('取消',()=>dialog.close()),move);
}
function showTrash(){
 const items=el('div',undefined,'trash-list');
 for(const n of [...cards.values()].filter(x=>x.deletedAt).sort((a,b)=>String(b.deletedAt).localeCompare(String(a.deletedAt)))){
  const row=el('div',undefined,'trash-row'),name=el('div');
  const title=titleNode(n);if(title)name.append(title);name.append(el('span',when(n.deletedAt),'muted'));
  const restore=btn('還原',async()=>{
   if(restore.disabled)return;restore.disabled=true;
   try{
    const full=await db.note(n.id);
    if(!full?.deletedAt)throw new Error('Note state changed');
    delete full.deletedAt;await put(full);list();showTrash();toast('已還原筆記')
   }
   catch{restore.disabled=false;toast('無法還原，請再試一次')}
  });
  restore.setAttribute('aria-label','還原 '+(displayTitle(n)||'筆記 '+when(n.updated)));row.append(name,restore);items.append(row);
 }
 if(!items.children.length)items.append(el('p','沒有已刪除的筆記','muted'));
 popBrowse('最近刪除',items);
}
/* Remote image editing disabled on this static preview. */
/* No install or service-worker writes from the Gate B preview. */
if(new URLSearchParams(location.search).get('renderer')==='rust'){try{await (await import('./photo-tone-wasm.js')).enableRustPhotoTone()}catch{document.documentElement.dataset.photoTone='canvas'}}
try{db=await openStorage(()=>{$('notes').textContent='請關閉其他 NOTEE 分頁，這裡會接著更新。'});for(const card of await db.summaries())cards.set(card.id,card);list()}catch{$('notes').textContent='本機儲存無法開啟，請使用一般瀏覽模式。'}

if(!gateBInstance)toast('無法載入編輯核心。現有筆記未改動，請重新連線後再開啟。');
if('serviceWorker' in navigator)navigator.serviceWorker.register(new URL('../../sw.js',import.meta.url)).catch(()=>{});
const installedVersion=239;
let versionCheck=false;
async function checkAvailableRelease(){
 if(versionCheck||document.hidden||!navigator.onLine)return;
 versionCheck=true;
 try{
  const resp=await fetch(new URL('../../release.json',import.meta.url),{cache:'no-store'});
  if(!resp.ok)return;
  const release=await resp.json(),next=/^v(\d+)$/.exec(release.version);
  if(!next||Number(next[1])<=installedVersion||$('updateApp'))return;
  const apply=btn('更新畫面',async()=>{
   apply.disabled=true;finishInlineText(true);commitTextObjectDraft();
   try{if(note)await save(note);location.reload()}catch{apply.disabled=false}
  },'quiet');
  apply.id='updateApp';
  const target=note?document.querySelector('#editor .top'):$('settings');
  if(target)target.after(apply);
 }catch{}finally{versionCheck=false}
}
void checkAvailableRelease();
document.addEventListener('visibilitychange',checkAvailableRelease);
window.addEventListener('online',checkAvailableRelease);
