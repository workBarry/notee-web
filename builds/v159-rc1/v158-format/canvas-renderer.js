import {createSceneIndex,rectsOverlap} from './scene-index.js';
import {drawPhoto,photoRect} from './photo-pixels.js';
export const markFont=(w,h)=>Math.max(16,Math.min(w,h)*.042);
function rasterSurface(){return typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas')}
export function loadImage(src){
 if(typeof document==='undefined'){
  const match=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(src);
  if(!match)return Promise.reject(new Error('Invalid raster'));
  const binary=atob(match[2]),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return createImageBitmap(new Blob([bytes],{type:match[1]}));
 }
 return new Promise((ok,no)=>{const image=new Image();image.onload=()=>ok(image);image.onerror=no;image.src=src})}
export function makeThumbnail(image){
 const scale=Math.min(1,144/Math.max(image.naturalWidth,image.naturalHeight)), c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale));
 c.getContext('2d').drawImage(image,0,0,c.width,c.height);return c.toDataURL('image/webp',.8);
}
const strokeWidth=(w,h)=>Math.max(2,Math.min(w,h)*.006);
export const paintBrushCatalog=Object.freeze([
 ['paint-round','筆刷',null],['paint-nib-a','毛筆刷',9],['paint-nib-b','毛筆',10],
 ['paint-air','噴槍',18],['paint-oil','油畫筆刷',15],['paint-crayon','蠟筆',11],
 ['paint-marker','標記',16],['paint-pencil','模擬鉛筆',5],['paint-water','水彩筆刷',16],
]);
export const penBrushCatalog=Object.freeze([
 ...paintBrushCatalog,
 ['round','圓筆',null],['square','方筆',5],['marker','螢光筆',16],['dash','虛線筆',4],
 ['fountain','鋼筆',6],['pencil','鉛筆',3],['ink-brush','毛筆',16],['felt','麥克筆',10],
]);
const penBrushes=new Set(penBrushCatalog.map(([key])=>key));
export const isPenBrush=brush=>penBrushes.has(brush);
export const markSize=(m,w,h)=>m.fontSize??markFont(w,h);
const textFonts=new Map([
 ['system',['系統字型','system-ui,sans-serif']],
 ['sans-tc',['黑體','"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif']],
 ['serif-tc',['明體','"PMingLiU","Songti TC","Noto Serif TC",serif']],
 ['arial',['Arial','Arial,sans-serif']],
 ['times',['Times New Roman','"Times New Roman",serif']],
 ['mono',['等寬字','Consolas,Menlo,monospace']]
]);
export const textFontOptions=[...textFonts].map(([id,[label]])=>[id,label]);
export const isTextFont=id=>textFonts.has(id);
export function textFontStyle(m,w,h,scale=1){
 const family=(textFonts.get(m.fontFamily)??textFonts.get('system'))[1];
 return (m.italic?'italic ':'')+(m.bold===false?400:700)+' '+markSize(m,w,h)*scale+'px '+family;
}
export function textDecoration(m){return [m.underline?'underline':'',m.strike?'line-through':''].filter(Boolean).join(' ')||'none'}
export const markStrokeWidth=(m,w,h)=>m.drawWidth??(m.kind==='pen'&&Number.isFinite(m.width)?Math.min(64,Math.max(1,m.width)):strokeWidth(w,h));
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
 return mark?.kind==='arrow'||mark?.kind==='shape'&&(mark.shape==='doubleArrow'||!!shapes.get(mark.shape)?.paths.some(pathIsClosed));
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
const liveInk=new WeakSet();
export function setLiveInk(mark,active){if(active)liveInk.add(mark);else liveInk.delete(mark)}
function penPolyline(m,w,h){
 const raw=m.points.map(([x,y])=>[x*w,y*h]);
 if(!m.smoothInk||raw.length<3)return raw;
 const points=[raw[0]];
 for(let i=1;i<raw.length-1;i++){
  const [u,v]=raw[i-1],[x,y]=raw[i],[r,b]=raw[i+1];
  const dx=x-u,dy=y-v,ex=r-x,ey=b-y,d=Math.hypot(dx,dy),e=Math.hypot(ex,ey);
  // Keep very sharp intentional turns and round only the small corner around each sample.
  const turn=d&&e?(dx*ex+dy*ey)/(d*e):1;
  if(turn<-.35||turn>.99){points.push(raw[i]);continue}
  const trim=Math.min(d,e)*.42,ax=x-dx/d*trim,ay=y-dy/d*trim,bx=x+ex/e*trim,by=y+ey/e*trim;
  points.push([ax,ay],[(ax+4*x+bx)/6,(ay+4*y+by)/6], [bx,by]);
 }
 points.push(raw.at(-1));return points;
}
export function markPaths(m,w,h){
 const points=m.kind==='pen'?penPolyline(m,w,h):m.points.map(([u,v])=>[u*w,v*h]),a=points[0];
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
  if(m.filled!==undefined)return outlinedArrow(a,b,markStrokeWidth(m,w,h));
  return [[a,b],...arrowWings(...a,...b,strokeWidth(w,h)).map(p=>[b,p])];
 }
 if(m.kind==='pen'&&isPenBrush(m.brush)&&points.length>1)return [points];
 return [[a,[a[0]+.02,a[1]+.02],...points.slice(1)]];
}
function inkSegments(points){
 let length=0;
 const segments=[];
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i],dx=u-x,dy=v-y,d=Math.hypot(dx,dy);
  if(d>0){segments.push({x,y,dx,dy,d,start:length});length+=d}
 }
 return {segments,length};
}
function drawNaturalBrush(g,m,w,h,width,brush){
 const points=penPolyline(m,w,h),[startX,startY]=points[0];
 const {segments,length}=inkSegments(points);
 const alpha=g.globalAlpha;
 if(!length){
  if(brush==='pencil')g.globalAlpha=alpha*.55;
  g.beginPath();
  g.ellipse(startX,startY,width/2,width*(brush==='fountain'?.18:.35),brush==='fountain'?-Math.PI/4:0,0,Math.PI*2);
  g.fill();return;
 }
 const strokeSegment=(x,y,u,v,thickness)=>{
  g.lineWidth=thickness;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
 };
 if(brush==='fountain'){
  for(const {x,y,dx,dy,d} of segments){
   // A diagonal nib produces a thin stroke along its edge and a broad one across it.
   const across=Math.min(1,Math.abs(dx+dy)/(Math.SQRT2*d));
   strokeSegment(x,y,x+dx,y+dy,width*(.23+.77*across));
  }
 }else if(brush==='ink-brush'){
  const spacing=Math.max(2,width*.24,length/1600);
  const taper=Math.min(.23,Math.max(.055,width*2/length));
  for(const {x,y,dx,dy,d,start} of segments){
   const n=Math.ceil(d/spacing);
   for(let i=0;i<n;i++){
    const t=(start+(i+.5)*d/n)/length;
    const tail=Math.min(1,t/taper,(1-t)/taper);
    strokeSegment(x+dx*i/n,y+dy*i/n,x+dx*(i+1)/n,y+dy*(i+1)/n,width*(.13+.87*Math.sqrt(Math.max(0,tail))));
   }
  }
 }else{
  g.globalAlpha=alpha*.36;g.lineWidth=Math.max(.55,width*.52);
  g.beginPath();g.moveTo(startX,startY);for(const [x,y] of points.slice(1))g.lineTo(x,y);g.stroke();
  g.globalAlpha=alpha*.34;g.beginPath();
  const spacing=Math.max(.65,width*.21,length/2100);
  const noise=i=>(((i*1664525+1013904223)>>>8)&4095)/4095;
  let sample=0;
  for(const {x,y,dx,dy,d,start} of segments){
   while(sample*spacing<=start+d&&sample<=2101){
    const f=Math.min(1,Math.max(0,(sample*spacing-start)/d));
    const offset=(noise(sample+1)-.5)*width*.84,r=Math.max(.23,width*(.06+noise(sample*11+9)*.105));
    const u=x+dx*f-dy*offset/d,v=y+dy*f+dx*offset/d;
    g.moveTo(u+r,v);g.arc(u,v,r,0,Math.PI*2);sample++;
   }
  }
  g.fill();
 }
}
// Keep historical strokes on their original renderer. New textured strokes use
// deterministic, supersampled pigment stamps so a redraw or PNG export cannot change the grain.
const detailedPaint=new Set(['paint-air','paint-oil','paint-crayon','paint-pencil','paint-water']);
const pigmentTiles=new Map();
const clamp01=x=>Math.max(0,Math.min(1,x));
function pigmentNoise(x,y,seed){
 let n=Math.imul(x+103,0x27d4eb2d)^Math.imul(y+197,0x165667b1)^Math.imul(seed+1,0x9e3779b1);
 n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967295;
}
function pigmentTile(brush,color,width,variant){
 const size=Math.min(160,Math.max(28,Math.ceil(width*2.6))),key=brush+'|'+color+'|'+size+'|'+variant;
 const cached=pigmentTiles.get(key);
 if(cached)return cached;
 const canvas=rasterSurface();canvas.width=canvas.height=size;
 const c=canvas.getContext('2d'),map=c.createImageData(size,size);
 const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)),seed=19+variant*43;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(2*x+1)/size-1,v=(2*y+1)/size-1;
  const fine=pigmentNoise(x,y,seed),paper=pigmentNoise(x>>1,y>>1,seed+9);
  const broad=pigmentNoise(x>>3,y>>3,seed+21);
  const q=Math.hypot(u,v),across=Math.abs(v),tail=clamp01((1-Math.abs(u))*5);
  let a=0,tint=0;
  if(brush==='paint-air'){
   const core=clamp01(1-q),speck=fine>.89?(.07+.24*paper)*core:0;
   a=.2*core**2.3+speck;
  }else if(brush==='paint-crayon'){
   const edge=clamp01((1-q+(.5-broad)*.26)*4),tooth=paper*.62+fine*.28+broad*.10;
   a=edge*(tooth>.38?(.30+.55*tooth):.05*tooth);
   tint=paper>.67?.10:0;
  }else if(brush==='paint-pencil'){
   const edge=clamp01((.89-q+(.5-broad)*.13)*3.6);
   const tooth=fine*.66+paper*.34;
   a=edge*((tooth>.53?.20+.35*tooth:.045)+.14*Math.max(0,1-across*2.6));
   tint=.1*paper;
  }else if(brush==='paint-oil'){
   const bristle=pigmentNoise(0,y,seed+33),ridge=Math.sin(v*42+variant*.85+u*1.7);
   const edge=clamp01((1-q+(.5-bristle)*.14)*5);
   a=edge*(.28+.27*bristle+.13*ridge+.11*fine);
   tint=Math.max(0,ridge)*.14;
  }else if(brush==='wet-water'){
   const outline=.83+.054*Math.sin(u*10+variant*1.3)+.052*Math.sin(v*16-u*4+variant);
   const distance=outline-Math.hypot(u*.87,v);
   const wash=clamp01((distance+.07)*8);
   const tide=Math.exp(-((distance-.064)**2)/.004)*clamp01((distance+.035)*22);
   const flow=.5+.5*Math.sin(u*7+v*4+variant*1.9)*Math.cos(u*3-v*9);
   const granule=Math.max(0,paper*.68+fine*.32-.36);
   a=wash*(.043+.105*flow+.12*granule)+tide*(.063+.143*flow+.075*granule);
  }else{
   const outline=.87+.045*Math.sin(u*15+variant*2)+(.5-broad)*.085;
   const edge=clamp01((outline-q)*9),pool=.22*clamp01((across-.43)*3.3);
   a=edge*tail*(.13+pool+.14*broad+.045*fine);
  }
  const i=(y*size+x)*4;
  for(let k=0;k<3;k++)map.data[i+k]=rgb[k]+(255-rgb[k])*tint;
  map.data[i+3]=255*clamp01(a);
 }
 c.putImageData(map,0,0);
 if(pigmentTiles.size>=48)pigmentTiles.delete(pigmentTiles.keys().next().value);
 pigmentTiles.set(key,canvas);return canvas;
}
function paintDetailedStroke(g,m,w,h,width,brush){
 const points=penPolyline(m,w,h);
 const {segments,length}=inkSegments(points),grained=brush==='paint-crayon'||brush==='paint-pencil';
 const wet=brush==='paint-water'&&m.texture===3;
 const lengthScale=brush==='paint-oil'?1.18:wet?1.72:brush==='paint-water'?1.29:1;
 const effectiveWidth=width*(brush==='paint-pencil'?.83:1);
 const tiles=Array.from({length:3},(_,i)=>pigmentTile(wet?'wet-water':brush,m.color,width,i));
 const stamp=(x,y,angle,i)=>{
  const n=pigmentNoise(i,13,1),j=pigmentNoise(i,7,4);
  const side=(n-.5)*width*(grained?.08:.035);
  const drift=wet?.94+.14*Math.sin(i*.31+.6)+.063*Math.sin(i*.83):1;
  const height=effectiveWidth*(.94+j*.12)*drift,span=width*lengthScale*(.94+n*.12);
  g.save();g.translate(x-Math.sin(angle)*side,y+Math.cos(angle)*side);
  if(wet)g.globalAlpha*=.76+.24*Math.cos(i*.28)**2;
  g.rotate(angle+(grained?(j-.5)*.58:(j-.5)*.12));
  g.drawImage(tiles[i%3],-span/2,-height/2,span,height);g.restore();
 };
 const spray=()=>{
  if(brush!=='paint-air')return;
  for(const [index,count] of m.spray??[]){
   const raw=m.points[index];if(!raw)continue;
   const p=[raw[0]*w,raw[1]*h];
   for(let n=0;n<count;n++)stamp(p[0],p[1],n*2.39996323,index*23+n+1);
  }
 };
 if(!length){stamp(...points[0],0,0);spray();return}
 const limit=liveInk.has(m)?320:1600;
 const spacing=Math.max(.65,width*(wet?.29:brush==='paint-water'?.33:brush==='paint-air'?.24:grained?.23:.25),length/limit);
 let i=0;
 for(const {x,y,dx,dy,d,start} of segments){
  const angle=Math.atan2(dy,dx);
  while(i*spacing<=start+d&&i<=limit+1){
   const f=clamp01((i*spacing-start)/d);
   stamp(x+dx*f,y+dy*f,angle,i);i++;
  }
 }
 const last=segments.at(-1);
 if(length-(i-1)*spacing>spacing*.45)stamp(last.x+last.dx,last.y+last.dy,Math.atan2(last.dy,last.dx),i);
 spray();
}
function stampPaintBrush(g,m,w,h,width,brush){
 const points=penPolyline(m,w,h);
 const {segments,length}=inkSegments(points),alpha=g.globalAlpha;
 const [sx,sy]=points[0];
 const dot=(x,y,rx,ry=rx,angle=0)=>{
  g.beginPath();g.ellipse(x,y,rx,ry,angle,0,2*Math.PI);g.fill();
 };
 const trace=(points,weight,opacity=1)=>{
  g.globalAlpha=alpha*opacity;g.lineWidth=weight;g.beginPath();
  g.moveTo(...points[0]);for(let i=1;i<points.length;i++)g.lineTo(...points[i]);g.stroke();
 };
 if(brush==='paint-air'){
  const tile=rasterSurface(),size=Math.max(4,Math.ceil(width*2+4));
  tile.width=tile.height=size;
  const c=tile.getContext('2d'),mid=size/2,r=width/2;
  const grad=c.createRadialGradient(mid,mid,0,mid,mid,r);
  grad.addColorStop(0,m.color+'35');grad.addColorStop(.45,m.color+'18');grad.addColorStop(1,m.color+'00');
  c.fillStyle=grad;c.fillRect(0,0,size,size);
  c.fillStyle=m.color;c.globalAlpha=.45;
  for(let i=1;i<=Math.max(5,Math.min(144,width*3));i++){
   const angle=i*2.39996323,rad=r*.98*Math.sqrt(((Math.imul(i,2654435761)>>>0)%997)/997);
   c.fillRect(mid+Math.cos(angle)*rad,mid+Math.sin(angle)*rad,Math.max(.42,width*.033),Math.max(.42,width*.033));
  }
  const spacing=Math.max(1,width*.27,length/1250);
  g.globalAlpha=alpha*.72;
  if(!length)g.drawImage(tile,sx-mid,sy-mid);
  let at=0;
  for(const {x,y,dx,dy,d,start} of segments){
   while(at*spacing<=start+d&&at<=1251){
    const f=Math.min(1,Math.max(0,(at*spacing-start)/d));
    const flip=at%2===1;
    g.save();g.translate(x+f*dx,y+f*dy);if(flip)g.rotate(Math.PI*.61);
    g.drawImage(tile,-mid,-mid);g.restore();at++;
   }
  }
  return;
 }
 if(!length){
  g.globalAlpha=alpha*(brush==='paint-water'?.4:brush==='paint-marker'?.68:brush==='paint-pencil'?.5:.92);
  if(brush==='paint-nib-b'||brush==='paint-marker'){g.save();g.translate(sx,sy);g.rotate(-Math.PI/4);g.fillRect(-width*.40,-width*.19,width*.8,width*.38);g.restore()}
  else dot(sx,sy,width*.44,width*.32,-Math.PI/4);
  return;
 }
 if(brush==='paint-marker'||brush==='paint-nib-b'){
  const angle=-Math.PI/4,nx=Math.cos(angle)*width*.5,ny=Math.sin(angle)*width*.5;
  const hx=Math.cos(angle+Math.PI/2)*width*.19,hy=Math.sin(angle+Math.PI/2)*width*.19;
  const corners=[[nx+hx,ny+hy],[-nx+hx,-ny+hy],[-nx-hx,-ny-hy],[nx-hx,ny-hy]];
  g.globalAlpha=alpha*(brush==='paint-marker'?.69:1);
  g.beginPath();
  for(const {x,y,dx,dy} of segments){
   for(let i=0;i<corners.length;i++){
    const [a,b]=corners[i],[c,d]=corners[(i+1)%corners.length];
    if((c-a)*dy-(d-b)*dx>0){g.moveTo(x+a,y+b);g.lineTo(x+c,y+d);g.lineTo(x+c+dx,y+d+dy);g.lineTo(x+a+dx,y+b+dy);g.closePath()}
   }
  }
  for(const [x,y] of points){
   g.moveTo(x+corners[0][0],y+corners[0][1]);
   for(const [a,b] of corners.slice(1))g.lineTo(x+a,y+b);
   g.closePath();
  }
  g.fill();return;
 }
 if(brush==='paint-nib-a'){
  const spacing=Math.max(2,width*.32,length/1250);
  g.globalAlpha=alpha;
  for(const {x,y,dx,dy,d,start} of segments){
   const n=Math.ceil(d/spacing),weight=.2+.57*Math.abs(dx+dy)/(Math.SQRT2*d);
   for(let i=0;i<n;i++){
    const t=(start+(i+.5)*d/n)/length,tip=Math.min(1,t/.14,(1-t)/.22);
    trace([[x+dx*i/n,y+dy*i/n],[x+dx*(i+1)/n,y+dy*(i+1)/n]],Math.max(.4,width*weight*(.12+.88*Math.sqrt(tip))));
   }
  }
  return;
 }
 const noise=i=>{
  let n=Math.imul(i+1,0x9e3779b1);
  n=Math.imul(n^(n>>>16),0x21f0aaad);
  n=Math.imul(n^(n>>>15),0x735a2d97);
  return ((n^(n>>>15))>>>0)/4294967295;
 };
 const oil=brush==='paint-oil',water=brush==='paint-water',wax=brush==='paint-crayon';
 const base=oil?.65:water?.74:wax?.58:.60;
 trace(points,Math.max(.45,width*base),oil?.60:water?.46:wax?.52:.43);
 if(oil||water){
  for(let j=0;j<5;j++){
   const side=(j-2)*width*(oil?.143:.148);
   const bristles=points.map(([x,y],i)=>{
    const [ax,ay]=points[Math.max(0,i-1)],[bx,by]=points[Math.min(points.length-1,i+1)];
    const dx=bx-ax,dy=by-ay,n=Math.hypot(dx,dy)||1,k=side+(noise(i+j*41)-.5)*width*(oil?.08:.045);
    return [x-dy*k/n,y+dx*k/n];
   });
   trace(bristles,width*(oil?.17:.23),oil?([.28,.42,.2,.44,.32][j]):([.17,.19,.31,.23,.12][j]));
  }
 }
 const spacing=Math.max(.55,width*(oil||water?.37:.19),length/1550);
 let at=0;
 g.globalAlpha=alpha*(oil?.22:water?.095:wax?.62:.32);
 for(const {x,y,dx,dy,d,start} of segments){
  while(at*spacing<=start+d&&at<=1551){
   const f=Math.min(1,Math.max(0,(at*spacing-start)/d));
   for(let j=0;j<(wax?7:oil||water?1:4);j++){
    const n=at*8+j,k=(noise(n*4)-.5)*width*(wax?.94:.79),r=Math.max(.29,width*(.028+noise(n*4+1)*(wax?.107:.065)));
    const jitter=(noise(n*4+2)-.5)*spacing*1.35;
    const u=x+f*dx+(dx*jitter-dy*k)/d,v=y+f*dy+(dy*jitter+dx*k)/d;
    dot(u,v,r*(oil?1.55:1),r,Math.atan2(dy,dx));
   }
   at++;
  }
 }
}
function drawMark(g,m,w,h){
 const a=m.points?.[0];if(!a)return;
 g.save();g.strokeStyle=g.fillStyle=m.color;
 if(m.kind==='text'){
  const x=a[0]*w,y=a[1]*h,size=markSize(m,w,h);
  g.font=textFontStyle(m,w,h);g.textBaseline='top';g.fillText(m.text,x,y);
  if(m.underline||m.strike){
   const width=g.measureText(m.text).width,thickness=Math.max(1,size/16);
   if(m.underline)g.fillRect(x,y+size*.94,width,thickness);
   if(m.strike)g.fillRect(x,y+size*.51,width,thickness);
  }
  g.restore();return;
 }
 const width=markStrokeWidth(m,w,h),brush=m.kind==='pen'?m.brush:null;
 g.lineWidth=width;
 g.lineCap=brush==='square'?'square':'round';g.lineJoin=brush==='square'?'bevel':'round';
 if(brush?.startsWith('paint-')&&brush!=='paint-round'){
  if((m.texture===2||(m.texture===3&&brush==='paint-water'))&&detailedPaint.has(brush))paintDetailedStroke(g,m,w,h,width,brush);
  else stampPaintBrush(g,m,w,h,width,brush);
  g.restore();return;
 }
 if(brush==='marker')g.globalAlpha*=.34;
 if(brush==='felt'){g.globalAlpha*=.84;g.lineJoin='round'}
 if(brush==='fountain'||brush==='pencil'||brush==='ink-brush'){
  drawNaturalBrush(g,m,w,h,width,brush);g.restore();return;
 }
 if(isPenBrush(brush)&&m.points.length===1){
  const x=a[0]*w,y=a[1]*h,r=width/2;
  if(brush==='square')g.fillRect(x-r,y-r,width,width);
  else{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
  g.restore();return;
 }
 if(brush==='dash'){g.lineCap='butt';g.setLineDash([Math.max(3,width*2.2),Math.max(2,width*1.45)])}
 const paths=markPaths(m,w,h),append=p=>{g.moveTo(...p[0]);for(let i=1;i<p.length;i++)g.lineTo(...p[i]);if(pathIsClosed(p))g.closePath()};
 if(m.filled===true&&supportsShapeFill(m)){g.beginPath();paths.filter(pathIsClosed).forEach(append);g.fill('evenodd')}
 g.beginPath();paths.forEach(append);g.stroke();g.restore();
}
export function paintPenSample(g,brush,width,color,texture=brush==='paint-water'?3:2){
 const {width:w,height:h}=g.canvas;
 const margin=Math.min(.35,Math.max(.1,width/(2*w)+.04));
 const points=Array.from({length:41},(_,i)=>{
  const t=i/40;
  return [margin+t*(1-2*margin),.52-.18*Math.sin(2*Math.PI*(t+.05))];
 });
 g.clearRect(0,0,w,h);drawMark(g,{kind:'pen',brush,width,color,points,texture},w,h);
}
const maskLayers=new WeakMap();
function withCuts(g,cuts,draw){
 if(!cuts?.length){draw(g);return}
 let layer=maskLayers.get(g.canvas);
 if(!layer){layer=rasterSurface();maskLayers.set(g.canvas,layer)}
 if(layer.width!==g.canvas.width)layer.width=g.canvas.width;
 if(layer.height!==g.canvas.height)layer.height=g.canvas.height;
 const c=layer.getContext('2d');
 c.resetTransform();c.clearRect(0,0,layer.width,layer.height);
 c.setTransform(g.getTransform());
 draw(c);
 c.globalCompositeOperation='destination-out';
 c.strokeStyle=c.fillStyle='#000';c.lineCap=c.lineJoin='round';
 for(const {points,radius} of cuts){
  if(!points?.length||!(radius>0))continue;
  c.beginPath();
  if(points.length===1){c.arc(...points[0],radius,0,2*Math.PI);c.fill();}
  else{c.lineWidth=radius*2;c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);c.stroke();}
 }
 c.globalCompositeOperation='source-over';
 g.save();g.resetTransform();g.drawImage(layer,0,0);g.restore();
}
// Canvas-space 2D transforms use the same coefficient order as CanvasRenderingContext2D.
export function composeTransforms([a,b,c,d,e,f],[g,h,i,j,k,l]){
 return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}
