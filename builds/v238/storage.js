import {encodeCompatibleNote} from './native-core/v158-rc-writer.mjs';
import {gateBInstance} from "./native-core/gate-b-test-core.mjs";
import {captureWorkingDraft,restoreWorkingDraft} from "./native-core/working-draft-codec.mjs";
import {gateBVersionCodec} from "./versions.js";
import {attachLegacyRecovery,decodeWithRecovery} from "./native-core/version-recovery.mjs";
import {encodeLegacyVersions} from "./versions.js";
import {leafMarks} from './canvas-renderer.js';
import {ensureGraph,encodeVersions,decodeVersions} from './versions.js';
const NOTES='notes', SUMMARIES='summaries', ERASE_LOG='eraseLog', MEDIA='media';
const mediaRange=id=>IDBKeyRange.bound([id],[id,[]],false,true);
const MAX_ERASE_LOG=24;
const logRange=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
const revision=()=>crypto.randomUUID();
function replayErase(note,row){
 const board=note.boards.find(b=>b.id===row.board);
 if(!board||!Array.isArray(board.marks))throw Error('Missing erase checkpoint board');
 const changes=row.marks.map(([index,cut])=>{
  const before=board.marks[index];
  if(!before)throw Error('Missing erase checkpoint element');
  const after={...before,cuts:[...(before.cuts||[]),cut]};
  board.marks[index]=after;return {index,before,after};
 });
 const image=row.image?{before:board.imageCuts||[],after:[...(board.imageCuts||[]),row.image]}:null;
 if(image)board.imageCuts=image.after;
 const history=note.editSteps??={past:[],future:[]};
 history.past.push({kind:'eraseChanges',board:row.board,changes,image,imageHidden:null});
 if(history.past.length>40)history.past.shift();
 history.future=[];note.updated=row.updated;
 return note;
}

