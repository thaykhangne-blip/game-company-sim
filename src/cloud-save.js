// Simulation-driven cloud save queue. Transport is available before game startup.
import { runtime } from './state.js';
import { HYBRID_VERSION } from './cloud-sections.js';
import { apiRequest as request, rememberToken, uploadCloudSnapshot } from './cloud-transport.js';
export { CLOUD_API, CloudError, clearRememberedSession, cloudSessionToken,
  remoteSaveFor, remoteSessionFor } from './cloud-transport.js';
export function apiRequest(path,method='GET',data=null,token=credentials?.token) {
  return request(path,method,data,token);
}
// Autosave is triggered only after completed simulation steps, never by a
// background timer. Manual saves, imports and tab-hide flushes bypass this.
export const CLOUD_AUTOSAVE_INTERVAL_MS = 90_000;
let credentials = null;
let active = false;
let currentRevision = 0;
let pending = null, pendingWaiters = [];
// The exact remote JSON can predate local game migrations. Only this value
// may serve as a delta base. lastUploaded is normalized for idle detection.
let deltaBase=null;
let chain = Promise.resolve(true), lastUploaded = null, generation = 0;
let conflict = false, failedWrite = false, uploading = false;
let lastUploadAttemptAt = 0;
let simulationVersion = 0;
export function isCloudActive() {return active;}
export function getCloudRevision() {return currentRevision;}
export function cloudSyncState() {
  return {active, revision:currentRevision, conflict,
    pending:!!pending||uploading||runtime.cloudSync?.status==='queued',
    status:runtime.cloudSync?.status||'idle',error:runtime.cloudSync?.error||''};
}
export function cloudStatusText(sync=cloudSyncState()) {
  if (sync.status==='saved') return 'Progress saved across devices';
  if (sync.status==='syncing') return 'Saving progress…';
  if (sync.status==='queued') return 'Changes waiting to save…';
  if (sync.status==='conflict') return 'Newer progress found on another device';
  return 'Could not save progress';
}
function stateStatus(status,error='') {
  runtime.cloudSync={status,error};
  // No game-state mutation and no dependency on the UI module.
  if(typeof window!=='undefined') window.updateAccountIndicator?.();
}
// A normalized, already-loaded snapshot avoids any upload when an account
// simply reloads or stays idle.
export function activateCloudSession(token,user,revision=0,confirmedSnapshot=null,remote=null) {
  if(!token || !user || !Number.isSafeInteger(revision)||revision<0) return false;
  generation++;
  pending=null;pendingWaiters.forEach(resolve=>resolve(false));pendingWaiters=[];
  credentials={token,user};
  currentRevision=revision;
  active=true;conflict=false;failedWrite=false;uploading=false;
  deltaBase=remote?.hybridVersion===HYBRID_VERSION && remote.revision===revision ? remote.snapshot : null;
  lastUploaded=typeof confirmedSnapshot==='string'?confirmedSnapshot:null;
  lastUploadAttemptAt=Date.now();simulationVersion=0;chain=Promise.resolve(true);
  runtime.storageMode='cloud';
  runtime.accountMode='cloud';
  stateStatus('saved');
  rememberToken(token);
  return true;
}
export function clearCloudSession() {
  generation++;
  pending=null;pendingWaiters.forEach(resolve=>resolve(false));pendingWaiters=[];
  active=false;conflict=false;failedWrite=false;uploading=false;
  credentials=null;currentRevision=0;deltaBase=null;
  lastUploaded=null;lastUploadAttemptAt=0;simulationVersion=0;chain=Promise.resolve(true);
  rememberToken(null);
  runtime.cloudSync=null;
}
// Validation is performed before a save enters the upload queue. A failed
// validation must also invalidate the account's displayed sync status.
export function markCloudValidationFailure(reason) {
  failedWrite = true;
  stateStatus('error', reason || 'Progress could not be validated.');
}
// Mark unsaved simulation progress without serializing the game or starting
// a request. This keeps the account label accurate while the user plays.
export function markCompletedSimulationChange() {
  if(!active || conflict || failedWrite)return;
  simulationVersion++;
  if(!uploading && runtime.cloudSync?.status!=='queued')stateStatus('queued');
}
// Called after a completed in-game day, never from an idle browser timer.
export function reserveCloudAutosaveAfterSimulation() {
  if(!active || conflict || failedWrite || pending || uploading ||
      Date.now()-lastUploadAttemptAt<CLOUD_AUTOSAVE_INTERVAL_MS) return false;
  lastUploadAttemptAt=Date.now();
  return true;
}
function stopForUnsavedCloud(error) {
  conflict ||= error?.status===409;
  failedWrite = true;
  stateStatus(conflict?'conflict':'error',
    error?.message || 'Your progress was not saved. Retry before closing the game.');
  // Save failures never fall back to IndexedDB, and the game cannot
  // quietly advance through weeks of progress without a safe snapshot.
  runtime.speed=0;
  if(runtime.timer!=null)clearInterval(runtime.timer);
  runtime.timer=null;
}
function dispatchSave() {
  if(!pending) return chain;
  const {snapshot,replace}=pending,waiters=pendingWaiters,atGeneration=generation;
  const snapshotVersion=simulationVersion;
  pending=null;pendingWaiters=[];
  chain=chain.catch(()=>false).then(async()=>{
    if(!active || atGeneration!==generation) return false;
    if(conflict) return false;
    if(snapshot===lastUploaded) {
      stateStatus(pending || simulationVersion>snapshotVersion?'queued':'saved');
      return true;
    }
    uploading=true;
    stateStatus('syncing');
    try{
      const result=await uploadCloudSnapshot(credentials.token,currentRevision,snapshot,
        ()=>active && atGeneration===generation,replace ? null : deltaBase);
      if(atGeneration!==generation || !active)return false;
      currentRevision=result.revision;
      deltaBase=result.hybridVersion===HYBRID_VERSION ? snapshot : null;
      lastUploaded=snapshot;
      // A newer forced import may have succeeded after an older request failed.
      // Clear the transient failure latch only after server acknowledgement.
      failedWrite=false;
      stateStatus(pending || simulationVersion>snapshotVersion?'queued':'saved');
      return true;
    } catch(error) {
      if(atGeneration===generation) stopForUnsavedCloud(error);
      return false;
    } finally {
      // A session switch invalidates old uploads; never modify the new
      // session's status from a stale request.
      if(atGeneration===generation) uploading=false;
    }
  });
  chain.then(ok=>waiters.forEach(resolve=>resolve(ok)));
  return chain;
}
export function queueCloudSnapshot(snapshot,{force=false,replace=false}={}) {
  if(!active || conflict || typeof snapshot!=='string')return null;
  // Normal UI renders cannot initiate cloud uploads. Only validated
  // explicit writes and simulation-completion calls reach this queue.
  if(!force)return null;
  if(snapshot===lastUploaded && !pending && !uploading) {
    failedWrite=false;
    stateStatus('saved');
    return Promise.resolve(true);
  }
  failedWrite=false;
  lastUploadAttemptAt=Date.now();
  return new Promise(resolve=>{
    pending={snapshot,replace};pendingWaiters.push(resolve);
    if(!uploading)stateStatus('queued');
    dispatchSave();
  });
}
export async function flushCloudSave() {
  if(!active)return false;
  if(pending)await dispatchSave();
  return chain;
}
export async function retryCloudSave(snapshot) {
  if(!active || conflict) return false;
  return queueCloudSnapshot(snapshot,{force:true}) || false;
}
export function cloudIdentity() { return credentials?.user||null; }
