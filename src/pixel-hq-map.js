// Grid-based isometric studio headquarters. Pure, deterministic navigation rules.
// Scene coordinates and walking state are UI-only; never stored in game saves.
const WIDTH = 14, HEIGHT = 12;
const TILE_W = 16, TILE_H = 8, ORIGIN_X = 240, ORIGIN_Y = 52;
const LOBBY_START = Object.freeze({ x: 7, y: 7 });
const ROOMS = Object.freeze([
  { id:'launch', name:'Launch-a-Game', sign:'LAUNCH', short:'DEV', tab:'dev', color:'#f2c881',
    center:[1,2], door:[3,3], unlock:'always' },
  { id:'research', name:'Research', sign:'RESEARCH', short:'R&D', tab:'research', color:'#aca7f2',
    center:[1,6], door:[3,5], unlock:'always' },
  { id:'hr', name:'Human Resources', sign:'HR / STAFF', short:'HR', tab:'training', color:'#9cd9c5',
    center:[1,10], door:[3,8], unlock:'always' },
  { id:'market', name:'Market Intelligence', sign:'MARKET', short:'MKT', tab:'market', color:'#c9db9a',
    center:[7,0], door:[7,2], unlock:'always' },
  { id:'finance', name:'Finance', sign:'FINANCE', short:'FIN', tab:'finance', color:'#ffd293',
    center:[12,1], door:[10,3], unlock:'always' },
  { id:'live', name:'Live Operations', sign:'LIVE OPS', short:'OPS', tab:'live', color:'#f8b0c3',
    center:[12,6], door:[10,5], unlock:'live' },
  { id:'social', name:'Social', sign:'SOCIAL', short:'SOC', tab:'social', color:'#9bd2f0',
    center:[12,10], door:[10,8], unlock:'always' },
  { id:'settings', name:'Settings', sign:'SETTINGS', short:'SYS', tab:'settings', color:'#bcc6db',
    center:[7,11], door:[7,9], unlock:'always' }
]);
const BLOCKED = new Set(['6,5','7,5','8,5','5,8','9,7']);
const key = (x,y) => x + ',' + y;
const inside = (x,y) => Number.isInteger(x) && Number.isInteger(y) &&
  x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
const roomFor = (x,y) => {
  if (!inside(x,y)) return null;
  if (x <= 3) return y <= 3 ? 'launch' : y <= 7 ? 'research' : 'hr';
  if (x >= 10) return y <= 3 ? 'finance' : y <= 7 ? 'live' : 'social';
  return y <= 2 ? 'market' : y >= 9 ? 'settings' : null;
};
const roomById = id => ROOMS.find(room => room.id === id) || null;
function projectTile(x,y) {
  return { x:ORIGIN_X+(x-y)*TILE_W, y:ORIGIN_Y+(x+y)*TILE_H };
}
function tileAtPixel(px,py) {
  if (!Number.isFinite(px)||!Number.isFinite(py)) return null;
  const a=(px-ORIGIN_X)/TILE_W, b=(py-ORIGIN_Y)/TILE_H;
  const x=(a+b)/2, y=(b-a)/2;
  // Find the real diamond (not an axis-aligned rectangle); preserve exact
  // door selection at room boundaries and high-DPI scaled canvas sizes.
  let match=null, distance=Infinity;
  for(let tx=Math.floor(x)-1;tx<=Math.ceil(x)+1;tx++)
    for(let ty=Math.floor(y)-1;ty<=Math.ceil(y)+1;ty++){
      if(!inside(tx,ty))continue;
      const center=projectTile(tx,ty);
      const d=Math.abs(px-center.x)/TILE_W+Math.abs(py-center.y)/TILE_H;
      if(d<=1.001&&d<distance){distance=d;match={x:tx,y:ty};}
    }
  return match;
}
function allowedStep(a,b) {
  if(!a||!b||!inside(a.x,a.y)||!inside(b.x,b.y)||
    Math.abs(a.x-b.x)+Math.abs(a.y-b.y)!==1||BLOCKED.has(key(b.x,b.y)))return false;
  const from=roomFor(a.x,a.y),to=roomFor(b.x,b.y);
  if(from===to)return true;
  // Rooms have visible partitions; players must pass through the doorway
  // into/out of the public corridor, not walk through the wall.
  if(from!==null&&to!==null)return false;
  const room=roomById(from||to);
  if(!room)return false;
  const point=from?a:b;
  return point.x===room.door[0]&&point.y===room.door[1];
}
function pathTo(start,target) {
  if(!start||!target||!inside(start.x,start.y)||!inside(target.x,target.y)||
    BLOCKED.has(key(target.x,target.y)))return null;
  if(start.x===target.x&&start.y===target.y)return [];
  const queue=[start],came=new Map([[key(start.x,start.y),null]]);
  for(let i=0;i<queue.length;i++){
    const item=queue[i];
    if(item.x===target.x&&item.y===target.y)break;
    for(const step of [[0,-1],[1,0],[0,1],[-1,0]]){
      const next={x:item.x+step[0],y:item.y+step[1]},k=key(next.x,next.y);
      if(came.has(k)||!allowedStep(item,next))continue;
      came.set(k,item);
      queue.push(next);
    }
  }
  if(!came.has(key(target.x,target.y)))return null;
  const result=[];
  for(let cur=target;cur&&!(cur.x===start.x&&cur.y===start.y);
    cur=came.get(key(cur.x,cur.y)))result.push(cur);
  return result.reverse();
}
function destinationForTile(tile){
  const id=tile&&roomFor(tile.x,tile.y);
  const room=roomById(id);
  return room ? {room, tile:{x:room.door[0],y:room.door[1]}} :
    tile ? {room:null,tile} : null;
}
export { WIDTH, HEIGHT, TILE_W, TILE_H, ORIGIN_X, ORIGIN_Y, LOBBY_START,
  ROOMS, BLOCKED, inside, roomFor, roomById, projectTile, tileAtPixel,
  allowedStep, pathTo, destinationForTile };
