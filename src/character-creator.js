import { FEATURES, STYLES } from './config.js';
import { $, $f, esc } from './utils.js';
import { frameworkIcon, combatProfileLabel } from './roster-framework-icons.js';
import { characterFit, signatureFunction } from './roster-profile-balance.js';
import { CHARACTER_BANNER_TIERS } from './character-banner-tier.js';
import { ROSTER_DETAIL_OPTIONS, friendlyRosterFeature } from './roster-language.js';
import { quoteRosterScope } from './roster-commission-plan.js';

const controls = {
  role: ['rr','Team role','role','Roles'],
  element: ['re','Element','element','Elements'],
  type: ['rt','Weapon','weaponType','Weapons']
};

function combatChoices(session,fieldInfo,reroll) {
  const {field,group,rows} = fieldInfo;
  const [id,label,key] = controls[field];
  const selected = field === 'role' ? '' : session.suggestion.profile[field];
  const compact = rows.length > 8;
  const select = '<select id="' + id + '"' + (compact ? '' : ' hidden') + '>' +
    (field === 'role' ? '<option value="">Choose a combat role</option>' : '') +
    rows.map(({value,count}) => '<option value="' + esc(value) + '"' +
      (value === selected ? ' selected' : '') + '>' +
      esc(compact ? frameworkIcon(session.framework,group,value)+' '+value+' ('+count+')' : value) +
      '</option>').join('') + '</select>';
  const buttons = compact ? '' :
    '<div class="combat-options" role="group" aria-labelledby="heading-' + id + '">' +
    rows.map(({value,count,ready,planned},index) => {
      const totals = ready + ' ready, ' + planned + ' planned';
      return '<button type="button" data-combat="' + id + '" data-index="' + index +
        '" aria-pressed="' + (selected===value) + '" aria-label="' + esc(value + ', ' + totals) +
        '" title="' + esc(totals) + '"><span aria-hidden="true">' +
        esc(frameworkIcon(session.framework,group,value)) + '</span>' + esc(value) +
        '<small>' + count + '</small></button>';
    }).join('') + '</div>';
  return '<div class="combat-field"><div class="creator-label"><label id="heading-' + id +
    '" for="' + id + '">' + label + '</label>' + reroll(key,label.toLowerCase()) +
    '</div>' + select + buttons + '</div>';
}

function coverageChart(plan,profile) {
  return '<div class="coverage-chart"><b>Roster coverage</b>' +
    plan.fields.map(({field,rows}) => {
      const ready = rows.filter(row=>row.ready).length;
      const planned = rows.filter(row=>row.count).length;
      const gain = rows.some(row=>row.value===profile[field] && !row.count) ? 1 : 0;
      const total = rows.length;
      const label = controls[field][3];
      const summary = label + ' · ' + ready + ' ready, ' + (planned-ready) +
        ' planned, ' + gain + ' new, ' + total + ' total';
      const segments = rows.map((_,i)=>'<i class="' + (i<ready ? 'ready' :
        i<planned ? 'planned' : i<planned+gain ? 'gain' : '') + '"></i>').join('');
      return '<div class="coverage-meter" role="img" aria-label="' + summary +
        '" title="' + summary + '"><span>' + label + '</span><div>' + segments +
        '</div><span>' + planned + (gain ? '<b> +1</b>' : '') + ' / ' + total + '</span></div>';
    }).join('') +
    '<small><span class="ready">Ready</span><span class="planned">Planned</span>' +
    '<span class="gain">This draft</span></small></div>';
}

function detailOptions(state,type) {
  const base = quoteRosterScope(state,type);
  return ROSTER_DETAIL_OPTIONS.map(({value,label})=>{
    const quote = quoteRosterScope(state,type,value);
    const extra = quote.cost-base.cost;
    return '<option value="'+value+'">'+label+(extra ? ' · +'+$f(extra)+' · +'+
      quote.appeal+' appeal' : ' · Included')+'</option>';
  }).join('');
}

function extraLabel(state,type,index) {
  const base = quoteRosterScope(state,type);
  const quote = quoteRosterScope(state,type,0,[index]);
  return '+' + $f(quote.cost-base.cost) + ' · +' + Number((quote.need-base.need).toFixed(2)) +
    ' pts · +' + quote.appeal + ' appeal';
}