function firstImageKey(board){
 if(board.asset&&!board.imageHidden)return board.asset;
 for(const mark of leafMarks(board.marks??[]))if(mark.kind==='image')return mark.asset;
}
export function coverKey(note){
 for(const board of note.boards??[]){
  const key=firstImageKey(board);
  if(key)return key;
 }
}
export function describeNote(note){
 const key=coverKey(note);
 return {id:note.id,title:note.title,body:note.body,updated:note.updated,deletedAt:note.deletedAt,
  hasImage:Boolean(key),thumbnail:key?note.thumbnails?.[key]??null:null,hasCanvas:note.boards?.some(b=>!!(b.asset&&!b.imageHidden||b.marks?.length))??false,versionCount:note.versions.length};
}
export function openStorage(onBlocked){

 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('notee',5);
  req.onupgradeneeded=()=>{
   const db=req.result;
   if(!db.objectStoreNames.contains(NOTES))db.createObjectStore(NOTES,{keyPath:'id'});
   if(!db.objectStoreNames.contains(ERASE_LOG))db.createObjectStore(ERASE_LOG,{keyPath:['id','seq']});
   if(!db.objectStoreNames.contains(MEDIA))db.createObjectStore(MEDIA,{keyPath:['id','key']});
   if(db.objectStoreNames.contains(SUMMARIES))return;
   const summaries=db.createObjectStore(SUMMARIES,{keyPath:'id'});
   const cursor=req.transaction.objectStore(NOTES).openCursor();
   cursor.onsuccess=()=>{
    const row=cursor.result;
    if(row){summaries.put(describeNote(row.value));row.continue()}
   };
  };
  req.onblocked=()=>onBlocked?.();
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   db.onversionchange=()=>db.close();
   function read(store,method,...args){
    return new Promise((ok,no)=>{
     const request=db.transaction(store).objectStore(store)[method](...args);
     request.onsuccess=()=>ok(request.result);
     request.onerror=()=>no(request.error);
    });
   }
   const state=new WeakMap(),stale=new WeakSet();
   const readNote=id=>new Promise((ok,no)=>{
    const tx=db.transaction([NOTES,ERASE_LOG,MEDIA]);
    const snapshot=tx.objectStore(NOTES).get(id),log=tx.objectStore(ERASE_LOG).getAll(logRange(id));
    let media;
    snapshot.onsuccess=()=>{if(snapshot.result?._separateMedia)media=tx.objectStore(MEDIA).getAll(mediaRange(id))};
    tx.onabort=()=>no(tx.error);
    tx.oncomplete=()=>{
     try{
      if(!snapshot.result){ok(undefined);return}
      const {_saveRev,_separateMedia,...raw}=snapshot.result;
      if(media)raw.assets=Object.fromEntries(media.result.map(({key,source})=>[key,source]));
      const {_workingDraftCore,...rest}=raw;const note=restoreWorkingDraft(decodeWithRecovery(rest,_saveRev,decodeVersions,()=>{globalThis.gateBRecoveredNote=raw.id}),_workingDraftCore,_saveRev,gateBVersionCodec,()=>{globalThis.gateBRecoveredDraft=raw.id});
      let rev=_saveRev,seq=0;
      for(const row of log.result){
       if(!rev||row.parent!==rev||row.seq!==seq+1)throw Error('Broken erase save chain');
       replayErase(note,row);rev=row.rev;seq=row.seq;
      }
      state.set(note,{rev,seq,media:_separateMedia?{...note.assets}:null});
      ok(note);
     }catch(error){no(error)}
    };
   });
   const put=(...notes)=>writeNotes(notes);
   const writeNotes=(notes,prepared=null)=>new Promise((ok,no)=>{
    if(!gateBInstance){no(Error("Shared core unavailable; read-only session"));return}

    if(notes.some(note=>stale.has(note))){no(Error('Note changed in another tab; reopen before saving'));return}
    const tx=db.transaction([NOTES,SUMMARIES,ERASE_LOG,MEDIA],'readwrite');
    const scheduled=[];let conflict=false;
    tx.oncomplete=ok;tx.onabort=()=>{
     for(const [note,entry] of scheduled)if(state.get(note)===entry)state.delete(note);
     no(conflict?Error('Note changed in another tab; reopen before saving'):(tx.error??Error('Snapshot transaction aborted')));
    };
    try{
     for(const note of notes){
      ensureGraph(note);
      const prev=state.get(note);
       if(prev){
        // Queue the check before any writes. A stale tab cannot compact someone else's changes.
        const head=tx.objectStore(SUMMARIES).get(note.id);
        head.onsuccess=()=>{if(head.result?._saveRev!==prev.rev){conflict=true;stale.add(note);tx.abort()}};
       }
       const media={...note.assets},entry={rev:revision(),seq:0,media};
       const {assets:ignored,...encoded}=prepared??encodeCompatibleNote(note),images=tx.objectStore(MEDIA);
       // Old snapshots migrate on the next successful save, in the same transaction as their originals.
       if(!prev?.media)images.delete(mediaRange(note.id));
       else for(const key of Object.keys(prev.media))if(!Object.hasOwn(media,key))images.delete([note.id,key]);
       for(const [key,source] of Object.entries(media)){
        if(!prev?.media||source!==prev.media[key])images.put({id:note.id,key,source});
       }
       const record={...encoded,_saveRev:entry.rev,_separateMedia:true};
      tx.objectStore(NOTES).put(record);
      tx.objectStore(ERASE_LOG).delete(logRange(note.id));
      tx.objectStore(SUMMARIES).put({...describeNote(note),_saveRev:entry.rev});
      state.set(note,entry);scheduled.push([note,entry]);
     }
    }catch(err){tx.abort();no(err)}
   });
   async function putVersion(note){
    if(!gateBInstance||stale.has(note)||typeof Worker!=="function")return put(note);
    ensureGraph(note);
    const prior=state.get(note),head=note.headVersionId,updated=note.updated;
    const result=await new Promise(resolve=>{
     let worker,timer;
     const finish=value=>{clearTimeout(timer);worker?.terminate();resolve(value)};
     try{
      worker=new Worker(new URL("./version-save-worker.js",import.meta.url),{type:"module"});
      worker.onmessage=e=>{
       if(e.data?.ready===true){clearTimeout(timer);timer=setTimeout(()=>finish({ok:false,error:"Version preparation timed out"}),20000);try{worker.postMessage(note)}catch{finish(null)}}
       else finish(e.data);
      };
      worker.onerror=e=>{e.preventDefault();finish(null)};
      timer=setTimeout(()=>finish(null),4000);
     }catch{finish(null)}
    });
    if(!result||head!==note.headVersionId||updated!==note.updated||prior!==state.get(note))return put(note);
    if(!result.ok)throw Error(result.error||"Version preparation failed");
    // Commit through the same atomic transaction and conflict check as ordinary saves.
    return writeNotes([note],result.note);
   }
   // One write per completed stroke. The note checkpoint and backup format are unchanged.
   function putErase(note,op){
    if(!gateBInstance)return Promise.reject(Error("Shared core unavailable; read-only session"));
    const prev=state.get(note);
    const board=note.boards.find(b=>b.id===op.board);
    if(!prev?.rev||prev.seq>=MAX_ERASE_LOG||!board||board.marks.length<500||op.kind!=='eraseChanges'||op.imageHidden||
       note.editSteps?.past.at(-1)!==op||op.changes.some(c=>!c.after||c.after.cuts?.length!==(c.before.cuts?.length??0)+1))
      return put(note);
    const entry={rev:revision(),seq:prev.seq+1,media:prev.media},row={id:note.id,seq:entry.seq,rev:entry.rev,parent:prev.rev,
     board:op.board,updated:note.updated,marks:op.changes.map(({index,after})=>[index,after.cuts.at(-1)]),
     image:op.image?.after.at(-1)??null};
    const summary={...describeNote(note),_saveRev:entry.rev};
    return new Promise((ok,no)=>{
     if(stale.has(note)){no(Error('Note changed in another tab; reopen before saving'));return}
     const tx=db.transaction([SUMMARIES,ERASE_LOG],'readwrite'),head=tx.objectStore(SUMMARIES).get(note.id);
     let conflict=false;
     tx.oncomplete=ok;
     tx.onabort=()=>{if(state.get(note)===entry)state.delete(note);no(conflict?Error('Note changed in another tab; reopen before saving'):(tx.error??Error('Erase log transaction aborted')))};
     state.set(note,entry);
     head.onsuccess=()=>{
      if(head.result?._saveRev!==prev.rev){conflict=true;stale.add(note);tx.abort();return}
      tx.objectStore(ERASE_LOG).put(row);
      tx.objectStore(SUMMARIES).put(summary);
     };
    });
   }
   resolve({
    summaries:()=>read(SUMMARIES,'getAll').then(rows=>rows.map(({_saveRev,...row})=>row)),
    note:readNote,
    // Erase logs never reorder or replace image assets. Home does not replay edit history for a cover.
    cover:id=>new Promise((ok,no)=>{
     const tx=db.transaction([NOTES,MEDIA]),snapshot=tx.objectStore(NOTES).get(id);
     let result=null;
     tx.onabort=()=>no(tx.error);tx.oncomplete=()=>ok(result);
     snapshot.onsuccess=()=>{
      const raw=snapshot.result,key=raw&&coverKey(raw);
      if(!key)return;
      result={thumbnail:raw.thumbnails?.[key]??null,source:raw.assets?.[key]??null};
      if(raw._separateMedia&&!result.thumbnail){
       const media=tx.objectStore(MEDIA).get([id,key]);
       media.onsuccess=()=>{result.source=media.result?.source??null};
      }
     };
    }),
    async *backupNotes(){
     const ids=await read(NOTES,'getAllKeys');
     for(const id of ids){const note=await readNote(id);if(note)yield note}
    },
    put,putErase,putVersion
   });
  };
 });
}

/** Separate, replace-only clipboard cache. Never migrate or modify note storage. */
function localClipboardStore(mode,action){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('notee-local-clipboard',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('entry',{keyPath:'id'});
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(Error('Clipboard storage blocked'));
  req.onsuccess=()=>{
   const db=req.result;let tx,request;
   try{tx=db.transaction('entry',mode);request=action(tx.objectStore('entry'))}
   catch(e){db.close();reject(e);return}
   tx.oncomplete=()=>{db.close();resolve(request.result)};
   tx.onabort=()=>{db.close();reject(tx.error??Error('Clipboard storage failed'))};
   tx.onerror=()=>{};
  };
 });
}
export const saveLocalCanvasClipboard=(token,source)=>localClipboardStore('readwrite',store=>store.put({id:'latest',token,source}));
export async function readLocalCanvasClipboard(token){
 const record=await localClipboardStore('readonly',store=>store.get('latest'));
 return record?.token===token?record.source:null;
}
export const clearLocalCanvasClipboard=()=>localClipboardStore('readwrite',store=>store.delete('latest'));
