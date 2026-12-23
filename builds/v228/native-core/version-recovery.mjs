// Isolated dual-format bridge. Version history only; original image bytes stay in MEDIA.
const rustFormat='notee-rust-payload-v1', legacyFormat='notee-delta-v1';
const encoder=new TextEncoder();

function fingerprint(record){
 return encoder.encode(JSON.stringify(record)).reduce((state,b)=>Math.imul(state^b,16777619)>>>0,2166136261);
}

export function attachLegacyRecovery(encoded,note,revision,encodeLegacy){
 if(encoded.historyEncoding!==rustFormat)return encoded;
 const {versions,historyEncoding}=encodeLegacy(note);
 if(historyEncoding!==legacyFormat||typeof revision!=='string'||!revision)throw Error('Invalid history recovery metadata');
 const data={noteId:note.id,head:note.headVersionId,revision,versions};
 return {...encoded,_historyRecovery:{data,check:fingerprint(data)}};
}

export function decodeWithRecovery(raw,revision,decode,onRecovery=()=>{}){
 const {_historyRecovery,...snapshot}=raw;
 try{return decode(snapshot)}catch(primaryError){
  const recovery=_historyRecovery?.data;
  if(snapshot.historyEncoding!==rustFormat||!recovery||
     recovery.noteId!==snapshot.id||recovery.head!==snapshot.headVersionId||
     typeof revision!=='string'||!revision||recovery.revision!==revision||
     !Array.isArray(recovery.versions)||fingerprint(recovery)!==_historyRecovery.check||
     (recovery.head!=null&&!recovery.versions.some(v=>v.id===recovery.head))){
   throw primaryError;
  }
  const note=decode({...snapshot,versions:recovery.versions,historyEncoding:legacyFormat});
  onRecovery();
  return note;
 }
}
