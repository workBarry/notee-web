// A restore stroke subtracts from earlier erase masks. Keeping it inside
// each affected cut leaves later cuts independent and gives legacy readers
// the original, still-readable cut instead of treating restoration as erasing.
const MAX_RESTORATIONS=128;
export function mapCutPath(cut,point,zoom=1){
 const map=c=>({...c,radius:Math.min(100000,c.radius*zoom),points:c.points.map(point),...(Array.isArray(c.brushClip)?{brushClip:c.brushClip.map(point)}:{})});
 const next=map(cut);
 if(cut.restores)next.restores=cut.restores.map(map);
 return next;
}
const segments=p=>p.length===1?[[p[0],p[0]]]:p.slice(1).map((v,i)=>[p[i],v]);
function nearSegments([a,b],[c,d],r){
 if(Math.max(a[0],b[0])+r<Math.min(c[0],d[0])||Math.max(c[0],d[0])+r<Math.min(a[0],b[0])||
    Math.max(a[1],b[1])+r<Math.min(c[1],d[1])||Math.max(c[1],d[1])+r<Math.min(a[1],b[1]))return false;
 const cross=(p,q,v)=>(q[0]-p[0])*(v[1]-p[1])-(q[1]-p[1])*(v[0]-p[0]);
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return true;
 const pointDist=(p,x,y)=>{
  const dx=y[0]-x[0],dy=y[1]-x[1],k=dx*dx+dy*dy;
  const u=k?Math.max(0,Math.min(1,((p[0]-x[0])*dx+(p[1]-x[1])*dy)/k)):0;
  return (p[0]-x[0]-u*dx)**2+(p[1]-x[1]-u*dy)**2;
 };
 return Math.min(pointDist(a,c,d),pointDist(b,c,d),pointDist(c,a,b),pointDist(d,a,b))<r*r;
}
const priorSegments=new WeakMap();
export function intersectedCuts(cuts,segment,r,found){
 for(const cut of cuts??[]){
  if(found.has(cut)||!cut.points?.length||!(cut.radius>0)||(cut.restores?.length??0)>=MAX_RESTORATIONS)continue;
  let paths=priorSegments.get(cut);
  if(!paths){paths=segments(cut.points);priorSegments.set(cut,paths)}
  const reach=cut.brushAxes?cut.radius*Math.hypot(...cut.brushAxes):cut.radius;
  if(paths.some(old=>nearSegments(old,segment,reach+r)))found.add(cut);
 }
}
export function restoreCuts(cuts,found,stamp){
 return cuts.map(cut=>found.has(cut)?{...cut,restores:[...(cut.restores??[]),stamp]}:cut);
}
