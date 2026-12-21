import {readLegacyDocument} from './document-legacy-reader.mjs';
import {importWorkingLayers} from './document-layer-projection.mjs';

const magic=[78,84,76,89,1], leaf=0xffffffff;
const schema='notee-working-document-v1';

function encode(nodes){
 const bytes=[...magic];
 const u32=n=>{for(let i=0;i<4;i++)bytes.push((n>>>(i*8))&255)};
 const id=value=>{let n=BigInt(value);for(let i=0;i<8;i++,n>>=8n)bytes.push(Number(n&255n))};
 function write(items){
  u32(items.length);
  for(const node of items){
   id(node.id);
   if(node.children===null)u32(leaf);
   else write(node.children);
  }
 }
 write(nodes);
 return Uint8Array.from(bytes);
}

// Only consumes output checked by Rust. Saved topology is never trusted directly.
function decode(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let position=magic.length;
 const u32=()=>{const n=view.getUint32(position,true);position+=4;return n};
 function read(count){
  return Array.from({length:count},()=>{
   const id=String(view.getBigUint64(position,true));position+=8;
   const children=u32();
   return {id,children:children===leaf?null:read(children)};
  });
 }
 return read(u32());
}

export function createTopologyCore(instance){
 const w=instance.exports;
 return (bytes,cmd)=>{
  const layer=cmd?BigInt(cmd.layer):0n,parent=cmd?.parent==null?0n:BigInt(cmd.parent);
  if(cmd&&(layer<=0n||layer>0xffffffffffffffffn||parent<0n||parent>0xffffffffffffffffn||
     !Number.isInteger(cmd.index)||cmd.index<0||cmd.index>0xffffffff))throw Error('Invalid topology move');
  const input=w.topology_input(bytes.byteLength);
  if(!input)throw Error('Unsupported topology size');
  new Uint8Array(w.memory.buffer,input,bytes.byteLength).set(bytes);
  const length=w.topology_run(layer,parent,cmd?.index??0);
  if(!length)throw Error('Rust rejected topology');
  const snapshot=new Uint8Array(w.memory.buffer,w.topology_output(),length).slice();
  const previous=w.topology_inverse_parent();
  return {snapshot,inverse:cmd?{layer:String(layer),parent:previous===0n?null:String(previous),
   index:w.topology_inverse_index()}:null};
 };
}

export function importWorkingDocument(source,core){
 const {document}=readLegacyDocument(source);
 const {boards}=importWorkingLayers(document);
 return {schema,document,topology:boards.map(board=>core(encode(board.children)).snapshot)};
}

export function reopenWorkingDocument(saved,core){
 if(saved?.schema!==schema)throw Error('Unknown working document format');
 const {document}=readLegacyDocument(saved.document);
 const {boards}=importWorkingLayers(document);
 if(!Array.isArray(saved.topology)||saved.topology.length!==boards.length)throw Error('Missing board topology');
 return {schema,document,topology:saved.topology.map(bytes=>{
  if(!(bytes instanceof Uint8Array))throw Error('Invalid topology bytes');
  return core(bytes).snapshot;
 })};
}

export function workingBoard(saved,boardIndex,core){
 const original=saved.document.boards[boardIndex], bytes=saved.topology[boardIndex];
 if(!original||!bytes)throw Error('Unknown working board');
 const base=importWorkingLayers(saved.document).boards[boardIndex];
 const payload=new Map();
 function index(nodes,marks){
  for(const [i,node] of nodes.entries()){
   const mark=marks[i];
   payload.set(node.id,mark);
   if(node.children!==null)index(node.children,mark.members);
  }
 }
 index(base.children,original.marks??[]);
 function materialize(nodes){
  return nodes.map(node=>{
   const mark=payload.get(node.id);
   if(!mark || (mark.kind==='group')!==(node.children!==null))throw Error('Wrong layer payload');
   payload.delete(node.id);
   const copy=structuredClone(mark);
   if(node.children!==null)copy.members=materialize(node.children);
   return copy;
  });
 }
 const marks=materialize(decode(core(bytes).snapshot));
 if(payload.size)throw Error('Missing layer payload');
 return {...structuredClone(original),marks};
}

export function moveWorkingLayer(saved,boardIndex,command,core){
 if(!saved.topology[boardIndex])throw Error('Unknown working board');
 const {snapshot,inverse}=core(saved.topology[boardIndex],command);
 const next={...saved,topology:saved.topology.map((bytes,i)=>i===boardIndex?snapshot:bytes)};
 return {next,inverse};
}

export {encode as encodeLayerTopology,decode as decodeValidatedLayerTopology};
