
const I=[1,0,0,1,0,0];
const matrixOK=v=>Array.isArray(v)&&v.length===6&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e12)&&Math.abs(v[0]*v[3]-v[1]*v[2])>1e-10;
const pointOK=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e12);
export const regionLimit=8;
export const validStretchOps=ops=>ops===undefined||Array.isArray(ops)&&ops.length<=2*regionLimit+1&&ops.filter(o=>o?.clip).length<=regionLimit&&ops.every(o=>o&&matrixOK(o.matrix)&&(o.clip===undefined||Array.isArray(o.clip)&&o.clip.length===4&&o.clip.every(pointOK)));
const mul=([a,b,c,d,e,f],[g,h,i,j,k,l])=>[a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
const inv=([a,b,c,d,e,f])=>{const q=a*d-b*c;return [d/q,-b/q,-c/q,a/q,(c*f-d*e)/q,(b*e-a*f)/q]};
const xy=([a,b,c,d,e,f],[x,y])=>[a*x+c*y+e,b*x+d*y+f];
const corners=([l,t,r,b])=>[[l,t],[r,t],[r,b],[l,b]];
const bounds=pts=>[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
const union=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];
export const usableStretchOps=m=>m?.stretchOps?.length&&validStretchOps(m.stretchOps)?m.stretchOps:null;
export function makeStretch(mark,source,target,region){
 const [l,t,r,b]=source,[x,y,u,v]=target,sx=(u-x)/(r-l),sy=(v-y)/(b-t);
 const outer=mark.transform??I,local=inv(outer),matrix=mul(local,mul([sx,0,0,sy,x-sx*l,y-sy*t],outer));
 const ops=[...(usableStretchOps(mark)??[])];
 if(!region&&ops.length&&!ops.at(-1).clip&&!mark.cuts?.some(c=>c.afterStretch===ops.length)){
  ops[ops.length-1]={matrix:mul(matrix,ops.at(-1).matrix)};
 }else ops.push(region?{matrix,clip:corners(source).map(p=>xy(local,p))}:{matrix});
 return validStretchOps(ops)?{...mark,stretchOps:ops}:null;
}
export function rebaseStretchOps(ops,k,x,y){
 if(!ops?.length)return {};
 const A=[k,0,0,k,x,y],B=inv(A);
 return {stretchOps:ops.map(o=>({...o,matrix:mul(A,mul(o.matrix,B)),...(o.clip?{clip:o.clip.map(p=>xy(A,p))}:{})}))};
}
export function stretchedBounds(rect,ops){
 for(const {matrix,clip} of ops){
  if(!clip){rect=bounds(corners(rect).map(p=>xy(matrix,p)));continue}
  const [a,b,c,d]=bounds(clip),crop=[Math.max(a,rect[0]),Math.max(b,rect[1]),Math.min(c,rect[2]),Math.min(d,rect[3])];
  if(crop[0]<crop[2]&&crop[1]<crop[3])rect=union(rect,bounds(corners(crop).map(p=>xy(matrix,p))));
 }
 return rect;
}
export function affineStretchMatrix(m){
 const ops=usableStretchOps(m);
 if(ops?.some(o=>o.clip))return null;
 return ops?.reduceRight((out,o)=>mul(out,o.matrix),m.transform??I)??m.transform??I;
}

const compiledOps=new WeakMap();
function compiled(ops){
 let ready=compiledOps.get(ops);if(ready)return ready;
 ready=ops.map(o=>o.clip?{...o,back:inv(o.matrix),target:o.clip.map(p=>xy(o.matrix,p))}:{...o,back:inv(o.matrix)});
 compiledOps.set(ops,ready);return ready;
}
const polygonSign=pts=>Math.sign(pts.reduce((s,p,i)=>{const q=pts[(i+1)%pts.length];return s+p[0]*q[1]-p[1]*q[0]},0));
function halfPlane(polygon,a,b,winding,keepInside,pad=0){
 if(!polygon.length)return polygon;
 const margin=pad*Math.hypot(b[0]-a[0],b[1]-a[1])*(keepInside?1:-1);
 const side=p=>winding*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))+margin;
 const result=[];
 let p=polygon.at(-1),v=side(p);
 for(const q of polygon){
  const u=side(q),inP=keepInside?v>=0:v<=0,inQ=keepInside?u>=0:u<=0;
  if(inP!==inQ){const k=v/(v-u);result.push([p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1])])}
  if(inQ)result.push(q);
  p=q;v=u;
 }
 // A line has no area. Keeping points until this step also preserves tiny slivers.
 return result.length>=3&&polygonSign(result)?result:[];
}
function partition(areas,quad,needOutside=false,pad=0){
 const inside=[],outside=[],sign=polygonSign(quad);
 if(!sign)return {inside,outside:areas};
 for(let area of areas){
  for(let j=0;j<quad.length&&area.length;j++){
   const a=quad[j],b=quad[(j+1)%quad.length];
   if(needOutside){const leftover=halfPlane(area,a,b,sign,false,pad);if(leftover.length)outside.push(leftover)}
   area=halfPlane(area,a,b,sign,true,pad);
  }
  if(area.length)inside.push(area);
 }
 // The hull is a conservative fallback for highly fragmented demand.
 const compact=areas=>areas.length>24?[corners(bounds(areas.flat()))]:areas;
 return {inside:compact(inside),outside:compact(outside)};
}
function inkPlan(ops,ink){
 const moves=compiled(ops);if(!ink)return moves;
 let rect=ink;const plan=[];
 for(const move of moves){
  const {clip,matrix}=move,prior=rect;
  if(!clip){plan.push({...move,prior});rect=bounds(corners(rect).map(p=>xy(matrix,p)));continue}
  const cut=partition([corners(rect)],clip,true);
  if(!cut.inside.length)continue;
  if(!cut.outside.length){plan.push({matrix,back:move.back,prior});rect=bounds(corners(rect).map(p=>xy(matrix,p)));continue}
  plan.push({...move,prior});
  const extra=cut.inside.flat().map(p=>xy(matrix,p));
  rect=union(rect,bounds(extra));
 }
 // Collapse consecutive whole-object steps after proving the painted bounds fit in the region.
 const combined=[];
 for(const step of plan){
  const last=combined.at(-1);
  if(last&&!last.clip&&!step.clip){const matrix=mul(step.matrix,last.matrix);combined[combined.length-1]={matrix,back:inv(matrix),prior:last.prior}}
  else combined.push(step);
 }
 return combined;
}
// Persist only reductions already made by the exact renderer. The source
// geometry and cut stages remain authoritative. A changed mask extent or
// unmatched render plan is not a proof of equivalence: retain the legacy recipe.
const sameJSON=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const publicPlan=plan=>plan.map(({matrix,clip,prior,target})=>({matrix,clip,prior,target}));
export function compactStretchState(mark,ink){
 const ops=usableStretchOps(mark);
 if(!ops?.length||!ink||ink.length!==4||!ink.every(Number.isFinite)||!(ink[0]<ink[2]&&ink[1]<ink[3]))return mark;
 const stageCuts=mark.cuts?.filter(c=>c.afterStretch>0)??[];
 if(stageCuts.some(c=>!Number.isInteger(c.afterStretch)||c.afterStretch>ops.length))return mark;
 const breaks=[...new Set([...stageCuts.map(c=>c.afterStretch),ops.length])].sort((a,b)=>a-b);
 const next=[],remap=new Map();
 let originalStart=0,newStart=0;
 for(const end of breaks){
  const originalInk=originalStart?stretchedBounds(ink,ops.slice(0,originalStart)):ink;
  const newInk=newStart?stretchedBounds(ink,next):ink;
  // Preserve a stage boundary exactly even if its clip has no effect.
  if(!sameJSON(originalInk,newInk))return mark;
  const part=ops.slice(originalStart,end),plan=inkPlan(part,originalInk);
  const reduced=plan.map(({matrix,clip})=>clip?{matrix,clip}:{matrix});
  // A render plan with no work draws the source unchanged. Keep an
  // identity operation to preserve stretched-mask handling and cut stages.
  if(!reduced.length)reduced.push({matrix:[...I]});
  else if(!sameJSON(publicPlan(plan),publicPlan(inkPlan(reduced,newInk))))return mark;
  next.push(...reduced);
  if(stageCuts.some(c=>c.afterStretch===end)&&
    !sameJSON(stretchedBounds(originalInk,part),stretchedBounds(newInk,reduced)))return mark;
  remap.set(end,next.length);originalStart=end;newStart=next.length;
 }
 if(!validStretchOps(next)||sameJSON(next,ops))return mark;
 const after={...mark,stretchOps:next};
 if(stageCuts.length)after.cuts=mark.cuts.map(c=>c.afterStretch>0?{...c,afterStretch:remap.get(c.afterStretch)}:c);
 return after;
}
function concentratedRegions(plan){
 const zones=plan.filter(o=>o.clip).map(o=>bounds(o.clip));if(zones.length<4)return false;
 const [a,b,c,d]=zones[0],area=(c-a)*(d-b);
 return area>0&&zones.every(([l,t,r,z])=>Math.max(0,Math.min(c,r)-Math.max(a,l))*Math.max(0,Math.min(d,z)-Math.max(b,t))>=.9*area);
}
function sharedRasterEdges(t,clip,target,fromDevice){
 // Independently antialiasing touching masks leaves a partially transparent
 // seam under source-over. Align only genuinely shared edges to device pixels.
 const tx=[t.a,t.b,t.c,t.d,t.e,t.f],old=clip.map(p=>xy(tx,p)),next=target.map(p=>xy(tx,p));
 const a=bounds(old),b=bounds(next),eps=1e-6;
 const axisRect=(pts,r)=>pts.every(([x,y])=>
  Math.min(Math.abs(x-r[0]),Math.abs(x-r[2]))<eps&&Math.min(Math.abs(y-r[1]),Math.abs(y-r[3]))<eps);
 if(!axisRect(old,a)||!axisRect(next,b))return null;
 const shares=a.map((v,i)=>Math.abs(v-b[i])<eps);
 if(!shares.some((yes,i)=>yes&&Math.abs(a[i]-Math.round(a[i]))>eps))return null;
 const snapped=(r)=>r.map((v,i)=>shares[i]?Math.round(v):v);
 const p=snapped(a),q=snapped(b);
 // Never collapse a very small region by rounding its two edges together.
 if(p[2]<=p[0]||p[3]<=p[1]||q[2]<=q[0]||q[3]<=q[1])return null;
 return {clip:corners(p).map(v=>xy(fromDevice,v)),target:corners(q).map(v=>xy(fromDevice,v))};
}
const rectIntersect=([l,t,r,b],[x,y,u,v])=>{
 const cut=[Math.max(l,x),Math.max(t,y),Math.min(r,u),Math.min(b,v)];
 return cut[2]>cut[0]&&cut[3]>cut[1]?cut:null;
};
function clipDeviceRect(tx,poly){
 const [a,b,c,d,e,f]=tx;
 const mapped=poly.map(([x,y])=>[a*x+c*y+e,b*x+d*y+f]),box=bounds(mapped);
 const [l,t,r,z]=box,eps=1e-7;
 if(!(r-l>eps&&z-t>eps))return null;
 return mapped.every(([x,y],i)=>{
  const [u,v]=mapped[(i+1)%4];
  return Math.abs(x-u)<eps||Math.abs(y-v)<eps;
 })?box:null;
}
function subtractDeviceCore(areas,[l,t,r,b]){
 if(!(l<r&&t<b))return areas;
 const out=[];
 for(const area of areas){
  const hit=rectIntersect(area,[l,t,r,b]);if(!hit){out.push(area);continue}
  const [x,y,u,v]=area,[a,c,d,e]=hit;
  if(y<c)out.push([x,y,u,c]);
  if(e<v)out.push([x,e,u,v]);
  if(x<a)out.push([x,c,a,e]);
  if(d<u)out.push([d,c,u,e]);
 }
 // Demand only determines whether a branch can be skipped. Merging rectangles
 // can retain work, but can never remove potentially visible pixels.
 return out.length>12?[bounds(out.flatMap(corners))]:out;
}
function replayConcentrated(ctx,plan,draw){
 // Canvas antialiasing only touches pixels intersecting an axis-aligned edge.
 // Snap demand outward for the moved clip and inward for its excluded core.
 // Near-integer values reflect device edges already snapped by sharedRasterEdges.
 const edge=v=>Math.abs(v-Math.round(v))<1e-8?Math.round(v):v;
 const lower=v=>Math.floor(edge(v)),upper=v=>Math.ceil(edge(v));
 const paint=(i,areas)=>{
  if(!areas.length){stats.clipPrunes++;return}
  if(i<0){stats.clipLeaves++;draw();return}
  const {matrix,clip,target,prior}=plan[i];
  if(!clip){ctx.save();try{ctx.transform(...matrix);paint(i-1,areas)}finally{ctx.restore()}return}
  const m=ctx.getTransform(),device=[m.a,m.b,m.c,m.d,m.e,m.f],fromDevice=inv(device),screen=bounds(corners([0,0,ctx.canvas.width,ctx.canvas.height]).map(p=>xy(fromDevice,p)));
  if(prior&&(prior[2]<screen[0]||prior[0]>screen[2]||prior[3]<screen[1]||prior[1]>screen[3])){
   const changed=bounds(corners(prior).map(p=>xy(matrix,p)));if(changed[2]<screen[0]||changed[0]>screen[2]||changed[3]<screen[1]||changed[1]>screen[3])return;
  }
  const adjusted=sharedRasterEdges(m,clip,target,fromDevice),destination=adjusted?.target??target,stationary=adjusted?.clip??clip;
  const targetRect=clipDeviceRect(device,destination),sourceRect=clipDeviceRect(device,stationary);
  const [x,y,r,b]=bounds(target),pad=2+Math.max(Math.abs(fromDevice[0]),Math.abs(fromDevice[3]));
  if(x<screen[2]&&r>screen[0]&&y<screen[3]&&b>screen[1]){
   const moved=targetRect?areas.map(area=>rectIntersect(area,[lower(targetRect[0]),lower(targetRect[1]),upper(targetRect[2]),upper(targetRect[3])])).filter(Boolean):areas;
   if(moved.length){ctx.save();try{polyClip(ctx,destination);ctx.transform(...matrix);paint(i-1,moved)}finally{ctx.restore()}}
   else stats.clipPrunes++;
  }
  const still=sourceRect?subtractDeviceCore(areas,[upper(sourceRect[0]),upper(sourceRect[1]),lower(sourceRect[2]),lower(sourceRect[3])]):areas;
  if(!still.length){stats.clipPrunes++;return}
  ctx.save();try{ctx.beginPath();ctx.rect(screen[0]-pad,screen[1]-pad,screen[2]-screen[0]+2*pad,screen[3]-screen[1]+2*pad);poly(ctx,stationary);ctx.clip('evenodd');paint(i-1,still)}finally{ctx.restore()}
 };
 // Work in device coordinates, including a conservative antialiasing margin.
 // We do not alter path boundaries, mask ordering, transforms or draw order.
 paint(plan.length-1,[[0,0,ctx.canvas.width,ctx.canvas.height]]);
}
function poly(ctx,pts){ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.closePath()}
const paintPlans=new WeakMap();
const stats={plansBuilt:0,planHits:0,historyDraws:0,clipLeaves:0,clipPrunes:0,frameHits:0,frameMisses:0};
export const stretchPaintStats=()=>({...stats});
export function recordStretchFrame(hit){stats[hit?'frameHits':'frameMisses']++}
function paintPlan(ops,ink){
 let entries=paintPlans.get(ops);
 if(!entries){entries=new Map();paintPlans.set(ops,entries)}
 const key=ink?.join(',')??'';
 let memo=entries.get(key);
 if(memo){stats.planHits++;return memo}
 const plan=inkPlan(ops,ink);
 memo={plan,concentrated:concentratedRegions(plan)};
 if(entries.size>=4)entries.delete(entries.keys().next().value);
 entries.set(key,memo);stats.plansBuilt++;
 return memo;
}
export function stretchRenderSegments(ops,cuts,ink){
 if(!cuts?.some(c=>c.afterStretch>0))return null;
 let perCut=paintSegments.get(ops);if(!perCut){perCut=new WeakMap();paintSegments.set(ops,perCut)}
 const key=ink?.join(',')??'',cached=perCut.get(cuts);
 if(cached?.key===key)return cached;
 const byStage=new Map();
 for(const cut of cuts){
  const stage=Math.min(ops.length,cut.afterStretch??0);
  if(!byStage.has(stage))byStage.set(stage,[]);
  byStage.get(stage).push(cut);
 }
 const breaks=[...new Set([...byStage.keys()].filter(i=>i>0).concat(ops.length))].sort((a,b)=>a-b);
 const parts=breaks.map((end,i)=>{
  const start=breaks[i-1]??0,part=ops.slice(start,end);
  const from=start&&ink?stretchedBounds(ink,ops.slice(0,start)):ink;
  return {part,ink:from,cuts:byStage.get(end),result:from?stretchedBounds(from,part):null};
 });
 const result={key,baseCuts:byStage.get(0),parts};
 perCut.set(cuts,result);
 return result;
}
const paintSegments=new WeakMap();
export function drawStretchOps(ctx,ops,draw,ink=null){
 stats.historyDraws++;
 const {plan,concentrated}=paintPlan(ops,ink);
 // Highly coincident feathered edges leave both branches visible; avoid paying for polygon splitting that cannot cull them.
 if(concentrated){replayConcentrated(ctx,plan,draw);return}
 const m=ctx.getTransform(),fromDevice=inv([m.a,m.b,m.c,m.d,m.e,m.f]);
 const viewport=corners([-1,-1,ctx.canvas.width+1,ctx.canvas.height+1]).map(p=>xy(fromDevice,p));
 // Propagate the actual requested pixels, not the full backing canvas, through each older step.
 const paint=(i,areas)=>{
  if(!areas.length)return;
  if(i<0){draw();return}
  const {matrix,clip,back,target,prior}=plan[i],inverse=areas=>areas.map(poly=>poly.map(p=>xy(back,p)));
  const content=!clip&&prior?partition(inverse(areas),corners(prior)).inside:null;
  if(!clip){if(content&&!content.length)return;ctx.save();try{ctx.transform(...matrix);paint(i-1,content??inverse(areas))}finally{ctx.restore()}return}
  const t=ctx.getTransform(),invT=inv([t.a,t.b,t.c,t.d,t.e,t.f]);
  const fullScreen=bounds(corners([0,0,ctx.canvas.width,ctx.canvas.height]).map(p=>xy(invT,p)));
  const adjusted=sharedRasterEdges(t,clip,target,invT);
  const aa=2*Math.max(Math.hypot(invT[0],invT[1]),Math.hypot(invT[2],invT[3]));
  const {inside}=partition(areas,target,false,aa);
  const original=partition(areas,clip,true,aa);
  if(inside.length){
   ctx.save();try{polyClip(ctx,adjusted?.target??target);ctx.transform(...matrix);paint(i-1,inverse(inside))}finally{ctx.restore()}
  }
  if(!original.outside.length)return;
  if(!original.inside.length){paint(i-1,original.outside);return}
  const [l,y,r,b]=fullScreen,pad=2+Math.max(Math.abs(invT[0]),Math.abs(invT[3]));
  ctx.save();
  try{ctx.beginPath();ctx.rect(l-pad,y-pad,r-l+2*pad,b-y+2*pad);poly(ctx,adjusted?.clip??clip);ctx.clip('evenodd');paint(i-1,original.outside)}finally{ctx.restore()}
 };
 paint(plan.length-1,[viewport]);
}
function polyClip(ctx,pts){ctx.beginPath();poly(ctx,pts);ctx.clip()}
