export function createVersionPlanner(instance){
 const w=instance.exports;
 return (note)=>{
  const rows=note.versions;
  if(!Array.isArray(rows)||rows.length>249998)throw Error('Unsupported version history');
  const length=12+8*rows.length,offset=w.topology_input(length);
  if(!offset)throw Error('Unable to allocate version history');
  const bytes=new Uint8Array(w.memory.buffer,offset,length), view=new DataView(bytes.buffer,offset,length);
  bytes.set([78,84,72,49]);
  view.setUint32(4,rows.length,true);
  const ids=new Map(), branches=new Map();
  for(const [index,row] of rows.entries()){
   if(typeof row.id!=='string'||!row.id||ids.has(row.id)||
      typeof row.branchId!=='string'||!row.branchId)throw Error('Invalid version identity');
   const parent=row.parentId===null?0:ids.get(row.parentId);
   if(parent===undefined)throw Error('Invalid version parent');
   if(!branches.has(row.branchId))branches.set(row.branchId,branches.size+1);
   view.setUint32(12+8*index,parent,true);
   view.setUint32(16+8*index,branches.get(row.branchId),true);
   ids.set(row.id,index+1);
  }
  const headIndex=note.headVersionId==null?0:ids.get(note.headVersionId);
  if(headIndex===undefined)throw Error('Invalid current version');
  view.setUint32(8,headIndex,true);
  const result=w.history_plan();
  if(!result)throw Error('Rust rejected version graph');
  return {head:headIndex?rows[headIndex-1]:undefined,branchesFromPast:result===3};
 };
}

export function createHistoryRemover(instance){
 const w=instance.exports;
 return (note,kind,target)=>{
  const rows=note.versions,ids=new Map(rows.map((v,i)=>[v.id,i+1])),branches=new Map([['main',1]]);
  if(ids.size!==rows.length||!ids.has(note.headVersionId))return null;
  for(const row of rows)if(!branches.has(row.branchId))branches.set(row.branchId,branches.size+1);
  const selector=kind==='version'?ids.get(target):kind==='branch'?branches.get(target):null;
  if(!selector)return null;
  const len=24+12*rows.length,ptr=w.topology_input(len);
  if(!ptr)throw Error('Unsupported version graph size');
  const bytes=new Uint8Array(w.memory.buffer,ptr,len),v=new DataView(bytes.buffer,ptr,len);
  bytes.set([78,72,82,49]);
  const set=(p,n)=>v.setUint32(p,n,true);
  [rows.length,ids.get(note.headVersionId),branches.get('main'),kind==='version'?1:2,selector]
   .forEach((n,i)=>set(4+i*4,n));
  for(const [i,row] of rows.entries()){
   const parent=row.parentId==null?0:ids.get(row.parentId);
   if(parent===undefined||!row.branchId||!row.id)throw Error('Invalid history identity');
   [parent,branches.get(row.branchId),Number(row.locked===true)].forEach((n,j)=>set(24+i*12+j*4,n));
  }
  const size=w.history_remove();
  if(!size)return null;
  const out=new DataView(w.memory.buffer,w.topology_output(),size),survivors=new Set(),versions=[];
  for(let pos=0;pos<size;pos+=8){
   const row=rows[out.getUint32(pos,true)-1],p=out.getUint32(pos+4,true);
   if(!row||(p&&!rows[p-1])||survivors.has(row.id))throw Error('Invalid history result');
   const parentId=p?rows[p-1].id:null;
   if(parentId&&!survivors.has(parentId))throw Error('Invalid surviving parent');
   survivors.add(row.id);versions.push(parentId===row.parentId?row:{...row,parentId});
  }
  return {versions,drafts:note.versionDrafts?.filter(v=>survivors.has(v.base))};
 };
}
