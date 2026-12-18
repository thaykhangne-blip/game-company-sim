import { createHash, randomBytes, scrypt as rawScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError } from './http.js';
import { accountSave } from './account-save.js';
import { database } from './db.js';
const scrypt = promisify(rawScrypt);
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const sha256 = value => createHash('sha256').update(value).digest('hex');
export const emailAddress = value => typeof value === 'string' &&
  value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ?
  value.trim().toLowerCase() : null;
export function passwordValid(value) {
  return typeof value === 'string' && value.length >= 8 &&
    Buffer.byteLength(value,'utf8') <= 256;
}
function nameValid(value) {
  return typeof value === 'string' && value.trim().length >= 2 &&
    value.trim().length <= 30 && !/[\u0000-\u001f<>]/.test(value);
}
export async function passwordHash(password,salt=randomBytes(16).toString('base64url')) {
  const key=await scrypt(password,Buffer.from(salt,'base64url'),32,SCRYPT_OPTIONS);
  return 'scrypt-15-8-3:' + salt + ':' + key.toString('base64url');
}
export async function passwordMatches(password,stored) {
  if (typeof stored !== 'string') return false;
  const parts=stored.split(':');
  if (parts.length!==3 || parts[0]!=='scrypt-15-8-3') return false;
  try {
    const key=Buffer.from(parts[2],'base64url');
    if(key.length!==32) return false;
    const actual=await scrypt(password,Buffer.from(parts[1],'base64url'),32,SCRYPT_OPTIONS);
    return timingSafeEqual(key,actual);
  } catch { return false; }
}
export const publicUser=user=>({id:String(user._id),email:user.email,name:user.name});
async function rateLimit(request,kind,identity,max,windowSeconds) {
  const db=await database();
  // Vercel supplies the forwarding IP. Hash it rather than storing raw IP addresses.
  const ip=(request.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,80);
  const bucket=Math.floor(Date.now()/(windowSeconds*1000));
  const key=sha256(kind+':'+identity+':'+ip+':'+bucket);
  const result=await db.collection('auth_limits').findOneAndUpdate(
    {_id:key},{$inc:{count:1},$setOnInsert:{
      expiresAt:new Date((bucket+1)*windowSeconds*1000+3600000)
    }},{upsert:true,returnDocument:'after'});
  if (result.count > max) throw new ApiError(429,'Too many attempts. Try again later.');
}
async function issueSession(user) {
  const db=await database();
  const token=randomBytes(32).toString('base64url');
  const expiresAt=new Date(Date.now()+SESSION_AGE_MS);
  await db.collection('sessions').insertOne({
    userId:user._id,tokenHash:sha256(token),createdAt:new Date(),expiresAt
  });
  return {user:publicUser(user),token,expiresAt:expiresAt.toISOString()};
}
export async function register(request,input) {
  const email=emailAddress(input.email);
  if (!email || !passwordValid(input.password) || !nameValid(input.name))
    throw new ApiError(400,'Use a valid email, a 2–30 character name and a password of at least 8 characters.');
  await rateLimit(request,'register',email,5,3600);
  const db=await database();
  const user={email,name:input.name.trim(),passwordHash:await passwordHash(input.password),
    createdAt:new Date()};
  try {const inserted=await db.collection('users').insertOne(user);user._id=inserted.insertedId;}
  catch(error) {
    if (error.code===11000) throw new ApiError(409,'That email is already registered.');
    throw error;
  }
  const result=await issueSession(user);
  if(input.includeSave===true) result.save={revision:0,snapshot:null};
  return result;
}
export async function login(request,input) {
  const email=emailAddress(input.email);
  if (!email || typeof input.password!=='string' ||
      Buffer.byteLength(input.password,'utf8')>256)
    throw new ApiError(401,'Invalid email or password.');
  await rateLimit(request,'login',email,12,15*60);
  const db=await database();
  const user=await db.collection('users').findOne({email});
  // Always perform a slow hash for unknown accounts, avoiding a fast user-existence oracle.
  const dummy='scrypt-15-8-3:AAAAAAAAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const valid=await passwordMatches(input.password,user?.passwordHash||dummy);
  if (!valid || !user) throw new ApiError(401,'Invalid email or password.');
  if(input.includeSave!==true)return issueSession(user);
  const [result,save]=await Promise.all([issueSession(user),accountSave(user._id,true,input.sections===1)]);
  return {...result,save};
}
export async function authenticate(request) {
  const auth=request.headers.get('authorization') || '';
  if (!/^Bearer [A-Za-z0-9_-]{43}$/.test(auth))
    throw new ApiError(401,'Sign in to access your cloud save.');
  const token=auth.slice(7),db=await database();
  const session=await db.collection('sessions').findOne({
    tokenHash:sha256(token),expiresAt:{$gt:new Date()}
  });
  if(!session)throw new ApiError(401,'Your session has expired. Sign in again.');
  const user=await db.collection('users').findOne({_id:session.userId},
    {projection:{_id:1,name:1,email:1}});
  if(!user) throw new ApiError(401,'Account no longer available.');
  return {user,session,tokenHash:sha256(token)};
}
export async function sessionInfo(request) {
  const {user}=await authenticate(request);
  return {user:publicUser(user)};
}
export async function logout(request) {
  const {tokenHash}=await authenticate(request);
  await (await database()).collection('sessions').deleteOne({tokenHash});
  return {ok:true};
}
