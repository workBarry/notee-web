import {gateBInstance} from "./native-core/gate-b-test-core.mjs";
const id=()=>crypto.randomUUID(), stamp=()=>new Date().toISOString();
export function ensureGraph(n){
 const ids=new Set(),branches=new Map([['main',0]]),lastByBranch=new Map();let previous=null;
 for(const v of n.versions){
  if(typeof v.id!=='string'||!v.id||ids.has(v.id))v.id=id();
  if(typeof v.branchId!=='string'||!v.branchId)v.branchId='main';
  if(!branches.has(v.branchId))branches.set(v.branchId,branches.size);
  if(v.parentId!==null&&!ids.has(v.parentId))v.parentId=lastByBranch.get(v.branchId)??previous;
  ids.add(v.id);lastByBranch.set(v.branchId,v.id);previous=v.id;
 }
 if(!ids.has(n.headVersionId))n.headVersionId=previous;
 return {branches,lastByBranch,head:n.versions.find(v=>v.id===n.headVersionId)};
}
const content=n=>({title:n.title,body:n.body,boards:structuredClone(n.boards)});

export function hasVersionChanges(n,head=ensureGraph(n).head){
 return !!head&&(n.title!==head.title||n.body!==head.body||JSON.stringify(n.boards)!==JSON.stringify(head.boards));
}

export function setVersionLocked(n,versionId,locked){
 if(!gateBInstance)return false;
 if(!n.versions.some(v=>v.id===versionId))return false;
 n.versions=n.versions.map(v=>v.id===versionId?{...v,locked:applyPropertyCommand(gateBGraphProperties,v.locked??false,v.locked??false,Boolean(locked))}:v);
 return true;
}

export function switchVersion(n,versionId,{keepDraft=true}={}){
 const {head}=ensureGraph(n),target=n.versions.find(v=>v.id===versionId);
 if(!head||!target||head.id===target.id)return false;
 const drafts=Array.isArray(n.versionDrafts)?n.versionDrafts:[];
 const next=drafts.find(row=>row.base===target.id);
 const remaining=drafts.filter(row=>row.base!==head.id&&row.base!==target.id);
 if(keepDraft&&hasVersionChanges(n,head)){
  const draft={base:head.id,...content(n)};
  if(n.editSteps)draft.editSteps=structuredClone(n.editSteps);
  remaining.push(draft);
 }
 if(remaining.length)n.versionDrafts=remaining;else delete n.versionDrafts;
 Object.assign(n,content(next||target));
 if(next?.editSteps)n.editSteps=structuredClone(next.editSteps);else delete n.editSteps;
 n.headVersionId=target.id;
 return true;
}

export function versionSavePlan(n){
 const {head,lastByBranch}=ensureGraph(n);
 return {head,branchesFromPast:!!head&&lastByBranch.get(head.branchId)!==head.id};
}

import {createVersionPlanner,createHistoryRemover} from "./native-core/version-core.mjs";
const gateBVersionPlan=gateBInstance?createVersionPlanner(gateBInstance):null;
export {gateBVersionPlan};
export function createSnapshot(n,name){
 const {head,branchesFromPast}=gateBVersionPlan(n);
 globalThis.gateBLastCommitPlan={parent:head?.id??null,fork:branchesFromPast};
 const v={id:id(),parentId:head?.id??null,branchId:branchesFromPast?id():(head?.branchId??'main'),
  name,t:stamp(),...content(n)};
 n.headVersionId=v.id;return v;
}

const FORMAT='notee-delta-v1';
const MAX_DEPTH=15;
const cache=new WeakMap();
const own=Object.hasOwn;
const isRecord=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const snapshotFields=({title,body,boards})=>({title,body,boards});
const lengthOf=value=>JSON.stringify(value).length;

function commonEdges(a,b,equal){
 const max=Math.min(a.length,b.length);
 let start=0,end=0;
 while(start<max&&equal(a[start],b[start]))start++;
 while(end<max-start&&equal(a[a.length-1-end],b[b.length-1-end]))end++;
 return [start,end];
}

function arrayDelta(before,after){
 if(before.length!==after.length){
  const [start,end]=commonEdges(before,after,(a,b)=>diff(a,b)===null);
  return ['s',start,before.length-start-end,after.slice(start,after.length-end)];
 }
 const changes=[];
 for(let i=0;i<after.length;i++){
  const change=diff(before[i],after[i]);
  if(change!==null)changes.push([i,change]);
 }
 return changes.length?['a',changes]:null;
}

function objectDelta(before,after){
 const keys=Object.keys(after);
 const removed=Object.keys(before).filter(key=>!own(after,key));
 // Matching key order keeps the app's existing snapshot equality checks stable.
 const order=Object.keys({...before,...after}).filter(key=>own(after,key));
 if(keys.some((key,i)=>key!==order[i]))return ['v',after];
 const changes=[];
 for(const key of keys){
  const change=own(before,key)?diff(before[key],after[key]):['v',after[key]];
  if(change!==null)changes.push([key,change]);
 }
 return removed.length||changes.length?['o',removed,changes]:null;
}

