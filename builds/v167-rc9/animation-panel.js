import {loadBoardImages,paintExpanded} from './canvas-renderer.js';
import {animationDuration,MAX_ANIMATION_KEYS,MAX_ANIMATION_MS,MAX_ANIMATION_OFFSET,projectAnimationFrame,putAnimationKey,removeAnimationKey,sampleAnimation} from './animation-timeline.js';

const create=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const button=(id,text,action)=>{const e=create('button',text);e.type='button';e.id=id;e.className='quiet';e.onclick=action;return e};
function number(id,min,max,step){
 const e=create('input');e.type='number';e.id=id;e.min=min;e.max=max;e.step=step;e.inputMode='decimal';return e;
}
const sec=t=>(t/1000).toFixed(3).replace(/\.?0+$/,'');
const rounded=x=>Math.round(x*100)/100;

export function createAnimationPanel({board,assets,label,initial,save}){
 const root=create('section'),canvas=create('canvas'),layer=create('select'),scrub=create('input'),time=number('animationTime',0,MAX_ANIMATION_MS/1000,.001);
 root.className='animation-panel';root.id='animationPanel';
 canvas.className='animation-preview';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','\u52d5\u756b\u9810\u89bd');
 layer.id='animationLayer';
 scrub.type='range';scrub.id='animationScrub';scrub.min='0';scrub.step='1';scrub.setAttribute('aria-label','\u6642\u9593\u8ef8');
 const x=number('animationX',-MAX_ANIMATION_OFFSET,MAX_ANIMATION_OFFSET,.01),y=number('animationY',-MAX_ANIMATION_OFFSET,MAX_ANIMATION_OFFSET,.01);
 const ease=create('select');ease.id='animationEase';
 for(const [value,text] of [['linear','\u7dda\u6027'],['hold','\u4fdd\u6301']]){
  const option=create('option',text);option.value=value;ease.append(option);
 }
 const play=button('animationPlay','\u64ad\u653e',toggle),set=button('animationAddKey','\u65b0\u589e\u95dc\u9375\u5f71\u683c',storeKey);
 const remove=button('animationRemoveKey','\u522a\u9664\u5f71\u683c',deleteKey);
 const keys=create('div'),feedback=create('p'),controls=create('div'),fields=create('div');
 keys.className='animation-key-list';keys.setAttribute('aria-label','\u95dc\u9375\u5f71\u683c');
 controls.className='animation-actions';fields.className='animation-fields';feedback.className='animation-feedback muted';feedback.setAttribute('role','status');
 function field(text,input){const l=create('label');l.append(create('span',text),input);return l}
 fields.append(field('\u79d2',time),field('X \u4f4d\u79fb (px)',x),field('Y \u4f4d\u79fb (px)',y),field('\u5230\u4e0b\u4e00\u683c',ease));
 controls.append(play,set,remove);
 board.marks.forEach((m,i)=>{const opt=create('option',(label(m)||m.kind).slice(0,65)+(m.locked?' \u00b7 \u5df2\u9396\u5b9a':''));opt.value=String(i);layer.append(opt)});
 layer.value=String(initial>=0?initial:0);
 root.append(field('\u5143\u7d20',layer),canvas,scrub,fields,controls,keys,feedback);
 let t=0,end=0,rangeEnd=2000,images=null,frame=0,playing=false,disposed=false;
 const current=()=>board.marks[Number(layer.value)];
 const track=()=>current()?.animation;
 const existing=()=>track()?.keys.find(k=>k.ms===t);
 function draw(){
  if(!images||disposed)return;
  paintExpanded(canvas,projectAnimationFrame(board,t),images,{x:0,y:0,w:board.w,h:board.h},null,null,Math.min(1,640/Math.max(board.w,board.h)));
 }
 function refreshKeys(){
  keys.replaceChildren(...(track()?.keys??[]).map(k=>{
   const marker=button('animationKey-'+k.ms,sec(k.ms)+' s',()=>seek(k.ms));
   marker.dataset.time=String(k.ms);return marker;
  }));
 }
 function updateFields(){
  const key=existing(),offset=key??sampleAnimation(track(),t);
  time.value=sec(t);x.value=rounded(offset.x);y.value=rounded(offset.y);ease.value=key?.ease??'linear';
  const locked=!current()||!!current().locked;
  x.disabled=y.disabled=ease.disabled=set.disabled=locked;
  remove.disabled=locked||!key;set.textContent=key?'\u66f4\u65b0\u5f71\u683c':'\u65b0\u589e\u95dc\u9375\u5f71\u683c';
  for(const btn of keys.children)btn.setAttribute('aria-pressed',String(Number(btn.dataset.time)===t));
 }
 function presentTime(){
  rangeEnd=Math.max(rangeEnd,end,t);
  scrub.max=String(rangeEnd);scrub.value=String(t);scrub.setAttribute('aria-valuetext',sec(t)+' s');
 }
 function seek(next,{pause=true}={}){
  if(pause)stop();
  t=Math.max(0,Math.min(MAX_ANIMATION_MS,Math.round(next)));presentTime();updateFields();draw();
 }
 function stop(){
  if(frame)cancelAnimationFrame(frame);frame=0;playing=false;play.textContent='\u64ad\u653e';
 }
 function refresh(){
  end=animationDuration(board);play.disabled=!end||!images;refreshKeys();seek(t);
 }
 function toggle(){
  if(playing){stop();updateFields();return}
  if(!images||!end)return;
  if(t>=end)seek(0);const start=t,origin=performance.now();
  playing=true;play.textContent='\u66ab\u505c';
  const tick=now=>{
   frame=0;if(disposed||!playing)return;
   t=Math.min(end,Math.max(start,Math.round(start+now-origin)));presentTime();time.value=sec(t);draw();
   if(t>=end){stop();updateFields()}
   else frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }
 function storeKey(){
  stop();const wanted=time.valueAsNumber;
  if(!Number.isFinite(wanted)||!time.validity.valid||!x.validity.valid||!y.validity.valid||!Number.isFinite(x.valueAsNumber)||!Number.isFinite(y.valueAsNumber)){
   feedback.textContent='\u8acb\u8f38\u5165\u6709\u6548\u7684\u6642\u9593\u8207\u4f4d\u79fb\u3002';return;
  }
  const ms=Math.round(wanted*1000);
  try{
   const next=putAnimationKey(track(),{ms,x:x.valueAsNumber,y:y.valueAsNumber,ease:ease.value});
   if(!save(Number(layer.value),next))return;
   t=ms;feedback.textContent='';refresh();
  }catch{feedback.textContent=track()?.keys.length>=MAX_ANIMATION_KEYS?'\u55ae\u500b\u5143\u7d20\u6700\u591a 120 \u500b\u5f71\u683c':'\u7121\u6cd5\u5132\u5b58\u5f71\u683c';}
 }
 function deleteKey(){
  if(!existing())return;
  if(save(Number(layer.value),removeAnimationKey(track(),t))){feedback.textContent='';refresh()}
 }
 layer.onchange=()=>{feedback.textContent='';refresh()};
 scrub.oninput=()=>seek(scrub.valueAsNumber);
 time.onchange=()=>{if(Number.isFinite(time.valueAsNumber)&&time.validity.valid)seek(time.valueAsNumber*1000)};
 refresh();
 loadBoardImages(board,assets).then(loaded=>{
  if(disposed)return;images=loaded;refresh();
 }).catch(()=>{if(!disposed)feedback.textContent='\u6709\u5716\u7247\u7121\u6cd5\u8f09\u5165\uff0c\u9810\u89bd\u505c\u7528\u3002';});
 return {root,dispose(){if(disposed)return;disposed=true;stop();images=null;canvas.width=canvas.height=1}};
}
