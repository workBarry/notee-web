// Pure coordinate helpers shared by canvas interactions. No DOM or UI state.
export function rectUnion(rects) {
 if (!rects.length) return null;
 return rects.reduce(([l,t,r,b], [x,y,u,v]) => [Math.min(l,x),Math.min(t,y),Math.max(r,u),Math.max(b,v)]);
}

export function twoPointRect([x,y], [u,v]) {
 return [Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)];
}

export function marqueeMatches([l,t,r,b], [x,y,right,bottom], crossing) {
 return crossing ? l<=right&&r>=x&&t<=bottom&&b>=y : l>=x&&r<=right&&t>=y&&b<=bottom;
}

/** Match the painted area of round-capped polylines and optionally their fill. */
export function paintedPathsMatch(paths, radius, rect, crossing, matrix, insideFill) {
 const [a,b,c,d,e,f]=matrix??[1,0,0,1,0,0];
 const det=a*d-b*c;
 if(!Number.isFinite(det)||det===0)return false;
 let l=Infinity,t=Infinity,r=-Infinity,z=-Infinity;
 for(const path of paths)for(const [x,y] of path){
  const u=a*x+c*y+e,v=b*x+d*y+f;
  l=Math.min(l,u);t=Math.min(t,v);r=Math.max(r,u);z=Math.max(z,v);
 }
 if(l===Infinity)return false;
 const dx=radius*Math.hypot(a,c),dy=radius*Math.hypot(b,d);
 const bounds=[l-dx,t-dy,r+dx,z+dy];
 if(marqueeMatches(bounds,rect,false))return true;
 if(!crossing||!marqueeMatches(bounds,rect,true))return false;
 // Inverse-transform the selection, not the stroke radius: this preserves non-uniform scaling.
 const [x,y,u,v]=rect;
 const box=[[x,y],[u,y],[u,v],[x,v]].map(([p,q])=>[(d*(p-e)-c*(q-f))/det,(-b*(p-e)+a*(q-f))/det]);
 const edges=box.map((p,i)=>[p,box[(i+1)%4]]);
 const cross=(p,q,s)=>(q[0]-p[0])*(s[1]-p[1])-(q[1]-p[1])*(s[0]-p[0]);
 const inside=([px,py])=>inRect([a*px+c*py+e,b*px+d*py+f],rect);
 const distance2=(p,s,w)=>{
  const dx=w[0]-s[0],dy=w[1]-s[1],n=dx*dx+dy*dy;
  const k=n?Math.min(1,Math.max(0,((p[0]-s[0])*dx+(p[1]-s[1])*dy)/n)):0;
  return (p[0]-s[0]-k*dx)**2+(p[1]-s[1]-k*dy)**2;
 };
 const intersects=(p,q,s,w)=>
  Math.max(Math.min(p[0],q[0]),Math.min(s[0],w[0]))<=Math.min(Math.max(p[0],q[0]),Math.max(s[0],w[0]))&&
  Math.max(Math.min(p[1],q[1]),Math.min(s[1],w[1]))<=Math.min(Math.max(p[1],q[1]),Math.max(s[1],w[1]))&&
  cross(p,q,s)*cross(p,q,w)<=0&&cross(s,w,p)*cross(s,w,q)<=0;
 const rr=radius*radius;
 for(const path of paths)for(let i=0;i<path.length;i++){
  const p=path[i],q=path[i+1]??p;
  if(inside(p)||edges.some(([s,w])=>intersects(p,q,s,w)||distance2(p,s,w)<=rr||distance2(s,p,q)<=rr))return true;
 }
 return !!insideFill&&box.some(insideFill);
}

export function inRect([x,y], rect, pad=0) {
 return !!rect && x>=rect[0]-pad && x<=rect[2]+pad && y>=rect[1]-pad && y<=rect[3]+pad;
}

export function pinchGeometry(a,b) {
 return {
  x:(a.x+b.x)/2, y:(a.y+b.y)/2,
  distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),
  angle:Math.atan2(b.y-a.y,b.x-a.x),
 };
}

export function measurePinch(start,next) {
 const difference=next.angle-start.angle;
 const angle=Math.atan2(Math.sin(difference),Math.cos(difference));
 const twist=Math.abs(angle)*start.distance/2;
 const spread=Math.abs(next.distance-start.distance);
 const translation=Math.hypot(next.x-start.x,next.y-start.y);
 const change=Math.max(spread,twist);
 return {angle,intent:Math.max(change,translation)<7?null:change>=translation?'resize':'pan'};
}
