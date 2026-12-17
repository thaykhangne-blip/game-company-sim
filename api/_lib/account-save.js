import { database } from './db.js';
import { cloudSaveResponse } from './save-payload.js';

// Read only the playable slot. A recovery copy can be as large as the game.
export async function accountSave(userId, gzip) {
  const db=await database();
  const save=await db.collection('saves').findOne({userId},{
    projection:{_id:0,revision:1,updatedAt:1,snapshot:1,snapshotGzip:1}
  });
  return cloudSaveResponse(save,gzip);
}
