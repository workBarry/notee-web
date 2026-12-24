// Renderer-neutral viewport work. No DOM, assets, document mutation, or tile cache.
export const VIEWPORT_TILE_EDGE=384;
export const VIEWPORT_TILE_BLEED=2;
export function viewportTilePlan(area,pixelWidth,pixelHeight,maxTiles=36){
 if(!Number.isFinite(maxTiles)||maxTiles<1||!Number.isFinite(pixelWidth)||!Number.isFinite(pixelHeight)||
    ![area.x,area.y,area.w,area.h].every(Number.isFinite)||!(area.w>0&&area.h>0))return null;
 const density=Math.min(1,pixelWidth/area.w,pixelHeight/area.h);
 const power=Math.ceil(Math.log2(density)),scale=2**power;
 const size=VIEWPORT_TILE_EDGE/scale,gutter=VIEWPORT_TILE_BLEED/scale;
 if(!Number.isFinite(power)||!Number.isFinite(size)||!Number.isFinite(gutter))return null;
 const x0=Math.floor(area.x/size),x1=Math.ceil((area.x+area.w)/size);
 const y0=Math.floor(area.y/size),y1=Math.ceil((area.y+area.h)/size);
 if(![x0,x1,y0,y1].every(Number.isSafeInteger)||
    x1<=x0||y1<=y0||(x1-x0)*(y1-y0)>maxTiles)return null;
 return {power,scale,size,gutter,x0,x1,y0,y1};
}
// Only translate a full board buffer at the density it was drawn at. A spanning
// buffer already contains everything a pan could reveal, even outside the old viewport.
export function settledPanPlacement(frame,bounds,camera,scale,frameDensity,density,width,height){
 if(!frame||!bounds||!camera||![frame.x,frame.y,frame.w,frame.h,bounds.x,bounds.y,bounds.w,bounds.h,
  camera.x,camera.y,scale,frameDensity,density,width,height].every(Number.isFinite)||
  scale<=0||density<=0||frame.w<=0||frame.h<=0||bounds.w<=0||bounds.h<=0||
  Math.abs(frameDensity-density)>1e-6||width+1e-6<frame.w*density||height+1e-6<frame.h*density||
  frame.x>bounds.x||frame.y>bounds.y||frame.x+frame.w<bounds.x+bounds.w||frame.y+frame.h<bounds.y+bounds.h)return null;
 const result={left:(frame.x-camera.x)*scale,top:(frame.y-camera.y)*scale,width:frame.w*scale,height:frame.h*scale};
 return Object.values(result).every(Number.isFinite)?result:null;
}

// Snap the overscan window outward in raster pixels, not in world units.
// Explicit dimensions prevent ceil rounding one axis to a different density.
export function alignedPanRaster(view,density,maxSide=4096){
 if(!view||![view.x,view.y,view.w,view.h,density,maxSide].every(Number.isFinite)||
  !(view.w>0&&view.h>0&&density>0&&density<=1&&maxSide>=1))return null;
 const originX=Math.floor(view.x*density),originY=Math.floor(view.y*density);
 const right=Math.ceil((view.x+view.w)*density),bottom=Math.ceil((view.y+view.h)*density);
 const width=right-originX,height=bottom-originY;
 if(![originX,originY,right,bottom,width,height].every(Number.isSafeInteger)||
    width<1||height<1||width>maxSide||height>maxSide)return null;
 return {area:{x:originX/density,y:originY/density,w:width/density,h:height/density},
  originX,originY,width,height,density};
}

// Never swap in a finished background frame that covers less of today's viewport.
export function preferPanFrame(candidate,current,view){
 const coverage=a=>a?Math.max(0,Math.min(a.x+a.w,view.x+view.w)-Math.max(a.x,view.x))*
  Math.max(0,Math.min(a.y+a.h,view.y+view.h)-Math.max(a.y,view.y)):0;
 const next=coverage(candidate);
 return next>0&&next>=coverage(current)-1e-6;
}

// Match the existing viewport tiles: choose the next power of two without reducing resolution.
export function panRasterLevel(density){
 return Number.isFinite(density)&&density>0?2**Math.ceil(Math.log2(Math.min(1,density))):0;
}
