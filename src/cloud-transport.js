// Browser-only cloud transport. Never store access tokens inside game saves.
// GitHub Pages and Vercel both call the Vercel-hosted API over HTTPS.
import { practiceFrame } from './practice.js';
import { beginTopLoading } from './top-loading.js';
import { cloudCodec } from './cloud-codec.js';
import { HYBRID_VERSION } from './cloud-sections.js';

export const requestedSections=globalThis.crypto?.subtle && typeof DecompressionStream==='function' ? HYBRID_VERSION : 0;
// The previous project alias now sends a 307 redirect to this production
// domain. Browsers reject redirected CORS preflight requests for login/PUT.
export const CLOUD_API = 'https://gachasim.vercel.app';
const SESSION_KEY = 'gcs-cloud-session-v1';
const TIMEOUT_MS = 12000;
// A large studio may take longer to send than an authentication request.
const SAVE_TIMEOUT_MS = 45000;
const GUEST_SESSION_KEY='gcs-guest-entry-v1';
export function guestRemembered() {
  if(practiceFrame)return false;
  try {return sessionStorage.getItem(GUEST_SESSION_KEY)==='yes';}
  catch {return false;}
}
export function rememberGuest(enabled) {
  if(practiceFrame)return;
  try {
    if(enabled)sessionStorage.setItem(GUEST_SESSION_KEY,'yes');
    else sessionStorage.removeItem(GUEST_SESSION_KEY);
  } catch {}
}
function rememberedToken() {
  if(practiceFrame)return null;
  try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; }
}
export function rememberToken(token) {
  if(practiceFrame)return;
  try {
    if (token) sessionStorage.setItem(SESSION_KEY,token);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}
export function clearRememberedSession() { rememberToken(null); }
export class CloudError extends Error {
  constructor(message,status=0) {super(message);this.status=status;}
}
export async function apiRequest(path, method='GET', data=null, token=null) {
  if(practiceFrame)throw new CloudError('Account access is disabled during practice.');
  const doneLoading = beginTopLoading({ delay:180 });
  const controller = new AbortController();
  const saveTransfer = path.split('?')[0] === '/api/save' || data?.includeSave === true;
  const timeout = setTimeout(()=>controller.abort(),saveTransfer ? SAVE_TIMEOUT_MS : TIMEOUT_MS);
  try {
    const response = await fetch(CLOUD_API+path,{
      method,mode:'cors',credentials:'omit',signal:controller.signal,
      headers:{ ...(data ? {'Content-Type':'application/json'}:{}),
        ...(token ? {Authorization:'Bearer '+token}:{}) },
      ...(data ? {body:JSON.stringify(data)}:{})
    });
    const result=await response.json().catch(error=>{
      if (controller.signal.aborted) throw error;
      return {};
    });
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

export async function decodeAccountSave(save) {
  if (save?.sections != null) {
    if (save.hybridVersion!==HYBRID_VERSION) throw new CloudError('Refresh the game to open this save.');
    save.snapshot=await cloudCodec({type:'assemble',sections:save.sections});
    delete save.sections;
  } else if (save?.snapshotGzip != null) {
    save.snapshot=await cloudCodec({type:'unpack',gzip:save.snapshotGzip});
    delete save.snapshotGzip;
  }
  // A failed or truncated response must never create an empty company.
  if (!Number.isSafeInteger(save?.revision) || save.revision<0 ||
      (save.revision===0 ? save.snapshot!==null :
        typeof save.snapshot!=='string' || !save.snapshot.length))
    throw new CloudError('Could not read your cloud save. Try again.');
  return save;
}
export async function remoteSaveFor(token) {
  return decodeAccountSave(await apiRequest('/api/save?format=gzip','GET',null,token));
}

// A client timeout can happen after the database commits. Verify the exact
// snapshot before retrying, including when a delayed first write wins the race.
export async function uploadCloudSnapshot(token, revision, snapshot, isCurrent=()=>true, base=null) {
  const body={revision,...await cloudCodec({type:'encode',snapshot,base})};
  for (let attempt=0;attempt<2;attempt++) {
    if (!isCurrent()) throw new CloudError('Account changed during upload.');
    try {
      const result=await apiRequest('/api/save','PUT',body,token);
      if (result?.revision===revision+1) return result;
      throw new CloudError('Could not confirm the saved version.');
    } catch (error) {
      if (!isCurrent() || ![0,408,409,502,504].includes(error.status)) throw error;
      let remote;
      try { remote=await remoteSaveFor(token); }
      catch { throw error; }
      if (remote.revision===revision+1 && remote.snapshot===snapshot)
        return {revision:remote.revision,hybridVersion:body.version};
      if (remote.revision!==revision || error.status===409)
        throw new CloudError('Cloud progress has changed. Download a backup before reloading.',409);
      // Retry once, only while the expected revision is still current.
      // Never switch to another device's newer revision to force a write.
      if (attempt===1) throw error;
    }
  }
}
export async function remoteSessionFor(token) {
  return apiRequest('/api/session','GET',null,token);
}
async function restoreAccount(token) {
  const remote=await decodeAccountSave(await apiRequest('/api/save?format=gzip&account=1&sections='+requestedSections,'GET',null,token));
  // A cached client or a rolling deployment may still reach the old API.
  const user=remote.user || (await remoteSessionFor(token)).user;
  if(!user?.id)throw new CloudError('Please log in again.');
  return {token,user,remote};
}

// Start the request while the browser is still loading the game modules.
// Always handle rejection immediately, including if the main module fails.
let preload=null;
export function preloadAccount(token) {
  if(token && !preload)preload={token,result:restoreAccount(token).then(
    session=>({session}),error=>({error}))};
}
export async function resumeAccount(token) {
  const pending=preload;
  preload=null;
  if(!pending || token!==pending.token)return restoreAccount(token);
  const {error,session}=await pending.result;
  if(error)throw error;
  return session;
}
