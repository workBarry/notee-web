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
export function vectorMarkPaths(m,w,h,width,defaultWidth){
 if(m.shape===VECTOR_SHAPE)return vectorHitPaths(m,w,h);
 const points=m.points.map(([u,v])=>[u*w,v*h]),a=points[0];
 if(!a)return [];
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
 const paths=vectorMarkPaths(m,w,h,width,defaultWidth),append=p=>{g.moveTo(...p[0]);for(let i=1;i<p.length;i++)g.lineTo(...p[i]);if(pathIsClosed(p))g.closePath()};
 if(m.filled===true&&supportsShapeFill(m)){g.beginPath();paths.filter(pathIsClosed).forEach(append);g.fill('evenodd')}
 g.beginPath();paths.forEach(append);g.stroke();
}
