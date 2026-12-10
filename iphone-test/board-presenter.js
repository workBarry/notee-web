import {gpuMosaicTileSize,mosaicGpuInputs,mixedGpuInputs,planMixedRegions,perspectiveQuad,inversePerspective,validPhotoEdit,validPhotoEffects} from './photo-pixels.js';
const standardBudget=2_000_000,wideBudget=2_200_000,uhdBudget=3840*2160;
// Presentation only: the editor still owns the document, editing and reference raster.
const SHADER=`
@group(0) @binding(0) var source : texture_2d<f32>;
@vertex fn vertexMain(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
 let triangle=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
 return vec4f(triangle[i],0,1);
}
@fragment fn fragmentMain(@builtin(position) p:vec4f)->@location(0) vec4f {
 return textureLoad(source,vec2i(p.xy),0);
}`;
// The first independent raster slice only accepts a sole image at native size,
// integer crop, orthogonal transforms and at most one supported mosaic stroke.
// Everything else stays on reference Canvas.
export function planPhotoBoard(board,images,live=null,allowLarge=false,allowMix=false){
 if(!board||!images||board.baseEffectPreview||board.imageCuts?.length)return null;
 const base=board.asset&&!board.imageHidden,marks=board.marks;
 if(base?marks.length!==0:marks.length!==1)return null;
 const layer=base?null:marks[0],image=base?images.base:images.layers?.get(layer?.asset);
 if(!image||layer&&(layer.kind!=='image'||layer.cuts?.length||layer.livePhotoEffect))return null;
 const iw=image.naturalWidth??image.width,ih=image.naturalHeight??image.height;
 const edit=layer?.photoEdit??{};
 const quad=allowMix?perspectiveQuad(edit):null;
 const large=Math.max(iw,ih)>1600;
 const tiled=large&&Math.max(iw*ih,board.w*board.h)>wideBudget;
 const budget=tiled?uhdBudget:large?wideBudget:standardBudget;
 if(large&&(!(allowLarge||quad)||Math.max(iw,ih,board.w,board.h)>4096||tiled&&!quad&&allowLarge!=='tiled'))return null;
 if(Math.max(iw*ih,board.w*board.h)>budget)return null;
 const whole=n=>Number.isFinite(n)&&Math.abs(n-Math.round(n))<1e-5;
 const allowed=quad?['crop','opacity','perspectiveX','perspectiveY']:['crop','opacity'];
 if(!validPhotoEdit(edit)||Object.keys(edit).some(k=>!allowed.includes(k)&&edit[k]))return null;
 const corners=base?[[0,0],[1,1]]:layer.points;
 const cropInput=edit.crop??[0,0,1,1];
 if(!Array.isArray(corners)||corners.length!==2||!corners.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||
    !Array.isArray(cropInput)||cropInput.length!==4||!cropInput.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null;
 const [[x,y],[r,z]]=corners.map(([u,v])=>[u*board.w,v*board.h]);
 const crop=cropInput.map((v,i)=>v*(i%2?ih:iw));
 const raw=layer?.transform??[1,0,0,1,0,0];
 if(raw.length!==6||![x,y,r,z,...crop,...raw].every(whole)||!whole(r-x-iw)||!whole(z-y-ih))return null;
 const [a,b,c,d,tx,ty]=raw.map(Math.round),det=a*d-b*c;
 if(Math.abs(det)!==1||Math.abs(a)+Math.abs(c)!==1||Math.abs(b)+Math.abs(d)!==1)return null;
 const effects=layer?.photoEffects??[];
 if(quad&&(Math.max(iw,ih,board.w,board.h)>4096||Math.max(iw*ih,board.w*board.h)>uhdBudget||!validPhotoEffects(effects)||effects.length>2))return null;
 const regions=quad&&tiled?planMixedRegions(effects,iw,ih):null;
 if(quad&&tiled&&!regions)return null;
 let working=null;
 if(quad&&live){
  if(live.mark!==layer||!live.raster||!validPhotoEffects([live.effect]))return null;
  if(Math.max(iw,ih)>640){
   if(effects.length>1)return null;
   const dw=crop[2]-crop[0],dh=crop[3]-crop[1],scale=Math.min(1,640/Math.max(dw,dh));
   if(effects.length){
    // Saved effects are painted at the 640 px source tier before the crop.
    // Only integer crops on that tier can reuse those pixels without adding
    // a fractional compositing/resampling stage.
    if(Math.max(dw,dh)<=640)return null;
    const sourceScale=640/Math.max(iw,ih),sw=Math.round(iw*sourceScale),sh=Math.round(ih*sourceScale);
    const cropWork=cropInput.map((n,i)=>n*(i%2?sh:sw));
    if(!cropWork.every(whole))return null;
    const [l,t,r,b]=cropWork.map(Math.round);
    working={w:r-l,h:b-t,saved:{sw,sh,l,t,effect:effects[0]}};
   }else working={w:Math.max(1,Math.round(dw*scale)),h:Math.max(1,Math.round(dh*scale))};
  }else if(effects.length!==1)return null;
 }
 const mixed=quad?{quad,effects:live?[...effects,live.effect]:effects,liveRaster:live?.raster??null,regions,working}:null;
 const mosaic=mixed?null:live?.effect??effects[0];
 if(live&&!mixed&&(effects.length||live.mark!==(layer??null)||!mosaic))return null;
 if(mosaic&&((!live&&effects.length!==1)||mosaic.kind!=='mosaic'||!validPhotoEffects([mosaic])||
    edit.opacity!==undefined&&edit.opacity!==100))return null;
 const opacity=(edit.opacity??100)/100;
 if(!Number.isFinite(opacity)||opacity<0||opacity>1)return null;
 return {image,iw,ih,mosaic,mixed,large,tiled,budget,live:!!live,width:board.w,height:board.h,transform:[a,b,c,d,tx+a*Math.round(x)+c*Math.round(y),ty+b*Math.round(x)+d*Math.round(y)],params:new Float32Array([d/det,-c/det,(c*ty-d*tx)/det-Math.round(x),opacity,
   -b/det,a/det,(b*tx-a*ty)/det-Math.round(y),(live?1:0)+(tiled?2:0),...crop.map(Math.round),...(mixed?[
    ...inversePerspective(quad).flatMap((n,i)=>i%3===2?[n,0]:[n]),mixed.effects.length,live&&effects.length?1:0,working?1:0,0,
    ...(working?[0,0,0,0]:[...(regions?.[0]?.rect.slice(0,2)??[0,0]),...(regions?.[1]?.rect.slice(0,2)??[0,0])])]:[])])};
}
const PHOTO_SHADER=SHADER.slice(0,SHADER.indexOf('@fragment'))+`
struct Photo { u:vec4f, v:vec4f, crop:vec4f }
@group(0) @binding(1) var<uniform> photo:Photo;
@fragment fn fragmentMain(@builtin(position) p:vec4f)->@location(0) vec4f{
 let q=vec2f(dot(vec3f(p.xy,1),photo.u.xyz),dot(vec3f(p.xy,1),photo.v.xyz));
 if(any(q<photo.crop.xy)||any(q>=photo.crop.zw)){return vec4f(0);}
 return textureLoad(source,vec2i(q),0)*photo.u.w;
}`;
const MOSAIC_SHADER=PHOTO_SHADER.slice(0,PHOTO_SHADER.lastIndexOf('@fragment'))+`
@group(0) @binding(2) var grid:texture_2d<f32>;
@group(0) @binding(3) var innerMask:texture_2d<f32>;
@group(0) @binding(4) var outerMask:texture_2d<f32>;
@group(0) @binding(5) var work:texture_2d<f32>;
fn quant(x:vec4f)->vec4f{return floor(x*255.0+0.5)/255.0;}
fn pixelAt(i:vec2i,live:bool)->vec4f{
 let cell=vec2i(ceil((vec2f(i)+0.5)*vec2f(textureDimensions(grid))/vec2f(textureDimensions(work)))-1.0);
 let stylized=textureLoad(grid,cell,0);
 if(live){return stylized;}
 let current=textureLoad(work,i,0);
 let masked=quant(stylized*textureLoad(innerMask,i,0).a);
 return quant(masked*current.a+current*(1.0-masked.a));
}
fn scaledWork(q:vec2f,live:bool)->vec4f{
 let dim=vec2f(textureDimensions(work));
 let px=clamp(q*dim/vec2f(textureDimensions(source))-0.5,vec2f(0),dim-1.0);
 let i=vec2i(px);
 let j=min(i+1,vec2i(dim)-1);
 let f=fract(px);
 return quant(mix(mix(pixelAt(i,live),pixelAt(vec2i(j.x,i.y),live),f.x),
   mix(pixelAt(vec2i(i.x,j.y),live),pixelAt(j,live),f.x),f.y));
}
@fragment fn fragmentMain(@builtin(position) p:vec4f)->@location(0) vec4f{
 let q=vec2f(dot(vec3f(p.xy,1),photo.u.xyz),dot(vec3f(p.xy,1),photo.v.xyz));
 if(any(q<photo.crop.xy)||any(q>=photo.crop.zw)){return vec4f(0);}
 let original=textureLoad(source,vec2i(q),0);
 let mode=u32(photo.v.w);
 let dst=vec2i(p.xy);
 let maskPixel=select(dst,dst%vec2i(${gpuMosaicTileSize}),mode>=2u);
 let cover=textureLoad(outerMask,maskPixel,0).a;
 if(cover==0.0){return original;}
 if(any(textureDimensions(work)!=textureDimensions(source))){
  let live=(mode&1u)!=0u;
  let dab=quant(scaledWork(q,live)*cover);
  if(live){return quant(dab*original.a+original*(1.0-dab.a));}
  return min(quant(original*(1.0-cover))+dab,vec4f(1));
 }
 if(original.a==0.0){return original;}
 // Use source-coordinate grid cells so crop and rotation cannot shift the mosaic.
 let cell=vec2i(ceil(q*vec2f(textureDimensions(grid))/vec2f(textureDimensions(source)))-1.0);
 let sample=textureLoad(grid,cell,0);
 if((mode&1u)!=0u){
  // While dragging the reference blends the filtered source directly.
  // The settled path below reproduces its additional commit/replace step.
  let dab=quant(sample*cover);
  return quant(dab*original.a+original*(1.0-dab.a));
 }
 let inner=quant(sample*textureLoad(innerMask,vec2i(q),0).a);
 let atop=quant(inner*original.a+original*(1.0-inner.a));
 return quant(original*(1.0-cover))+quant(atop*cover);
}`;
const MIXED_SHADER=SHADER.slice(0,SHADER.indexOf('@fragment'))+`
struct MixParams { u:vec4f, v:vec4f, crop:vec4f, hx:vec4f, hy:vec4f, hw:vec4f, options:vec4f, offsets:vec4f }
@group(0) @binding(1) var<uniform> photo:MixParams;
@group(0) @binding(2) var filterA:texture_2d<f32>;
@group(0) @binding(3) var maskA:texture_2d<f32>;
@group(0) @binding(4) var filterB:texture_2d<f32>;
@group(0) @binding(5) var maskB:texture_2d<f32>;
@group(0) @binding(6) var aperture:texture_2d<f32>;
@group(0) @binding(7) var halfResolution:texture_2d<f32>;
@group(0) @binding(8) var warpedWork:texture_2d<f32>;
fn quant(x:vec4f)->vec4f{return floor(x*255.0+0.5)/255.0;}
fn atop(base:vec4f, value:vec4f, a:f32)->vec4f{
 let brush=quant(value*a);
 return quant(brush*base.a+base*(1.0-brush.a));
}
fn maskAt(t:texture_2d<f32>,q:vec2i)->f32{
 if(any(q<vec2i(0))||any(q>=vec2i(textureDimensions(t)))){return 0.0;}
 return textureLoad(t,q,0).a;
}
fn pixel(q:vec2i)->vec4f{
 var v=vec4f(0);
 if(photo.options.z>0.0){v=textureLoad(halfResolution,q,0);}else{v=textureLoad(source,q,0);}
 if(photo.options.x>=1.0){
  let pos=q-vec2i(photo.offsets.xy);let a=maskAt(maskA,pos);
  if(a>0.0){
   let saved=atop(v,textureLoad(filterA,pos,0),a);
   if(photo.options.y>0.0){v=quant(v*(1.0-a))+quant(saved*a);}else{v=saved;}
  }
 }
 if(photo.options.x>=2.0){
  let pos=q-vec2i(photo.offsets.zw);let a=maskAt(maskB,pos);
  if(a>0.0){v=atop(v,textureLoad(filterB,pos,0),a);}
 }
 return v;
}
fn warp(st:vec2f)->vec2f{
 let p=vec3f(st,1.0);
 return vec2f(dot(p,photo.hx.xyz),dot(p,photo.hy.xyz))/dot(p,photo.hw.xyz);
}
fn sampleMixed(u:vec2f,lo:vec2f,hi:vec2f)->vec4f{
 let sample=clamp(u,lo,hi);
 let i=vec2i(sample);
 let j=min(i+1,vec2i(hi));
 let f=fract(sample);
 return mix(mix(pixel(i),pixel(vec2i(j.x,i.y)),f.x),
            mix(pixel(vec2i(i.x,j.y)),pixel(j),f.x),f.y);
}
fn warpWorkAt(k:vec2f,n:vec2f)->vec4f{
 let v=sampleMixed(warp((k+0.5)/n)*n-0.5,vec2f(0),n-1.0);
 if(v.a<0.5/255.0){return vec4f(0.0);}
 // The reference writes straight RGBA to ImageData, then the Canvas
 // texture is premultiplied again before the final expansion.
 let bytes=quant(vec4f(v.rgb/v.a,v.a));
 return quant(vec4f(bytes.rgb*bytes.a,bytes.a));
}
fn workDisplay(st:vec2f)->vec4f{
 let n=vec2f(textureDimensions(halfResolution));
 let sample=clamp(st*n-0.5,vec2f(0),n-1.0);
 let i=vec2i(sample);
 let j=min(i+1,vec2i(n)-1);
 let f=fract(sample);
 return mix(mix(textureLoad(warpedWork,vec2i(i),0),textureLoad(warpedWork,vec2i(j.x,i.y),0),f.x),
            mix(textureLoad(warpedWork,vec2i(i.x,j.y),0),textureLoad(warpedWork,vec2i(j),0),f.x),f.y);
}
@fragment fn fragmentMain(@builtin(position) p:vec4f)->@location(0) vec4f{
 let cover=textureLoad(aperture,vec2i(p.xy),0).a;
 if(cover==0.0){return vec4f(0);}
 let q=vec2f(dot(vec3f(p.xy,1),photo.u.xyz),dot(vec3f(p.xy,1),photo.v.xyz));
 let span=photo.crop.zw-photo.crop.xy;
 if(any(q<photo.crop.xy)||any(q>=photo.crop.zw)){return vec4f(0);}
 let st=(q-photo.crop.xy)/span;
 if(photo.options.z>0.0){return quant(quant(workDisplay(st))*cover);}
 let rgb=sampleMixed(photo.crop.xy+warp(st)*span-0.5,photo.crop.xy,photo.crop.zw-1);
 return quant(quant(rgb)*cover);
}`;
const MIX_WORK_SHADER=MIXED_SHADER.slice(0,MIXED_SHADER.lastIndexOf('@fragment'))+`
@fragment fn fragmentMain(@builtin(position) p:vec4f)->@location(0) vec4f{
 return warpWorkAt(p.xy-0.5,vec2f(textureDimensions(halfResolution)));
}`;
export function createBoardPresenter(source,{changed=()=>{},enableMix=false}={}){
 let surface,context,device,pipeline,photoPipeline,mosaicPipeline,mixPipeline,workPipeline,mixParams,workTarget,mixScratch={},mixTextures=[],mosaicTextures=[],tileTextures=[],input,bindings,photoTexture,photoParams,photoImage,generation=0,w=0,h=0,init=null,failed=false;
 const visible=(flag,mode='webgpu')=>{
  if(surface)surface.hidden=!flag;
  source.style.opacity=flag?'0':'';
  changed(flag?mode:'canvas');
 };
 const invalidate=()=>{generation++;visible(false)};
 const releaseTiles=()=>{for(const slot of tileTextures)slot.texture.destroy();tileTextures=[]};
 const releaseMosaic=()=>{for(const slot of mosaicTextures)slot?.texture.destroy();mosaicTextures=[];releaseTiles()};
 const textureSlot=(old,w,h)=>{
  if(old?.w===w&&old.h===h)return old;
  old?.texture.destroy();
  const texture=device.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
  return {texture,view:texture.createView(),w,h};
 };
 const releaseMix=()=>{for(const slot of mixTextures)slot.texture.destroy();mixTextures=[];workTarget?.texture.destroy();workTarget=null;mixScratch={}};
 const release=()=>{
  releaseMix();mixParams?.destroy();mixParams=null;
  releaseMosaic();
  invalidate();
  input?.destroy();input=null;bindings=null;w=h=0;
  photoTexture?.destroy();photoTexture=photoImage=null;
  photoParams?.destroy();photoParams=null;
  context?.unconfigure();surface?.remove();surface=context=null;
 };
 const close=()=>{failed=true;release();device?.destroy();device=null};
 async function open(){
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter||adapter.info?.isFallbackAdapter){globalThis.gateADiagnostic?.failed(navigator.gpu?'no hardware adapter':'WebGPU unavailable');return false;}
  const next=await adapter.requestDevice();
  if(failed){next.destroy();return false}
  device=next;globalThis.gateADiagnostic?.device(device);device.lost.then(close);
  device.addEventListener('uncapturederror',e=>{globalThis.gateADiagnostic?.failed(e.error.message);close()},{once:true});
  const build=(shader,format=navigator.gpu.getPreferredCanvasFormat())=>{const code=device.createShaderModule({code:shader});return device.createRenderPipelineAsync({layout:'auto',vertex:{module:code,entryPoint:'vertexMain'},fragment:{module:code,entryPoint:'fragmentMain',targets:[{format}]}})};
  [pipeline,photoPipeline,mosaicPipeline,mixPipeline,workPipeline]=await Promise.all([build(SHADER),build(PHOTO_SHADER),build(MOSAIC_SHADER),enableMix?build(MIXED_SHADER):null,enableMix?build(MIX_WORK_SHADER,'rgba8unorm'):null]);
  return !failed;
 }
 async function present(current,photo=null){
  if(!photo?.live)invalidate();
  else generation++;
  const ticket=generation;
  const budget=photo?.budget??standardBudget;
  if(failed||source.width*source.height>budget){visible(false);return}
  try{
   if(!(await (init??=open()))){close();return}
   if(ticket!==generation||!current()||failed)return;
   const {width,height}=source,limit=device.limits.maxTextureDimension2D;
   if(Math.max(width,height,photo?.iw??0,photo?.ih??0)>limit){visible(false);return}
   if(!surface){
    surface=document.createElement('canvas');
    surface.hidden=true;surface.className='board-gpu-presenter';
    surface.setAttribute('aria-hidden','true');
    source.after(surface);context=surface.getContext('webgpu');
    if(!context)throw Error('WebGPU surface unavailable');
   }
   for(const prop of ['left','top','width','height'])surface.style[prop]=source.style[prop];
   if(w!==width||h!==height){
    input?.destroy();input=null;bindings=null;w=width;h=height;
    surface.width=w;surface.height=h;
    context.configure({device,format:navigator.gpu.getPreferredCanvasFormat(),alphaMode:'premultiplied',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
   }
   if(!photo?.mixed)releaseMix();
   if(!photo?.mosaic)releaseMosaic();
   // This slice only supports one board pixel per output pixel.
   if((photo?.mosaic||photo?.mixed)&&(w!==photo.width||h!==photo.height)){visible(false);return}
   let renderer=pipeline,group,workGroup,tileDraws=[];
   if(photo){
    const {image,iw,ih,params,mosaic,transform}=photo;
    if(iw*ih>budget){visible(false);return}
    if(photoImage!==image){
     photoTexture?.destroy();
     photoTexture=device.createTexture({size:[iw,ih],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
     device.queue.copyExternalImageToTexture({source:image},{texture:photoTexture,premultipliedAlpha:true},[iw,ih]);
     photoImage=image;
    }
    let uniform;
    if(photo.mixed){
     mixParams??=device.createBuffer({size:128,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});uniform=mixParams;
    }else{
     photoParams??=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});uniform=photoParams;
    }
    device.queue.writeBuffer(uniform,0,params);
    renderer=photo.mixed?mixPipeline:mosaic?mosaicPipeline:photoPipeline;
    const entries=[{binding:0,resource:photoTexture.createView()},{binding:1,resource:{buffer:uniform}}];
    if(photo.mixed){
     if(!photo.mixed.working){delete mixScratch.work;mixTextures[5]?.texture.destroy();mixTextures.length=Math.min(5,mixTextures.length);}
     for(const [i,source] of mixedGpuInputs(photo,mixScratch).entries()){
      const size=[source.width,source.height],slot=mixTextures[i]=textureSlot(mixTextures[i],...size);
      if(slot.source!==source){
       device.queue.copyExternalImageToTexture({source},{texture:slot.texture,premultipliedAlpha:true},size);
       slot.source=source;
      }
      entries.push({binding:i+2,resource:slot.view});
     }
     if(photo.mixed.working){
      const {w,h}=photo.mixed.working;
      workTarget=textureSlot(workTarget,w,h);
      workGroup=device.createBindGroup({layout:workPipeline.getBindGroupLayout(0),entries:entries.filter(e=>e.binding!==6)});
     }else{
      entries.push({binding:7,resource:entries[0].resource});
      workTarget?.texture.destroy();workTarget=null;
     }
     entries.push({binding:8,resource:workTarget?.view??entries[0].resource});
    }
    if(mosaic){
     const inputs=mosaicGpuInputs(image,mosaic,{width:w,height:h,transform},photo.live,photo.tiled);
     if(!inputs){visible(false);return}
     const {sources,tiles}=inputs;
     for(let i=0;i<sources.length;i++){
      const source=sources[i];
      if(!source){entries.push({binding:i+2,resource:entries[0].resource});continue}
      const size=[source.width,source.height];
      const slot=mosaicTextures[i]=textureSlot(mosaicTextures[i],...size);
      if((i!==0&&i!==3)||slot.source!==source){
       device.queue.copyExternalImageToTexture({source},{texture:slot.texture,premultipliedAlpha:true},size);
       if(i===0||i===3)slot.source=source;
      }
      entries.push({binding:entries.length,resource:slot.view});
     }
     if(tiles){
      tileDraws=tiles.map(({rect,mask,halo},i)=>{
       const [,,tw,th]=rect,slot=tileTextures[i]=textureSlot(tileTextures[i],tw,th);
       device.queue.copyExternalImageToTexture({source:mask,origin:[halo,halo]},{texture:slot.texture,premultipliedAlpha:true},[tw,th]);
       const tileEntries=entries.map(e=>e.binding===4?{binding:4,resource:slot.view}:e);
       return {rect,bind:device.createBindGroup({layout:mosaicPipeline.getBindGroupLayout(0),entries:tileEntries})};
      });
      // Base photo comes directly from its original texture.
      renderer=photoPipeline;entries.length=2;
     }else releaseTiles();
    }
    group=device.createBindGroup({layout:renderer.getBindGroupLayout(0),entries});
   }else{
    if(!input){
     input=textureSlot(null,w,h).texture;
     bindings=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:input.createView()}]});
    }
    device.queue.copyExternalImageToTexture({source},{texture:input,premultipliedAlpha:true},[w,h]);group=bindings;
   }
   const output=context.getCurrentTexture();
   const encoder=device.createCommandEncoder();
   const renderInto=view=>encoder.beginRenderPass({colorAttachments:[{view,clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}]});
   if(workGroup){
    const workingPass=renderInto(workTarget.view);
    workingPass.setPipeline(workPipeline);workingPass.setBindGroup(0,workGroup);workingPass.draw(3);workingPass.end();
   }
   const pass=renderInto(output.createView());
   pass.setPipeline(renderer);pass.setBindGroup(0,group);pass.draw(3);
   if(tileDraws.length){
    pass.setPipeline(mosaicPipeline);
    for(const {rect,bind} of tileDraws){pass.setScissorRect(...rect);pass.setBindGroup(0,bind);pass.draw(3)}
   }
   pass.end();
   device.queue.submit([encoder.finish()]);
   // Publish in the submitting turn. Hidden WebGPU canvases can discard a
   // frame before an asynchronous completion callback reveals the surface.
   if(ticket===generation&&current()&&!failed)visible(true,photo?.mixed?(photo.live?'webgpu-mixed-photo-live':'webgpu-mixed-photo'):photo?.tiled?(photo.live?'webgpu-uhd-mosaic-live':photo.mosaic?'webgpu-uhd-mosaic':'webgpu-uhd-photo'):photo?.large?(photo.live?'webgpu-large-mosaic-live':photo.mosaic?'webgpu-large-mosaic':'webgpu-large-photo'):photo?.live?'webgpu-mosaic-live':photo?.mosaic?'webgpu-mosaic':photo?'webgpu-photo':'webgpu');
  }catch(error){globalThis.gateADiagnostic?.failed(error.message);close()}
 }
 return {present,invalidate,release,close};
}
