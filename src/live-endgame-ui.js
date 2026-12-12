import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { researchStatus } from './research.js';
import { pendingReleasePlan } from './release-planning.js';
import { ENDGAME_MODES, ENEMY_MODIFIERS, TEAM_BLESSINGS, ROSTER_RULES, REWARD_TIERS,
  activeEndgame, endgameForPlan, endgameProgress, previewEndgame,
  beginEndgameRotation, addEndgameMode, tuneEndgameMode, tuneEndgameRewards,
  removeEndgameMode, skipEndgameRotation } from './live-endgame.js';
import { R, hud } from './ui.js';

const choice = (options,value) => options.map(([id,label]) => '<option value="' + id + '"' +
  (id === value ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
const setting = (label,html) => '<label class="endgame-setting"><span>' + label +
  '</span>' + html + '</label>';
const select = (id,field,options,value,locked) => '<select data-endgame-field="' + field +
  '" onchange="changeEndgameMode(\'' + id + '\',\'' + field + '\',this.value)"' +
  (locked ? ' disabled' : '') + '>' + choice(options,value) + '</select>';
function modeCard(state,mode,editable,rotationId) {
  const catalog = ENDGAME_MODES.find(row => row.id === mode.type);
  const metrics = previewEndgame(state,{ modes:[mode],rewardTier:'standard' }).modes[0];
  const locked = !editable;
  const hpOptions = Array.from({length:17},(_,i)=>[String(60+i*10),(60+i*10)+'%']);
  const stageOptions = Array.from({length:10},(_,i)=>[String(i+3),String(i+3)]);
  const teamOptions = [1,2,3].map(n=>[String(n),n+' squad'+(n>1?'s':'')]);
  return '<article class="c endgame-mode-card" data-endgame-mode="' + mode.type + '">' +
    '<div class="workspace-header"><div><h4>' + catalog.icon + ' ' + esc(catalog.name) + '</h4>' +
    '<p class="mu">' + esc(catalog.description) + '</p></div>' +
    '<span class="research-status">' + esc(metrics.verdict) + '</span></div>' +
    '<div class="endgame-settings">' +
    setting('Enemy HP',select(mode.type,'enemyHp',hpOptions,String(mode.enemyHp),locked)) +
    setting('Encounters / floors',select(mode.type,'stages',stageOptions,String(mode.stages),locked)) +
    setting('Required squads',select(mode.type,'teams',teamOptions,String(mode.teams),locked)) +
    setting('Scoring objective',select(mode.type,'objective',catalog.objectives,mode.objective,locked)) +
    setting('Enemy modifier',select(mode.type,'affix',ENEMY_MODIFIERS,mode.affix,locked)) +
    setting('Season blessing',select(mode.type,'blessing',TEAM_BLESSINGS,mode.blessing,locked)) +
    setting('Roster condition',select(mode.type,'rosterRule',ROSTER_RULES,mode.rosterRule,locked)) +
    '</div><div class="endgame-feedback"><div><small>Predicted clear rate</small><strong>' +
    metrics.clearRate + '%</strong></div><div><small>Target clear rate</small><strong>' +
    metrics.target + '%</strong></div><div><small>Mode reception</small><strong class="' +
    (metrics.satisfaction < 0 ? 'bad' : 'ok') + '">' +
    (metrics.satisfaction > 0 ? '+' : '') + metrics.satisfaction.toFixed(2) + '</strong></div></div>' +
    '<p class="mu"><b>Player feedback:</b> ' + esc(metrics.complaint) + '</p>' +
    '<p class="mu"><b>Advisor suggestion:</b> ' + esc(metrics.recommendation) + '</p>' +
    (editable && rotationId && state.endgame.rotations.find(row=>row.id===rotationId)?.modes.length>1 ?
      '<button class="bt" onclick="removeEndgameModeUI(\'' + mode.type + '\')">Remove this mode</button>' : '') +
    '</article>';
}
function endgameScreen(state=runtime.S) {
  if (state.ph!==3) return '<section class="c empty-state"><h3>End-game unlocks after launch</h3></section>';
  const research = researchStatus(state,'endgame-operations');
  if (!research.unlocked) return '<section class="c empty-state"><h3>🔒 End-game Operations</h3>' +
    '<p>Research End-game Operations (' + research.cost + ' RP) to develop rotating challenges, tune enemies and follow player clear rates.</p>' +
    '<p class="mu">' + esc(research.reason || '') + '</p>' +
    '<button class="bt on" onclick="selectTrainingTab(\'research\')">Open Research</button></section>';
  const plan = pendingReleasePlan(state);
  const rotation = plan ? endgameForPlan(state,plan) : null;
  const progress = rotation ? endgameProgress(state,plan) : null;
  const active = activeEndgame(state);
  const current = rotation || active;
  const editable = !!rotation && plan?.status==='draft' && plan?.qa?.status==='idle';
  const prediction = previewEndgame(state,current);
  const overview = '<section class="c endgame-overview"><div class="workspace-header"><div>' +
    '<h3>End-game Content</h3><p class="mu">Challenges and player feedback</p></div>' +
    '<span class="research-status">' + (active ? 'Live since v' + esc(active.version) : 'No published rotation') + '</span></div>' +
    '<div class="endgame-feedback"><div><small>Active players (est.)</small><strong>' +
    prediction.participation.toLocaleString() + '</strong></div><div><small>Avg. clear rate</small><strong>' +
    prediction.averageClearRate + '%</strong></div><div><small>Satisfaction pressure</small><strong class="' +
    (prediction.satisfactionDelta < 0 ? 'bad' : 'ok') + '">' +
    (prediction.satisfactionDelta > 0 ? '+' : '') + prediction.satisfactionDelta.toFixed(2) +
    '</strong></div></div>' +
    '<p class="mu">' + esc(prediction.verdict) + '. Adjust difficulty and rewards to keep players engaged.</p></section>';
  const message = state.ui?.endgameMessage ? '<p class="mu" role="status">' + esc(state.ui.endgameMessage) + '</p>' : '';
  const production = progress?.rotation ? '<div class="live-work-list endgame-work-list">' +
    '<div class="live-work-progress-card endgame-production-progress" data-live-work-key="endgame:' +
    progress.rotation.id + '" data-endgame-progress="' + progress.percent + '">' +
    '<div class="endgame-production-progress-inner">' +
    '<span class="live-work-row-head"><b>' + esc(rotation.name) + '</b><span>' +
    progress.percent + '%</span></span>' +
    '<span class="live-work-bar" role="progressbar" aria-label="' +
    esc(rotation.name + ' production progress') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    progress.percent + '"><i style="width:' + progress.percent + '%"></i></span>' +
    '<small class="mu">' + (progress.ready ? 'Production complete · Ready for Release QA' :
      progress.job ? 'In production' : 'Production not started') +
    (progress.job?.need > 0 ? ' · ' + Math.round(Math.min(progress.job.prog,progress.job.need)) +
      '/' + Math.round(progress.job.need) + ' work points' : '') +
    '</small></div></div></div>' : '';
  const planning = '<section class="c endgame-planning"><div class="workspace-header"><div><h3>Version rotation</h3>' +
    '<p class="mu">Current challenges stay live until replaced.</p>' +
    '</div><span class="research-status">' + (plan ? 'Update #' + plan.id : 'No active update') + '</span></div>' +
    (!plan ? '<p>Create an update to add new challenges.</p>' +
      '<button class="bt on" onclick="selectLiveTab(\'releases\')">Open Release Planner</button>' :
      plan.updateKind==='hotfix' ? '<p class="mu">Bugfix updates cannot change End-game challenges.</p>' :
      rotation ? '<div class="endgame-planning-actions"><span>' +
        esc(rotation.name) + '</span>' +
        (editable ? '<button class="bt" onclick="skipEndgameRotationUI()">Skip this version</button>' :
          '<span class="mu">Locked for Release QA</span>') + '</div>' +
        production +
        (editable ? '<p class="mu">Changes cost $6,000 and must finish before QA.</p>' : '') :
        '<p>No end-game changes planned for this version.</p>' +
        (plan.status==='draft' && plan.qa?.status==='idle' ?
          '<button class="bt on" onclick="beginEndgameRotationUI()">Commission rotation · $40,000</button>' : '')) +
    '</section>';
  const modePicker = editable && rotation.modes.length<3 ? '<div class="endgame-add">' +
    ENDGAME_MODES.filter(mode=>!rotation.modes.some(row=>row.type===mode.id)).map(mode=>
      '<button class="bt" onclick="addEndgameModeUI(\'' + mode.id + '\')">+ ' +
      mode.icon + ' ' + esc(mode.name) + '</button>').join('') + '</div>' : '';
  const rotationUi = current ? '<section class="endgame-config">' +
    '<div class="workspace-header"><div><h3>' + esc(rotation ? 'Draft challenge lineup' : 'Live challenge lineup') +
    '</h3><p class="mu">' + current.modes.length + ' challenges · customize difficulty and rewards</p></div></div>' +
    '<section class="c"><div class="workspace-header"><div><h4>Reward track</h4><p class="mu">Rewards affect accessibility and prestige.</p></div>' +
    '<select onchange="changeEndgameRewards(this.value)"' + (editable ? '' : ' disabled') +
    '>' + choice(REWARD_TIERS,current.rewardTier) + '</select></div></section>' +
    '<div class="endgame-mode-grid">' + current.modes.map(mode=>modeCard(state,mode,editable,rotation?.id)).join('') +
    '</div>' + modePicker + '</section>' : '';
  const history = (state.endgame?.history || []).slice(-8).reverse();
  return '<div class="endgame-workspace">' + message + overview + planning + rotationUi +
    (history.length ? '<section class="c"><h3>Recent cycle feedback</h3><div class="release-plan-content-list">' +
      history.map(entry=>'<div class="release-plan-item"><b>Day ' + entry.day + '</b> · ' +
        entry.clearRate + '% clear rate · ' + entry.participation.toLocaleString() +
        ' participants · ' + esc(entry.verdict) + '</div>').join('') + '</div></section>' : '') +
    '</div>';
}
function feedback(result) {
  runtime.S.ui ||= {};
  runtime.S.ui.endgameMessage = result.ok ? 'Challenge settings saved.' : result.error;
  R(); hud(); return result.ok;
}
function beginEndgameRotationUI(){return feedback(beginEndgameRotation(runtime.S));}
function addEndgameModeUI(type){return feedback(addEndgameMode(runtime.S,type));}
function changeEndgameMode(type,field,value){
  const numberFields=['enemyHp','stages','teams'];
  return feedback(tuneEndgameMode(runtime.S,type,{[field]:numberFields.includes(field)?Number(value):value}));
}
function changeEndgameRewards(value){return feedback(tuneEndgameRewards(runtime.S,value));}
function removeEndgameModeUI(type){return feedback(removeEndgameMode(runtime.S,type));}
function skipEndgameRotationUI(){return feedback(skipEndgameRotation(runtime.S));}
export { endgameScreen, beginEndgameRotationUI, addEndgameModeUI,
  changeEndgameMode, changeEndgameRewards, removeEndgameModeUI, skipEndgameRotationUI };
