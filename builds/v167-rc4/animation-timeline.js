// Tracks are stored on their layer, not indexed by stack position. All offsets
// are in the layer's local axes so grouping or reordering won't retarget them.
export const MAX_ANIMATION_MS=60_000;
export const MAX_ANIMATION_KEYS=120;
export const MAX_ANIMATION_OFFSET=16_384;

export function validAnimationTrack(track){
 if(!track||track.v!==1||!Array.isArray(track.keys)||!track.keys.length||track.keys.length>MAX_ANIMATION_KEYS)return false;
 let prior=-1;
 return track.keys.every(k=>{
  if(!k||!Number.isInteger(k.ms)||k.ms<=prior||k.ms>MAX_ANIMATION_MS||
     ![k.x,k.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=MAX_ANIMATION_OFFSET)||
     (k.ease!=='linear'&&k.ease!=='hold'))return false;
  prior=k.ms;return true;
 });
}
export function sampleAnimation(track,time){
 const keys=track?.keys;if(!keys?.length)return {x:0,y:0};
 const t=Number.isFinite(time)?Math.max(0,time):0;
 let l=0,r=keys.length;
 while(l<r){const mid=(l+r)>>1;if(keys[mid].ms<=t)l=mid+1;else r=mid}
 const a=l?keys[l-1]:{ms:0,x:0,y:0,ease:'linear'},b=keys[l];
 if(!b||a.ms===t||a.ease==='hold')return {x:a.x,y:a.y};
 const p=(t-a.ms)/(b.ms-a.ms);return {x:a.x+(b.x-a.x)*p,y:a.y+(b.y-a.y)*p};
}
export function putAnimationKey(track,key){
 const keys=(track?.keys??[]).filter(k=>k.ms!==key.ms);
 keys.push({ms:key.ms,x:key.x,y:key.y,ease:key.ease});keys.sort((a,b)=>a.ms-b.ms);
 const result={v:1,keys};
 if(!validAnimationTrack(result))throw Error('Invalid animation key or track capacity exceeded');
 return result;
}
export function removeAnimationKey(track,ms){
 const keys=track?.keys.filter(k=>k.ms!==ms);
 return keys?.length?{v:1,keys}:undefined;
}
export function animationDuration(board){
 let end=0;
 const scan=m=>{
  end=Math.max(end,m.animation?.keys.at(-1)?.ms??0);
  if(m.kind==='group')for(const child of m.members)scan(child);
 };
 for(const m of board.marks)scan(m);
 return end;
}
export function projectAnimationFrame(board,time){
 const mapped=marks=>{
  let changed=false;
  const next=marks.map(mark=>{
   const members=mark.kind==='group'?mapped(mark.members):undefined;
   const {x,y}=sampleAnimation(mark.animation,time);
   if(!x&&!y&&(!members||members===mark.members))return mark;
   const view={...mark};
   if(members)view.members=members;
   if(x||y){
    const [a,b,c,d,e,f]=mark.transform??[1,0,0,1,0,0];
    view.transform=[a,b,c,d,e+a*x+c*y,f+b*x+d*y];
   }
   changed=true;return view;
  });
  return changed?next:marks;
 };
 const marks=mapped(board.marks);
 return marks===board.marks?board:{...board,marks};
}