function diff(before,after){
 if(Object.is(before,after))return null;
 if(typeof before==='string'&&typeof after==='string'){
  const [start,end]=commonEdges(before,after,(a,b)=>a===b);
  const delta=['t',start,before.length-start-end,after.slice(start,after.length-end)];
  return lengthOf(delta)<lengthOf(after)?delta:['v',after];
 }
 if(Array.isArray(before)&&Array.isArray(after))return arrayDelta(before,after);
 if(isRecord(before)&&isRecord(after))return objectDelta(before,after);
 return ['v',after];
}

function applyObject(before,removed,changes){
 const result={...before};
 for(const key of removed)delete result[key];
 for(const [key,change] of changes){
  const value=apply(own(before,key)?before[key]:undefined,change);
  Object.defineProperty(result,key,{value,enumerable:true,configurable:true,writable:true});
 }
 return result;
}

function apply(before,delta){
 if(delta===null)return before;
 const [kind,a,b,c]=delta;
 if(kind==='v')return a;
 if(kind==='o'&&isRecord(before))return applyObject(before,a,b);
 if(kind==='t'&&typeof before==='string')return before.slice(0,a)+c+before.slice(a+b);
 if(kind==='s'&&Array.isArray(before))return before.slice(0,a).concat(c,before.slice(a+b));
 if(kind==='a'&&Array.isArray(before)){
  const result=before.slice();
  for(const [index,change] of a)result[index]=apply(before[index],change);
  return result;
 }
 throw new Error('Invalid saved version difference');
}

function encodeVersion(version,parent){
 const value=snapshotFields(version);
 const old=cache.get(version);
 if(old&&old.parent===parent?.version&&old.parentDepth===parent?.depth)return old;
 let data=value,depth=0;
 if(parent&&parent.depth<MAX_DEPTH){
  const delta=diff(snapshotFields(parent.version),value);
  if(delta===null||lengthOf({delta})<lengthOf(value)){
   data={delta};depth=parent.depth+1;
  }
 }
 const result={data,depth,parent:parent?.version,parentDepth:parent?.depth};
 cache.set(version,result);
 return result;
}

export function encodeLegacyVersions(note){
 const previous=new Map();
 const versions=note.versions.map(version=>{
  const {id,parentId,title,body,boards,delta,...meta}=version;
  const parent=previous.get(parentId);
  const {data,depth}=encodeVersion(version,parent);
  previous.set(id,{version,depth});
  return {id,parentId,...meta,...data};
 });
 return {...note,historyEncoding:FORMAT,versions};
}

function decodeLegacyVersions(note){
 if(note?.historyEncoding!==FORMAT)return note;
 const {historyEncoding,versions:records,...rest}=note;
 const previous=new Map();
 const versions=records.map(record=>{
  const {delta,...meta}=record,parent=previous.get(meta.parentId);
  if(own(record,'delta')&&!parent)throw new Error('Missing saved version base');
  const isDelta=own(record,'delta');
  const value=isDelta?apply(snapshotFields(parent.version),delta):snapshotFields(meta);
  if(!value||typeof value.title!=='string'||typeof value.body!=='string'||!Array.isArray(value.boards))
   throw new Error('Invalid saved version content');
  const depth=isDelta?parent.depth+1:0;
  const version={...meta,...value};
  const data=isDelta?{delta}:value;
  cache.set(version,{data,depth,parent:parent?.version,parentDepth:parent?.depth});
  previous.set(version.id,{version,depth});
  return version;
 });
 return {...rest,versions};
}

import {createVersionCodec} from "./native-core/version-payload.mjs";
export const gateBVersionCodec=gateBInstance?createVersionCodec(gateBInstance):null;
export const encodeVersions=note=>gateBVersionCodec.encode(note);
export const decodeVersions=note=>{if(gateBVersionCodec)return gateBVersionCodec.decode(note,decodeLegacyVersions);if(note.historyEncoding==="notee-rust-payload-v1")throw Error("Shared core unavailable");return decodeLegacyVersions(note)};

import {createPropertyCore,applyPropertyCommand} from "./native-core/editor-property-core.mjs";
const gateBGraphProperties=gateBInstance?createPropertyCore(gateBInstance):null;

const gateBRemove=gateBInstance?createHistoryRemover(gateBInstance):null;
function gateBRemoveVersions(n,kind,target){
 const result=gateBRemove(n,kind,target);if(!result)return false;
 n.versions=result.versions;
 if(result.drafts?.length)n.versionDrafts=result.drafts;else delete n.versionDrafts;
 sessionStorage.setItem('gateBHistoryRemoveEver','1');
 return true;
}
export const deleteBranch=(n,id)=>gateBRemoveVersions(n,'branch',id);
export const deleteVersion=(n,id)=>gateBRemoveVersions(n,'version',id);
