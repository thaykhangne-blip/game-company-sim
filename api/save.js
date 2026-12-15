import { handle, OPTIONS, ApiError, jsonBody } from './_lib/http.js';
import { authenticate } from './_lib/auth.js';
import { database } from './_lib/db.js';
export { OPTIONS };
const MAX_SNAPSHOT_BYTES=3 * 1024 * 1024;
function checkedSnapshot(snapshot) {
  if(typeof snapshot!=='string' || Buffer.byteLength(snapshot,'utf8')>MAX_SNAPSHOT_BYTES)
    throw new ApiError(413,'Cloud save exceeds the 3 MB limit.');
  let state;
  try {state=JSON.parse(snapshot);} catch {throw new ApiError(400,'Invalid save JSON.');}
  if(!state || typeof state!=='object' || Array.isArray(state) ||
    !Number.isSafeInteger(state.d) || state.d<0 ||
    !Number.isSafeInteger(state.ph) || state.ph<0 || state.ph>3 ||
    typeof state.cash!=='number' || !Number.isFinite(state.cash) ||
    !(state.g===null || (typeof state.g==='object' && state.g!==null)) ||
    !Array.isArray(state.items) || !Array.isArray(state.bans))
    throw new ApiError(422,'The game save does not have a valid structure.');
  return snapshot;
}
export const GET=request=>handle(request,'GET',async()=>{
  const {user}=await authenticate(request);
  const db=await database();
  const save=await db.collection('saves').findOne({userId:user._id});
  return save?{revision:save.revision,snapshot:save.snapshot,
    updatedAt:save.updatedAt?.toISOString()}:{revision:0,snapshot:null};
});
export const PUT=request=>handle(request,'PUT',async()=>{
  const {user}=await authenticate(request);
  const body=await jsonBody(request,MAX_SNAPSHOT_BYTES+2048);
  const snapshot=checkedSnapshot(body.snapshot);
  const revision=body.revision;
  if(!Number.isSafeInteger(revision)||revision<0)
    throw new ApiError(400,'An expected save revision is required.');
  const db=await database(),saves=db.collection('saves'),now=new Date();
  if(revision===0){
    try{
      await saves.insertOne({userId:user._id,revision:1,snapshot,
        previousSnapshot:null,createdAt:now,updatedAt:now});
      return {ok:true,revision:1,updatedAt:now.toISOString()};
    } catch(error) {
      if(error.code===11000)throw new ApiError(409,'Cloud save changed on another device. Reload before saving.');
      throw error;
    }
  }
  // Atomic revision matching prevents two devices from silently overwriting
  // one another. The previous valid snapshot is retained for recovery.
  const updated=await saves.findOneAndUpdate(
    {userId:user._id,revision},
    [{$set:{previousSnapshot:'$snapshot',snapshot:{$literal:snapshot},
      revision:{$add:['$revision',1]},updatedAt:now}}],
    {returnDocument:'after',projection:{revision:1,updatedAt:1}}
  );
  if(!updated) throw new ApiError(409,'Cloud save changed on another device. Reload before saving.');
  return {ok:true,revision:updated.revision,updatedAt:now.toISOString()};
});