export function transformPoint(m,[x,y]){
 if(!m)return [x,y];
 const [a,b,c,d,e,f]=m;return [a*x+c*y+e,b*x+d*y+f];
}
export function untransformPoint(m,[x,y]){
 if(!m)return [x,y];
 const [a,b,c,d,e,f]=m,det=a*d-b*c;
 return [(d*(x-e)-c*(y-f))/det,(-b*(x-e)+a*(y-f))/det];
}
export function transformRect(m,rect){
 if(!m||!rect)return rect;
 const [l,t,r,b]=rect,p=[[l,t],[r,t],[r,b],[l,b]].map(x=>transformPoint(m,x));
 return [Math.min(...p.map(x=>x[0])),Math.min(...p.map(x=>x[1])),Math.max(...p.map(x=>x[0])),Math.max(...p.map(x=>x[1]))];
}
export function reframeTransform(m,k,x,y){
 if(!m)return {};
 const [a,b,c,d,e,f]=m;
 return {transform:[a,b,c,d,k*e+x-a*x-c*y,k*f+y-b*x-d*y]};
}
export function* leafMarks(marks){for(const m of marks)if(m.kind==='group')yield* leafMarks(m.members);else yield m}
export function paint(g,b,im,extra,replace=null){
 g.clearRect(0,0,b.w,b.h);
 paintContent(g,b,im,b.marks,extra,replace);
}
const effectRasters=new Map();
let effectRasterBytes=0;
function drawInkEffects(ctx,mark,b,draw){
 if(!mark.inkEffects?.length){draw(ctx);return}
 const key=b.w+':'+b.h;
 let entry=effectRasters.get(mark);
 if(entry){effectRasters.delete(mark);effectRasterBytes-=entry.bytes}
 if(entry?.key!==key){
  // Use the object's local coordinates, so effects follow subsequent moves and rotation.
  const bounds=scenePaintBounds(ctx,b,{...mark,transform:null});
  if(!bounds){draw(ctx);return}
  const [l,t,r,z]=bounds,w=r-l,h=z-t;
  const density=Math.min(1,768/Math.max(w,h));
  if(!(density>0&&w>0&&h>0)){draw(ctx);return}
  const W=Math.ceil(w*density),H=Math.ceil(h*density);
  const make=(x=W,y=H)=>{const c=rasterSurface();c.width=x;c.height=y;return c};
  const original=make(),target=make(),mask=make();
  const g=original.getContext('2d');g.setTransform(density,0,0,density,-l*density,-t*density);draw(g);
  const dest=target.getContext('2d'),m=mask.getContext('2d');
  dest.drawImage(original,0,0);
  for(const e of mark.inkEffects){
   const step=Math.min(56,Math.max(3,Math.round(e.radius*density*(e.kind==='mosaic'?.9:.65))));
   const reduced=make(Math.ceil(W/step),Math.ceil(H/step)),s=reduced.getContext('2d');
   s.imageSmoothingQuality='high';s.drawImage(original,0,0,reduced.width,reduced.height);
   m.resetTransform();m.clearRect(0,0,W,H);m.globalCompositeOperation='source-over';
   m.setTransform(density,0,0,density,-l*density,-t*density);
   m.beginPath();m.lineCap=m.lineJoin='round';m.lineWidth=e.radius*2;
   const first=e.points[0];if(!first)continue;
   if(e.points.length===1){m.arc(...first,e.radius,0,2*Math.PI);m.fill()}
   else{m.moveTo(...first);for(let i=1;i<e.points.length;i++)m.lineTo(...e.points[i]);m.stroke()}
   dest.globalCompositeOperation='destination-out';dest.drawImage(mask,0,0);
   m.resetTransform();m.globalCompositeOperation='source-in';
   m.imageSmoothingEnabled=e.kind==='blur';m.imageSmoothingQuality='high';m.drawImage(reduced,0,0,W,H);
   dest.globalCompositeOperation='lighter';dest.drawImage(mask,0,0);
  }
  entry={key,target,l,t,w:W/density,h:H/density,bytes:W*H*4};
 }
 while(effectRasters.size&&(effectRasterBytes+entry.bytes>12*1024*1024||effectRasters.size>=24)){
  const [old,value]=effectRasters.entries().next().value;effectRasters.delete(old);effectRasterBytes-=value.bytes;
 }
 effectRasters.set(mark,entry);effectRasterBytes+=entry.bytes;
 ctx.drawImage(entry.target,entry.l,entry.t,entry.w,entry.h);
}
function paintContent(g,b,im,marks,extra=null,replace=null){
 const images=im?.layers instanceof Map?im:null;
 if(images)im=images.base;
 if(im&&!b.imageHidden)withCuts(g,b.imageCuts,c=>{
  const base=b.baseEffectPreview;
  if(base)drawPhoto(c,im,[0,0,b.w,b.h],base.photoEdit,base.photoEffects,null,base.livePhotoEffect);
  else c.drawImage(im,0,0,b.w,b.h);
 });
 const draw=(ctx,m)=>{
  if(m.kind==='group'){withCuts(ctx,m.cuts,c=>drawInkEffects(c,m,b,d=>{for(const child of m.members)mark(d,child)}));return}
  if(m.kind==='image'){
   const image=images?.layers.get(m.asset);
   if(!image)return;
   withCuts(ctx,m.cuts,c=>drawPhoto(c,image,photoRect(m,b.w,b.h,true),m.photoEdit,m.photoEffects,null,m.livePhotoEffect));
   return;
  }
  withCuts(ctx,m.cuts,c=>drawInkEffects(c,m,b,d=>drawMark(d,m,b.w,b.h)));
 };
 const mark=(ctx,m)=>{
  if(!m.transform){draw(ctx,m);return}
  ctx.save();ctx.transform(...m.transform);
  try{draw(ctx,m)}finally{ctx.restore()}
 };
 for(const m of marks){
  if(m===replace){if(extra)mark(g,extra);extra=null}else mark(g,m);
 }
 if(extra)mark(g,extra);
}
// Repaint a small device-pixel rectangle without allocating a full-size mask per frame.
export function createPatchPainter(){
 const patches=new WeakMap();
 return function repaint(g,board,images,bounds,query){
  const t=g.getTransform(),{width,height}=g.canvas;
  const [x,y,r,b]=bounds;
  const l=Math.max(0,Math.floor(x*t.a+t.e)-3),top=Math.max(0,Math.floor(y*t.d+t.f)-3);
  const right=Math.min(width,Math.ceil(r*t.a+t.e)+3),bottom=Math.min(height,Math.ceil(b*t.d+t.f)+3);
  const w=right-l,h=bottom-top;
  if(!(w>0&&h>0))return;
  let patch=patches.get(g.canvas);
  if(!patch){patch=rasterSurface();patches.set(g.canvas,patch)}
  // Reuse a small backing buffer across nearby samples rather than resizing it every frame.
  const bucket=n=>Math.min(4096,Math.max(n,Math.ceil(n/32)*32));
  if(patch.width!==bucket(w))patch.width=bucket(w);
  if(patch.height!==bucket(h))patch.height=bucket(h);
  const c=patch.getContext('2d');
  c.resetTransform();c.clearRect(0,0,patch.width,patch.height);
  c.setTransform(t.a,0,0,t.d,t.e-l,t.f-top);
  const region=[(l-t.e)/t.a,(top-t.f)/t.d,(right-t.e)/t.a,(bottom-t.f)/t.d];
  const source=region[0]>=board.w||region[2]<=0||region[1]>=board.h||region[3]<=0?{...board,imageHidden:true}:board;
  paintContent(c,source,images,query(region,Math.min(t.a,t.d)));
  g.save();g.resetTransform();g.clearRect(l,top,w,h);g.drawImage(patch,0,0,w,h,l,top,w,h);g.restore();
 }
}
// Keep exact draw order while caching the largest unchanged contiguous runs.
export function createPreviewPainter(budget=24*1024*1024){
 const slots=new Map();let bytes=0;
 function release(entry){entry.layer.width=entry.layer.height=0;bytes-=entry.bytes}
 function clear(){for(const entries of slots.values())for(const entry of entries)release(entry);slots.clear()}
 function paintPreview(g,b,images,extra,replace,stable,baseStable,seedStatic=false){
  const {width,height}=g.canvas,layerBytes=width*height*4;
  if(!stable||!layerBytes||layerBytes>budget){paint(g,b,images,extra,replace);return}
  const runs=[];let run=null;
  const add=(mark,fixed)=>{
   if(!run||run.fixed!==fixed){run={fixed,marks:[],base:false};runs.push(run)}
   if(mark)run.marks.push(mark);
  };
  if(!b.imageHidden&&images?.base){add(null,baseStable);run.base=true}
  let pending=extra;
  for(const mark of b.marks){
   if(mark===replace){if(pending)add(pending,false);pending=null}
   else add(mark,stable.has(mark));
  }
  if(pending)add(pending,false);
  const cached=new Set(runs.filter(r=>r.fixed&&(r.base||r.marks.length>=12||r.marks.some(m=>m.kind==='image'||m.kind==='group')))
   .sort((u,v)=>(v.base*32+v.marks.length)-(u.base*32+u.marks.length))
   .slice(0,Math.min(2,Math.floor(budget/layerBytes))));
  if(!cached.size){paint(g,b,images,extra,replace);return}
  const t=g.getTransform(),key=[width,height,b.w,b.h,t.a,t.b,t.c,t.d,t.e,t.f].join('/');
  const base=b.imageCuts;
  const equal=(entry,r)=>entry.key===key&&entry.base===r.base&&(!r.base||entry.image===images?.base&&entry.cuts===base)
   &&entry.images===stable&&entry.marks.length===r.marks.length&&entry.marks.every((m,i)=>m===r.marks[i]);
  const prior=slots.get(g.canvas)||[],used=[];
  const hits=new Map();
  for(const r of cached){const found=prior.find(entry=>equal(entry,r));if(found)hits.set(r,found)}
  const keep=new Set(hits.values());
  for(const entry of prior)if(!keep.has(entry))release(entry);
  slots.delete(g.canvas);
  const trim=need=>{
   for(const [surface,entries] of slots){
    if(bytes+need<=budget)break;
    for(const entry of entries)release(entry);slots.delete(surface);
   }
  };
  // Copy the already-rendered base before clearing when a fresh stroke is simply appended.
  const seed=seedStatic&&runs.length===2&&cached.has(runs[0])&&!hits.has(runs[0])?runs[0]:null;
  let seeded=null;
  if(seed){
   trim(layerBytes);
   if(bytes+layerBytes<=budget){
    seeded=document.createElement('canvas');seeded.width=width;seeded.height=height;
    seeded.getContext('2d').drawImage(g.canvas,0,0);
   }
  }
  g.clearRect(0,0,b.w,b.h);
  for(const r of runs){
   const board=r.base?b:{...b,imageHidden:true};
   if(!cached.has(r)){paintContent(g,board,images,r.marks);continue}
   let entry=hits.get(r);
   if(!entry){
    trim(layerBytes);
    if(bytes+layerBytes>budget){paintContent(g,board,images,r.marks);continue}
    const seededLayer=r===seed?seeded:null;
    const layer=seededLayer??document.createElement('canvas');
    if(!seededLayer){
     layer.width=width;layer.height=height;
     const ctx=layer.getContext('2d');ctx.setTransform(t);
     paintContent(ctx,board,images,r.marks);
    }
    entry={layer,bytes:layerBytes,key,base:r.base,image:images?.base,cuts:base,marks:r.marks,images:stable};
    bytes+=layerBytes;
   }
   used.push(entry);
   g.save();g.resetTransform();g.drawImage(entry.layer,0,0);g.restore();
  }
  slots.set(g.canvas,used);
 }
 return {paint:paintPreview,clear};
}
export function textMetrics(g,b,m){
 g.save();g.font=textFontStyle(m,b.w,b.h);g.textBaseline='top';
 const t=g.measureText(m.text);g.restore();return t;
}
export function contentBounds(g,b,extra=null,replace=null,includeCanvas=true){
 let x=includeCanvas?0:Infinity,y=x,right=includeCanvas?b.w:-Infinity,bottom=includeCanvas?b.h:-Infinity;
 function measure(m,parent){
  const own=m?.transform;
  const matrix=parent&&own?composeTransforms(parent,own):parent??own;
  if(m?.kind==='group'){m.members.forEach(child=>measure(child,matrix));return}
  const includeRect=rect=>{
   const [l,t,r,b]=transformRect(matrix,rect);
   x=Math.min(x,Math.floor(l));y=Math.min(y,Math.floor(t));right=Math.max(right,Math.ceil(r));bottom=Math.max(bottom,Math.ceil(b));
  };
  if(!m?.points?.[0]?.every(Number.isFinite))return;
  const [u,v]=m.points[0],px=u*b.w,py=v*b.h;
  if(m.kind==='image'){
   includeRect(photoRect(m,b.w,b.h));
   return;
  }
  if(m.kind!=='text'){
   const width=markStrokeWidth(m,b.w,b.h),r=width*(m.kind==='pen'&&m.brush==='square'?Math.SQRT1_2:.5);
   const include=(xx,yy)=>{
    if(!Number.isFinite(xx+yy))return;
    const [tx,ty]=transformPoint(matrix,[xx,yy]);
    x=Math.min(x,Math.floor(tx-r));y=Math.min(y,Math.floor(ty-r));
    right=Math.max(right,Math.ceil(tx+r));bottom=Math.max(bottom,Math.ceil(ty+r));
   };
   for(const p of markPaths(m,b.w,b.h))for(const [xx,yy] of p)include(xx,yy);
   return;
  }
  const t=textMetrics(g,b,m);
  includeRect([px-Math.max(0,t.actualBoundingBoxLeft||0),py-Math.max(0,t.actualBoundingBoxAscent||0),
   px+Math.max(t.width,t.actualBoundingBoxRight||0),py+Math.max(markSize(m,b.w,b.h)+(m.underline?2:0),t.actualBoundingBoxDescent||0)]);
 }
 for(const m of b.marks)if(m!==replace)measure(m);
 measure(extra);return {x,y,w:right-x,h:bottom-y};
}

