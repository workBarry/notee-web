import {leafMarks} from './canvas-renderer.js';
import {ensureGraph,encodeVersions,decodeVersions} from './versions.js';
const NOTES='notes', SUMMARIES='summaries';

export const coverKey=note=>note.boards?.map(b=>b.asset&&!b.imageHidden?b.asset:[...leafMarks(b.marks??[])].find(m=>m.kind==='image')?.asset).find(Boolean);
export function describeNote(note){
 const key=coverKey(note);
 return {id:note.id,title:note.title,body:note.body,updated:note.updated,deletedAt:note.deletedAt,
  hasImage:Boolean(key),thumbnail:key?note.thumbnails?.[key]??null:null,versionCount:note.versions.length};
}
export function openStorage(onBlocked){

 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('notee',3);
  req.onupgradeneeded=()=>{
   const db=req.result;
   if(!db.objectStoreNames.contains(NOTES))db.createObjectStore(NOTES,{keyPath:'id'});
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
   resolve({
    summaries:()=>read(SUMMARIES,'getAll'),
    note:id=>read(NOTES,'get',id).then(decodeVersions),
    async *backupNotes(){
     const ids=await read(NOTES,'getAllKeys');
     for(const id of ids){const note=decodeVersions(await read(NOTES,'get',id));if(note)yield note}
    },
    put:(...notes)=>new Promise((ok,no)=>{
     const tx=db.transaction([NOTES,SUMMARIES],'readwrite');
     tx.oncomplete=ok;tx.onabort=()=>no(tx.error);
     try{
      for(const note of notes){
       ensureGraph(note);
       tx.objectStore(NOTES).put(encodeVersions(note));
       tx.objectStore(SUMMARIES).put(describeNote(note));
      }
     }catch(err){tx.abort();no(err)}
    })
   });
  };
 });
}
