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