export function scenePaintBounds(g,b,mark){
 if(mark.kind==='group'){
  const boxes=mark.members.map(child=>scenePaintBounds(g,b,child));
  if(!boxes.length||boxes.some(box=>!box))return null;
  const union=boxes.reduce((a,z)=>[Math.min(a[0],z[0]),Math.min(a[1],z[1]),Math.max(a[2],z[2]),Math.max(a[3],z[3])]);
  return transformRect(mark.transform,union);
 }
 const a=contentBounds(g,{w:b.w,h:b.h,marks:[]},mark,null,false);
 if(!Number.isFinite(a.x+a.y+a.w+a.h))return null;
 const pad=(mark.kind==='image'?0:Math.max(4,markStrokeWidth(mark,b.w,b.h)*(mark.kind==='pen'?3:1)))*Math.max(1,...(mark.transform?.slice(0,4).map(Math.abs)??[]));
 return [a.x-pad,a.y-pad,a.x+a.w+pad,a.y+a.h+pad];
}
export function createViewportPainter(budget=12*1024*1024){
 const tile=384,bleed=2,grid=1024,rasterSize=tile+bleed*2,bytes=rasterSize*rasterSize*4;
 const tiles=new Map();
 let indexed=null;
 function release(c){c.width=c.height=0}
 function clear(){for(const {canvas} of tiles.values())release(canvas);tiles.clear();indexed=null;fallback.clear()}
 const fallback=createSceneIndex();
 function prepare(g,b,images){
  fallback.sync(b.marks,mark=>scenePaintBounds(g,b,mark));
  indexed={board:b,images};
 }
 function render(g,b,images,a,dirty,scene=null){
  if(budget<bytes||!(a.w>0&&a.h>0)){paint(g,b,images);return}
  if(indexed&&indexed.board!==b)clear();
  if(!scene&&(dirty||indexed?.board!==b||indexed.images!==images))prepare(g,b,images);
  if(scene)indexed={board:b,images};
  const density=Math.min(1,g.canvas.width/a.w,g.canvas.height/a.h),power=Math.ceil(Math.log2(density));
  if(!Number.isFinite(power)){paint(g,b,images);return}
  const scale=2**power,size=tile/scale,gutter=bleed/scale;
  const x0=Math.floor(a.x/size),x1=Math.ceil((a.x+a.w)/size),y0=Math.floor(a.y/size),y1=Math.ceil((a.y+a.h)/size);
  if((x1-x0)*(y1-y0)>36||!Number.isSafeInteger(x0)||!Number.isSafeInteger(y0)||!Number.isSafeInteger(x1)||!Number.isSafeInteger(y1)){paint(g,b,images);return}
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const wx=x*size,wy=y*size,bounds=[wx-gutter,wy-gutter,wx+size+gutter,wy+size+gutter];
   const index=scene??fallback,key=power+':'+x+':'+y;
   const base=!b.imageHidden&&rectsOverlap(bounds,[0,0,b.w,b.h])?images?.base:null;
   const cuts=base?b.imageCuts:null;
   let entry=tiles.get(key);tiles.delete(key);
   if(entry&&!dirty&&Number.isFinite(index.revision)&&entry.index===index&&entry.revision===index.revision&&entry.images===images&&entry.base===base&&entry.cuts===cuts){
    tiles.set(key,entry);g.drawImage(entry.canvas,bleed,bleed,tile,tile,wx,wy,size,size);continue;
   }
   const marks=index.query(bounds).map(e=>e.mark);
   if(!marks.length&&!base){if(entry)release(entry.canvas);continue;}
   if(entry&&(entry.images!==images||entry.base!==base||entry.cuts!==cuts||entry.marks.length!==marks.length||!entry.marks.every((m,i)=>m===marks[i]))){release(entry.canvas);entry=null}
   if(!entry){
    while((tiles.size+1)*bytes>budget){const oldest=tiles.keys().next().value;release(tiles.get(oldest).canvas);tiles.delete(oldest)}
    const canvas=document.createElement('canvas');canvas.width=canvas.height=rasterSize;
    const ctx=canvas.getContext('2d');ctx.setTransform(scale,0,0,scale,-bounds[0]*scale,-bounds[1]*scale);
    paintContent(ctx,base?b:{...b,imageHidden:true},images,marks);
    entry={canvas,base,cuts,images,marks};
   }
   entry.index=index;entry.revision=index.revision;
   tiles.set(key,entry);g.drawImage(entry.canvas,bleed,bleed,tile,tile,wx,wy,size,size);
  }
 }
 return {render,clear};
}
export function paintExpanded(c,b,im,a,extra=null,replace=null,density=1,render=paint){
 const scale=Math.min(density,4096/Math.max(a.w,a.h));
 const w=Math.max(1,Math.ceil(a.w*scale)),h=Math.max(1,Math.ceil(a.h*scale));
 if(c.width!==w)c.width=w;
 if(c.height!==h)c.height=h;
 const g=c.getContext('2d');
 g.setTransform(w/a.w,0,0,h/a.h,-a.x*w/a.w,-a.y*h/a.h);
 g.clearRect(a.x,a.y,a.w,a.h);
 render(g,b,im,extra,replace);
}
export async function loadBoardImages(b,assets){
 const data=typeof assets==='string'?assets:assets?.[b.asset];
 const keys=[...new Set([...leafMarks(b.marks)].filter(m=>m.kind==='image').map(m=>m.asset))];
 const [base,layers]=await Promise.all([
  data&&!b.imageHidden?loadImage(data):null,
  Promise.all(keys.filter(key=>assets?.[key]).map(async key=>[key,await loadImage(assets[key])]))
 ]);
 return {base,layers:new Map(layers)};
}
export async function renderSnapshot(b,data,maxSide=4096){
 const c=rasterSurface(),im=await loadBoardImages(b,data);
 const bounds=contentBounds(c.getContext('2d'),b);
 const density=Math.min(1,maxSide/Math.max(bounds.w,bounds.h));
 paintExpanded(c,b,im,bounds,null,null,density);return c;
}
export function renderPngInWorker(board,assets,area=null,{maxSide=4096,signal}={}){
 if(signal?.aborted||typeof Worker!=='function'||typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function')return Promise.resolve(null);
 return new Promise(resolve=>{
  let worker,timer,settled=false;
  const abort=()=>done(null);
  const done=blob=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();resolve(blob??null)};
  signal?.addEventListener('abort',abort,{once:true});
  try{
   worker=new Worker(import.meta.url,{type:'module'});
   worker.onmessage=({data})=>done(data.blob);
   worker.onerror=()=>done(null);worker.onmessageerror=()=>done(null);
   timer=setTimeout(()=>done(null),15000);
   const keys=new Set([board.asset,...[...leafMarks(board.marks)].filter(m=>m.kind==='image').map(m=>m.asset)]);
   const used=Object.fromEntries([...keys].filter(key=>typeof key==='string'&&Object.hasOwn(assets??{},key)).map(key=>[key,assets[key]]));
   worker.postMessage({type:'board-png',board,assets:used,area,maxSide});
  }catch{done(null)}
 });
}
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope){
 addEventListener('message',async({data})=>{
  if(data.type!=='board-png')return;
  try{
   const {board,assets,area,maxSide}=data,c=area?new OffscreenCanvas(1,1):await renderSnapshot(board,assets,maxSide);
   if(area)paintExpanded(c,board,await loadBoardImages(board,assets),area);
   postMessage({blob:await c.convertToBlob({type:'image/png'})});
  }catch(error){postMessage({blob:null,error:String(error)})}
 });
}
