import { handle, OPTIONS, jsonBody } from './_lib/http.js';
import { login } from './_lib/auth.js';
export { OPTIONS };
export const POST=request=>handle(request,'POST',async()=>
  login(request,await jsonBody(request,2048)));
