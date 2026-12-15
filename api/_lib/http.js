// Only these endpoints run on Vercel. The game itself stays static on GitHub Pages.
const DEFAULT_ORIGINS = ['https://thaykhangne-blip.github.io',
  'https://gachasim.vercel.app',
  'https://game-company-sim-vercel.vercel.app'];
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function allowedOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const configured = (process.env.GCS_ALLOWED_ORIGINS || '').split(',')
    .map(value => value.trim()).filter(Boolean);
  const ownOrigin = new URL(request.url).origin;
  return [...DEFAULT_ORIGINS,...configured,ownOrigin].includes(origin) ? origin : false;
}
export function response(request, value, status = 200) {
  const origin = allowedOrigin(request);
  const headers = { 'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer', 'Vary':'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(value),{ status, headers });
}
export function OPTIONS(request) {
  if (allowedOrigin(request) === false)
    return response(request,{error:'Origin not permitted.'},403);
  const origin = allowedOrigin(request);
  const headers = { 'Vary':'Origin','Cache-Control':'no-store',
    'Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type, Authorization',
    'Access-Control-Max-Age':'600' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(null,{ status:204, headers });
}
export async function handle(request, expectedMethod, action) {
  if (allowedOrigin(request) === false)
    return response(request,{error:'Origin not permitted.'},403);
  if (request.method !== expectedMethod)
    return response(request,{error:'Method not allowed.'},405);
  try { return response(request, await action(),200); }
  catch (error) {
    if (error instanceof ApiError) return response(request,{error:error.message},error.status);
    // Never return MongoDB connection errors, secrets or stack traces to clients.
    console.error('Game API request failed:',error?.name || 'Error');
    return response(request,{error:'Service temporarily unavailable.'},503);
  }
}
export async function jsonBody(request,maxBytes=1024) {
  const bytes = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(bytes) && bytes > maxBytes)
    throw new ApiError(413,'Request too large.');
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    throw new ApiError(415,'Expected JSON.');
  let text;
  try { text = await request.text(); }
  catch { throw new ApiError(400,'Unable to read request.'); }
  if (Buffer.byteLength(text,'utf8') > maxBytes) throw new ApiError(413,'Request too large.');
  try {
    const parsed=JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      throw new Error('Not an object');
    return parsed;
  } catch { throw new ApiError(400,'Invalid JSON body.'); }
}
