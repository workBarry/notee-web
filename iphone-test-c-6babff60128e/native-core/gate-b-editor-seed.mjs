import {makeMigrationFixture} from './document-migration-fixture.mjs';
import {createTopologyCore,moveWorkingLayer,workingBoard} from './working-document.mjs';
import {openMigrationSandbox,migrateWorkingNote,readWorkingNote} from './document-migration-idb.mjs';
import {encodeLegacyVersions as encodeVersions} from '../versions.js';

export const gateBId='synthetic-migration-note';
export async function seedGateB(editorDb){
 if(await editorDb.note(gateBId))return;
 const input=makeMigrationFixture();
 input.title='Gate B synthetic editor';
 input.boards[0].asset='alias';
 input.boards[0].imageCuts=[{radius:5,points:[[12,12]]}];
 input.boards[0].imageObjectLocked=false;
 input.boards[0].marks.push(
  {kind:'shape',shape:'rectangle',name:'Layer red',color:'#d01437',points:[[.3,.3],[.65,.65]]},
  {kind:'shape',shape:'rectangle',name:'Layer blue',color:'#245cdd',points:[[.3,.3],[.65,.65]]}
 );
 const core=createTopologyCore((await WebAssembly.instantiateStreaming(fetch(new URL('./topology.wasm',import.meta.url)))).instance);
 const sandbox=await openMigrationSandbox('notee-gate-b-test-'+crypto.randomUUID());
 try{
  await new Promise((resolve,reject)=>{
   const t=sandbox.transaction('legacy','readwrite');
   t.oncomplete=resolve;t.onabort=()=>reject(t.error);
   t.objectStore('legacy').add({revision:1,note:encodeVersions(input)},input.id);
  });
  await migrateWorkingNote(sandbox,input.id,core);
  const migrated=await readWorkingNote(sandbox,input.id,core);
  if(migrated.mode!=='working')throw Error('Expected migrated working note');
  const {next}=moveWorkingLayer(migrated.work,0,{layer:'4',parent:'1',index:0},core);
  const boards=next.topology.map((_,i)=>workingBoard(next,i,core));
  await editorDb.put({...next.document,boards});
 }finally{sandbox.close()}
}
