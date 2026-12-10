import {importWorkingDocument,reopenWorkingDocument,workingBoard} from './working-document.mjs';

// This prototype cannot open the editor's production database.
export function openMigrationSandbox(name){
 if(!/^notee-gate-b-test-[a-f0-9-]+$/.test(name))throw Error('Sandbox name required');
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{
   for(const store of ['legacy','candidates','heads'])req.result.createObjectStore(store);
  };
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>resolve(req.result);
 });
}

export function migrateWorkingNote(db,id,core,{interrupt}={}){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['legacy','candidates','heads'],'readwrite');
  let failure,outcome;
  tx.oncomplete=()=>resolve(outcome);
  tx.onabort=()=>reject(failure??tx.error??new Error('Migration aborted'));
  function fail(error){failure=error;tx.abort()}
  const source=tx.objectStore('legacy').get(id);
  source.onsuccess=()=>{
   try{
    const row=source.result;
    if(!row||row.note?.id!==id||!Number.isSafeInteger(row.revision))throw Error('Invalid source');
    const head=tx.objectStore('heads').get(id);
    head.onsuccess=()=>{
     try{
      if(head.result===row.revision){
       const existing=tx.objectStore('candidates').get(id);
       existing.onsuccess=()=>{
        try{
         if(existing.result?.revision===row.revision){
          try{readCandidate(row,existing.result,core);outcome='unchanged';return}catch{}
         }
         stage(row);
        }catch(error){fail(error)}
       };
      }else stage(row);
     }catch(error){fail(error)}
    };
   }catch(error){fail(error)}
  };
  function stage(row){
   const work=importWorkingDocument(row.note,core);
   const candidate={schema:work.schema,topology:work.topology,revision:row.revision};
   readCandidate(row,candidate,core);
   const put=tx.objectStore('candidates').put(candidate,id);
   put.onsuccess=()=>{
    try{
     if(interrupt==='candidate')throw Error('Interrupted after staging candidate');
     const publish=tx.objectStore('heads').put(row.revision,id);
     publish.onsuccess=()=>{
      if(interrupt==='head'){fail(Error('Interrupted before commit'));return}
      outcome='migrated';
     };
    }catch(error){fail(error)}
   };
  }
 });
}

function readCandidate(row,candidate,core){
 const next=reopenWorkingDocument({schema:candidate.schema,document:row.note,topology:candidate.topology},core);
 for(let i=0;i<next.topology.length;i++)workingBoard(next,i,core);
 return next;
}

export function readWorkingNote(db,id,core){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['legacy','candidates','heads']);
  const source=tx.objectStore('legacy').get(id);
  const candidate=tx.objectStore('candidates').get(id);
  const head=tx.objectStore('heads').get(id);
  tx.onabort=()=>reject(tx.error??new Error('Read aborted'));
  tx.oncomplete=()=>{
   const row=source.result;
   if(!row){resolve(null);return}
   if(head.result===undefined){resolve({mode:'legacy',note:row.note});return}
   if(row.revision===head.result&&candidate.result?.revision===head.result){
    try{resolve({mode:'working',work:readCandidate(row,candidate.result,core)});return}catch{}
   }
   resolve({mode:'legacy',note:row.note,reason:'Unusable migration'});
  };
 });
}

export function rollbackWorkingNote(db,id){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['heads','candidates'],'readwrite');
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(tx.error??new Error('Rollback aborted'));
  tx.objectStore('heads').delete(id);
  tx.objectStore('candidates').delete(id);
 });
}