function characterCreator(session,{origin,entry,signature,production,reroll}) {
  const {type,token,state,suggestion} = session;
  const tier = type==='5c' && state.ph===3 ? 'limited' : 'standard';
  const pick = suggestion.profile;
  const tierOptions = CHARACTER_BANNER_TIERS.map(({id,label,description}) =>
    '<label class="roster-tier-option is-' + id + '" title="' + esc(description) +
    '"><input id="r-banner-tier-' + id + '" type="radio" name="r-banner-tier" value="' +
    id + '"' + (tier===id ? ' checked' : '') + '><span>' + label + '</span></label>').join('');
  const extras = FEATURES.map((feature,index)=>{
    const copy = friendlyRosterFeature(feature);
    return '<div class="roster-feature-option"><label title="' + esc(copy.description) +
      '"><input type="checkbox" id="rf' + index + '"><span>' + esc(copy.name) +
      '</span><small>' + extraLabel(state,type,index) + '</small></label></div>';
  }).join('');
  const source = session.manager ? 'Manager pick · '+session.manager : 'Roster pick';
  return '<div class="creator-pick"><div><small>' + esc(source) + '</small><b>' +
    esc(combatProfileLabel(state.framework,pick)) + '</b><span>' +
    esc(characterFit(suggestion,pick).message) + '</span></div>' +
    '<button class="bt on" type="button" id="use-character-pick">Use pick</button></div>' +
    origin + entry +
    '<div class="creator-grid"><div class="creator-fields">' +
    '<div class="creator-pair"><div><div class="creator-label"><label for="rn">Name</label>' +
    reroll('name','name') + '</div><input id="rn" maxlength="40" value="' +
    esc(session.generatedName) + '"></div><div><span class="creator-label" id="r-banner-tier-label">' +
    'Banner classification</span><div class="roster-tier-picker" role="radiogroup" aria-labelledby="r-banner-tier-label">' +
    tierOptions + '</div></div></div>' +
    suggestion.fields.map(field=>combatChoices(session,field,reroll)).join('') +
    '<div class="creator-pair"><div><div class="creator-label"><label for="rs">Visual style</label>' +
    reroll('style','visual style') + '</div><select id="rs">' + STYLES.map(style=>'<option'+(session.style===style?' selected':'')+'>'+esc(style)+'</option>').join('') + '</select></div>' +
    '<div><div class="creator-label"><label for="rc">Detail level</label>' +
    reroll('complexity','detail level') + '</div><select id="rc">' + detailOptions(state,type) + '</select></div></div>' +
    '<button type="button" class="creator-generate" aria-label="Randomize all character concept details and use the roster pick" title="New name, look and story with the suggested combat profile. Keeps paid upgrades." ' +
    'onclick="randomizeRoster(\''+type+'\',\''+token+'\')">🎲 Generate draft</button>' +
    '</div><aside class="creator-preview"><div id="character-preview"></div>' +
    '<div id="rq" aria-live="polite"></div></aside></div>' +
    '<p id="roster-commission-error" class="bad" role="alert"></p>' +
    signature +
    '<div class="creator-advanced"><details class="creator-drawer"><summary>Backstory &amp; extras' +
    '<small id="creator-extras-total"></small></summary>' +
    '<div class="creator-label"><label for="rl">Backstory</label>' + reroll('lore','backstory') +
    '</div><textarea id="rl" maxlength="300" rows="2" placeholder="What drives this character?"></textarea>' +
    '<div class="creator-label"><b>Special touches (optional)</b>' + reroll('features','special touches') +
    '</div><div class="creator-extras">' + extras + '</div></details>' +
    '<details class="creator-drawer"><summary>Production setup<small id="creator-stage-total"></small>' +
    '</summary>' + production + '</details></div>';
}

function bindCharacterCreator(form,onPick,onChange) {
  form?.addEventListener?.('click',event=>{
    if(event.target.closest('#use-character-pick'))return onPick();
    const option = event.target.closest('button[data-combat]');
    if(!option)return;
    const select = form.querySelector('#'+option.dataset.combat);
    const offset = select.id==='rr' ? 1 : 0;
    select.selectedIndex = Number(option.dataset.index)+offset;
    onChange();
  });
  form?.addEventListener?.('change',event=>{
    if(event.target.id==='r-hero-weapon-function')event.target.dataset.manual='true';
    if(!event.target.hasAttribute('onchange'))onChange();
  });
  form?.addEventListener?.('input',event=>{
    if(event.target.id==='rn')onChange();
  });
}

