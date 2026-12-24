export const VECTOR_SHAPE='svg-path';
export const MAX_SVG_BYTES=4*1024*1024;
const NS='http://www.w3.org/2000/svg';
const ARITY=Object.freeze({M:2,L:2,Q:4,C:6,Z:0});
export const MAX_VECTOR_COMMANDS=120000;
const MAX_VECTOR_POINTS=150000,MAX_FLATTENED_POINTS=480000;
const vectorCost=k=>k==='Q'||k==='C'?16:1;
const HEX=/^#[0-9a-f]{6}$/i;
const number="[+-]?(?:\\d*\\.\\d+|\\d+\\.?\\d*)(?:[eE][+-]?\\d+)?";
const numberPattern=new RegExp('^'+number+'$');
function fail(){throw new Error('Unsupported SVG path');}
function numeric(value){if(typeof value!=='string'||!numberPattern.test(value.trim()))fail();const n=Number(value);if(!Number.isFinite(n)||Math.abs(n)>1e6)fail();return n;}
export function validVectorSpec(value){
 if(!value||!Array.isArray(value.commands)||!value.commands.length||value.commands.length>MAX_VECTOR_COMMANDS||!['nonzero','evenodd'].includes(value.rule)||typeof value.stroke!=='boolean'||!['butt','round'].includes(value.cap)||!['miter','round','bevel'].includes(value.join)||(value.strokeColor!==undefined&&(!value.stroke||!HEX.test(value.strokeColor))))return false;
 let open=false,drew=false,points=0,flattened=0;
 for(const c of value.commands){
  if(!Array.isArray(c)||!Object.hasOwn(ARITY,c[0])||c.length!==ARITY[c[0]]+1)return false;
  points+=(c.length-1)/2;flattened+=vectorCost(c[0]);
  if(points>MAX_VECTOR_POINTS||flattened>MAX_FLATTENED_POINTS||!c.slice(1).every(n=>Number.isFinite(n)&&Math.abs(n)<=8))return false;
  if(c[0]==='M'){open=true;continue}
  if(!open)return false;
  if(c[0]==='Z')open=false;else drew=true;
 }
 return drew;
}
function tokensOf(d){
 if(typeof d!=='string'||d.length>MAX_SVG_BYTES)fail();
 const tokens=[],regex=new RegExp('[MmLlHhVvQqCcZz]|'+number,'g');
 let end=0;
 for(const match of d.matchAll(regex)){
  if(!/^[\t\n\r ,]*$/.test(d.slice(end,match.index)))fail();
  tokens.push(match[0]);end=match.index+match[0].length;
  if(tokens.length>MAX_VECTOR_COMMANDS+2*MAX_VECTOR_POINTS)fail();
 }
 if(!/^[\t\n\r ]*$/.test(d.slice(end)))fail();
 return tokens;
}
export function normalizeSvgPath(d,[ox,oy,w,h]){
 const tk=tokensOf(d),out=[];
 let i=0,cmd='',x=0,y=0,sx=0,sy=0,open=false;
 const isCommand=t=>t!==undefined&&/^[a-z]$/i.test(t);
 const get=()=>numeric(tk[i++]);
 const norm=(a,b)=>[(a-ox)/w,(b-oy)/h];
 while(i<tk.length){
  const explicit=isCommand(tk[i]);
  if(explicit)cmd=tk[i++];
  if(!cmd||out.length>=MAX_VECTOR_COMMANDS)fail();
  const up=cmd.toUpperCase(),relative=cmd!==up;
  if(up==='Z'){
   if(!explicit||!open)fail();
   out.push(['Z']);x=sx;y=sy;cmd='';open=false;continue;
  }
  if(up!=='M'&&!open)fail();
  let coords=[];
  if(up==='H'||up==='V')coords=up==='H'?[get()+(relative?x:0),y]:[x,get()+(relative?y:0)];
  else for(let j=0;j<ARITY[up];j+=2)coords.push(get()+(relative?x:0),get()+(relative?y:0));
  x=coords.at(-2);y=coords.at(-1);
  if(up==='M'){sx=x;sy=y;cmd=relative?'l':'L';open=true}
  const normalized=[];
  for(let j=0;j<coords.length;j+=2)normalized.push(...norm(coords[j],coords[j+1]));
  out.push([up==='H'||up==='V'?'L':up,...normalized]);
 }
 if(!validVectorSpec({commands:out,rule:'nonzero',stroke:false,cap:'butt',join:'miter'}))fail();
 return out;
}
const attrs=(node,allowed)=>Array.from(node.attributes).every(a=>!a.prefix&&allowed.includes(a.name));
const hex=value=>{
 if(/^#[0-9a-f]{3}$/i.test(value))return '#'+[...value.slice(1)].map(c=>c+c).join('');
 if(HEX.test(value))return value.toLowerCase();
 if(value==='black')return '#000000';if(value==='white')return '#ffffff';if(value==='none')return null;return fail();
};
export function importSvgPaths(text,w,h){
 if(typeof text!=='string'||text.length>MAX_SVG_BYTES||/<!|&|<\?(?!xml(?:\s|\?))/i.test(text))fail();
 const doc=new DOMParser().parseFromString(text,'image/svg+xml'),root=doc.documentElement;
 if(doc.doctype||root.localName!=='svg'||root.namespaceURI!==NS||!attrs(root,['xmlns','viewBox','width','height'])||Array.from(doc.childNodes).some(n=>n!==root&&n.nodeType!==3))fail();
 const boxValue=root.getAttribute('viewBox');
 if(!boxValue)fail();
 const box=boxValue.trim().split(/[\s,]+/).map(numeric);
 if(box.length!==4||box[2]<=0||box[3]<=0)fail();
 const paths=Array.from(root.children);
 const plain=(n)=>n.nodeType===1||n.nodeType===3&&!n.nodeValue.trim();
 if(!paths.length||paths.length>128||Array.from(root.childNodes).some(n=>!plain(n)))fail();
 const scale=Math.min(w/box[2],h/box[3])*.72;
 const rw=box[2]*scale,rh=box[3]*scale,x=(w-rw)/2,y=(h-rh)/2;
 const frame=[[x/w,y/h],[(x+rw)/w,(y+rh)/h]];
 let total=0,points=0,flattened=0;
 return paths.map(node=>{
  if(node.localName!=='path'||node.namespaceURI!==NS||!attrs(node,['d','fill','stroke','stroke-width','fill-rule','stroke-linecap','stroke-linejoin'])||node.children.length||Array.from(node.childNodes).some(n=>!plain(n)))fail();
  const cap=node.getAttribute('stroke-linecap'),join=node.getAttribute('stroke-linejoin');
  if((cap!==null&&cap!=='round'&&cap!=='butt')||(join!==null&&join!=='round'&&join!=='miter'&&join!=='bevel'))fail();
  const commands=normalizeSvgPath(node.getAttribute('d'),box),rule=node.getAttribute('fill-rule')??'nonzero';
  const fill=hex(node.getAttribute('fill')??'#000000'),stroke=hex(node.getAttribute('stroke')??'none');
  total+=commands.length;
  for(const c of commands){points+=(c.length-1)/2;flattened+=vectorCost(c[0])}
  if(points>MAX_VECTOR_POINTS||flattened>MAX_FLATTENED_POINTS||total>MAX_VECTOR_COMMANDS||!fill&&!stroke||!['nonzero','evenodd'].includes(rule)||commands.some(c=>c.slice(1).some(n=>n<0||n>1)))fail();
  const width=numeric(node.getAttribute('stroke-width')??'1')*scale;
  if(stroke&&(!(width>0)||width>64))fail();
  const vector={commands,rule,stroke:!!stroke,cap:cap??'butt',join:join??'miter',...(fill&&stroke?{strokeColor:stroke}:{})};
  return {kind:'shape',shape:VECTOR_SHAPE,points:frame.map(p=>[...p]),color:fill??stroke,filled:!!fill,drawWidth:Math.min(64,Math.max(1,width)),vector,...(stroke?{vectorStrokeWidth:width}:{})};
 });
}
export function mapVectorCommands(m,w,h,map=p=>p){
 const [[x,y],[X,Y]]=m.points;
 return m.vector.commands.map(([cmd,...values])=>{
  const c=[cmd];
  for(let i=0;i<values.length;i+=2)c.push(...map([(x+values[i]*(X-x))*w,(y+values[i+1]*(Y-y))*h]));
  return c;
 });
}
function vectorPath(g,commands){
 for(const [k,...v] of commands){
  if(k==='M')g.moveTo(...v);
  else if(k==='L')g.lineTo(...v);
  else if(k==='Q')g.quadraticCurveTo(...v);
  else if(k==='C')g.bezierCurveTo(...v);
  else if(k==='Z')g.closePath();
 }
}
const cached=new WeakMap();
const useDirectProjection=new URLSearchParams(globalThis.location?.search).get('vectorProject')!=='0';
function appendProjected(path,c){
 switch(c[0]){
  case 'M':path.moveTo(c[1],c[2]);break;
  case 'L':path.lineTo(c[1],c[2]);break;
  case 'Q':path.quadraticCurveTo(c[1],c[2],c[3],c[4]);break;
  case 'C':path.bezierCurveTo(c[1],c[2],c[3],c[4],c[5],c[6]);break;
  case 'Z':path.closePath();break;
 }
}
function projectGeometry(m,w,h,draw){
 const [[x,y],[X,Y]]=m.points,dx=X-x,dy=Y-y,source=m.vector.commands;
 const path=draw?new Path2D():null,scratch=draw?new Array(7):null;
 const commands=draw?null:new Array(source.length);
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
 for(let i=0;i<source.length;i++){
  const c=source[i],out=scratch??new Array(c.length);
  out[0]=c[0];
  // Match mapVectorCommands exactly, including every curve control point.
  for(let j=1;j<c.length;j+=2){
   const u=(x+c[j]*dx)*w,v=(y+c[j+1]*dy)*h;
   out[j]=u;out[j+1]=v;
   l=Math.min(l,u);t=Math.min(t,v);r=Math.max(r,u);b=Math.max(b,v);
  }
  if(path)appendProjected(path,out);
  else commands[i]=out;
 }
 return {w,h,bounds:[l,t,r,b],commands,path};
}
function vectorGeometry(m,w,h,draw=false){
 const hit=cached.get(m);
 if(hit?.w===w&&hit.h===h)return hit;
 if(useDirectProjection&&m.vector.commands.length>=128){
  const value=projectGeometry(m,w,h,draw);cached.set(m,value);return value;
 }
 const commands=mapVectorCommands(m,w,h);
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
 for(const [, ...v] of commands)for(let i=0;i<v.length;i+=2){l=Math.min(l,v[i]);t=Math.min(t,v[i+1]);r=Math.max(r,v[i]);b=Math.max(b,v[i+1]);}
 const value={w,h,bounds:[l,t,r,b],commands};cached.set(m,value);return value;
}
function flattenVectorCommands(commands){
 const paths=[];
 let line, x=0,y=0;
 for(const [k,...v] of commands){
  if(k==='M'){[x,y]=v;line=[[x,y]];paths.push(line);}
  else if(k==='Z'){line.push(line[0]);[x,y]=line[0];}
  else if(k==='L'){[x,y]=v;line.push([x,y]);}
  else{
   const end=v.slice(-2);
   for(let i=1;i<=16;i++){
    const t=i/16,a=1-t;
    line.push(k==='Q'?[a*a*x+2*a*t*v[0]+t*t*v[2],a*a*y+2*a*t*v[1]+t*t*v[3]]:
    [a*a*a*x+3*a*a*t*v[0]+3*a*t*t*v[2]+t*t*t*v[4],a*a*a*y+3*a*a*t*v[1]+3*a*t*t*v[3]+t*t*t*v[5]]);
   }
   [x,y]=end;
  }
 }
 return paths;
}
export const vectorBounds=(m,w,h)=>vectorGeometry(m,w,h).bounds;
export function linearVectorBounds(m,w,h){
 const geom=vectorGeometry(m,w,h);
 // Curve control points can extend beyond the sampled hit path.
 geom.linear??=m.vector.commands.every(c=>c[0]==='M'||c[0]==='L'||c[0]==='Z');
 return geom.linear?geom.bounds:null;
}
export const vectorStrokePad=m=>m.filled&&!m.vector.stroke?0:(m.vectorStrokeWidth??m.drawWidth)*(m.vector.join==='miter'?5:.5);
export function vectorHitPaths(m,w,h){
 const g=vectorGeometry(m,w,h);
 // A paint-first cache entry already has a Path2D. Only picking needs flattened geometry.
 return g.paths??=flattenVectorCommands(g.commands??mapVectorCommands(m,w,h));
}
function pathObject(m,w,h){
 const geom=vectorGeometry(m,w,h,true);
 if(!geom.path){geom.path=new Path2D();vectorPath(geom.path,geom.commands)}
 return geom.path;
}
export function fillVectorPath(g,m,w,h){
 g.fill(pathObject(m,w,h),m.vector.rule);
}
// A transverse component at least half the reversing component guarantees
// cos(turn) >= -2/sqrt(5), so sqrt(2/(1+cos(turn))) is below five radii.
// Allow for rounding both endpoints to float32.
function boundedMiterTurns(m,w,h,[l,t,r,b]){
 const [[x,y],[X,Y]]=m.points,dx=X-x,dy=Y-y;
 const ex=Math.max(1,Math.abs(l),Math.abs(r))*2**-23,ey=Math.max(1,Math.abs(t),Math.abs(b))*2**-23;
 function safe(ax,ay,bx,by){
  const flipX=ax*bx<0,flipY=ay*by<0;
  if(flipX&&flipY)return false;
  if(flipX)return 2*(Math.abs(ay)-ey)>=Math.abs(ax)+ex||2*(Math.abs(by)-ey)>=Math.abs(bx)+ex;
  if(flipY)return 2*(Math.abs(ax)-ex)>=Math.abs(ay)+ey||2*(Math.abs(bx)-ex)>=Math.abs(by)+ey;
  return true;
 }
 const commands=m.vector.commands,first=commands[0];
 if(first[0]!=='M')return false;
 const startX=(x+first[1]*dx)*w,startY=(y+first[2]*dy)*h;
 let px=startX,py=startY,ax,ay,firstX,firstY;
 for(let i=1;i<commands.length;i++){
  const cmd=commands[i],close=cmd[0]==='Z';
  if(cmd[0]!=='L'&&!close)return false;
  const u=close?startX:(x+cmd[1]*dx)*w,v=close?startY:(y+cmd[2]*dy)*h;
  const bx=u-px,by=v-py;
  // A near-zero segment may disappear before the joins are stroked.
  if(Math.max(Math.abs(bx),Math.abs(by))<1/4096||Math.abs(bx)<=ex&&Math.abs(by)<=ey)return false;
  if(i===1){firstX=bx;firstY=by}
  else if(!safe(ax,ay,bx,by))return false;
  if(close)return i===commands.length-1&&safe(bx,by,firstX,firstY);
  px=u;py=v;ax=bx;ay=by;
 }
 return true;
}
// Each bit covers a cell of the centerline's conservative segment boxes, including Z.
export function linearStrokeGrid(m,w,h,[left,top,right,bottom]){
 const [[x,y],[X,Y]]=m.points,dx=X-x,dy=Y-y;
 const rows=new Int32Array(32),sx=32/(right-left),sy=32/(bottom-top);
 const col=u=>Math.max(0,Math.min(31,Math.floor((u-left)*sx)));
 const row=v=>Math.max(0,Math.min(31,Math.floor((v-top)*sy)));
 const mask=(l,r)=>(-1<<l)&(-1>>>(31-r));
 const limited=m.vector.join==='miter'&&boundedMiterTurns(m,w,h,[left,top,right,bottom]);
 const pad=vectorStrokePad(m)*(limited ? .5 : 1)+3;
 let prevX,prevY,startX,startY;
 for(const cmd of m.vector.commands){
  const close=cmd[0]==='Z';
  const u=close?startX:col((x+cmd[1]*dx)*w),v=close?startY:row((y+cmd[2]*dy)*h);
  if(cmd[0]==='M'){startX=u;startY=v}
  else{
   const bits=mask(Math.min(u,prevX),Math.max(u,prevX));
   for(let i=Math.min(v,prevY);i<=Math.max(v,prevY);i++)rows[i]|=bits;
  }
  prevX=u;prevY=v;
 }
 // The footprint uses the default miter limit of 10. Allow for AA and float conversion.
 const touches=([l,t,r,b])=>{
  const bits=mask(col(l-pad),col(r+pad)),last=row(b+pad);
  for(let i=row(t-pad);i<=last;i++)if(rows[i]&bits)return true;
  return false;
 };
 if(limited){
  const [l,t,r,b]=vectorBounds(m,w,h);
  touches.envelope=[Math.floor(l-pad),Math.floor(t-pad),Math.ceil(r+pad),Math.ceil(b+pad)];
 }
 return touches;
}
export function hitsVectorPath(g,m,w,h,[x,y],pad=0){
 const path=pathObject(m,w,h);
 g.save();try{
  g.resetTransform();
  if(m.filled&&g.isPointInPath(path,x,y,m.vector.rule))return true;
  g.lineWidth=2*pad+(m.vector.stroke||!m.filled?(m.vectorStrokeWidth??m.drawWidth):0);
  g.lineCap=m.vector.cap;g.lineJoin=m.vector.join;
  return (g.lineWidth>0&&pad>0||m.vector.stroke||!m.filled)&&g.isPointInStroke(path,x,y);
 }finally{g.restore()}
}
export function paintVectorPath(g,m,w,h){
 const path=pathObject(m,w,h);
 if(m.filled===true)g.fill(path,m.vector.rule);
 if(m.vector.stroke||!m.filled){
  g.strokeStyle=m.vector.strokeColor??m.color;g.lineWidth=m.vectorStrokeWidth??m.drawWidth;
  g.lineCap=m.vector.cap;g.lineJoin=m.vector.join;
  g.stroke(path);
 }
}
export function serializeVectorSvg(m,w,h,map){
 if(m.cuts?.length||m.inkEffects?.length||!HEX.test(m.color)||!validVectorSpec(m.vector))fail();
 const commands=mapVectorCommands(m,w,h,map);
 let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
 for(const [, ...p] of commands)for(let i=0;i<p.length;i+=2){x=Math.min(x,p[i]);y=Math.min(y,p[i+1]);r=Math.max(r,p[i]);b=Math.max(b,p[i+1]);}
 const width=m.vectorStrokeWidth??m.drawWidth,stroked=m.vector.stroke||!m.filled,pad=stroked?Math.ceil(width*6):1;
 const fmt=v=>String(+v.toFixed(8));
 const box=[x-pad,y-pad,r-x+pad*2,b-y+pad*2].map(fmt).join(' ');
 const d=commands.map(([k,...v])=>k+v.map(fmt).join(' ')).join(' ');
 return '<svg xmlns="'+NS+'" viewBox="'+box+'"><path d="'+d+'" fill="'+(m.filled?m.color:'none')+'" fill-rule="'+m.vector.rule+'" stroke="'+(stroked?(m.vector.strokeColor??m.color):'none')+'" stroke-width="'+fmt(width)+'" stroke-linecap="'+m.vector.cap+'" stroke-linejoin="'+m.vector.join+'"/></svg>\n';
}
