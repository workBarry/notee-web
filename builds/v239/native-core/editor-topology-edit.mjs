import {encodeLayerTopology as encode,decodeValidatedLayerTopology as decode} from './working-document.mjs';

export function createTopologyEditor(instance){
 const w=instance.exports;
 let next=0x100000000n;
 const reserve=id=>{
  if(typeof id!=='string'||!/^(?:[1-9]\d{0,19})$/.test(id)||BigInt(id)>0xffffffffffffffffn)throw Error("Invalid layer identity");
  if(BigInt(id)>=next)next=BigInt(id)+1n;
 };
 const edit=(before,desired)=>{
  const assigned=new WeakMap(),used=new Set(),lookup=new Map();
  const walks=(nodes,visit)=>{for(const m of nodes){visit(m);if(m.kind==='group')walks(m.members,visit)}};
  function known(mark){
   const id=mark._coreLayerId;
   if(id===undefined)return;
   reserve(id);used.add(id);
  }
  walks(before,known);walks(desired,known);
  function project(nodes){
   const found=new Set();
   const list=marks=>marks.map(m=>{
    let id=m._coreLayerId??assigned.get(m);
    if(id===undefined){
     while(used.has(String(next)))next++;
     if(next>0xffffffffffffffffn)throw Error('Layer identity space exhausted');
     id=String(next++);used.add(id);
    }
    if(found.has(id))throw Error('Duplicate layer identity');
    found.add(id);assigned.set(m,id);
    return {id,children:m.kind==='group'?list(m.members):null};
   });
   return list(nodes);
  }
  const original=encode(project(before)),target=encode(project(desired));
  walks(desired,m=>lookup.set(assigned.get(m),m));
  const size=8+original.length+target.length;
  const ptr=w.topology_input(size);
  if(!ptr)throw Error('Unsupported layer topology size');
  const input=new Uint8Array(w.memory.buffer,ptr,size);
  input.set([78,84,88,49]);
  new DataView(input.buffer,input.byteOffset,8).setUint32(4,original.length,true);
  input.set(original,8);input.set(target,8+original.length);
  const length=w.document_topology_edit();
  if(!length)throw Error('Rust rejected layer transaction');
  const output=new Uint8Array(w.memory.buffer,w.topology_output(),length);
  if(length!==target.length||output.some((v,i)=>v!==target[i]))throw Error('Unexpected layer topology result');
  const materialize=nodes=>nodes.map(n=>{
   const m=lookup.get(n.id);
   if(n.children!==null){
    const children=materialize(n.children);
    if(children.some((child,i)=>child!==m.members[i]))return {...m,_coreLayerId:n.id,members:children};
   }
   return m;
  });
  const result=materialize(decode(output));
  // Store original IDs only after successful commit, so history can reinsert deleted objects.
  walks(before,m=>{m._coreLayerId=assigned.get(m)});
  walks(desired,m=>{m._coreLayerId=assigned.get(m)});
  return result;
 };
 edit.reserve=reserve;
 return edit;
}
