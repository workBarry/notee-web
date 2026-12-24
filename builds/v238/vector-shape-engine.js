import {VECTOR_SHAPE,vectorHitPaths,paintVectorPath} from './vector-path-engine.js';
// Geometry and Canvas output for built-in vector shapes. Document order is owned by the compositor.
function arrowWings(x,y,ex,ey,width){
 const angle=Math.atan2(ey-y,ex-x),length=width*4;
 return [-.57,.57].map(d=>[ex-length*Math.cos(angle+d),ey-length*Math.sin(angle+d)]);
}
const path=flat=>Array.from({length:flat.length/2},(_,i)=>flat.slice(i*2,i*2+2));
const closed=flat=>{const p=path(flat);return [...p,p[0]]};
const ring=(count,inner=1,rotation=-Math.PI/2)=>{
 const total=inner===1?count:count*2;
 const points=Array.from({length:total},(_,i)=>{
  const radius=i%2?inner:1,t=rotation+i*2*Math.PI/total;
  return [.5+.45*radius*Math.cos(t),.5+.45*radius*Math.sin(t)];
 });
 return [...points,points[0]];
};
const shapeDefinitions=[
 ['rectangle','長方形','幾何',[closed([.05,.05,.95,.05,.95,.95,.05,.95])]],
 ['square','正方形','幾何',[closed([.05,.05,.95,.05,.95,.95,.05,.95])],true],
 ['roundRect','圓角矩形','幾何',[closed([.2,.05,.8,.05,.89,.08,.95,.2,.95,.8,.89,.92,.8,.95,.2,.95,.08,.89,.05,.8,.05,.2,.08,.11])]],
 ['circle','圓形','幾何',[ring(50)],true],
 ['ellipse','橢圓','幾何',[ring(50)]],
 ['triangle','三角形','幾何',[closed([.5,.05,.95,.95,.05,.95])]],
 ['rightTriangle','直角三角形','幾何',[closed([.05,.05,.95,.95,.05,.95])]],
 ['diamond','菱形','幾何',[closed([.5,.05,.95,.5,.5,.95,.05,.5])]],
 ['pentagon','五邊形','幾何',[ring(5)]],
 ['hexagon','六邊形','幾何',[ring(6,1,0)]],
 ['octagon','八邊形','幾何',[ring(8,1,Math.PI/8)]],
 ['trapezoid','梯形','幾何',[closed([.25,.08,.75,.08,.95,.92,.05,.92])]],
 ['parallelogram','平行四邊形','幾何',[closed([.25,.08,.95,.08,.75,.92,.05,.92])]],
 ['halfCircle','半圓','幾何',[closed(Array.from({length:33},(_,i)=>[.5+.45*Math.cos(Math.PI+i*Math.PI/32),.94+.86*Math.sin(Math.PI+i*Math.PI/32)]).flat())]],
 ['line','直線','箭頭與線',[path([.05,.95,.95,.05])]],
 ['doubleArrow','雙向箭頭','箭頭與線',[path([.05,.5,.95,.5]),path([.25,.25,.05,.5,.25,.75]),path([.75,.25,.95,.5,.75,.75])]],
 ['blockArrow','粗箭頭','箭頭與線',[closed([.05,.33,.58,.33,.58,.08,.95,.5,.58,.92,.58,.67,.05,.67])]],
 ['leftArrow','向左箭頭','箭頭與線',[closed([.95,.33,.42,.33,.42,.08,.05,.5,.42,.92,.42,.67,.95,.67])]],
 ['upArrow','向上箭頭','箭頭與線',[closed([.33,.95,.33,.42,.08,.42,.5,.05,.92,.42,.67,.42,.67,.95])]],
 ['downArrow','向下箭頭','箭頭與線',[closed([.33,.05,.33,.58,.08,.58,.5,.95,.92,.58,.67,.58,.67,.05])]],
 ['chevron','人字箭頭','箭頭與線',[path([.27,.10,.73,.5,.27,.90])]],
 ['zigzag','鋸齒線','箭頭與線',[path([.05,.8,.28,.2,.5,.8,.72,.2,.95,.8])]],
 ['star','五角星','符號',[ring(5,.45)]],
 ['star6','六角星','符號',[ring(6,.52)]],
 ['burst','爆炸框','符號',[ring(12,.67)]],
 ['sparkle','閃光','符號',[ring(4,.29)]],
 ['heart','愛心','符號',[closed([.5,.92,.16,.6,.08,.47,.07,.32,.12,.2,.22,.13,.35,.13,.45,.2,.5,.29,.55,.2,.65,.13,.78,.13,.88,.2,.93,.32,.92,.47,.84,.6])]],
 ['lightning','閃電','符號',[closed([.58,.04,.13,.57,.46,.57,.36,.96,.88,.39,.56,.39,.69,.04])]],
 ['plus','加號','符號',[path([.5,.12,.5,.88]),path([.12,.5,.88,.5])]],
 ['cross','叉號','符號',[path([.16,.16,.84,.84]),path([.84,.16,.16,.84])]],
 ['check','勾號','符號',[path([.10,.53,.38,.82,.9,.18])]],
 ['ring','雙圓框','符號',[ring(50),ring(50).map(([x,y])=>[.5+(x-.5)*.62,.5+(y-.5)*.62])],true],
 ['bubble','對話框','標註',[closed([.08,.08,.92,.08,.92,.68,.52,.68,.27,.94,.3,.68,.08,.68])]],
 ['bookmark','書籤','標註',[closed([.24,.07,.76,.07,.76,.94,.5,.73,.24,.94])]],
 ['flag','旗子','標註',[path([.21,.95,.21,.08,.86,.08,.74,.3,.86,.51,.21,.51])]],
 ['brackets','角框','標註',[path([.05,.3,.05,.05,.3,.05]),path([.7,.05,.95,.05,.95,.3]),path([.95,.7,.95,.95,.7,.95]),path([.3,.95,.05,.95,.05,.7])]],
 ['flagPin','定位圖釘','標註',[closed([.5,.95,.16,.52,.11,.36,.14,.23,.23,.12,.37,.05,.63,.05,.77,.12,.86,.23,.89,.36,.84,.52]),ring(30).map(([x,y])=>[.5+(x-.5)*.34,.35+(y-.5)*.34])]],
 ['target','靶心','標註',[ring(50),ring(50).map(([x,y])=>[.5+(x-.5)*.57,.5+(y-.5)*.57]),ring(30).map(([x,y])=>[.5+(x-.5)*.18,.5+(y-.5)*.18])],true]
];
export const shapeCatalog=shapeDefinitions.map(([id,label,group,paths,square=false])=>({id,label,group,paths,square}));
const shapes=new Map(shapeCatalog.map(s=>[s.id,s]));
export const isShape=name=>shapes.has(name);
export function pathIsClosed(path){
 return path.length>=4&&path[0][0]===path.at(-1)[0]&&path[0][1]===path.at(-1)[1];
}
export function supportsShapeFill(mark){
 return mark?.kind==='arrow'||mark?.kind==='shape'&&(mark.shape===VECTOR_SHAPE||mark.shape==='doubleArrow'||!!shapes.get(mark.shape)?.paths.some(pathIsClosed));
}
export function isInsidePaths(paths,[x,y]){
 let inside=false;
 for(const path of paths){
  if(!pathIsClosed(path))continue;
  for(let i=1;i<path.length;i++){
   const [ax,ay]=path[i-1],[bx,by]=path[i];
   if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
  }
 }
 return inside;
}
function outlinedArrow(a,b,width){
 const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
 if(length<1)return [[a,b]];
 const ux=dx/length,uy=dy/length,head=Math.min(length*.52,Math.max(width*4,length*.17));
 const neck=[b[0]-ux*head,b[1]-uy*head],tail=Math.min(width*.52,head*.26),wing=Math.max(tail*1.65,head*.52);
 const side=([x,y],dist)=>[x-uy*dist,y+ux*dist];
 const first=side(a,tail);
 return [[first,side(neck,tail),side(neck,wing),b,side(neck,-wing),side(neck,-tail),side(a,-tail),first]];
}
const TAU=2*Math.PI;
const curveIds=new Set(['circle','ellipse','roundRect','halfCircle','ring','target']);
export function defaultShapeCurve(id){
 if(!curveIds.has(id))return null;
 return id==='roundRect'?{x:.05,y:.05,w:.9,h:.9,r:.15}:
  id==='halfCircle'?{cx:.5,cy:.95,rx:.45,ry:.45}:{cx:.5,cy:.5,rx:.45,ry:.45};
}
export function validShapeCurve(id,q){
 const def=defaultShapeCurve(id);
 return !!def&&!!q&&Object.keys(def).every(k=>Number.isFinite(q[k])&&Math.abs(q[k])<=2)&&
  (id==='roundRect'?q.w>0&&q.h>0&&q.r>=0&&q.r<=.5:q.rx>0&&q.ry>0);
}
// The frame stores one uniform unit for both dimensions. Only its upper arc
// is drawn, so an available H can accommodate a diameter of up to 2H.
export function halfCircleFrame(x,y,w,h){
 const size=Math.min(w,h*2);
 return {x:x+(w-size)/2,y:y+(h-size/2)/2-size/2,size};
}
export function shapeCurveGeometry(m,w,h){
 const id=m.shape;if(m.kind!=='shape'||!curveIds.has(id)||m.shapePaths||m.points.length<2)return null;
 const p=m.points[0],q=m.points.at(-1),x=Math.min(p[0],q[0])*w,y=Math.min(p[1],q[1])*h;
 const W=Math.abs(p[0]-q[0])*w,H=Math.abs(p[1]-q[1])*h;
 if(id==='halfCircle'){const box=halfCircleFrame(x,y,W,H);return curveGeometryAt(id,m.shapeCurve,box.x,box.y,box.size,box.size)}
 if(['circle','ring','target'].includes(id)){
  const s=Math.max(W,H);
  return curveGeometryAt(id,m.shapeCurve,p[0]*w+(q[0]<p[0]?-s:0),p[1]*h+(q[1]<p[1]?-s:0),s,s);
 }
 return curveGeometryAt(id,m.shapeCurve,x,y,W,H);
}
export function curveGeometryAt(id,params,x,y,w,h){
 if(!(w>0&&h>0))return null;
 const c=validShapeCurve(id,params)?params:defaultShapeCurve(id);if(!c)return null;
 if(id==='roundRect')return {round:[x+c.x*w,y+c.y*h,c.w*w,c.h*h,Math.min(c.w*w,c.h*h)*c.r]};
 if(id==='halfCircle'){const r=c.rx*Math.min(w,h);return {arcs:[[x+c.cx*w,y+c.cy*h,r,r,Math.PI,TAU]]}}
 const rings=id==='ring'?[1,.62]:id==='target'?[1,.57,.18]:[1];
 return {arcs:rings.map(f=>[x+c.cx*w,y+c.cy*h,c.rx*w*f,(id==='circle'||id==='ring'||id==='target'?c.rx:c.ry)*h*f,0,TAU])};
}
export function curvePathData(geom){
 if(!geom)return '';
 if(geom.round){
  const [x,y,w,h,r]=geom.round,R=x+w,B=y+h;
  if(!r)return 'M'+x+' '+y+'H'+R+'V'+B+'H'+x+'Z';
  const A='A'+r+' '+r+' 0 0 1 ';
  return 'M'+(x+r)+' '+y+'H'+(R-r)+A+R+' '+(y+r)+'V'+(B-r)+A+(R-r)+' '+B+'H'+(x+r)+A+x+' '+(B-r)+'V'+(y+r)+A+(x+r)+' '+y+'Z';
 }
 return geom.arcs.map(([x,y,rx,ry,from])=>{
  const A='A'+rx+' '+ry+' 0 0 1 ';
  return from?'M'+(x-rx)+' '+y+A+(x+rx)+' '+y+'Z':
   'M'+(x+rx)+' '+y+A+(x-rx)+' '+y+A+(x+rx)+' '+y+'Z';
 }).join(' ');
}
// Polygon samples are only for the existing rectangular selection test.
// The canvas, SVG outline and point selection all use the exact arc path.
export function curveSamples(geom,zoom=1){
 if(!geom)return [];
 const sample=(x,y,rx,ry,from,to)=>{
  const angle=to-from,n=Math.max(8,Math.min(2048,Math.ceil(angle*Math.sqrt(Math.max(rx,ry)*Math.max(1,zoom)*2))));
  return Array.from({length:n+1},(_,i)=>[x+rx*Math.cos(from+angle*i/n),y+ry*Math.sin(from+angle*i/n)]);
 };
 if(geom.round){
  const [x,y,w,h,r]=geom.round;
  if(!r)return [[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]];
  const p=[[x+w-r,y+r,-Math.PI/2],[x+w-r,y+h-r,0],[x+r,y+h-r,Math.PI/2],[x+r,y+r,Math.PI]].flatMap(([cx,cy,a])=>sample(cx,cy,r,r,a,a+Math.PI/2));
  return [[...p,p[0]]];
 }
 return geom.arcs.map(([x,y,rx,ry,from,to])=>{const p=sample(x,y,rx,ry,from,to);return [...p,p[0]]});
}
const arcPaths=new WeakMap();
function exactCurvePath(m,w,h){
 if(m.kind!=='shape'||!curveIds.has(m.shape)||m.shapePaths)return null;
 const a=m.points[0],b=m.points.at(-1),cache=arcPaths.get(m);
 if(cache?.w===w&&cache.h===h&&cache.a===a&&cache.b===b&&cache.curve===m.shapeCurve)return cache.path;
 const geom=shapeCurveGeometry(m,w,h),path=geom?new Path2D():null;
 if(geom?.round)path.roundRect(...geom.round);
 else if(geom?.arcs)for(const [x,y,rx,ry,from,to] of geom.arcs){
  path.moveTo(x+rx*Math.cos(from),y+ry*Math.sin(from));path.ellipse(x,y,rx,ry,0,from,to);path.closePath();
 }
 arcPaths.set(m,{w,h,a,b,curve:m.shapeCurve,path});return path;
}
export function hitsCurvedShape(g,m,w,h,[x,y],width){
 const path=exactCurvePath(m,w,h);if(!path)return null;
 g.save();try{
  g.resetTransform();g.lineWidth=width;
  return g.isPointInStroke(path,x,y)||m.filled===true&&g.isPointInPath(path,x,y,'evenodd');
 }finally{g.restore()}
}
// Two-point lines and boxes only. Keep vectorMarkPaths' operation order at pixel edges.
export function simpleShapeBounds(m,w,h){
 const a=m.points[0],b=m.points[1];
 if(a?.length!==2||b?.length!==2||!Number.isFinite(a[0])||!Number.isFinite(a[1])||
    !Number.isFinite(b[0])||!Number.isFinite(b[1]))return null;
 const x=a[0]*w,y=a[1]*h;
 let right=b[0]*w,bottom=b[1]*h;
 if(m.shape==='line')return [Math.min(x,right),Math.min(y,bottom),Math.max(x,right),Math.max(y,bottom)];
 const def=shapes.get(m.shape);
 if(def.square){
  const dx=right-x,dy=bottom-y,size=Math.max(Math.abs(dx),Math.abs(dy));
  right=x+(dx<0?-size:size);bottom=y+(dy<0?-size:size);
 }
 const left=Math.min(x,right),top=Math.min(y,bottom),width=Math.abs(right-x),height=Math.abs(bottom-y);
 const path=def.paths[0];
 return [left+path[0][0]*width,top+path[0][1]*height,left+path[2][0]*width,top+path[2][1]*height];
}
export function vectorMarkPaths(m,w,h,width,defaultWidth){
 const analytic=shapeCurveGeometry(m,w,h);if(analytic)return curveSamples(analytic);
 if(m.shape===VECTOR_SHAPE)return vectorHitPaths(m,w,h);
 const points=m.points.map(([u,v])=>[u*w,v*h]),a=points[0];
 if(!a)return [];
 const custom=m.shapePaths,end=points.at(-1);
 if(points.length>1&&Array.isArray(custom)&&custom.length&&custom.length<=20&&
    custom.reduce((n,p)=>n+(Array.isArray(p)?p.length:1000),0)<=400&&
    custom.every(p=>p.length>=2&&p.every(q=>Array.isArray(q)&&q.length===2&&q.every(v=>Number.isFinite(v)&&v>=-.35&&v<=1.35)))){
  return custom.map(p=>p.map(([x,y])=>[a[0]+x*(end[0]-a[0]),a[1]+y*(end[1]-a[1])]));
 }
 if(m.kind==='shape'){
  const def=shapes.get(m.shape);
  if(!def||points.length<2)return [];
  if(m.shape==='line')return [[a,points.at(-1)]];
  const b=points.at(-1),dx=b[0]-a[0],dy=b[1]-a[1];
  const size=def.square?Math.max(Math.abs(dx),Math.abs(dy)):null;
  const x2=size===null?b[0]:a[0]+(dx<0?-size:size),y2=size===null?b[1]:a[1]+(dy<0?-size:size);
  const x=Math.min(a[0],x2),y=Math.min(a[1],y2),width=Math.abs(x2-a[0]),height=Math.abs(y2-a[1]);
  return def.paths.map((p,i)=>{const q=p.map(([u,v])=>[x+u*width,y+v*height]);return m.shape==='doubleArrow'&&i>0&&m.filled!==undefined?[...q,q[0]]:q});
 }
 if(m.kind==='arrow'&&points.length>1){
  const b=points.at(-1);
  if(m.filled!==undefined)return outlinedArrow(a,b,width);
  return [[a,b],...arrowWings(...a,...b,defaultWidth).map(p=>[b,p])];
 }
 return [[a,[a[0]+.02,a[1]+.02],...points.slice(1)]];
}
export function paintVectorMark(g,m,w,h,width,defaultWidth){
 if(m.shape===VECTOR_SHAPE)return paintVectorPath(g,m,w,h);
 g.lineWidth=width;g.lineCap='round';g.lineJoin='round';
 const curve=exactCurvePath(m,w,h);
 if(curve){if(m.filled===true)g.fill(curve,'evenodd');g.stroke(curve);return}
 const paths=vectorMarkPaths(m,w,h,width,defaultWidth),append=p=>{g.moveTo(...p[0]);for(let i=1;i<p.length;i++)g.lineTo(...p[i]);if(pathIsClosed(p))g.closePath()};
 if(m.filled===true&&supportsShapeFill(m)){g.beginPath();paths.filter(pathIsClosed).forEach(append);g.fill('evenodd')}
 g.beginPath();paths.forEach(append);g.stroke();
}
