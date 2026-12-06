import { RO, ELEMENTS, ICONS, PACKAGES, FRAME_FIELDS, STYLES, FEATURES } from './config.js';
import { runtime, nm } from './state.js';
import { $, n, esc, options, $f } from './utils.js';
import { need } from './development.js';
import { work } from './simulation.js';
import { load } from './storage.js';
import { modal, hud, R } from './ui.js';

function frameworkReady(weapon){const f=runtime.S.framework;return !!f&& (weapon?['types','functions']:['elements','roles','types']).every(k=>Array.isArray(f[k])&&f[k].length);}
function frameworkEditor() {
  const framework = runtime.S.framework || PACKAGES.custom;
  const field = (key, helper) => '<label class="config-field"><span>' + esc(FRAME_FIELDS[key]) + '</span>' +
    '<textarea id="fw-' + key + '" rows="4" maxlength="1200">' + esc((framework[key] || []).join(', ')) +
    '</textarea><small>' + helper + '</small></label>';
  const body = '<div class="config-form"><p class="design-brief">Define the categories your roster will use. Choose an editable package or write your own lists.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Starting package</legend>' +
    '<div class="config-fields"><label class="config-field config-field-wide"><span>Package</span>' +
    '<select id="framework-package" onchange="loadFrameworkPackage(this.value)"><option value="">Choose package</option>' +
    Object.entries(PACKAGES).map(([key, preset]) => '<option value="' + key + '">' + esc(preset.label) + '</option>').join('') +
    '</select><small>Loading a package fills the lists below. You can edit every category before saving.</small></label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Character categories</legend>' +
    '<p class="config-caption">Characters use an element, a combat role and a shared weapon type.</p><div class="config-fields">' +
    field('elements', 'One element name per line, or separate names with commas.') +
    field('roles', 'One combat role per line, or separate roles with commas.') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Weapon categories</legend>' +
    '<p class="config-caption">Weapon types are shared with characters. Weapons use a function and do not have an element.</p><div class="config-fields">' +
    field('types', 'These types appear in both character and weapon creation.') +
    field('functions', 'Define what a weapon does, such as damage, support or healing.') + '</div></fieldset>' +
    '<p class="config-caption">Each list supports up to 30 categories, with 40 characters per name.</p></div>';
  modal('Combat framework', body, [['Save framework', saveFramework], ['Cancel', () => {}]], 'design-dialog config-dialog');
}
function loadFrameworkPackage(key){const p=PACKAGES[key];if(p)for(const k of Object.keys(FRAME_FIELDS))$('#fw-'+k).value=p[k].join(', ');}
function saveFramework(){const f={};for(const k of Object.keys(FRAME_FIELDS)){f[k]=[...new Set($('#fw-'+k).value.split(/[,\n]+/).map(x=>x.trim()).filter(Boolean))];if(f[k].length>30||f[k].some(x=>x.length>40)){alert('Maximum 30 categories per list, 40 characters per name.');return;}}runtime.S.framework=f;R();hud();}
function frameworkCard(){const f=runtime.S.framework||{};return '<div class="c"><h3>Combat framework</h3><p class="mu">Define categories before commissioning roster items. Existing items retain their original attributes.</p>'+Object.entries(FRAME_FIELDS).map(([k,label])=>'<p><b>'+label+'</b>: '+esc((f[k]||[]).join(' · ')||'Not defined')+'</p>').join('')+'<button class="bt on" onclick="frameworkEditor()">Configure framework</button><p>Characters: '+(frameworkReady(false)?'Ready':'Locked')+' · Weapons: '+(frameworkReady(true)?'Ready':'Locked')+'</p></div>';}
function rosterSpec(t){const o=RO[t],features=FEATURES.filter((x,i)=>$('#rf'+i)?.checked),complexity=+$('#rc').value;return {cost:o[2]+features.reduce((n,x)=>n+x[1],0)+complexity*o[2]*.5,need:o[3]+features.reduce((n,x)=>n+x[2],0)+complexity*o[3]*.5,appeal:features.reduce((n,x)=>n+x[3],0)+complexity*4,features:features.map(x=>x[0]),complexity};}
function rosterQuote(type) {
  const quote = rosterSpec(type);
  const affordable = runtime.S.cash >= quote.cost;
  $('#rq').innerHTML = '<h3>Commission summary</h3><div class="design-quote-metrics">' +
    '<div><span>Pay on commission</span><strong>' + $f(quote.cost) + '</strong></div>' +
    '<div><span>Production workload</span><strong>' + quote.need + ' pts</strong></div>' +
    '<div><span>Bonus appeal</span><strong>+' + quote.appeal + '</strong></div></div>' +
    '<p class="' + (affordable ? 'ok' : 'bad') + '">' +
    (affordable ? 'Affordable · cash after commission: ' + $f(runtime.S.cash - quote.cost) :
      'Insufficient cash · ' + $f(quote.cost - runtime.S.cash) + ' more needed') + '</p>' +
    '<p class="mu">Includes the selected complexity and optional features.</p>';
}
function addItem(type) {
  if (!RO[type] || !runtime.S.g || runtime.S.ph < 1) return;
  const weapon = type[1] === 'w';
  if (!frameworkReady(weapon)) { frameworkEditor(); return; }
  const body = '<div class="config-form"><p class="design-brief">Shape your ' + (weapon ? 'weapon' : 'character') +
    ', choose its production scope and review the commission before work begins.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Identity and concept</legend><div class="config-fields">' +
    '<label class="config-field"><span>Name</span><input id="rn" maxlength="40" value="' + esc(nm()) + '"></label>' +
    '<label class="config-field"><span>Visual style</span><select id="rs">' + options(STYLES) + '</select></label>' +
    '<label class="config-field config-field-wide"><span>' + (weapon ? 'Concept / lore' : 'Concept / backstory') +
    '</span><textarea id="rl" maxlength="300" rows="4"></textarea><small>Describe the idea behind this design in up to 300 characters.</small></label>' +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Combat profile</legend>' +
    '<p class="config-caption">' + (weapon ? 'Choose the weapon’s function and type.' : 'Choose an element, combat role and weapon type from your framework.') +
    '</p><div class="config-fields">' +
    (weapon ? '' : '<label class="config-field"><span>Element</span><select id="re">' + options(runtime.S.framework.elements) + '</select></label>') +
    '<label class="config-field"><span>' + (weapon ? 'Weapon function' : 'Combat role') + '</span><select id="rr">' +
    options(weapon ? runtime.S.framework.functions : runtime.S.framework.roles) + '</select></label>' +
    '<label class="config-field' + (weapon ? '' : ' config-field-wide') + '"><span>Weapon type</span><select id="rt">' +
    options(runtime.S.framework.types) + '</select></label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Production scope</legend>' +
    '<p class="config-caption">Base design: ' + $f(RO[type][2]) + ' · ' + RO[type][3] + ' work points.</p>' +
    '<div class="config-fields"><label class="config-field config-field-wide"><span>Complexity</span>' +
    '<select id="rc" onchange="rosterQuote(\'' + type + '\')"><option value="0">Standard</option><option value="1">Advanced</option><option value="2">Flagship</option></select>' +
    '<small>Advanced adds 50% of the base cost and work, plus 4 appeal. Flagship adds 100% of the base cost and work, plus 8 appeal.</small>' +
    '</label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">4</span> Optional features</legend>' +
    '<p class="config-caption">Each feature adds its listed cost, work and appeal to the design.</p><div class="design-options">' +
    FEATURES.map((feature, index) => '<label class="design-option"><input type="checkbox" id="rf' + index +
      '" onchange="rosterQuote(\'' + type + '\')"><span class="design-option-body"><b>' + esc(feature[0]) +
      '</b><span class="design-resources">' + $f(feature[1]) + ' · +' + feature[2] + ' work points</span>' +
      '<span class="design-description">+' + feature[3] + ' bonus appeal</span></span></label>').join('') +
    '</div></fieldset><div id="rq" class="design-quote config-summary" aria-live="polite"></div></div>';
  modal('Design ' + RO[type][0], body, [['Commission', () => commission(type)], ['Cancel', () => {}]], 'design-dialog config-dialog');
  rosterQuote(type);
}
function commission(t){const name=$('#rn').value.trim(),q=rosterSpec(t),element=$('#re')?.value,role=$('#rr').value,type=$('#rt').value,style=$('#rs').value,lore=$('#rl').value.trim();if(!frameworkReady(t[1]==='w')||!runtime.S.framework.types.includes(type)||!(t[1]==='w'?runtime.S.framework.functions:runtime.S.framework.roles).includes(role)||(t[1]!=='w'&&!runtime.S.framework.elements.includes(element))||!name||runtime.S.items.some(i=>i.n.toLowerCase()===name.toLowerCase())||runtime.S.cash<q.cost){modal('Cannot commission','Enter a unique name and ensure the studio can afford the design.',[['Back',()=>addItem(t)]]);return;}runtime.S.cash-=q.cost;runtime.S.items.push({id:++runtime.S.iid,t,r:RO[t][1],e:t[1]==='w'?'⚔️':(ICONS[ELEMENTS.indexOf(element)]||'✦'),n:name,pw:0,need:q.need,done:0,element,role,type,style,lore,...q});const j=runtime.S.jobs.roster||(runtime.S.jobs.roster={roles:['art','des'],need:0,prog:0,lb:'Roster'});j.need+=q.need;R();hud();}
function rosterDetails(id){const i=runtime.S.items.find(x=>x.id===id);if(!i)return;modal(esc(i.n),'<p>'+(i.t[1]==='w'?'':esc(i.element||'Unspecified')+' · ')+esc(i.role||'Unspecified')+' · '+esc(i.type||'Unspecified')+'</p><p>Style: '+esc(i.style||'Unspecified')+'</p><p>'+esc(i.lore||'No concept notes')+'</p><p>Features: '+esc((i.features||[]).join(', ')||'None')+'</p><p>Workload: '+i.need+' pts · Cost: '+$f(i.cost??RO[i.t][2])+'</p>',[['Close',()=>{}]]);}
function delItem(t){if(!runtime.S.g||runtime.S.ph)return;const i=runtime.S.items.map(x=>x.t).lastIndexOf(t);if(i<0)return;const it=runtime.S.items[i];runtime.S.cash+=RO[t][2];runtime.S.items.splice(i,1);runtime.S.jobs.roster.need-=it.need;if(runtime.S.jobs.roster.need<=0)delete runtime.S.jobs.roster;R();hud()}

export { frameworkReady, frameworkEditor, loadFrameworkPackage, saveFramework, frameworkCard, rosterSpec, rosterQuote, addItem, commission, rosterDetails, delItem };
