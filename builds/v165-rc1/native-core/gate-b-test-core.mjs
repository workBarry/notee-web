// Isolated fixture only. Absent core cannot enable legacy writes.
export const gateBInstance=await WebAssembly.instantiateStreaming(fetch(new URL('./topology.wasm',import.meta.url))).then(result=>result.instance,()=>null);
