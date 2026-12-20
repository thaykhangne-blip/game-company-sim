import { studioKey, gameFields } from './portfolio-state.js';
// Shared, versioned layout for the browser and the save API. Section names are
// generated here. A patch never contains a MongoDB update or a database path.
export const HYBRID_VERSION = 1;
const nested = new Set(['finance','playerEconomy','gachaPulls']);
const histories = new Map([
  ['finance/entries',['id',64]], ['posts',['id',16]],
  ['playerEconomy/history',['day',7]], ['gachaPulls/history',['day',7]], ['reviews',['id',32]]
]);
const live = new Set(['cash','d','ph','mau','sat','hype','settings','rs','drev','act','wr','lr','lc',
  'updateBoost','iid','bid','updateId','improvementId','gachaPulls/wallets','gachaPulls/byBanner',
  'gachaPulls/totals','playerEconomy/wallets','finance/years','finance/revenueDays','finance/gameSalesDays','bans','liveAnalytics',
  'staff','market','endgame','employeeWellbeing']);
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
function check(ok) {
  if (!ok) throw new Error('Invalid save section.');
}
function safeName(key) {
  check(typeof key==='string' && /^[a-zA-Z_][a-zA-Z_0-9-]{0,95}$/.test(key) &&
    !['__proto__','prototype','constructor'].includes(key));
  return key;
}

export function isLiveField(key, value) {
  if (key.startsWith('second/')) key=key.slice(7);
  if (key.startsWith('@') || live.has(key)) return true;
  return !key.includes('#') && JSON.stringify(value).length < 1600;
}

// Keep record order and the exact JSON key order, including optional legacy
// fields. Rolling histories change at the ends instead of shifting every row.
// Use stable per-game keys, regardless of which workspace was last open.
// Keep the exact original root order for the cloud snapshot checksum.
export function splitSave(state) {
  if (!state?.otherGame) return splitRecord(state);
  check(object(state.otherGame) && [1,2].includes(state.gameId));
  const studio=Object.fromEntries(Object.entries(state).filter(([key])=>studioKey(key)));
  const current=gameFields(state), other=state.otherGame;
  const [first,second]=state.gameId===1 ? [current,other] : [other,current];
  const parts=splitRecord({...studio,...first});
  for (const [key,value] of Object.entries(splitRecord(second))) parts['second/'+key]=value;
  parts['@portfolio']=[state.gameId,Object.keys(state)];
  return parts;
}

function splitRecord(state) {
  check(object(state));
  const parts=Object.create(null), layout=[], buckets=Object.create(null);
  function add(key,value) {
    const range=histories.get(key);
    if (range && Array.isArray(value) && value.every(row=>Number.isSafeInteger(row?.[range[0]]))) {
      const groups=new Map();
      let last;
      for (const row of value) {
        const id=key+'#'+Math.floor(row[range[0]]/range[1]);
        if (last!==id && groups.has(id)) { parts[key]=value;return; }
        if (last!==id) groups.set(id,[]);
        groups.get(id).push(row);
        last=id;
      }
      if (groups.size<=256) {
        buckets[key]=[...groups.keys()];
        for (const [id,rows] of groups) parts[id]=rows;
        return;
      }
    }
    parts[key]=value;
  }
  for (const [key,value] of Object.entries(state)) {
    safeName(key);
    if (nested.has(key) && object(value)) {
      layout.push([key,Object.keys(value)]);
      for (const [child,data] of Object.entries(value)) add(key+'/'+safeName(child),data);
    } else {
      layout.push(key);
      add(key,value);
    }
  }
  check(Object.keys(parts).length<=2048);
  parts['@layout']=layout;
  parts['@buckets']=buckets;
  return parts;
}

export function assembleSave(parts) {
  if (!Object.hasOwn(parts,'@portfolio')) return assembleRecord(parts);
  const marker=parts['@portfolio'];
  check(Array.isArray(marker) && [1,2].includes(marker[0]) && Array.isArray(marker[1]));
  const first=Object.create(null), second=Object.create(null);
  for (const [key,value] of Object.entries(parts)) {
    if (key.startsWith('second/')) second[key.slice(7)]=value;
    else if (key!=='@portfolio') first[key]=value;
  }
  const root=assembleRecord(first), next=assembleRecord(second);
  check(root.gameId===1 && next.gameId===2 && !Object.keys(next).some(studioKey));
  const studio=Object.fromEntries(Object.entries(root).filter(([key])=>studioKey(key)));
  const all=marker[0]===1 ? {...root,otherGame:next} :
    {...studio,...next,otherGame:gameFields(root)};
  const keys=marker[1];
  check(keys.length===Object.keys(all).length && new Set(keys).size===keys.length);
  return Object.fromEntries(keys.map(key=>{
    check(Object.hasOwn(all,safeName(key)));
    return [key,all[key]];
  }));
}

