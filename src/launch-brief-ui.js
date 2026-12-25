import { worldArt } from './gacha-art.js';
import { guidedStudio } from './tutorial-model.js';
import { uiIcon } from './ui-icons.js';
import { technologySummary } from './game-technology.js';
import { launchQuote } from './launch-features.js';
import { GAME_THEMES, RPG_TYPES, gameThemeLabel, gameMechanicsLabel } from './game-concept.js';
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

function launchBriefSections(state) {
  if(!state.g || state.ph===3)return '';
  if(state.ph!==0) {
    return '<details class="c workspace-panel launch-locked" data-detail-key="launch:choices">'+
      '<summary><b>Game concept</b> · Locked</summary>'+
      '<p>'+esc(gameThemeLabel(state.g))+' · '+esc(gameMechanicsLabel(state.g))+'</p></details>';
  }
  const {count,cost,work,points}=launchQuote(state);
  return '<section class="c workspace-panel launch-concept" data-launch-concept><h3>'+uiIcon('launch')+'Game concept</h3>'+
    conceptGroup('World theme',GAME_THEMES,state.g.theme,'setGameTheme','theme')+
    conceptGroup('Core RPG mechanics',RPG_TYPES,state.g.mechanics,'setGameMechanics','mechanics')+
    '<div class="launch-brief-features"><strong>'+count+(count===1?' feature':' features')+'</strong>'+
    '<span>'+$f(cost)+' · '+work+' WP · '+points.toFixed(1)+' starting quality pts</span>'+
    (!count && !guidedStudio(state) ?
      '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'features\')">'+uiIcon('catalog')+'Choose features</button>' :
      '<button type="button" class="bt" onclick="selectDevelopmentTab(\'releases\')">'+uiIcon('planner')+'Open Release Planner</button>')+'</div>'+
    (state.launchTechnology?.length?'<p class="tech-brief">'+esc(technologySummary(state.launchTechnology))+'</p>':'')+'</section>';
}
export { launchBriefSections };
