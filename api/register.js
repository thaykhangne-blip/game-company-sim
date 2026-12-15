import { handle, OPTIONS, jsonBody } from './_lib/http.js';
import { register } from './_lib/auth.js';
export { OPTIONS };
export const POST=request=>handle(request,'POST',async()=>
  register(request,await jsonBody(request,2048)));
