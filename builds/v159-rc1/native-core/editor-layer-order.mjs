import {encodeLayerTopology,decodeValidatedLayerTopology} from './working-document.mjs';

// An implicit background is supplied as a virtual image layer by the editor adapter.
export function reorderExistingLayers(marks,desired,core,first=null){
 if(!Array.isArray(marks)||desired.length!==marks.length||new Set(desired).size!==marks.length||
    desired.some(mark=>!marks.includes(mark)))throw Error('Layer order must be a permutation');
 const ids=new WeakMap(),payload=new Map(),reserved=new Set();
 let next=1n;
 function visit(nodes,fn){
  for(const node of nodes){
   fn(node);
   if(node.kind==='group')visit(node.members,fn);
  }
 }
 visit(marks,mark=>{
  if(mark._coreLayerId===undefined)return;
  const id=mark._coreLayerId;
  if(typeof id!=='string'||!/^\d{1,20}$/.test(id)||BigInt(id)===0n||BigInt(id)>0xffffffffffffffffn||String(BigInt(id))!==id)
   throw Error('Invalid persisted layer identity');
  if(reserved.has(id))throw Error('Duplicate persisted layer identity');
  reserved.add(id);
 });
 function project(nodes){
  return nodes.map(mark=>{
   let id=mark._coreLayerId;
   if(id===undefined){
    while(reserved.has(String(next)))next++;
    id=String(next++);
    reserved.add(id);
   }
   if(ids.has(mark))throw Error('Layer object cannot occupy multiple slots');
   ids.set(mark,id);payload.set(id,mark);
   return {id,children:mark.kind==='group'?project(mark.members):null};
  });
 }
 let order=project(marks), snapshot=encodeLayerTopology(order),moves=0;
 function move(mark,index){
  const id=ids.get(mark);
  if(order[index].id===id)return;
  snapshot=core(snapshot,{layer:id,parent:null,index}).snapshot;
  order=decodeValidatedLayerTopology(snapshot);
  moves++;
 }
 if(first){
  const index=desired.indexOf(first);
  if(index<0)throw Error("Preferred layer is not in the desired order");
  move(first,index);
 }
 for(const [index,mark] of desired.entries())move(mark,index);
 if(order.length!==desired.length||order.some((node,i)=>payload.get(node.id)!==desired[i]))
  throw Error('Core returned a different layer order');
 // Commit identities only after all Rust moves succeeded.
 visit(marks,mark=>{mark._coreLayerId=ids.get(mark)});
 return {marks:order.map(node=>payload.get(node.id)),moves};
}
