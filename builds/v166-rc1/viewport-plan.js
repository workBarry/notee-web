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