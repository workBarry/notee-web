// A durable checkpoint of the materialized working draft (not version snapshots).
// Original images are references in boards and stay in the transaction's MEDIA store.
const format='notee-working-draft-v1', block=256*1024;
const utf8=new TextEncoder(), text=new TextDecoder('utf-8',{fatal:true});
const record=note=>({title:note.title,body:note.body,boards:note.boards,versionDrafts:note.versionDrafts});
const bytes=value=>utf8.encode(JSON.stringify(value));
function checksum(data){
 let hash=2166136261;
 for(const b of data)hash=Math.imul(hash^b,16777619)>>>0;
 return hash;
}
function baseline(note){
 const head=note.versions.find(v=>v.id===note.headVersionId);
 return head?bytes(record(head)):new Uint8Array();
}
function binding(note,revision){return {noteId:note.id,head:note.headVersionId??null,revision}}
function valid(draft){
 return typeof draft?.title==='string'&&typeof draft.body==='string'&&Array.isArray(draft.boards)&&(draft.versionDrafts===undefined||Array.isArray(draft.versionDrafts));
}
export function captureWorkingDraft(note,revision,codec){
 const header=binding(note,revision),draft=record(note);
 if(!valid(draft))throw Error('Invalid working draft');
 const next=bytes(draft),base=baseline(note),chunks=[];
 for(let i=0;i<next.length;i+=block){
  const patch=codec.encodeBytes(base.subarray(i,i+block),next.subarray(i,i+block));
  if(!patch)throw Error('Rust could not encode working draft');
  chunks.push(patch);
 }
 return {format,...header,checksum:checksum(bytes([header,draft])),size:next.length,chunks};
}
export function restoreWorkingDraft(note,row,revision,codec,onRecovery=()=>{}){
 if(row===undefined)return note; // Old record: still read-only until the next user save.
 const header=binding(note,revision);
 if(row?.format!==format||row.noteId!==header.noteId||row.head!==header.head||row.revision!==header.revision)
  throw Error('Working draft does not match note revision');
 try{
  if(!Array.isArray(row.chunks)||!Number.isSafeInteger(row.size)||row.size<1||
     row.chunks.length!==Math.ceil(row.size/block)||
     row.chunks.some(p=>!(p instanceof Uint8Array)||p.length<16||p.length>block+16))
   throw Error('Invalid working checkpoint');
  const base=baseline(note),out=new Uint8Array(row.size);
  for(let i=0;i<row.chunks.length;i++){
   const pos=i*block,result=codec.replayBytes(base.subarray(pos,pos+block),row.chunks[i]);
   if(!result||result.length!==Math.min(block,row.size-pos))throw Error('Invalid working draft delta');
   out.set(result,pos);
  }
  const draft=JSON.parse(text.decode(out));
  if(!valid(draft)||checksum(bytes([header,draft]))!==row.checksum)throw Error('Working draft checksum mismatch');
  const {title,body,boards,versionDrafts,...meta}=note;
  return {...meta,...draft};
 }catch(error){
  const fallback=record(note);
  if(!valid(fallback)||checksum(bytes([header,fallback]))!==row.checksum)throw error;
  onRecovery();
  return note;
 }
}
