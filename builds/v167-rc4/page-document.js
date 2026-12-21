const A4=[210*72/25.4,297*72/25.4];
const LETTER=[612,792];
export const PAGE_FORMATS=Object.freeze(Object.fromEntries([
 ['a4',A4],['a4-landscape',[A4[1],A4[0]]],['letter',LETTER],['letter-landscape',[LETTER[1],LETTER[0]]]
].map(([k,v])=>[k,Object.freeze(v)])));
export const MAX_PDF_PAGES=16;
export function pageDimensions(format){
 if(!Object.hasOwn(PAGE_FORMATS,format))throw new Error('Unsupported page format');
 const [widthPt,heightPt]=PAGE_FORMATS[format],scale=1400/Math.max(widthPt,heightPt);
 return {w:Math.round(widthPt*scale),h:Math.round(heightPt*scale),widthPt,heightPt};
}
export const MAX_PDF_SOURCE_BYTES=8*1024*1024;
export const PDF_SOURCE_PREFIX='data:application/pdf;base64,';
const pdfSourcePattern=/^[A-Za-z0-9+/]+={0,2}$/;
export const isPdfAssetKey=key=>typeof key==='string'&&/^pdf:[a-f0-9-]{36}$/i.test(key);
export function isPdfSource(value){
 if(typeof value!=='string'||!value.startsWith(PDF_SOURCE_PREFIX+'JVBERi0')||value.length>PDF_SOURCE_PREFIX.length+4*Math.ceil(MAX_PDF_SOURCE_BYTES/3))return false;
 const data=value.slice(PDF_SOURCE_PREFIX.length);
 return data.length%4===0&&data.length/4*3-(data.endsWith('==')?2:data.endsWith('=')?1:0)<=MAX_PDF_SOURCE_BYTES&&pdfSourcePattern.test(data);
}
export function pdfPageDimensions(widthPt,heightPt){
 if(![widthPt,heightPt].every(n=>Number.isFinite(n)&&n>=1&&n<=14400)||Math.max(widthPt,heightPt)/Math.min(widthPt,heightPt)>100)
  throw Error('Unsupported PDF page dimensions');
 const scale=1400/Math.max(widthPt,heightPt);
 return {w:Math.round(widthPt*scale),h:Math.round(heightPt*scale),widthPt,heightPt};
}
function boardPageDimensions(page){
 if(page?.kind==='paper')return pageDimensions(page.format);
 if(page?.kind==='pdf'&&isPdfAssetKey(page.source)&&typeof page.filename==='string'&&page.filename.length>0&&page.filename.length<=180&&Number.isInteger(page.number)&&page.number>=1&&page.number<=MAX_PDF_PAGES)
  return pdfPageDimensions(page.widthPt,page.heightPt);
 throw Error('Unsupported page');
}
export function validPageBoard(board,assets){
 if(board.page===undefined)return true;
 try{
  const {w,h}=boardPageDimensions(board.page);
  return w===board.w&&h===board.h&&(board.page.kind!=='pdf'||assets===undefined||
   (Object.hasOwn(assets,board.page.source)&&isPdfSource(assets[board.page.source])));
 }catch{return false}
}
const utf=new TextEncoder();
const num=n=>String(+n.toFixed(5));
async function deflate(data){
 if(typeof CompressionStream!=='function')return {data,filter:''};
 const readable=new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
 return {data:new Uint8Array(await new Response(readable).arrayBuffer()),filter:' /Filter /FlateDecode'};
}
// Static PDF pages. The caller supplies an RGB raster clipped to the paper;
// no original document content or interactive PDF objects are injected.
export async function buildPdfPages(boards,render){
 const selected=boards.filter(b=>b?.page!==undefined);
 if(!selected.length||selected.length>MAX_PDF_PAGES||selected.some(b=>!validPageBoard(b)))throw new Error('Invalid PDF page set');
 const chunks=[],offsets=[0];let size=0;
 const put=bytes=>{const block=typeof bytes==='string'?utf.encode(bytes):bytes;chunks.push(block);size+=block.byteLength;};
 const object=(id,body)=>{offsets[id]=size;put(id+' 0 obj\n');body();put('\nendobj\n');};
 const stream=(dictionary,body)=>{put('<< '+dictionary+' /Length '+body.byteLength+' >>\nstream\n');put(body);put('\nendstream');};
 put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
 object(1,()=>put('<< /Type /Catalog /Pages 2 0 R >>'));
 const ids=selected.map((_,i)=>3+i*3);
 object(2,()=>put('<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] >>'));
 for(const [i,board] of selected.entries()){
  const page=ids[i],image=page+1,content=page+2;
  const {w,h,widthPt,heightPt}=boardPageDimensions(board.page);
  const rgb=await render(board);
  if(!(rgb instanceof Uint8Array)||rgb.byteLength!==w*h*3)throw new Error('Page RGB dimensions do not match');
  const {data,filter}=await deflate(rgb);
  object(page,()=>put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+num(widthPt)+' '+num(heightPt)+'] /Resources << /XObject << /Im0 '+image+' 0 R >> >> /Contents '+content+' 0 R >>'));
  object(image,()=>stream('/Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8'+filter,data));
  object(content,()=>stream('',utf.encode('q\n'+num(widthPt)+' 0 0 '+num(heightPt)+' 0 0 cm\n/Im0 Do\nQ\n')));
 }
 const xref=size;
 put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const offset of offsets.slice(1))put(String(offset).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
