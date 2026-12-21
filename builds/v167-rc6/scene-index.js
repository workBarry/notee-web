// Ordered broad-phase queries shared by rendering and editing. Exact hit tests belong to the caller.
export const rectsOverlap=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
export function createSceneIndex(cellSize=384){
 const cells=new Map(),entries=new Map(),overflow=new Set();let revision=0;
 function span([l,t,r,b]){return [l,t,r,b].map(v=>Math.floor(v/cellSize))}
 const usable=s=>s.every(Number.isSafeInteger);
 function remove(index){
  const o=entries.get(index);if(!o)return;
  for(const key of o.keys){const cell=cells.get(key);cell.delete(index);if(!cell.size)cells.delete(key)}
  overflow.delete(index);entries.delete(index);revision++;
 }
 function upsert(index,mark,bounds){
  remove(index);
  const keys=[];const valid=bounds?.length===4&&bounds.every(Number.isFinite);
  const range=valid?span(bounds):null;
  if(!range||!usable(range)||(range[2]-range[0]+1)*(range[3]-range[1]+1)>64)overflow.add(index);
  else for(let y=range[1];y<=range[3];y++)for(let x=range[0];x<=range[2];x++){
   const key=x+':'+y;let cell=cells.get(key);if(!cell){cell=new Set();cells.set(key,cell)}cell.add(index);keys.push(key);
  }
  entries.set(index,{index,mark,bounds:valid?bounds:null,keys});revision++;
 }
 function sync(marks,boundsFor){
  for(let i=0;i<marks.length;i++)if(entries.get(i)?.mark!==marks[i])upsert(i,marks[i],boundsFor(marks[i]));
  for(const index of entries.keys())if(index>=marks.length)remove(index);
 }
 function query(rect){
  if(!rect?.every(Number.isFinite))return [];
  const [l,t,r,b]=span(rect);
  const matches=i=>{const entry=entries.get(i);return !entry.bounds||rectsOverlap(entry.bounds,rect)};
  if(!usable([l,t,r,b])||(r-l+1)*(b-t+1)>256)return [...entries.keys()].filter(matches).sort((a,b)=>a-b).map(i=>entries.get(i));
  const result=new Set([...overflow].filter(matches));
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)for(const i of cells.get(x+':'+y)??[])if(matches(i))result.add(i);
  return [...result].sort((a,b)=>a-b).map(i=>entries.get(i));
 }
 function clear(){if(entries.size)revision++;cells.clear();entries.clear();overflow.clear()}
 return {query,sync,upsert,clear,get revision(){return revision}};
}
