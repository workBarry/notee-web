import {clamp,compactPhotoEdit,drawPhoto,fullCrop,photoSliders,photoSource,createPhotoPreview} from './photo-pixels.js';

const el=(type,text,cls)=>{const n=document.createElement(type);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,callback,cls)=>{const n=el('button',text,cls);n.type='button';n.onclick=callback;return n};

export function createPhotoEditor({initial,load,save,close,exportPng}){
 let state=structuredClone(initial.photoEdit??{}),angle=0,flipX=false,flipY=false,clearEffects=false,tab='color',original=false,image,frame=0,drag=null,pipeline=null,observation=null;
 const root=el('section',undefined,'photo-editor'),tabs=el('div',undefined,'photo-editor-tabs');
 const stage=el('canvas',undefined,'photo-editor-preview');stage.width=480;stage.height=300;
 stage.setAttribute('aria-label','圖片編輯預覽');
 const panel=el('div',undefined,'photo-editor-panel'),footer=el('div',undefined,'photo-editor-footer');
 const status=el('small','載入中…','muted');status.setAttribute('role','status');
 const settings=()=>({edit:compactPhotoEdit(state),angle,flipX,flipY,clearEffects});
 const confirm=button('套用',()=>save(settings()),'primary');confirm.disabled=true;
 const download=button('匯出 PNG',async()=>{download.disabled=true;try{await exportPng(settings())}catch{status.textContent='無法匯出 PNG';status.hidden=false}finally{download.disabled=false}},'quiet');download.disabled=true;
 const cropButtons=[];
 const compare=button('按住看原圖',()=>{},'quiet photo-original-hold');
 compare.setAttribute('aria-pressed','false');
 let comparisonPointer=null,comparisonKey=null;
 function showOriginal(show){
  if(original===show)return;
  original=show;compare.setAttribute('aria-pressed',String(show));queue();
 }
 function stopComparing(){
  const pointer=comparisonPointer;comparisonPointer=null;comparisonKey=null;
  if(pointer!==null&&compare.hasPointerCapture(pointer))compare.releasePointerCapture(pointer);
  showOriginal(false);
 }
 compare.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!image||comparisonPointer!==null)return;
  comparisonPointer=e.pointerId;compare.setPointerCapture(e.pointerId);showOriginal(true);
 };
 compare.onpointerup=compare.onpointercancel=compare.onlostpointercapture=e=>{
  if(e.pointerId===comparisonPointer)stopComparing();
 };
 compare.onkeydown=e=>{
  if(![' ','Enter'].includes(e.key))return;
  e.preventDefault();
  if(e.repeat||!image||comparisonPointer!==null)return;
  comparisonKey=e.key;showOriginal(true);
 };
 compare.onkeyup=e=>{
  if(e.key===comparisonKey){e.preventDefault();stopComparing()}
 };
 compare.onblur=stopComparing;
 compare.oncontextmenu=e=>e.preventDefault();
 footer.append(button('取消',close,'quiet'),compare,download,confirm);root.append(tabs,stage,panel,status,footer);
 const ratioOptions=[['自由','',''],['1:1',1],['4:3',4/3],['3:4',3/4],['16:9',16/9],['9:16',9/16]];
 let ratio=null;
 const nav=[['color','調色'],['crop','裁切'],['shape','旋轉與翻轉']];
 for(const [key,label] of nav)tabs.append(button(label,()=>{
  tab=key;drag=null;stopComparing();renderControls();queue();
 },'quiet'));
 function rect(){
  const w=image.naturalWidth,h=image.naturalHeight;
  const scale=Math.min((stage.width-18)/w,(stage.height-18)/h);
  return [(stage.width-w*scale)/2,(stage.height-h*scale)/2,(stage.width+w*scale)/2,(stage.height+h*scale)/2];
 }
 function redraw(){
  frame=0;if(!image||!root.isConnected)return;
  const g=stage.getContext('2d'),[x,y,r,b]=rect(),w=r-x,h=b-y;
  g.clearRect(0,0,stage.width,stage.height);
  const effects=original||clearEffects?[]:initial.photoEffects;
  const limit=tab==='crop'?768:640;
  const source=original?image:pipeline?.get(state,effects,limit)??photoSource(image,state,effects,limit);
  if(tab==='crop'&&!original){
   drawPhoto(g,image,[x,y,r,b],{...state,crop:fullCrop()},effects,source);
   const [l,t,u,v]=state.crop??fullCrop();
   g.fillStyle='#15231cb5';g.fillRect(x,y,w,h*t);g.fillRect(x,y+v*h,w,h*(1-v));g.fillRect(x,y+t*h,l*w,(v-t)*h);g.fillRect(x+u*w,y+t*h,(1-u)*w,(v-t)*h);
   g.strokeStyle='#fff';g.lineWidth=1.5;g.strokeRect(x+l*w,y+t*h,(u-l)*w,(v-t)*h);
   g.fillStyle='#fff';
   for(const [a,z] of [[l,t],[u,t],[l,v],[u,v]]){g.beginPath();g.arc(x+a*w,y+z*h,4,0,Math.PI*2);g.fill()}
   return;
  }
  g.save();g.translate(stage.width/2,stage.height/2);
  if(!original){
   const [a,b,c,d]=initial.transform??[1,0,0,1],cos=Math.cos(angle),sin=Math.sin(angle);
   const rotatedW=Math.abs(a*cos+c*sin)*w+Math.abs(c*cos-a*sin)*h,rotatedH=Math.abs(b*cos+d*sin)*w+Math.abs(d*cos-b*sin)*h;
   const fit=Math.min(1,(stage.width-14)/rotatedW,(stage.height-14)/rotatedH);
   g.scale(fit,fit);g.transform(a,b,c,d,0,0);g.rotate(angle);g.scale(flipX?-1:1,flipY?-1:1);
  }
  drawPhoto(g,image,[-w/2,-h/2,w/2,h/2],original?{}:state,effects,source);g.restore();
 }
 function queue(){if(!frame)frame=requestAnimationFrame(redraw)}
 function setCrop(c){
  state.crop=c;
  cropButtons.forEach(([field,i])=>{if(document.activeElement!==field)field.value=String(Math.round((i<2?c[i]:1-c[i])*100))});
  queue();
 }
 function cropPoint(e){
  const sr=stage.getBoundingClientRect(),[l,t,r,b]=rect();
  return [clamp(((e.clientX-sr.left)*stage.width/sr.width-l)/(r-l),0,1),clamp(((e.clientY-sr.top)*stage.height/sr.height-t)/(b-t),0,1)];
 }
 function fitCrop(box,k){
  if(!k||!image)return box;
  const f=k*image.naturalHeight/image.naturalWidth;
  const [l,t,r,b]=box,cx=(l+r)/2,cy=(t+b)/2;
  const w=Math.min(r-l,(b-t)*f);
  if(w<.01||w/f<.01)return box;
  return [cx-w/2,cy-w/(2*f),cx+w/2,cy+w/(2*f)];
 }
 stage.onpointerdown=e=>{
  if(tab!=='crop'||!image||original||!e.isPrimary||e.button!==0)return;
  e.preventDefault();const start=cropPoint(e),c=state.crop??fullCrop(),[x,y]=start;
  const [lx,ty,rx,by]=rect(),axis=(v,l,h,s)=>Math.abs(v-l)*s<13?0:Math.abs(v-h)*s<13?1:null;
  const horiz=axis(x,c[0],c[2],rx-lx),vert=axis(y,c[1],c[3],by-ty);
  const edge=horiz!==null&&y>=c[1]-.04&&y<=c[3]+.04||vert!==null&&x>=c[0]-.04&&x<=c[2]+.04;
  const inside=x>c[0]&&x<c[2]&&y>c[1]&&y<c[3];
  drag={id:e.pointerId,start,c:[...c],kind:edge?'edge':inside&&c.some((n,i)=>n!==fullCrop()[i])?'move':'new',horiz,vert};
  stage.setPointerCapture(e.pointerId);
 };
 stage.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const [x,y]=cropPoint(e),[sx,sy]=drag.start,[l,t,r,b]=drag.c;
  if(drag.kind==='move'){
   const u=clamp(x-sx,-l,1-r),v=clamp(y-sy,-t,1-b);setCrop([l+u,t+v,r+u,b+v]);return;
  }
  if(drag.kind==='new'){
   if(Math.abs(x-sx)>=.0101&&Math.abs(y-sy)>=.0101)setCrop(fitCrop([Math.min(x,sx),Math.min(y,sy),Math.max(x,sx),Math.max(y,sy)],ratio));
   return;
  }
  const {horiz:h,vert:v}=drag;
  setCrop(fitCrop([h===0?clamp(x,0,r-.0101):l,v===0?clamp(y,0,b-.0101):t,h===1?clamp(x,l+.0101,1):r,v===1?clamp(y,t+.0101,1):b],ratio));
 };
 stage.onpointerup=stage.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
 stage.onpointercancel=e=>{if(drag?.id===e.pointerId){setCrop(drag.c);drag=null}};
 function renderControls(){
  stage.dataset.tab=tab;
  [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(nav[i][0]===tab)));
  panel.replaceChildren();cropButtons.length=0;
  if(tab==='color'){
   const presets=el('div',undefined,'photo-editor-actions');
   for(const [label,preset] of [['鮮明',{saturation:24,contrast:16}],['暖色',{warmth:28}],['冷色',{warmth:-28}],['黑白',{grayscale:100}],['重設調色',{}]])presets.append(button(label,()=>{
    state={...(state.crop?{crop:state.crop}:{}),...(state.opacity!==undefined?{opacity:state.opacity}:{}),...preset};renderControls();queue();
   },'quiet'));
   panel.append(presets);
   const sliders=el('div',undefined,'photo-editor-sliders');
   for(const [id,label,min,max,value=0] of photoSliders){
    const caption=id==='opacity'?'不透明度':label,input=el('input'),name=el('span',caption),out=el('output'),row=el('label',undefined,'photo-edit-slider');
    input.type='range';input.min=min;input.max=max;input.value=state[id]??value;input.dataset.photoAdjust=id;
    const change=()=>{state[id]=+input.value;out.value=input.value+(id==='opacity'?'%':'');queue()};
    input.oninput=change;out.value=input.value+(id==='opacity'?'%':'');row.append(name,out,input);sliders.append(row);
   }
   panel.append(sliders);
  }else if(tab==='crop'){
   const tools=el('div',undefined,'photo-editor-actions');
   for(const [label,value] of ratioOptions){const b=button(label,()=>{ratio=value||null;if(ratio)setCrop(fitCrop(state.crop??fullCrop(),ratio));renderControls()});b.setAttribute('aria-pressed',String(ratio===(value||null)));tools.append(b)}
   tools.append(button('重設裁切',()=>{ratio=null;setCrop(fullCrop());renderControls()},'quiet'));panel.append(tools);
   const positions=el('div',undefined,'photo-editor-insets');
   for(const [i,label] of ['左','上','右','下'].entries()){
    const row=el('label',label+' %'),input=el('input'),crop=state.crop??fullCrop();
    input.type='number';input.min=0;input.max=99;input.step=1;input.value=Math.round((i<2?crop[i]:1-crop[i])*100);input.dataset.cropInset=i;
    input.onchange=()=>{
     const next=[...(state.crop??fullCrop())],n=clamp(Number(input.value)||0,0,.99*100)/100;ratio=null;
     next[i]=i<2?Math.min(n,next[i+2]-.01):Math.max(1-n,next[i-2]+.01);
     setCrop(next);renderControls();
    };
    row.append(input);positions.append(row);cropButtons.push([input,i]);
   }
   panel.append(positions);
  }else{
   const tools=el('div',undefined,'photo-editor-actions'),heading=el('label','旋轉角度'),value=el('input');
   value.type='number';value.min=-360;value.max=360;value.step=1;value.value=Math.round(angle*180/Math.PI);
   value.oninput=()=>{angle=clamp(Number(value.value)||0,-360,360)*Math.PI/180;queue()};
   heading.append(value);
   const h=button('左右翻轉',()=>{flipX=!flipX;h.setAttribute('aria-pressed',String(flipX));queue()});
   const v=button('上下翻轉',()=>{flipY=!flipY;v.setAttribute('aria-pressed',String(flipY));queue()});
   h.setAttribute('aria-pressed',String(flipX));v.setAttribute('aria-pressed',String(flipY));tools.append(heading,h,v);
   if(initial.photoEffects?.length){
    const remove=button('清除局部效果',()=>{clearEffects=!clearEffects;remove.setAttribute('aria-pressed',String(clearEffects));queue()});
    remove.setAttribute('aria-pressed',String(clearEffects));tools.append(remove);
   }
   panel.append(tools);
  }
 }
 renderControls();
 Promise.resolve().then(load).then(result=>{const modal=root.closest('dialog');if(!root.isConnected||modal&&!modal.open)return;image=result;pipeline=createPhotoPreview(image,queue);
  if(pipeline){
   observation=new MutationObserver(()=>{if(!root.isConnected||modal&&!modal.open){pipeline.close();observation.disconnect();if(frame){cancelAnimationFrame(frame);frame=0}}});
   observation.observe(modal??document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  }
  status.hidden=true;confirm.disabled=download.disabled=false;queue()},()=>{status.textContent='無法載入這張圖片'});
 return root;
}
