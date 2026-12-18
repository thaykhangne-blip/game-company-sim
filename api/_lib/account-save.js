import { database } from './db.js';
import { cloudSaveResponse } from './save-payload.js';
import { hybridResponse } from './hybrid-save.js';
import { HYBRID_VERSION } from '../../src/cloud-sections.js';

// Never fetch the recovery slot or credentials into an account response.
export const activeSlot={_id:0,revision:1,updatedAt:1,snapshot:1,snapshotGzip:1,hybrid:1};
export async function accountSave(userId, gzip, sections=false) {
  const db=await database();
  const save=await db.collection('saves').findOne({userId},{projection:activeSlot});
  const result=save?.hybrid ? {revision:save.revision,updatedAt:save.updatedAt?.toISOString(),
    ...hybridResponse(save.hybrid,sections,gzip)} : cloudSaveResponse(save,gzip);
  if (sections) result.hybridVersion=HYBRID_VERSION;
  return result;
}
