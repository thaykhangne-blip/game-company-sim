// Browser-only cloud transport. Never store access tokens inside game saves.
// GitHub Pages and Vercel both call the Vercel-hosted API over HTTPS.
import { runtime } from './state.js';
import { beginTopLoading } from './top-loading.js';
import { prepareCloudSnapshot, unpackCloudSnapshot } from './cloud-save-payload.js';
// The previous project alias now sends a 307 redirect to this production
// domain. Browsers reject redirected CORS preflight requests for login/PUT.
export const CLOUD_API = 'https://gachasim.vercel.app';
const SESSION_KEY = 'gcs-cloud-session-v1';
const TIMEOUT_MS = 12000;
// Autosave is triggered only after completed simulation steps, never by a
// background timer. Manual saves, imports and tab-hide flushes bypass this.
export const CLOUD_AUTOSAVE_INTERVAL_MS = 90_000;
let credentials = null;
let active = false;
let currentRevision = 0;
let pending = null, pendingWaiters = [];
let chain = Promise.resolve(true), lastUploaded = null, generation = 0;
let conflict = false, failedWrite = false, uploading = false;
let lastUploadAttemptAt = 0;
let simulationVersion = 0;
function rememberedToken() {
  try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; }
}
function rememberToken(token) {
  try {
    if (token) sessionStorage.setItem(SESSION_KEY,token);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}
export function clearRememberedSession() { rememberToken(null); }
export class CloudError extends Error {
  constructor(message,status=0) {super(message);this.status=status;}
}
export async function apiRequest(path, method='GET', data=null, token=credentials?.token) {
  const doneLoading = beginTopLoading({ delay:180 });
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),TIMEOUT_MS);
  try {
    const response = await fetch(CLOUD_API+path,{
      method,mode:'cors',credentials:'omit',signal:controller.signal,
      headers:{ ...(data ? {'Content-Type':'application/json'}:{}),
        ...(token ? {Authorization:'Bearer '+token}:{}) },
      ...(data ? {body:JSON.stringify(data)}:{})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new CloudError(
      result.error || (response.status===503?'Saving is temporarily unavailable.':'Could not complete your request.'),
      response.status);
    return result;
  } catch(error) {
    if(error instanceof CloudError) throw error;
    throw new CloudError(error?.name==='AbortError' ?
      'The request took too long. Check your connection and try again.' :
      'Could not connect to your account. Check your connection and try again.');
  } finally {
    clearTimeout(timeout);
    doneLoading();
  }
}
export function cloudSessionToken() {return rememberedToken();}
export function isCloudActive() {return active;}
export function getCloudRevision() {return currentRevision;}
export function cloudSyncState() {
  return {active, revision:currentRevision, conflict,
    pending:!!pending||uploading||runtime.cloudSync?.status==='queued',
    status:runtime.cloudSync?.status||'idle',error:runtime.cloudSync?.error||''};
}
function stateStatus(status,error='') {
  runtime.cloudSync={status,error};
  // No game-state mutation and no dependency on the UI module.
  if(typeof window!=='undefined') window.updateAccountIndicator?.();
}
// A normalized, already-loaded snapshot avoids any upload when an account
// simply reloads or stays idle.
export function activateCloudSession(token,user,revision=0,confirmedSnapshot=null) {
  if(!token || !user || !Number.isSafeInteger(revision)||revision<0) return false;
  generation++;
  pending=null;pendingWaiters.forEach(resolve=>resolve(false));pendingWaiters=[];
  credentials={token,user};
  currentRevision=revision;
  active=true;conflict=false;failedWrite=false;uploading=false;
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
  credentials=null;currentRevision=0;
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
  const snapshot=pending,waiters=pendingWaiters,atGeneration=generation;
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
      const payload=await prepareCloudSnapshot(snapshot);
      const result=await apiRequest('/api/save','PUT',{
        revision:currentRevision,...payload
      });
      if(atGeneration!==generation || !active)return false;
      currentRevision=result.revision;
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
export function queueCloudSnapshot(snapshot,{force=false}={}) {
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
    pending=snapshot;pendingWaiters.push(resolve);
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
export async function remoteSaveFor(token) {
  const save=await apiRequest('/api/save?format=gzip','GET',null,token);
  if (save.snapshotGzip != null) {
    save.snapshot=await unpackCloudSnapshot(save.snapshotGzip);
    delete save.snapshotGzip;
  }
  return save;
}
export async function remoteSessionFor(token) {
  return apiRequest('/api/session','GET',null,token);
}
export function cloudIdentity() { return credentials?.user||null; }
