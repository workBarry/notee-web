const format='notee-rust-payload-v1';
const pack=new TextEncoder(), unpack=new TextDecoder('utf-8',{fatal:true});
const fields=({title,body,boards})=>({title,body,boards});

export function createVersionCodec(instance){
 const w=instance.exports;
 function run(mode,base,tail){
  const len=8+base.length+tail.length;
  if(len>2_000_000)return null;
  const ptr=w.topology_input(len);
  if(!ptr)return null;
  const bytes=new Uint8Array(w.memory.buffer,ptr,len);
  bytes.set([78,84,80,49]);
  new DataView(bytes.buffer,ptr,len).setUint32(4,base.length,true);
  bytes.set(base,8);bytes.set(tail,8+base.length);
  const count=w.history_payload(mode);
  return count?new Uint8Array(w.memory.buffer,w.topology_output(),count).slice():null;
 }
 const cache=new WeakMap();
 const bytes=v=>pack.encode(JSON.stringify(fields(v)));
 return {
  encodeBytes:(base,next)=>run(1,base,next),
  replayBytes:(base,delta)=>run(2,base,delta),
  encode(note){
   const prior=new Map();
   const versions=note.versions.map(v=>{
    const {title,body,boards,...meta}=v,base=prior.get(v.parentId),value={title,body,boards};
    const cached=cache.get(v);
    const raw=cached?.raw??bytes(v);
    const delta=base&&base.depth<15?(cached?.parent===base.record&&cached?.parentDepth===base.depth?cached?.delta:run(1,base.raw,raw)):null;
    const keep=delta instanceof Uint8Array&&delta.length+12<raw.length;
    const depth=keep?base.depth+1:0;
    prior.set(v.id,{record:v,raw,depth});
    cache.set(v,{raw,parent:base?.record,parentDepth:base?.depth,delta});
    return keep?{...meta,rustDelta:delta}:{...meta,...value};
   });
   return {...note,historyEncoding:format,versions};
  },
  decode(note,legacyDecode){
   if(note?.historyEncoding!==format)return legacyDecode(note);
   const {historyEncoding,versions:encoded,...rest}=note,prior=new Map();
   const versions=encoded.map(row=>{
    const {rustDelta,...meta}=row,base=prior.get(row.parentId);
    let raw,value,depth=0;
    if(Object.hasOwn(row,'rustDelta')){
     if(!base||base.depth>=15||!(rustDelta instanceof Uint8Array))throw Error('Invalid Rust version base');
     raw=run(2,base.raw,rustDelta);
     if(!raw)throw Error('Invalid Rust version delta');
     value=JSON.parse(unpack.decode(raw));
     depth=base.depth+1;
    }else{value=fields(meta);raw=bytes(value)}
    if(typeof value.title!=='string'||typeof value.body!=='string'||!Array.isArray(value.boards))throw Error('Invalid version content');
    const record={...meta,...value};
    prior.set(row.id,{record,raw,depth});
    cache.set(record,{raw,parent:base?.record,parentDepth:base?.depth,delta:rustDelta??null});
    return record;
   });
   return {...rest,versions};
  }
 };
}
