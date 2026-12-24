// Raster brush rendering, shared by live Canvas, committed layers and worker PNG export.
function rasterSurface(){return typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas')}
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
const liveInk=new WeakSet();
export function setLiveInk(mark,active){if(active)liveInk.add(mark);else liveInk.delete(mark)}
export function penPolyline(m,w,h){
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
export function rasterBrushPaths(m,w,h){
 const points=penPolyline(m,w,h),first=points[0];
 if(!first)return [];
 return [isPenBrush(m.brush)&&points.length>1?points:[first,[first[0]+.02,first[1]+.02],...points.slice(1)]];
}
function paintStylus(g,m,w,h,width){
 let previous=null;
 g.beginPath();
 for(const [i,[u,v]] of m.points.entries()){
  const [pressure,tx,ty]=m.penDynamics[i],x=u*w,y=v*h;
  const radius=width*(.20+.80*Math.sqrt(pressure))/2;
  const tilt=Math.min(1,Math.hypot(tx,ty)/90),angle=Math.atan2(ty,tx),minor=radius*(1-.55*tilt);
  const c=Math.cos(angle),s=Math.sin(angle);
  const curr={x,y,c,s,radius,minor};
  if(previous){
   const dx=x-previous.x,dy=y-previous.y,d=Math.hypot(dx,dy);
   if(d>0){
    const nx=-dy/d,ny=dx/d;
    const cross=p=>Math.hypot(p.radius*(nx*p.c+ny*p.s),p.minor*(-nx*p.s+ny*p.c));
    const start=cross(previous),end=cross(curr);
    g.moveTo(previous.x+nx*start,previous.y+ny*start);
    g.lineTo(previous.x-nx*start,previous.y-ny*start);
    g.lineTo(x-nx*end,y-ny*end);g.lineTo(x+nx*end,y+ny*end);g.closePath();
   }
  }
  g.moveTo(x+c*radius,y+s*radius);g.ellipse(x,y,radius,minor,angle,0,Math.PI*2);
  previous=curr;
 }
 g.fill();
}
export function paintRasterBrush(g,m,w,h,width){
 const a=m.points?.[0];if(!a)return;
 const scale=m.brushScale,originalWidth=width/scale;
 if(Number.isFinite(scale)&&scale>=1e-9&&scale<=1e6&&originalWidth>0&&originalWidth<=64.000001&&Math.abs(scale-1)>1e-9){
  // Evaluate the brush in its original units, including dash length, minimum
  // pigment radius and grain spacing, and scale the finished stroke as a whole.
  const [x,y]=a,local={...m,points:m.points.map(([u,v])=>[(u-x)*w/scale,(v-y)*h/scale])};
  g.save();
  try{g.translate(x*w,y*h);g.scale(scale,scale);paintBrush(g,local,1,1,originalWidth)}
  finally{g.restore()}
  return;
 }
 paintBrush(g,m,w,h,width);
}
function paintBrush(g,m,w,h,width){
 const a=m.points?.[0];if(!a)return;
 const brush=m.brush??null;
 g.save();
 try{
  g.strokeStyle=g.fillStyle=m.color;
  if(m.penDynamics?.length===m.points.length){paintStylus(g,m,w,h,width);return}
  g.lineWidth=width;
  g.lineCap=brush==='square'?'square':'round';g.lineJoin=brush==='square'?'bevel':'round';
  if(brush?.startsWith('paint-')&&brush!=='paint-round'){
   if((m.texture===2||(m.texture===3&&brush==='paint-water'))&&detailedPaint.has(brush))paintDetailedStroke(g,m,w,h,width,brush);
   else stampPaintBrush(g,m,w,h,width,brush);
   return;
  }
  if(brush==='marker')g.globalAlpha*=.34;
  if(brush==='felt'){g.globalAlpha*=.84;g.lineJoin='round'}
  if(brush==='fountain'||brush==='pencil'||brush==='ink-brush'){
   drawNaturalBrush(g,m,w,h,width,brush);return;
  }
  if(isPenBrush(brush)&&m.points.length===1){
   const x=a[0]*w,y=a[1]*h,r=width/2;
   if(brush==='square')g.fillRect(x-r,y-r,width,width);
   else{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
   return;
  }
  if(brush==='dash'){g.lineCap='butt';g.setLineDash([Math.max(3,width*2.2),Math.max(2,width*1.45)])}
  const [path]=rasterBrushPaths(m,w,h),first=path[0];
  g.beginPath();g.moveTo(...first);
  for(let i=1;i<path.length;i++)g.lineTo(...path[i]);
  if(path.length>=4&&first[0]===path.at(-1)[0]&&first[1]===path.at(-1)[1])g.closePath();
  g.stroke();
 }finally{g.restore()}
}
