// Same bundled core in browsers and in the Node regression tests.
const binary=new URL('./topology.wasm',import.meta.url);
export const gateBInstance=await (binary.protocol==='file:'
 ? import('node:fs/promises').then(({readFile})=>readFile(binary)).then(bytes=>WebAssembly.instantiate(bytes))
 : WebAssembly.instantiateStreaming(fetch(binary))).then(result=>result.instance,()=>null);
