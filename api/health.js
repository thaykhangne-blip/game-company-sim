import { handle, OPTIONS } from './_lib/http.js';
import { database } from './_lib/db.js';
export { OPTIONS };
export const GET=request=>handle(request,'GET',async()=>{
  await (await database()).command({ping:1});
  return {ok:true,database:'ready'};
});
