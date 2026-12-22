import {encodeV158} from './native-core/v158-rc-writer.mjs';
self.onmessage=({data})=>{
 try{const {assets,...note}=encodeV158(data);self.postMessage({ok:true,note})}
 catch(error){self.postMessage({ok:false,error:String(error?.message||error)})}
};

self.postMessage({ready:true});
