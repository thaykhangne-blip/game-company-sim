import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { BSON } from 'mongodb';
import { ApiError } from './http.js';
import { decodeSavePayload, validateSnapshot, MAX_EXPANDED_BYTES, MAX_TRANSFER_BYTES } from './save-payload.js';
import { splitSave, assembleSave, isLiveField, applySaveDelta, HYBRID_VERSION } from '../../src/cloud-sections.js';

const hash=text=>createHash('sha256').update(text).digest('hex');
const bytes=data=>Buffer.isBuffer(data) ? data : Buffer.from(data.value());
const pack=value=>gzipSync(JSON.stringify(value));
const invalid=()=>new ApiError(422,'Could not verify this save. Your previous progress was kept.');
// Both active and previous versions must fit in the same MongoDB document.
const MAX_SLOT_BYTES=7*1024*1024;

function fieldSafe(value,depth=0) {
  if (depth>60) return false;
  if (value===null || typeof value!=='object') return true;
  return Object.entries(value).every(([key,item])=>!key.includes('.') && !key.startsWith('$') &&
    !key.includes('\0') && key!=='__proto__' && fieldSafe(item,depth+1));
}

// Read only the active slot. Verify its identity before it can serve as a
// base, even if the database document is missing just one historical group.
export function readHybrid(slot) {
  if (slot?.version!==HYBRID_VERSION || !slot.fields || !slot.chunks) throw invalid();
  const parts=Object.assign(Object.create(null),slot.fields);
  let remaining=MAX_EXPANDED_BYTES+256*1024;
  for (const [key,blob] of Object.entries(slot.chunks)) {
    if (Object.hasOwn(parts,key) || remaining<=0) throw invalid();
    const data=gunzipSync(bytes(blob),{maxOutputLength:remaining});
    remaining-=data.length;
    parts[key]=JSON.parse(data.toString('utf8'));
  }
  const snapshot=JSON.stringify(assembleSave(parts));
  if (hash(snapshot)!==slot.hash || Buffer.byteLength(snapshot)>MAX_EXPANDED_BYTES) throw invalid();
  return {snapshot,parts};
}

function encodeSlot(state,snapshot,prior) {
  const parts=splitSave(state);
  const fields={},chunks={},reused=new Set();
  for (const [key,value] of Object.entries(parts)) {
    const store=isLiveField(key,value) && fieldSafe(value) ? fields : chunks;
    const previous=store===fields ? prior?.slot.fields : prior?.slot.chunks;
    if (previous && Object.hasOwn(previous,key) && JSON.stringify(prior.parts[key])===JSON.stringify(value)) {
      store[key]=previous[key];
      reused.add(key);
    } else store[key]=store===fields ? value : pack(value);
  }
  const slot={version:HYBRID_VERSION,hash:hash(snapshot),fields,chunks};
  // Check an actual BSON round trip, including integer ordering and binary
  // handling. Keep legacy encoding for a save that cannot be stored losslessly.
  const encoded=BSON.serialize(slot);
  if (encoded.length>MAX_SLOT_BYTES) return null;
  const restored=readHybrid(BSON.deserialize(encoded));
  if (restored.snapshot!==snapshot) return null;
  return {slot,reused};
}

function restoreBase(save) {
  if (save.hybrid) return {...readHybrid(save.hybrid),slot:save.hybrid};
  const {snapshot}=decodeSavePayload(save);
  return {parts:splitSave(validateSnapshot(snapshot))};
}

function fullEncoding(text) {
  const snapshotGzip=gzipSync(text).toString('base64');
  if (snapshotGzip.length>MAX_TRANSFER_BYTES) throw new ApiError(413,'This game exceeds the cloud save limit.');
  return {snapshot:null,snapshotGzip};
}

// The client sends data only. Rebuild with the account's exact base, validate
// the entire result and regenerate all storage keys before building a write.
export function prepareSave(body,save=null) {
  const incremental=Object.hasOwn(body,'deltaGzip');
  let prior=null, state, snapshot, stored;
  if (incremental) {
    if (!save || body.version!==HYBRID_VERSION || 'snapshot' in body || 'snapshotGzip' in body ||
        typeof body.hash!=='string' || !/^[a-f0-9]{64}$/.test(body.hash)) throw invalid();
    const decoded=decodeSavePayload({snapshotGzip:body.deltaGzip});
    try {
      prior=restoreBase(save);
      state=applySaveDelta(prior.parts,JSON.parse(decoded.snapshot));
      snapshot=JSON.stringify(state);
    } catch { throw invalid(); }
    if (Buffer.byteLength(snapshot)>MAX_EXPANDED_BYTES || hash(snapshot)!==body.hash) throw invalid();
    validateSnapshot(snapshot);
    // Every committed version must remain readable by full-snapshot clients.
    stored=fullEncoding(snapshot);
  } else {
    ({snapshot,stored}=decodeSavePayload(body));
    state=validateSnapshot(snapshot);
  }
  let encoded;
  try { encoded=encodeSlot(state,snapshot,prior?.slot ? prior : null); }
  catch { /* Retain the validated full encoding for uncommon legacy shapes. */ }
  if (!encoded) return {payload:{...stored,hybrid:null}};
  return {payload:{snapshot:null,snapshotGzip:null,hybrid:encoded.slot},reused:encoded.reused};
}

// Resolve unchanged data by reference on MongoDB. The recovery copy and all
// new values are evaluated against the same revision in one pipeline stage.
export function saveStage(prepared,now) {
  const {payload:{snapshot,snapshotGzip,hybrid},reused}=prepared;
  const group=name=>Object.fromEntries(Object.entries(hybrid[name]).map(([key,value])=>
    [key,reused.has(key) ? '$hybrid.'+name+'.'+key : {$literal:value}]));
  return {$set:{
    previousSnapshot:{$ifNull:['$snapshot',null]},
    previousSnapshotGzip:{$ifNull:['$snapshotGzip',null]},
    previousHybrid:{$ifNull:['$hybrid',null]},
    snapshot:{$literal:snapshot},snapshotGzip:{$literal:snapshotGzip},
    // One replacement expression drops expired buckets and deleted fields.
    hybrid:hybrid ? {$mergeObjects:[{version:hybrid.version,hash:hybrid.hash,
      fields:group('fields'),chunks:group('chunks')}]} : null,
    revision:{$add:['$revision',1]},updatedAt:now
  }};
}

export function hybridResponse(slot,sections,supportsCompression) {
  if (sections) {
    const chunks=Object.fromEntries(Object.entries(slot.chunks).map(([k,v])=>[k,bytes(v).toString('base64')]));
    const data={hash:slot.hash,fieldsGzip:pack(slot.fields).toString('base64'),chunks};
    if (Buffer.byteLength(JSON.stringify(data))<=MAX_TRANSFER_BYTES) return {sections:data};
  }
  const {snapshot}=readHybrid(slot);
  if (Buffer.byteLength(snapshot)<128*1024 || !supportsCompression && Buffer.byteLength(snapshot)<=MAX_TRANSFER_BYTES)
    return {snapshot};
  if (!supportsCompression) throw new ApiError(409,'Refresh the game to open this save.');
  return fullEncoding(snapshot);
}
