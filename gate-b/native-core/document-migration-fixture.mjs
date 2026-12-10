// Synthetic migration oracle. Never imports user data or writes IndexedDB.
export const makeMigrationFixture=()=>{
 const stamp='2026-12-09T05:00:00.000Z';
 const asset='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
 const picture={kind:'image',asset:'pic',name:'Reference image',points:[[.1,.1],[.9,.9]],
  transform:[0,1,-1,0,512,0],
  photoEdit:{crop:[.125,.125,.875,.875],perspectiveX:35,opacity:85},
  photoEffects:[{kind:'mosaic',radius:.04,points:[[.3,.4],[.6,.45]]},{kind:'blur',radius:.025,points:[[.4,.6]]}]};
 const text={kind:'text',text:'構圖 v1 👋',points:[[.3,.5]],color:'#202020'};
 const frame={id:'canvas-1',name:'Draft board',w:512,h:512,marks:[{kind:'group',members:[picture,{kind:'group',members:[text]}]}]};
 const board2={id:'canvas-2',name:'Alternatives',w:320,h:240,asset:'alias',marks:[]};
 const root={id:'root',parentId:null,branchId:'main',t:stamp,name:'Root',title:'',body:'First layout',boards:[frame,board2]};
 const main={...root,id:'main-edit',parentId:'root',name:'Main edit',body:'Second layout'};
 const fork={...root,id:'fork-edit',parentId:'root',branchId:'side',name:'Locked branch',locked:true,body:'Alt layout'};
 const current=structuredClone(main.boards);
 current[0].marks[0].members[1].members[0].text='文字仍可編輯 🖋️';
 return {id:'synthetic-migration-note',title:'',body:'Not committed yet',updated:stamp,headVersionId:main.id,
  boards:current,assets:{pic:asset,alias:asset},versions:[root,main,fork],
  versionDrafts:[{base:fork.id,title:'',body:'Saved draft on the other branch',boards:structuredClone(fork.boards)}]};
};
