import { handle, OPTIONS } from './_lib/http.js';
import { sessionInfo } from './_lib/auth.js';
export { OPTIONS };
export const GET=request=>handle(request,'GET',()=>sessionInfo(request));
