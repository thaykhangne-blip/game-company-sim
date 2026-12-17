import { handle, OPTIONS, ApiError, jsonBody } from './_lib/http.js';
import { accountSave } from './_lib/account-save.js';
import { authenticate, publicUser } from './_lib/auth.js';
import { database } from './_lib/db.js';
import { checkedSavePayload, MAX_TRANSFER_BYTES } from './_lib/save-payload.js';
export { OPTIONS };
export const GET=request=>handle(request,'GET',async()=>{
  const {user}=await authenticate(request);
  const query=new URL(request.url).searchParams;
  const save=await accountSave(user._id,query.get('format')==='gzip');
  return query.has('account') ? {...save,user:publicUser(user)} : save;
});
export const PUT=request=>handle(request,'PUT',async()=>{
  const {user}=await authenticate(request);
  const body=await jsonBody(request,MAX_TRANSFER_BYTES+2048);
  const payload=checkedSavePayload(body);
  const revision=body.revision;
  if(!Number.isSafeInteger(revision)||revision<0)
    throw new ApiError(400,'An expected save revision is required.');
  const db=await database(),saves=db.collection('saves'),now=new Date();
  if(revision===0){
    try{
      await saves.insertOne({userId:user._id,revision:1,...payload,
        previousSnapshot:null,previousSnapshotGzip:null,createdAt:now,updatedAt:now});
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
    [{$set:{previousSnapshot:{$ifNull:['$snapshot',null]},
      previousSnapshotGzip:{$ifNull:['$snapshotGzip',null]},
      snapshot:{$literal:payload.snapshot},
      snapshotGzip:{$literal:payload.snapshotGzip},
      revision:{$add:['$revision',1]},updatedAt:now}}],
    {returnDocument:'after',projection:{revision:1,updatedAt:1}}
  );
  if(!updated) throw new ApiError(409,'Cloud save changed on another device. Reload before saving.');
  return {ok:true,revision:updated.revision,updatedAt:now.toISOString()};
});
