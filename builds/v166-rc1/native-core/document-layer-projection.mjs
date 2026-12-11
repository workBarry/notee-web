import {readLegacyDocument} from './document-legacy-reader.mjs';

const schema='notee-layer-projection-v1';

// This supplies IDs for one imported view, not identity guesses across legacy history.
export function importWorkingLayers(source){
 const {document}=readLegacyDocument(source);
 let next=0;
 function visit(marks){
  if(!Array.isArray(marks))throw new TypeError('Expected layers');
  return marks.map(mark=>{
   if(!mark || typeof mark.kind!=='string')throw new TypeError('Invalid layer');
   const id=String(++next);
   return mark.kind==='group'
    ? {id,children:visit(mark.members)}
    : {id,children:null};
  });
 }
 return {schema,noteId:document.id,boards:document.boards.map((board,i)=>({
  id:String(i+1),legacyId:board.id??null,children:visit(board.marks??[])
 }))};
}
