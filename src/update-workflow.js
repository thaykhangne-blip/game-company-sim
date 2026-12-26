// Approved targets are distinct from mandatory version rules. Only work
// actually attached to this update counts, including finished commissions.
export function updateAssignments(state,plan) {
  const counts={features:0,patches:0,characters:0,weapons:0,characters4:0,weapons4:0,
    events:0,improvements:0,cosmetics:0,endgame:plan.endgameRotationId?1:0};
  const keys=new Set(plan.contentKeys);
  const types={feature:'features',patch:'patches',event:'events',cosmetic:'cosmetics',improvement:'improvements'};
  const roster={'5c':'characters','5w':'weapons','4c':'characters4','4w':'weapons4'};
  for(const row of state.updates||[]){
    if(keys.has('u:'+row.id) && Object.hasOwn(types,row.type))counts[types[row.type]]++;
  }
  for(const item of state.items||[]){
    if(keys.has('r:'+item.id) && Object.hasOwn(roster,item.t))counts[roster[item.t]]++;
  }
  for(const key of keys)if(key.startsWith('improvement:'))counts.improvements++;
  return counts;
}

const categories=[
  ['features','Features','features'],['patches','Quality patches','features'],
  ['characters','5★ characters','roster'],['weapons','5★ weapons','roster'],
  ['characters4','4★ character','roster'],['weapons4','4★ weapon','roster'],
  ['events','Events','events'],['improvements','Improvements','improvements'],
  ['cosmetics','Cosmetics','cosmetics'],['endgame','End-game','endgame']
];

// Marketing, promotion bookings and banner dates can still be handled after
// the production lock. A bug-fix ceiling is a limit, not a minimum.
export function productionShortfalls(state,plan) {
  if(plan?.status!=='draft' || plan.executive?.status!=='approved')return [];
  const {targets,goals,rosterExtras}=plan.executive.directives;
  const counts=updateAssignments(state,plan);
  return categories.flatMap(([key,label,tab])=>{
    const target=targets[key]??Number(rosterExtras?.[key]||goals?.[key]||0);
    return counts[key]<target?[{key,label,tab,count:counts[key],target}]:[];
  });
}