function assembleRecord(parts) {
  const remaining=new Set(Object.keys(parts));
  function take(key) {
    check(remaining.delete(key));
    return parts[key];
  }
  const layout=take('@layout'), buckets=take('@buckets');
  check(Array.isArray(layout) && object(buckets));
  function read(key) {
    if (!Object.hasOwn(buckets,key)) return take(key);
    check(histories.has(key) && Array.isArray(buckets[key]));
    return buckets[key].flatMap(id=>{
      check(typeof id==='string' && id.startsWith(key+'#'));
      const rows=take(id);
      check(Array.isArray(rows));
      return rows;
    });
  }
  const state=Object.fromEntries(layout.map(entry=>{
    if (typeof entry==='string') return [safeName(entry),read(entry)];
    check(Array.isArray(entry) && entry.length===2 && nested.has(entry[0]) && Array.isArray(entry[1]));
    const [key,children]=entry;
    return [key,Object.fromEntries(children.map(k=>[safeName(k),read(key+'/'+k)]))];
  }));
  check(remaining.size===0);
  return state;
}

// [value] assigns a value (including null). A dictionary edits its children,
// with a bare null for removed keys. Preserve JSON order for checksums.
function edits(before,after,depth=0) {
  if (before===after) return null;
  if (!before || !after || typeof before!=='object' || typeof after!=='object' ||
      Array.isArray(before)!==Array.isArray(after) || depth>=32) return [after];
  const keys=Object.keys(after), old=Object.keys(before);
  const changed=Object.create(null);
  if (old.length!==keys.length || keys.some((key,i)=>key!==old[i])) {
    if (Array.isArray(before)) return [after];
    const merged=Object.keys({...before,...after}).filter(k=>Object.hasOwn(after,k));
    if (keys.some((key,i)=>key!==merged[i])) return [after];
    for (const key of old) if (!Object.hasOwn(after,key)) changed[key]=null;
  }
  for (const key of keys) {
    const item=Object.hasOwn(before,key) ? edits(before[key],after[key],depth+1) : [after[key]];
    if (item) changed[key]=item;
  }
  return Object.keys(changed).length ? changed : null;
}

export function diffSave(before,after) {
  const base=splitSave(before), current=splitSave(after);
  const set=Object.create(null);
  for (const [key,value] of Object.entries(current)) {
    if (isLiveField(key,value)) {
      const patch=edits(base[key],value);
      if (patch) set[key]=patch;
    } else if (JSON.stringify(base[key])!==JSON.stringify(value)) set[key]=[value];
  }
  return {set,remove:Object.keys(base).filter(key=>!Object.hasOwn(current,key))};
}

function apply(value,patch,depth=0) {
  if (Array.isArray(patch)) {
    check(patch.length===1);
    return patch[0];
  }
  check(depth<32 && object(patch) && value!==null && typeof value==='object');
  const copy=Array.isArray(value)?value.slice():{...value};
  for (const [key,change] of Object.entries(patch)) {
    const exists=Object.hasOwn(value,key);
    if (Array.isArray(value)) check(exists && key!=='length' && change!==null);
    if (change===null) { check(exists);delete copy[key];continue; }
    const next=apply(exists ? value[key] : undefined,change,depth+1);
    Object.defineProperty(copy,key,{value:next,enumerable:true,configurable:true,writable:true});
  }
  return copy;
}

export function applySaveDelta(base,delta) {
  check(object(delta) && object(delta.set) && Array.isArray(delta.remove));
  const parts=Object.assign(Object.create(null),base);
  for (const key of delta.remove) {
    check(typeof key==='string' && Object.hasOwn(parts,key) && !Object.hasOwn(delta.set,key));
    delete parts[key];
  }
  for (const [key,change] of Object.entries(delta.set)) parts[key]=apply(parts[key],change);
  return assembleSave(parts);
}
