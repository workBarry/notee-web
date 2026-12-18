const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const bytes=value=>enc.encode(JSON.stringify(value===undefined?null:value));
const chunk=256*1024;

export function createPropertyCore(instance){
 const w=instance.exports;
 return (before,expected,next)=>{
  const length=12+before.length+expected.length+next.length,ptr=w.topology_input(length);
  if(!ptr)throw Error('Unable to allocate property command');
  const input=new Uint8Array(w.memory.buffer,ptr,length),view=new DataView(input.buffer,ptr,length);
  input.set([78,80,79,49]);view.setUint32(4,before.length,true);view.setUint32(8,expected.length,true);
  input.set(before,12);input.set(expected,12+before.length);input.set(next,12+before.length+expected.length);
  const size=w.document_properties();
  if(!size)throw Error('Rust rejected property precondition');
  return new Uint8Array(w.memory.buffer,w.topology_output()+1,size-1).slice();
 };
}

// The UI supplies a proposed value. Rust owns comparison, patch application
// and the resulting bytes. Nothing is published until all pieces replay.
export function applyPropertyCommand(codec,current,expected,next){
 const a=bytes(current),b=bytes(expected),c=bytes(next),out=new Uint8Array(c.length);
 const end=Math.max(a.length,b.length,c.length);
 for(let i=0;i<end;i+=chunk){
  const before=b.subarray(i,i+chunk),target=c.subarray(i,i+chunk);
  const live=a.subarray(i,i+chunk);
  const applied=codec(live,before,target);
  if(applied.length!==target.length)throw Error("Unexpected Rust property response");
  out.set(applied,i);
 }
 return JSON.parse(dec.decode(out));
}
export function prepareMarkProperties(codec,current,expected,next){
 // Transient editor IDs are stored beside the payload, not part of its value.
 const value=mark=>JSON.parse(JSON.stringify(mark,(key,v)=>key==='_coreLayerId'?undefined:v));
 if(current.kind!==next.kind||current.asset!==next.asset||
    (expected._coreLayerId&&current._coreLayerId&&expected._coreLayerId!==current._coreLayerId))
  throw Error('Cannot replace element identity or source through a property edit');
 const applied=applyPropertyCommand(codec,value(current),value(expected),value(next));
 const sync=(src,target,render)=>{
  if(src?.kind===target.kind&&src?._coreLayerId!==undefined)target._coreLayerId=src._coreLayerId;
  for(const [key,val] of Object.entries(render)){
   if(key==='members')val.forEach((m,i)=>sync(src?.members?.[i],target.members[i],m));
   else target[key]=val;
  }
 };
 return ()=>sync(current,next,applied);
}
