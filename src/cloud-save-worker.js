import { runCloudCodec } from './cloud-codec.js';

self.onmessage=async ({data})=>{
  try { self.postMessage({value:await runCloudCodec(data)}); }
  catch (error) { self.postMessage({error:error.message}); }
};
