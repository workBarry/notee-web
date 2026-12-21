// Text layout shared by the editing surface, selection, and PNG renderers.
export const markFont=(w,h)=>Math.max(16,Math.min(w,h)*.042);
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
export function textMetrics(g,b,m){
 g.save();g.font=textFontStyle(m,b.w,b.h);g.textBaseline='top';
 const t=g.measureText(m.text);g.restore();return t;
}

export function textInkBounds(g,b,m){
 const [u,v]=m.points[0],x=u*b.w,y=v*b.h,size=markSize(m,b.w,b.h);
 const t=textMetrics(g,b,m);
 const ink=[t.actualBoundingBoxLeft,t.actualBoundingBoxAscent,t.actualBoundingBoxRight,t.actualBoundingBoxDescent];
 let [l,top,r,bottom]=ink.every(Number.isFinite)&&ink[0]+ink[2]>0&&ink[1]+ink[3]>0
  ?[x-ink[0],y-ink[1],x+ink[2],y+ink[3]]
  :[x,y,x+Math.max(1,t.width),y+size];
 for(const line of [m.underline&&.94,m.strike&&.51])if(line){
  l=Math.min(l,x);top=Math.min(top,y+size*line);
  r=Math.max(r,x+t.width);bottom=Math.max(bottom,y+size*line+Math.max(1,size/16));
 }
 return [l,top,r,bottom];
}
export function paintTextMark(g,m,w,h){
 const a=m.points?.[0];if(!a)return;
 g.save();g.fillStyle=m.color;
 const x=a[0]*w,y=a[1]*h,size=markSize(m,w,h);
 g.font=textFontStyle(m,w,h);g.textBaseline='top';g.fillText(m.text,x,y);
 if(m.underline||m.strike){
  const width=g.measureText(m.text).width,thickness=Math.max(1,size/16);
  if(m.underline)g.fillRect(x,y+size*.94,width,thickness);
  if(m.strike)g.fillRect(x,y+size*.51,width,thickness);
 }
 g.restore();
}

export function textExportBounds(g,b,m){
 const [u,v]=m.points[0],px=u*b.w,py=v*b.h;
 const t=textMetrics(g,b,m);
 return [px-Math.max(0,t.actualBoundingBoxLeft||0),py-Math.max(0,t.actualBoundingBoxAscent||0),
  px+Math.max(t.width,t.actualBoundingBoxRight||0),py+Math.max(markSize(m,b.w,b.h)+(m.underline?2:0),t.actualBoundingBoxDescent||0)];
}
export const isTextCompositionKey=(event,inComposition=false)=>inComposition||event.isComposing||event.keyCode===229;
