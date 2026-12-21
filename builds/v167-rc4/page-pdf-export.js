import {paint,loadBoardImages} from './canvas-renderer.js';
import {buildPdfPages,validPageBoard} from './page-document.js';

export async function renderPaperRgb(board,assets){
 if(!board.page||!validPageBoard(board))throw new Error('Expected fixed paper board');
 const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(board.w,board.h):Object.assign(document.createElement('canvas'),{width:board.w,height:board.h});
 const g=canvas.getContext('2d',{willReadFrequently:true});
 if(!g)throw new Error('Canvas unavailable');
 try{
  const images=await loadBoardImages(board,assets);
  paint(g,board,images);
  g.globalCompositeOperation='destination-over';g.fillStyle='#fff';g.fillRect(0,0,board.w,board.h);
  const rgba=g.getImageData(0,0,board.w,board.h).data,rgb=new Uint8Array(board.w*board.h*3);
  for(let p=0,i=0;i<rgb.length;p+=4,i+=3){rgb[i]=rgba[p];rgb[i+1]=rgba[p+1];rgb[i+2]=rgba[p+2];}
  return rgb;
 }finally{canvas.width=canvas.height=1;}
}
export function exportPaperPdf(boards,assets){return buildPdfPages(boards,board=>renderPaperRgb(board,assets));}
