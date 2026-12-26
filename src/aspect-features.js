// One permanent feature per former aspect choice. The original option IDs
// identify the same work in old saves, even where the player-facing name has
// changed. A more expensive choice never replaces an unrelated cheaper one.
import { advancedChoices } from './advanced-aspect-features.js';
import { STAGE_DESIGNS } from './design-catalog.js';

const tracks={
  gameplay:[
    ['Combat modes',['Action combat','Turn-based combat','Tactical grid','Auto battle','Elemental combos','Rhythm combos']],
    ['Practice & trials',['Combat sandbox','Trial mission','First-hour challenges','Character trial room','Performance benchmark','Playable demo']],
    ['Progression',['Team synergy paths','Alternate builds','Weapon mastery','Gear refinement','Catch-up rewards','Collection milestones']],
    ['Activities',['Solo campaign','Co-op encounters','Asynchronous challenges','Rotating bosses','Open exploration','Ranked ladder']],
    ['Difficulty & balance',['Difficulty presets','Combat assists','Level sync','Featured hero trials','Beginner mode','Endgame practice arena']]
  ],
  story:[
    ['Worldbuilding',['Fantasy kingdoms','Space frontier','Urban mysteries','Mythic generations','Rival factions','Character anthology']],
    ['Story arcs',['Linear campaign','Branching hero arcs','Episodic arcs','Ensemble cast','Seasonal mysteries','Banner vignettes']],
    ['Quest types',['Main quest chain','Bond episodes','World sidequests','Choice-driven quests','Faction contracts','Repeatable missions']],
    ['Dialogue & scenes',['Portrait dialogue','Cinematic scenes','Interactive dialogue','Voiced narration','Skip, backlog & recap','Ambient dialogue']],
    ['Story tools',['Story timeline','Multilingual glossary','Chapter bookmarks','Character profiles','Key scene replays','Lore glossary']]
  ],
  art:[
    ['Visual styles',['Anime illustrations','Painterly backdrops','Stylized 3D','Pixel art','Fashion illustrations','Minimalist UI']],
    ['Concept gallery',['Character turnarounds','Silhouette sketches','Environment gallery','Costume studies','Expression sheets','Art boards']],
    ['Assets',['2D sprites','Detailed 3D models','Hybrid 2D and 3D','Detailed scenery','Character close-ups','Modular props']],
    ['Animation & effects',['Skeletal animation','Ultimate cut-ins','Attack telegraphs','Idle animations','Hand-drawn effects','Shared particle effects']],
    ['Asset delivery',['Texture atlases','Seamless scene streaming','Adaptive detail','Cached hero previews','High-resolution textures','Compact asset packs']]
  ],
  audio:[
    ['Soundtracks',['Ambient score','Orchestral score','Electronic score','Hero themes','Regional themes','Music library']],
    ['Music in play',['Exploration loops','Combat intensity layers','Hero singles','Story suite','Boss phase transitions','Alternate arrangements']],
    ['Sound effects',['Combat sounds','Weapon signatures','Environmental foley','Combat audio cues','Reward jingles','Interface sound bank']],
    ['Playback',['Stereo downmix','Positional effects','Seamless transitions','Voice priority','Custom audio presets','Interaction cues']],
    ['Listening modes',['Volume normalization','Device presets','Audio accessibility','Hero showcase mix','Low-fatigue mode','Balanced mix']]
  ],
  tech:[
    ['Online services',['Home server','Regional services','Managed hosting','Automatic failover','Purchase services','Single-server mode']],
    ['Player systems',['Inventory sorting','Account recovery','Combat replay data','Collection previews','Equipment comparison','Quick sign-in']],
    ['Server capacity',['Reserved capacity','Regional server pools','Elastic scaling','Banner surge capacity','Backup servers','Overflow queue']],
    ['Performance',['Stable frame times','Low-end mobile mode','Battery saver','High-refresh input','Instant banner previews','Faster loading']],
    ['Reliability',['Crash recovery','Long-session stability','Crowded zone support','Purchase recovery','Account protection','Startup diagnostics']]
  ],
  comm:[
    ['Player feedback',['In-game surveys','Beginner feedback','Veteran player panel','Collector polls','Regional feedback','Trend polls']],
    ['Community spaces',['Official forum','Moderated chat','Creator guides','Community bulletin','Character fan clubs','Announcement channel']],
    ['Player support',['Ticket queue','Searchable help','Human support','Purchase help desk','Multilingual support','Quick replies']],
    ['News & media',['Gameplay trailers','Creator previews','Developer diaries','Character reveals','Release guides','Teaser clips']],
    ['Community care',['Launch FAQ','Moderation tools','Response tracking','Banner explainers','Incident updates','Scheduled notices']]
  ]
};

