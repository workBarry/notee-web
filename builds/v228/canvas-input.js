// Process every distinct native sample; rendering cadence is independent from input cadence.
export function appendInkSamples(points,rect,event,onSample,limit=5000){
 if(!(rect.width>0&&rect.height>0)||!points?.length)return 0;
 const previous=points.length;
 const append=sample=>{
  if(points.length>=limit)return;
  const x=(sample.clientX-rect.left)/rect.width,y=(sample.clientY-rect.top)/rect.height;
  if(!Number.isFinite(x+y))return;
  const [px,py]=points.at(-1);
  if(px===x&&py===y)return;
  points.push([x,y]);onSample?.(sample,points.length-1);
 };
 for(const sample of event.getCoalescedEvents?.()??[])append(sample);
 append(event);return points.length-previous;
}
export const supportsStylusBrush=brush=>brush==null||brush==='round'||brush==='paint-round';
export function stylusSample(event){
 const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
 return [Math.round(clamp(Number.isFinite(event.pressure)?event.pressure:.5,0,1)*1000)/1000,
  Math.round(clamp(event.tiltX||0,-90,90)),Math.round(clamp(event.tiltY||0,-90,90))];
}
export function appendStylusSamples(points,dynamics,rect,event,limit=5000){
 if(event.type==='pointerup'||event.type==='pointercancel'||event.pointerType!=='pen'||!(rect.width>0&&rect.height>0))return 0;
 const before=points.length;
 function append(sample){
  if(points.length>=limit||(sample.pointerType&&sample.pointerType!=='pen'))return;
  const x=(sample.clientX-rect.left)/rect.width,y=(sample.clientY-rect.top)/rect.height;
  if(!Number.isFinite(x+y))return;
  const data=stylusSample(sample),prior=points.at(-1);
  if(prior?.[0]===x&&prior[1]===y&&data.every((n,i)=>n===dynamics.at(-1)?.[i]))return;
  points.push([x,y]);dynamics.push(data);
 }
 for(const sample of event.getCoalescedEvents?.()??[])append(sample);
 append(event);return points.length-before;
}
export function validStylusMark(m){
 if(m?.penDynamics===undefined)return true;
 return m.kind==='pen'&&supportsStylusBrush(m.brush)&&Array.isArray(m.points)&&Array.isArray(m.penDynamics)&&
  m.penDynamics.length===m.points.length&&m.penDynamics.length>0&&m.penDynamics.length<=5000&&m.penDynamics.every(s=>
   Array.isArray(s)&&s.length===3&&Number.isFinite(s[0])&&s[0]>=0&&s[0]<=1&&s.slice(1).every(t=>Number.isFinite(t)&&Math.abs(t)<=90));
}
export function createFrameQueue(run){
 let frame=0,pending=null;
 function cancel(){if(frame)cancelAnimationFrame(frame);frame=0;pending=null}
 function schedule(board,cameraOnly){
  if(pending?.board===board){pending.cameraOnly&&=cameraOnly;return}
  cancel();pending={board,cameraOnly};
  frame=requestAnimationFrame(()=>{const job=pending;frame=0;pending=null;run(job.board,job.cameraOnly)});
 }
 return {schedule,cancel,cancelFor:b=>{if(pending?.board===b)cancel()}};
}
// Only a sustained same-direction zoom burst gets the shorter settle delay.
export function createWheelZoomCadence(){
 let board=null,axis=0,last=-Infinity,streak=0;
 function reset(){board=null;axis=0;last=-Infinity;streak=0}
 function record(next,delta,at){
  const dir=Math.sign(delta),gap=at-last;
  if(!next||!dir||!Number.isFinite(at)){reset();return 145}
  streak=next===board&&dir===axis&&gap>=0&&gap<=80?Math.min(4,streak+1):1;
  board=next;axis=dir;last=at;
  return streak>=4?95:145;
 }
 return {record,reset};
}
