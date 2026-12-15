import { handle, OPTIONS } from './_lib/http.js';
import { logout } from './_lib/auth.js';
export { OPTIONS };
export const POST=request=>handle(request,'POST',()=>logout(request));