const topics=Object.entries(tracks).flatMap(([group,rows])=>rows.map(([title,names],index)=>{
  const key=group+':'+index;
  const choices=STAGE_DESIGNS[key].options.map((option,i)=>({option,name:names[i]}))
    .sort((a,b)=>a.option.cost-b.option.cost || a.option.work-b.option.work);
  const path='aspect-'+group+'-'+(index+1);
  const features=choices.flatMap(({option,name},i)=>{
    const researchTier=Math.max(0,i-2);
    const extra=researchTier?advancedChoices[group][index][researchTier-1]:[];
    return [name,...extra].map((label,slot)=>({
      id:slot?path+'-t'+researchTier+'-'+slot:'aspect-'+group+'-'+option.id,
      group,name:label,description:title,aspectTrack:key,level:i+1,researchTier,slot,
      cost:10000+i*4000+slot*1000,need:14+i*5+slot,points:(55+15*i+slot*4)/100,bonus:3
    }));
  });
  return {key,group,title,features,path};
}));
export const aspectGroups=topics;
// Keep the original catalog indices for older saves.
export const aspectFeatures=topics.flatMap(topic=>topic.features)
  .sort((a,b)=>a.slot-b.slot);
const byId=new Map(aspectFeatures.map(item=>[item.id,item]));
export const aspectFeature=id=>byId.get(id);
export const aspectTracks=group=>topics.filter(row=>row.group===group);

export function aspectSelections(ids,group) {
  return (ids||[]).map(aspectFeature).filter(item=>item && item.group===group);
}

// Integration grows with the number of systems already built in the area.
// The sum is independent of click order. Existing purchases never get repriced.
export function aspectPrice(item,prior) {
  return {cost:item.cost+2000*prior,need:item.need+2*prior};
}
export function aspectTotals(items) {
  let cost=0,work=0;
  items.forEach((item,index)=>{
    const quote=aspectPrice(item,index);
    cost+=quote.cost;
    work+=quote.need;
  });
  return {cost,work};
}
export function builtAspectCount(state,group) {
  let count=aspectSelections(state.launchFeatures,group).length;
  for(const row of state.updates||[])if(aspectFeature(row.featureId)?.group===group)count++;
  return count;
}

// Each feature closes a share of the distance to 5. Round once per release,
// so rearranging the package cannot improve the result.
export function aspectScore(base,items) {
  if(!items.length)return base;
  const gap=items.reduce((left,item)=>left*(1-item.points/5),5-base);
  return Number((5-gap).toFixed(2));
}
export function plannedAspectFeatures(state,plan,group) {
  const keys=new Set(plan?.contentKeys);
  return (state.updates||[]).filter(row=>!row.done && keys.has('u:'+row.id))
    .map(row=>aspectFeature(row.featureId)).filter(item=>item?.group===group);
}
export function applyAspectFeatures(state,items) {
  const gains={};
  for(const group of new Set(items.map(item=>item.group))){
    const base=state.q[group]??0;
    const value=aspectScore(base,items.filter(item=>item.group===group));
    state.q[group]=value;
    gains[group]=Number((value-base).toFixed(2));
  }
  return gains;
}
