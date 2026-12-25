import { portraitPicker, portraitSummary } from './portrait-picker.js';
import { itemArt } from './gacha-art.js';
import { FEATURES, STYLES } from './config.js';
import { $, $f, esc } from './utils.js';
import { frameworkIcon, combatProfileLabel, weaponProfileLabel } from './roster-framework-icons.js';
import { characterFit, weaponFit, weaponAudience, signatureFunction, rosterProfilePlan } from './roster-profile-balance.js';
import { launchRosterTier } from './launch-roster.js';
import { CHARACTER_BANNER_TIERS } from './character-banner-tier.js';
import { canLinkCharacters, synergyLabel } from './character-synergy.js';
import { ROSTER_DETAIL_OPTIONS, friendlyRosterFeature } from './roster-language.js';
import { quoteRosterScope } from './roster-commission-plan.js';

const weaponTiers = [
  {id:'standard',label:'Standard',description:'Eligible for the permanent pool.'},
  {id:'limited',label:'Limited',description:'Intended for a time-limited banner.'}
];
const controls = {
  functions: ['rr','Weapon function','role','Functions'],
  types: ['rt','Weapon type','weaponType','Types'],
  role: ['rr','Team role','role','Roles'],
  element: ['re','Element','element','Elements'],
  type: ['rt','Weapon','weaponType','Weapons']
};

