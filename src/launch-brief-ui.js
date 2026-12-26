import { worldArt } from './gacha-art.js';
import { C, ROLE } from './config.js';
import { GACHA_SETUP_COST } from './development-costs.js';
import { missing } from './development.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { REQUIRED_FIVE_STAR_CHARACTERS, REQUIRED_FOUR_STAR_CHARACTERS } from './launch-roster.js';
import { managerLaunchRosterStatus } from './department-automation.js';
import { launchEventOrder } from './manager-launch-events.js';
import { guidedStudio } from './tutorial-model.js';
import { uiIcon } from './ui-icons.js';
import { technologySummary } from './game-technology.js';
import { launchQuote } from './launch-features.js';
import { GAME_THEMES, RPG_TYPES, gameThemeLabel, gameMechanicsLabel, gameConceptStatus } from './game-concept.js';
import { inlineAdvisor } from './advisor-ui.js';
import { esc, $f } from './utils.js';

function conceptGroup(label, options, selected, action, context) {
  return '<div class="launch-concept-group"><div class="launch-choice-title"><h4>'+label+'</h4>'+
    inlineAdvisor(context)+'</div><div class="launch-concept-options" role="group" aria-label="'+label+'">'+
    options.map(option=>'<button type="button" class="bt launch-choice" aria-pressed="'+(selected===option.id)+
      '" onclick="'+action+'(\''+option.id+'\')">'+
      (context==='theme'?worldArt(option.id):'')+'<strong>'+esc(option.name)+'</strong>'+
      '<small>'+esc(option.description)+'</small></button>').join('')+'</div></div>';
}

// The feature charge and the campaign reservation are the approval check.
// Separate the projected expenses from those gates and from weekly payroll.
export function launchEstimate(state,report) {
  const {targets,launchBanners}=report.directives;
  const managed=managerLaunchRosterStatus(state);
  const order=launchEventOrder(state,managed?.cost);
  const price=type=>quoteRosterScope(state,type).cost;
  const roster=managed?.cost ?? (price('5c')*Math.max(REQUIRED_FIVE_STAR_CHARACTERS,targets.characters)+
    price('4c')*REQUIRED_FOUR_STAR_CHARACTERS+price('5w')*targets.weapons);
  const features=report.financial.plannedInvestment||0;
  const marketing=report.financial.marketingCost||0;
  const events=order?.cost||0;
  const banners=1+(launchBanners?.limited||0)+(launchBanners?.weapon||0);
  const placements=banners*C.bannerCost;
  const setup=state.gacha?0:GACHA_SETUP_COST;
  const total=features+marketing+roster+events+placements+setup;
  return {features,marketing,events,banners,placements,roster,setup,total,managed,order};
}

export function launchCostView(state,report,estimate) {
  const {features,marketing,events,banners,placements,roster,setup,total,managed,order}=estimate;
  const row=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
  const team=missing(state);
  const remaining=report.financial.cash-total;
  const exclusions=['payroll','gacha and QA design'];
  if(order && !order.manager)exclusions.push('manual events');
  if(!report.directives.launchMarketing || report.directives.launchMarketing.campaign==='later')
    exclusions.push('unbooked campaigns');
  return '<div class="launch-estimate" data-launch-estimate><div class="workspace-header"><h4>Plan summary</h4>'+
    '<span class="research-status">'+esc(report.name)+'</span></div>'+
    '<dl class="launch-ledger">'+row('Features',features?$f(features):'Choose features')+
    row(managed?'Manager roster':'Roster at base prices',$f(roster))+
    (order?row(order.target+(order.target===1?' event':' events'),order.manager?$f(events):'Choose in Events'):'')+
    (setup?row('Gacha setup',$f(setup)):'')+
    (marketing?row('Launch marketing',$f(marketing)):'')+
    row(banners+(banners===1?' banner':' banners'),$f(placements))+
    row('<strong>Estimated spend</strong>','<strong>'+$f(total)+'</strong>')+'</dl>'+
    '<div class="ceo-brief-summary-grid">'+
    '<div><span class="mu">Available cash</span><strong>'+$f(report.financial.cash)+'</strong></div>'+
    '<div><span class="mu">Projected cash left</span><strong class="'+(remaining<0?'bad':'')+'">'+$f(remaining)+'</strong></div></div>'+
    '<small class="mu">Excludes '+exclusions.join(', ')+'.</small>'+
    (!state.framework && state.ph===0 && !guidedStudio(state)?
      '<div class="workspace-actions"><button class="bt" onclick="if(saveLaunchEdits())frameworkEditor()">Set up roster framework</button></div>':'')+
    (team.length?'<div class="launch-team-gap"><b>Before production</b><span>'+esc(team.map(role=>ROLE[role]).join(' · '))+
      '</span><div class="workspace-actions"><button class="bt" onclick="if(saveLaunchEdits())selectTrainingTab(\'recruitment\')">Hire specialists</button>'+
      (state.otherGame?'<button class="bt" onclick="if(saveLaunchEdits())openGameTeams()">Assign staff</button>':'')+'</div></div>':'')+'</div>';
}

function launchBriefSections(state) {
  if(!state.g || state.ph===3)return '';
  if(state.ph!==0) {
    return '<details class="c workspace-panel launch-locked" data-detail-key="launch:choices">'+
      '<summary><b>Game concept</b> · Locked</summary>'+
      '<p>'+esc(gameThemeLabel(state.g))+' · '+esc(gameMechanicsLabel(state.g))+'</p></details>';
  }
  const {count,cost,work,points,areas}=launchQuote(state);
  const complete=gameConceptStatus(state).ready && !guidedStudio(state);
  const choices=conceptGroup('World theme',GAME_THEMES,state.g.theme,'setGameTheme','theme')+
    conceptGroup('Core RPG mechanics',RPG_TYPES,state.g.mechanics,'setGameMechanics','mechanics');
  const names=areas.flatMap(area=>area.selected.map(item=>item.label));
  return '<section class="c workspace-panel launch-concept" data-launch-concept>'+
    (complete?'<details data-detail-key="launch:concept" class="launch-world"><summary>'+worldArt(state.g.theme)+
      '<span><strong>'+esc(state.g.n)+'</strong><small>'+esc(gameThemeLabel(state.g))+' · '+esc(gameMechanicsLabel(state.g))+
      '</small></span><b>Game concept '+uiIcon('right')+'</b></summary>'+choices+'</details>':
      '<h3>'+uiIcon('launch')+'Game concept</h3>'+choices)+
    '<div class="launch-brief-features"><strong>'+count+(count===1?' feature':' features')+'</strong>'+
    '<span>'+$f(cost)+' · '+work+' WP · '+Number(points.toFixed(2))+' starting quality pts</span>'+
    (!count && !guidedStudio(state) ?
      '<button type="button" class="bt on" onclick="if(saveLaunchEdits())selectDevelopmentTab(\'features\')">'+uiIcon('catalog')+'Choose features</button>' :
      '<button type="button" class="bt" onclick="if(saveLaunchEdits())selectDevelopmentTab(\'releases\')">'+uiIcon('planner')+'Open Release Planner</button>')+'</div>'+
    (names.length?'<p class="mu launch-shortlist">'+esc(names.join(' · '))+'</p>':'')+
    (state.launchTechnology?.length?'<p class="tech-brief">'+esc(technologySummary(state.launchTechnology))+'</p>':'')+'</section>';
}
export { launchBriefSections };
