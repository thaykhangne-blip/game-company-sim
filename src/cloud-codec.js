import { assembleSave, diffSave, HYBRID_VERSION } from './cloud-sections.js';
import { prepareCloudSnapshot, unpackCloudSnapshot, MAX_EXPANDED_BYTES, MAX_TRANSFER_BYTES } from './cloud-save-payload.js';

async function checksum(text) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function encode(snapshot,base) {
  if (base && globalThis.crypto?.subtle && typeof CompressionStream==='function' &&
      new Blob([snapshot]).size<=MAX_EXPANDED_BYTES) {
    try {
      const patch=JSON.stringify(diffSave(JSON.parse(base),JSON.parse(snapshot)));
      if (patch.length<snapshot.length*0.75) {
        const {snapshotGzip}=await prepareCloudSnapshot(patch,0);
        if (snapshotGzip) return {deltaGzip:snapshotGzip,hash:await checksum(snapshot),version:HYBRID_VERSION};
      }
    } catch { /* Legacy shapes and oversized patches use a complete upload. */ }
  }
  return prepareCloudSnapshot(snapshot);
}

async function assemble({fieldsGzip,chunks,hash}) {
  const invalid=()=>new Error('Could not verify the complete cloud save. Your progress was not replaced.');
  if (!chunks || typeof chunks!=='object' || Array.isArray(chunks) || Object.keys(chunks).length>2048 ||
      typeof hash!=='string' || typeof fieldsGzip!=='string') throw invalid();
  let remaining=MAX_EXPANDED_BYTES+256*1024;
  const decode=async blob=>{
    const text=await unpackCloudSnapshot(blob,remaining);
    remaining-=new Blob([text]).size;
    return JSON.parse(text);
  };
  const parts=Object.assign(Object.create(null),await decode(fieldsGzip));
  let encoded=fieldsGzip.length;
  for (const [key,data] of Object.entries(chunks)) {
    if (Object.hasOwn(parts,key) || typeof data!=='string' || (encoded+=data.length)>MAX_TRANSFER_BYTES) throw invalid();
    parts[key]=await decode(data);
  }
  const snapshot=JSON.stringify(assembleSave(parts));
  if (new Blob([snapshot]).size>MAX_EXPANDED_BYTES || await checksum(snapshot)!==hash) throw invalid();
  return snapshot;
}

export function runCloudCodec(task) {
  if (task.type==='encode') return encode(task.snapshot,task.base);
  if (task.type==='assemble') return assemble(task.sections);
  return unpackCloudSnapshot(task.gzip);
}

// A short-lived worker owns only the two snapshots needed for this operation.
// No account credentials, network access or persisted browser cache are needed.
export async function cloudCodec(task) {
  if (typeof Worker!=='function') return runCloudCodec(task);
  let worker,timer;
  try {
    const reply=await new Promise((resolve,reject)=>{
      worker=new Worker(new URL('./cloud-save-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=event=>resolve(event.data);
      worker.onerror=event=>{event.preventDefault();reject(new Error('Worker unavailable'));};
      worker.onmessageerror=reject;
      timer=setTimeout(()=>reject(new Error('Worker timed out')),15000);
      worker.postMessage(task);
    });
    if (reply.error) return Promise.reject(new Error(reply.error));
    return reply.value;
  } catch {
    return runCloudCodec(task);
  } finally {
    clearTimeout(timer);
    worker?.terminate();
  }
}
