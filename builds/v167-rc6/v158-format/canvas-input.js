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