// Never overwrite an explicitly chosen weapon function, even if the hero
// changes later. The weapon type always follows the character.
function refreshCharacterPreview(session) {
  const panel = $('#character-preview');
  if(!panel)return;
  const {state,suggestion} = session;
  const profile = {role:$('#rr').value,element:$('#re').value,type:$('#rt').value};
  for(const option of $('#roster-draft').querySelectorAll?.('button[data-combat]') || []) {
    const select = $('#'+option.dataset.combat);
    const offset = select.id==='rr' ? 1 : 0;
    option.setAttribute('aria-pressed',String(select.selectedIndex===Number(option.dataset.index)+offset));
  }
  const pick = $('#use-character-pick');
  const applied = suggestion.fields.every(({field})=>profile[field]===suggestion.profile[field]);
  if(pick) {
    pick.textContent = applied ? '✓ Applied' : 'Use pick';
    pick.disabled = applied;
  }
  const fn = $('#r-hero-weapon-function');
  if(fn && !fn.dataset.manual && profile.role) {
    const suggested = signatureFunction(state,profile);
    if(suggested && (session.lastFunction===undefined || fn.value===session.lastFunction)) {
      fn.value=suggested;
      session.lastFunction=suggested;
    }
  }
  const fit = characterFit(suggestion,profile);
  const previous = suggestion.recent[0];
  panel.innerHTML = '<div class="creator-identity"><span aria-hidden="true">'+
    esc(frameworkIcon(state.framework,'elements',profile.element))+'</span><div><strong>'+
    esc($('#rn').value.trim() || 'Unnamed character')+'</strong><small>'+
    esc([profile.role,profile.element,profile.type].filter(Boolean).join(' · '))+'</small></div></div>'+
    coverageChart(suggestion,profile)+(applied&&!fit.overlap?'':'<div class="creator-fit'+(fit.overlap?' overlap':'')+
    '" role="status">'+esc(fit.message)+'</div>')+
    (previous?'<small class="creator-last">Last banner · '+
      esc([previous.n,previous.role,previous.element,previous.type].filter(Boolean).join(' · '))+'</small>':'');
}

function characterQuote({quote,plan,companion,fullCost,affordable,valid,cash,tier}) {
  const stageTotal = $('#creator-stage-total');
  const extras = $('#creator-extras-total');
  const paired = $('#creator-signature-total');
  if(stageTotal)stageTotal.textContent = '8 stages · '+(plan?.extraCost?'+'+$f(plan.extraCost):'Included');
  if(extras)extras.textContent = quote.features.length ? quote.features.length+' selected' : 'Optional';
  if(paired)paired.textContent = companion ?
    [companion.name,companion.type,companion.role,'+'+$f(companion.total)].join(' · ') : '';
  const work = plan?.work ?? quote.need;
  const pretty = n=>Number(n.toFixed(2));
  const note = !valid ? 'Check the production choices.' : affordable ?
    $f(cash-fullCost)+' remaining' : 'Short by '+$f(fullCost-cash);
  return '<div class="creator-price"><span>Upfront cost</span><strong title="$'+
    fullCost.toLocaleString('en-US')+'">'+$f(fullCost)+'</strong></div>'+
    '<div class="creator-balance '+(affordable?'':'bad')+'">'+note+'</div>'+
    '<div class="creator-line"><span>Banner tag: '+esc(tier)+'</span></div>'+
    '<div class="creator-line"><span>Character work</span><b>'+pretty(work)+' pts</b></div>'+
    (companion?.plan?'<div class="creator-line"><span>Weapon work</span><b>'+
      pretty(companion.plan.work)+' pts</b></div>':'')+
    '<div class="creator-line"><span>Character appeal</span><b>+'+quote.appeal+'</b></div>'+
    (companion ? '<small>2 commissions together · '+$f(quote.cost+(plan?.extraCost||0))+
      ' hero + '+$f(companion.total)+' signature</small>' : '');
}

export { detailOptions, extraLabel, characterCreator, bindCharacterCreator, refreshCharacterPreview, characterQuote };
