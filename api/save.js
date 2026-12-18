import { handle, OPTIONS, ApiError, jsonBody } from './_lib/http.js';
import { accountSave, activeSlot } from './_lib/account-save.js';
import { authenticate, publicUser } from './_lib/auth.js';
import { database } from './_lib/db.js';
import { prepareSave, saveStage } from './_lib/hybrid-save.js';
import { HYBRID_VERSION } from '../src/cloud-sections.js';
import { MAX_TRANSFER_BYTES } from './_lib/save-payload.js';
export { OPTIONS };
export const GET=request=>handle(request,'GET',async()=>{
  const {user}=await authenticate(request);
  const query=new URL(request.url).searchParams;
  const save=await accountSave(user._id,query.get('format')==='gzip',query.get('sections')==='1');
  return query.has('account') ? {...save,user:publicUser(user)} : save;
});
export const PUT=request=>handle(request,'PUT',async()=>{
  const {user}=await authenticate(request);
  const body=await jsonBody(request,MAX_TRANSFER_BYTES+2048);
  const revision=body.revision;
  if(!Number.isSafeInteger(revision)||revision<0)
    throw new ApiError(400,'An expected save revision is required.');
  const db=await database(),saves=db.collection('saves'),now=new Date();
  let base=null;
  if(Object.hasOwn(body,'deltaGzip')){
    if(!revision)throw new ApiError(422,'A new account needs a complete save.');
    base=await saves.findOne({userId:user._id,revision},{projection:activeSlot});
    if(!base)throw new ApiError(409,'Cloud save changed on another device. Reload before saving.');
  }
  const prepared=prepareSave(body,base);
  if(revision===0){
    try{
      await saves.insertOne({userId:user._id,revision:1,...prepared.payload,
        previousSnapshot:null,previousSnapshotGzip:null,previousHybrid:null,createdAt:now,updatedAt:now});
      return {ok:true,hybridVersion:HYBRID_VERSION,revision:1,updatedAt:now.toISOString()};
    } catch(error) {
      if(error.code===11000)throw new ApiError(409,'Cloud save changed on another device. Reload before saving.');
      throw error;
    }
  }
  // Atomic revision matching prevents two devices from silently overwriting
  // one another. The previous valid snapshot is retained for recovery.
  const updated=await saves.findOneAndUpdate(
    {userId:user._id,revision},
    [saveStage(prepared,now)],
    {returnDocument:'after',projection:{revision:1,updatedAt:1}}
  );
  if(!updated) throw new ApiError(409,'Cloud save changed on another device. Reload before saving.');
  return {ok:true,hybridVersion:HYBRID_VERSION,revision:updated.revision,updatedAt:now.toISOString()};
});
