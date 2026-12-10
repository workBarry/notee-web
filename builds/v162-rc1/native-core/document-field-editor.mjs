const encode=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true});
export function createFieldEditor(instance){
 const w=instance.exports;
 return (field,current,expected,next)=>{
  const type=field==='title'?1:field==='body'?2:0;
  if(!type||[current,expected,next].some(value=>typeof value!=='string'))throw Error('Invalid document command');
  const [a,b,c]=[current,expected,next].map(value=>encode.encode(value));
  const length=12+a.length+b.length+c.length, ptr=w.topology_input(length);
  if(!ptr)throw Error('Unsupported edit size');
  const data=new Uint8Array(w.memory.buffer,ptr,length),view=new DataView(data.buffer,ptr,length);
  data.set([78,84,69,49]);view.setUint32(4,a.length,true);view.setUint32(8,b.length,true);
  data.set(a,12);data.set(b,12+a.length);data.set(c,12+a.length+b.length);
  const size=w.document_text_edit(type);
  if(!size)throw Error('Rust refused stale or invalid field edit');
  return decode.decode(new Uint8Array(w.memory.buffer,w.topology_output()+1,size-1));
 };
}