function combatChoices(session,fieldInfo,reroll) {
  const {field,group,rows} = fieldInfo;
  const weapon=session.type.endsWith('w');
  const [id,label,key] = controls[weapon ? group : field];
  const needsRole=!weapon && field==='role';
  const selected = needsRole && !session.gapPick ? '' : session.suggestion.profile[field];
  const compact = rows.length > 8;
  const select = '<select id="' + id + '"' + (compact ? '' : ' hidden') + '>' +
    (needsRole ? '<option value="">Choose a combat role</option>' : '') +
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
  const weapon=plan.fields.some(field=>field.group==='functions');
  return '<div class="coverage-chart"><b>'+(weapon?'Weapon':'Roster')+' coverage</b>' +
    plan.fields.map(({field,group,rows}) => {
      const ready = rows.filter(row=>row.ready).length;
      const planned = rows.filter(row=>row.count).length;
      const gain = rows.some(row=>row.value===profile[field] && !row.count) ? 1 : 0;
      const total = rows.length;
      const label = controls[weapon ? group : field][3];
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
  return '+' + $f(quote.cost-base.cost) + ' · +' + Number((quote.need-base.need).toFixed(6)) +
    ' pts · +' + quote.appeal + ' appeal';
}

function pickSummary(session) {
  const {manager,suggestion,framework,type}=session;
  const weapon=type.endsWith('w'), profile=suggestion.profile;
  const source=session.gapPick ? 'Coverage pick' : manager ? 'Manager pick · '+manager : 'Roster pick';
  const label=weapon ? weaponProfileLabel : combatProfileLabel;
  const fit=weapon ? weaponFit : characterFit;
  return '<small>'+esc(source)+'</small><b>'+esc(label(framework,profile))+'</b><span>'+
    esc(fit(suggestion,profile).message)+'</span>';
}

function rosterCreator(session,{origin,entry,signature,production,reroll}) {
  const {type,token,state,suggestion} = session;
  const weapon=type.endsWith('w');
  const kind=weapon?'weapon':'character';
  const story=weapon?'Weapon legend':'Backstory';
  const tier = type==='5c' && state.ph===3 ? 'limited' : launchRosterTier(state,type);
  const tierKey=weapon?'r-weapon-tier':'r-banner-tier';
  const partners = weapon ? [] : state.items.filter(item=>canLinkCharacters({id:state.iid+1,t:type},item));
  const synergy = partners.length ? '<label><span class="creator-label">Synergy partner</span>' +
    '<select id="r-synergy-partner"><option value="">None</option>' +
    partners.map(item=>'<option value="'+item.id+'">'+item.r+'★ · '+esc(item.n)+'</option>').join('') +
    '</select></label>' : '';
  const tierOptions = (weapon?weaponTiers:CHARACTER_BANNER_TIERS).map(({id,label,description}) =>
    '<label class="roster-tier-option is-' + id + '" title="' + esc(description) +
    '"><input id="'+tierKey+'-' + id + '" type="radio" name="'+tierKey+'" value="' +
    id + '"' + (tier===id ? ' checked' : '') + '><span>' + label + '</span></label>').join('');
  const extras = FEATURES.map((feature,index)=>{
    const copy = friendlyRosterFeature(feature);
    return '<div class="roster-feature-option"><label title="' + esc(copy.description) +
      '"><input type="checkbox" id="rf' + index + '"><span>' + esc(copy.name) +
      '</span><small>' + extraLabel(state,type,index) + '</small></label></div>';
  }).join('');
  return '<div class="creator-pick"><div id="creator-pick-summary">'+pickSummary(session)+'</div>'+
    '<button class="bt on" type="button" id="use-'+kind+'-pick">Use pick</button></div>' +
    origin + entry +
    '<div class="creator-grid"><div class="creator-fields">' +
    '<div class="creator-pair"><div><div class="creator-label"><label for="rn">Name</label>' +
    reroll('name','name') + '</div><input id="rn" maxlength="40" value="' +
    esc(session.generatedName) + '"></div><div><span class="creator-label" id="'+tierKey+'-label">' +
    'Banner classification</span><div class="roster-tier-picker" role="radiogroup" aria-labelledby="'+tierKey+'-label">' +
    tierOptions + '</div></div></div>' +
    (weapon ? signature : '') + portraitPicker(state,{ id:state.iid + 1, t:type, type:suggestion.profile.type }) +
    (weapon?[...suggestion.fields].reverse():suggestion.fields).map(field=>combatChoices(session,field,reroll)).join('') +
    synergy +
    '<div class="creator-pair"><div><div class="creator-label"><label for="rs">Visual style</label>' +
    reroll('style','visual style') + '</div><select id="rs">' + STYLES.map(style=>'<option'+(session.style===style?' selected':'')+'>'+esc(style)+'</option>').join('') + '</select></div>' +
    '<div><div class="creator-label"><label for="rc">Detail level</label>' +
    reroll('complexity','detail level') + '</div><select id="rc">' + detailOptions(state,type) + '</select></div></div>' +
    '<button type="button" class="creator-generate" aria-label="Randomize all '+kind+' concept details and use the roster pick" title="New name, look and story with the suggested combat profile. Keeps paid upgrades." ' +
    'onclick="randomizeRoster(\''+type+'\',\''+token+'\')">🎲 Generate draft</button>' +
    '</div><aside class="creator-preview"><div id="'+kind+'-preview"></div>' +
    '<div id="rq" aria-live="polite"></div></aside></div>' +
    '<p id="roster-commission-error" class="bad" role="alert"></p>' +
    (weapon?'':signature) +
    '<div class="creator-advanced"><details class="creator-drawer"><summary>'+story+' &amp; extras' +
    '<small id="creator-extras-total"></small></summary>' +
    '<div class="creator-label"><label for="rl">'+story+'</label>' + reroll('lore',story.toLowerCase()) +
    '</div><textarea id="rl" maxlength="300" rows="2" placeholder="'+(weapon?'Where did this weapon come from?':'What drives this character?')+'"></textarea>' +
    '<div class="creator-label"><b>Special touches (optional)</b>' + reroll('features','special touches') +
    '</div><div class="creator-extras">' + extras + '</div></details>' +
    '<details class="creator-drawer"><summary>Production setup<small id="creator-stage-total"></small>' +
    '</summary>' + production + '</details></div>';
}

function bindRosterCreator(form,onPick,onChange) {
  const weapon=form?.dataset?.rosterType?.endsWith('w');
  const offset=id=>!weapon && id==='rr' ? 1 : 0;
  form?.addEventListener?.('click',event=>{
    if(event.target.closest('#use-character-pick,#use-weapon-pick'))return onPick();
    if(event.target.closest('#use-paired-pick')) {
      const fn=form.querySelector('#r-hero-weapon-function');
      delete fn.dataset.manual;
      fn.value=fn.dataset.suggested;
      return onChange();
    }
    const option = event.target.closest('button[data-combat]');
    if(!option)return;
    const select = form.querySelector('#'+option.dataset.combat);
    if(select.disabled)return;
    select.selectedIndex = Number(option.dataset.index)+offset(select.id);
    if(weapon && select.id==='rr')select.dataset.manual='true';
    onChange();
  });
  form?.addEventListener?.('change',event=>{
    if(event.target.id==='r-hero-weapon-function'||(weapon && event.target.id==='rr'))event.target.dataset.manual='true';
    if(!event.target.hasAttribute('onchange'))onChange();
  });
  form?.addEventListener?.('input',event=>{
    if(event.target.id==='rn')onChange();
  });
}

function equipPreview(plan,profile) {
  const {heroes,matches}=weaponAudience(plan,profile);
  const ready=heroes.filter(hero=>hero.done && !hero.releasePending).length;
  const compatible=new Set(matches);
  const names=[...matches,...heroes.filter(hero=>!compatible.has(hero))].slice(0,3);
  return '<div class="weapon-users"><b>Can equip</b><small>'+ready+' ready · '+
    (heroes.length-ready)+' planned</small></div>'+
    (names.length?'<div class="weapon-names">'+names.map(hero=>
      '<span class="'+(compatible.has(hero)?'weapon-match':'')+'">'+esc(hero.n)+
      (!hero.done||hero.releasePending?' · planned':'')+'</span>').join('')+
      (heroes.length>names.length?'<span>+'+(heroes.length-names.length)+'</span>':'')+'</div>':'');
}

export function draftPortrait(session, paired = false) {
  if (paired || session.type.endsWith('w')) return {
    id:session.state.iid + (paired ? 2 : 1), t:session.type[0] + 'w',
    weaponArtId:session.weaponArtId, type:$('#rt')?.value || session.suggestion.profile.type
  };
  return {
    id:session.state.iid + 1, t:session.type, portraitId:session.portraitId,
    baseCharacterId:$('#r-character-origin-variant')?.checked ? Number($('#r-variant-base')?.value) : null
  };
}

function refreshCreatorPreview(session) {
  const weapon=session.type.endsWith('w');
  const panel = $(weapon?'#weapon-preview':'#character-preview');
  if(!panel)return;
  const {state,suggestion} = session;
  const profile = {role:$('#rr').value,element:$('#re')?.value,type:$('#rt').value};
  const locked=!!suggestion.signatureHero?.type;
  if(weapon) {
    $('#rt').disabled=locked;
    const reroll=$('#heading-rt')?.parentNode?.querySelector('button');
    if(reroll)reroll.disabled=locked;
    const summary=$('#creator-pick-summary');
    if(summary)summary.innerHTML=pickSummary(session);
  }
  for(const option of $('#roster-draft').querySelectorAll?.('button[data-combat]') || []) {
    const select = $('#'+option.dataset.combat);
    const offset = !weapon && select.id==='rr' ? 1 : 0;
    option.setAttribute('aria-pressed',String(select.selectedIndex===Number(option.dataset.index)+offset));
    option.disabled=select.disabled;
  }
  const pick = $(weapon?'#use-weapon-pick':'#use-character-pick');
  const applied = suggestion.fields.every(({field})=>profile[field]===suggestion.profile[field]);
  if(pick) {
    pick.textContent = applied ? '✓ Applied' : 'Use pick';
    pick.disabled = applied;
  }
  // An explicit signature function survives subsequent hero edits.
  const fn = $('#r-hero-weapon-function');
  if(fn) {
    const suggested = signatureFunction(state,profile);
    if(suggested && !fn.dataset.manual &&
        (session.lastFunction===undefined || fn.value===session.lastFunction || fn.value===suggested)) {
      fn.value=suggested;
      session.lastFunction=suggested;
    }
    fn.dataset.suggested=suggested||'';
  }
  if(fn && $('#r-add-signature')?.checked) {
    const button=$('#use-paired-pick');
    const suggested=fn.dataset.suggested;
    const plan=session.weaponPlan ??= rosterProfilePlan(state,session.type[0]+'w',{planId:session.plan.id||undefined});
    if(button && plan) {
      button.disabled=!suggested || fn.value===suggested;
      button.textContent=suggested && button.disabled?'✓ Applied':'Use pick';
      $('#paired-recommendation').textContent=suggested ?
        'Recommended · '+weaponProfileLabel(state.framework,{type:profile.type,role:suggested}):
        'Choose the character’s role for a recommendation.';
      const current={type:profile.type,role:fn.value};
      const fit=weaponFit({...plan,signatureHero:profile},current);
      $('#paired-coverage').innerHTML=coverageChart(plan,current)+
        (fit.overlap?'<div class="creator-fit overlap">'+esc(fit.message)+'</div>':'');
    }
  }
  const fit = weapon?weaponFit(suggestion,profile):characterFit(suggestion,profile);
  const previous = suggestion.recent[0];
  const preview = draftPortrait(session);
  const partnerId = !weapon && Number($('#r-synergy-partner')?.value);
  const synergy = partnerId && synergyLabel(state.items,{...preview,...profile,synergyPartnerId:partnerId});
  const heroSummary = !weapon && $('#roster-draft [data-art-kind="character"] summary');
  if (heroSummary) heroSummary.innerHTML = portraitSummary(state,preview);
  const weaponSummary = $('#roster-draft [data-art-kind="weapon"] summary');
  if (weaponSummary) weaponSummary.innerHTML = portraitSummary(state,weapon ? preview : draftPortrait(session,true));
  const icon = frameworkIcon(state.framework,weapon?'types':'elements',weapon?profile.type:profile.element);
  panel.innerHTML = '<div class="creator-identity">'+itemArt(state,preview,{icon})+'<div><strong>'+
    esc($('#rn').value.trim() || (weapon?'Unnamed weapon':'Unnamed character'))+'</strong><small>'+
    esc([profile.role,profile.element,profile.type].filter(Boolean).join(' · '))+'</small></div></div>'+
    (synergy?'<div class="creator-fit">'+esc(synergy)+'</div>':'')+
    coverageChart(suggestion,profile)+(weapon?equipPreview(suggestion,profile):'')+(applied&&!fit.overlap?'':'<div class="creator-fit'+(fit.overlap?' overlap':'')+
    '" role="status">'+esc(fit.message)+'</div>')+
    (previous?'<small class="creator-last">Last banner · '+
      esc([previous.n,previous.role,previous.element,previous.type].filter(Boolean).join(' · '))+'</small>':'');
}

function workLine(kind,quote,plan) {
  const research=quote.researchSnapshot;
  const savings=research && research.need<research.baseNeed ?
    '<small>Research cuts base workload from '+research.baseNeed+' to '+research.need+' work points.</small>' : '';
  return '<div class="creator-line"><span>'+kind+' work</span><b>'+(plan?.work ?? quote.need)+
    ' pts</b></div>'+savings;
}

function creatorQuote({quote,plan,companion,fullCost,affordable,valid,cash,tier,weapon,signatureNote=''}) {
  const kind=weapon?'Weapon':'Character';
  const stageTotal = $('#creator-stage-total');
  const extras = $('#creator-extras-total');
  const paired = $('#creator-signature-total');
  if(stageTotal)stageTotal.textContent = (weapon?'6':'8')+' stages · '+(plan?.extraCost?'+'+$f(plan.extraCost):'Included');
  if(extras)extras.textContent = quote.features.length ? quote.features.length+' selected' : 'Optional';
  if(paired)paired.textContent = companion ?
    [companion.name,companion.type,companion.role,'+'+$f(companion.total)].join(' · ') : '';
  const note = !valid ? 'Check the production choices.' : affordable ?
    $f(cash-fullCost)+' remaining' : 'Short by '+$f(fullCost-cash);
  return '<div class="creator-price"><span>Upfront cost</span><strong title="$'+
    fullCost.toLocaleString('en-US')+'">'+$f(fullCost)+'</strong></div>'+
    '<div class="creator-balance '+(affordable?'':'bad')+'">'+note+'</div>'+
    '<div class="creator-line"><span>Banner tag: '+esc(tier)+'</span></div>'+
    signatureNote+workLine(kind,quote,plan)+
    (companion?.plan?workLine('Weapon',companion.quote,companion.plan):'')+
    '<div class="creator-line"><span>'+kind+' appeal</span><b>+'+quote.appeal+'</b></div>'+
    (companion?.quote?'<div class="creator-line"><span>Weapon appeal</span><b>+'+
      companion.quote.appeal+'</b></div>':'')+
    (companion ? '<small>2 commissions together · '+$f(quote.cost+(plan?.extraCost||0))+
      ' hero + '+$f(companion.total)+' signature</small>' : '');
}

export { detailOptions, extraLabel, rosterCreator, bindRosterCreator, refreshCreatorPreview, creatorQuote };
