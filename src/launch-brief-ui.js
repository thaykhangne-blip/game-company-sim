import { ASP, INV, ROLE } from './config.js';
import { GAME_THEMES, RPG_TYPES, gameThemeLabel, gameMechanicsLabel } from './game-concept.js';
import { developmentCost } from './development-costs.js';
import { inlineAdvisor } from './advisor-ui.js';
import { esc, $f } from './utils.js';

function conceptGroup(label, options, selected, action, context) {
  return '<div class="launch-concept-group"><div class="launch-choice-title"><h4>'+label+'</h4>'+
    inlineAdvisor(context)+'</div><div class="launch-concept-options" role="group" aria-label="'+label+'">'+
    options.map(option=>'<button type="button" class="bt launch-choice" aria-pressed="'+(selected===option.id)+
      '" onclick="'+action+'(\''+option.id+'\')"><strong>'+esc(option.name)+'</strong>'+
      '<small>'+esc(option.description)+'</small></button>').join('')+'</div></div>';
}

function investmentRow(state,key,name,role) {
  const selected=state.inv?.[key];
  return '<div class="launch-investment-row" data-investment="'+key+'">'+
    '<div class="launch-investment-label"><strong>'+esc(name)+'</strong><small class="mu">'+
    esc(ROLE[role])+'</small></div><div class="launch-levels" role="group" aria-label="'+esc(name)+' investment">'+
    INV.map(([label,base,work],index)=>{
      const price=$f(developmentCost(state,base));
      return '<button type="button" class="bt launch-choice" aria-pressed="'+(selected===index)+
        '" aria-label="'+esc(name+' · '+label+' · '+price+' · '+work+' work points')+
        '" onclick="setLaunchInvestment(\''+key+'\','+index+')"><strong>'+label+
        '</strong><small>'+price+' · '+work+' WP</small></button>';
    }).join('')+'</div>'+inlineAdvisor('investment',key)+'</div>';
}

function launchBriefSections(state) {
  if(!state.g || state.ph===3)return '';
  if(state.ph!==0) {
    return '<details class="c workspace-panel launch-locked" data-detail-key="launch:choices">'+
      '<summary><b>Game concept and investment plans</b> · Locked</summary>'+
      '<p>'+esc(gameThemeLabel(state.g))+' · '+esc(gameMechanicsLabel(state.g))+'</p>'+
      '<div class="workspace-stats">'+ASP.map(([key,name])=>'<div><span>'+esc(name)+'</span><b>'+
        esc(INV[state.inv?.[key]]?.[0] || 'Not recorded')+'</b></div>').join('')+'</div></details>';
  }
  const levels=ASP.map(([key])=>INV[state.inv?.[key]]).filter(Boolean);
  const total=developmentCost(state,levels.reduce((sum,level)=>sum+level[1],0));
  const work=levels.reduce((sum,level)=>sum+level[2],0);
  const approval=state.executivePlanning?.launch;
  const limit=approval && approval.status!=='legacy'?Math.min(approval.directives.budget,state.cash):state.cash;
  return '<section class="c workspace-panel launch-concept" data-launch-concept><h3>Game concept</h3>'+
    conceptGroup('World theme',GAME_THEMES,state.g.theme,'setGameTheme','theme')+
    conceptGroup('Core RPG mechanics',RPG_TYPES,state.g.mechanics,'setGameMechanics','mechanics')+
    '</section><section class="c workspace-panel launch-investments" data-launch-investments>'+
    '<div class="workspace-header"><h3>Investment plans</h3><span class="research-status">'+
      levels.length+' / '+ASP.length+' planned</span></div>'+
    '<div class="launch-spending"><span>Production cost <strong class="'+(total>limit?'bad':'')+'">'+
      $f(total)+'</strong></span><span>Work points <strong>'+work+'</strong></span>'+
      '<small class="mu">Charged when production starts</small></div>'+
    ASP.map(([key,name,,role])=>investmentRow(state,key,name,role)).join('')+
    (total>limit?'<p class="bad" role="alert">'+(limit===state.cash?'Available funds':'CEO budget')+
      ' exceeded by '+$f(total-limit)+'.</p>':'')+'</section>';
}
export { launchBriefSections };
