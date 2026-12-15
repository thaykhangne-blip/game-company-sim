import { MongoClient } from 'mongodb';
import { ApiError } from './http.js';
let dbPromise;
export function database() {
  if (!process.env.MONGODB_URI)
    throw new ApiError(503,'Database is not configured.');
  if (!dbPromise) dbPromise=(async()=>{
    const client=new MongoClient(process.env.MONGODB_URI,{
      serverSelectionTimeoutMS:6500,maxPoolSize:10,minPoolSize:0
    });
    try {
      await client.connect();
      const db=client.db(process.env.MONGODB_DB || 'game_company_sim');
      await Promise.all([
        db.collection('users').createIndex({email:1},{unique:true}),
        db.collection('sessions').createIndex({tokenHash:1},{unique:true}),
        db.collection('sessions').createIndex({expiresAt:1},{expireAfterSeconds:0}),
        db.collection('saves').createIndex({userId:1},{unique:true}),
        db.collection('auth_limits').createIndex({expiresAt:1},{expireAfterSeconds:0})
      ]);
      return db;
    } catch(error) { await client.close().catch(()=>{}); throw error; }
  })().catch(error=>{dbPromise=null;throw error;});
  return dbPromise;
}
