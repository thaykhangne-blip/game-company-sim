import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { R, hud, modal } from './ui.js';
import { advisorStatus } from './advisor-engine.js';
import { pendingReleasePlan } from './release-planning.js';
import { economyPacksOf, MAX_PACKS, MAX_BONUS_ITEMS, availablePacks } from './economy-packs.js';
import { PROMOTION_PRESETS, currentWeek, quotePromotion, addPromotion, removePromotion,
  promotionStatus, recommendPromotion } from './live-promotions.js';
import { SHOP_ITEM_NAMES, availablePackRoster, packRewardSummary,
  saveLiveShopPack as commitLiveShopPack } from './live-shop-packs.js';


const dollars = cents => '
  const plan = pendingReleasePlan(state), advisor = advisorStatus(state);
  const packs = economyPacksOf(state).packs.filter(pack => pack.enabled);
  const firstWeek = Math.max(currentWeek(state), plan?.targetWeek || 0);
  const starts = Array.from({length:12},(_,index) => firstWeek + index);
  const items = state.livePromotions || [];
  const notice = state.ui?.promotionMessage;
  return '<section class="c live-promotion-screen" data-live-category="promotions">' +
    '<div class="workspace-header"><div><h3>Promotions</h3><p class="mu">' +
      'Manage the player shop, create Live bundles and schedule discounts or other campaigns. Development packs cannot be edited after launch.</p></div>' +
      '<button class="bt advisor-call" type="button" onclick="advisorCreatePromotion()"' +
      (!advisor.hired || !plan ? ' disabled' : '') + '>✦ Ask advisor to add</button></div>' +
    (plan ? '<p class="mu">Planning offers for <strong>' + esc(plan.name) + '</strong>' +
      (plan.targetWeek ? ' · release week ' + plan.targetWeek : '') + '</p>' :
      '<p class="workspace-notice">Create an update in Overview before adding a promotion. Existing offers remain active according to their schedules.</p>') +
    (!advisor.hired ? '<p class="mu">Hire a Game advisor in Training → Recruitment to unlock automatic offer recommendations.</p>' : '') +
    (notice ? '<p class="' + (state.ui.promotionError ? 'bad' : 'ok') + '" role="status">' +
      esc(notice) + '</p>' : '') +
    liveShopFront(state,plan) +
    '<details class="promotion-campaigns dashboard-drawer" data-detail-key="live:campaigns">' +
      '<summary>Additional promotional campaigns · bonuses, bundles and goodwill</summary>' +
    '<p class="mu">Optional campaigns are scheduled per release. Use the Discount button on a shop pack for a quicker sale.</p>' +
    '<div class="promotion-options">' + PROMOTION_PRESETS.map(preset => {
      const packSelect = preset.pack ?
        '<label>Target shop pack<select id="promo-pack-' + preset.id + '">' +
        (packs.length ? packs.map(pack => '<option value="' + esc(pack.id) + '">' +
          esc(pack.name) + '</option>').join('') : '<option value="">No enabled shop packs</option>') +
        '</select></label>' : '';
      return '<article class="promotion-offer" data-promotion-type="' + preset.id + '">' +
        '<div class="promotion-offer-head"><span class="promotion-offer-icon">' + preset.icon + '</span>' +
        '<div><h4>' + esc(preset.name) + '</h4><p class="mu">' + esc(preset.description) + '</p></div></div>' +
        '<div class="promotion-config">' + packSelect +
        '<label>Offer strength<select id="promo-level-' + preset.id + '">' +
        preset.levels.map((value,index) => '<option value="' + index + '"' +
          (index === 1 ? ' selected' : '') + '>' + value + (preset.pack ? '% value' : ' satisfaction points') +
          '</option>').join('') + '</select></label>' +
        '<label>Start week<select id="promo-week-' + preset.id + '">' +
        starts.map(week => '<option value="' + week + '">Week ' + week + '</option>').join('') +
        '</select></label></div>' +
        '<div class="promotion-offer-bottom"><small>' +
        preset.durationWeeks + ' week' + (preset.durationWeeks === 1 ? '' : 's') +
        ' · Planning cost from ' + $f(preset.baseCost) + '</small>' +
        '<button class="bt on" onclick="createLivePromotion(\'' + preset.id + '\')"' +
        (!plan || preset.pack && (packs.length === 0 || state.gacha?.access === 'Earned only') ? ' disabled' : '') +
        '>Add promotion</button></div></article>';
    }).join('') + '</div></details>' +
    '<section class="promotion-schedule"><div class="workspace-header"><h4>Promotion schedule</h4>' +
      '<span class="research-status">' + items.filter(promo => promotionStatus(state,promo) === 'active').length +
      ' active</span></div>' +
      (items.length ? '<div class="feature-table-scroll"><table class="feature-table promotion-table">' +
      '<thead><tr><th>Campaign</th><th>Version</th><th>Dates</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
      items.slice().reverse().map(promo => {
        const preset = PROMOTION_PRESETS.find(item => item.id === promo.presetId);
        const owner = state.releasePlans?.find(plan => plan.id === promo.planId);
        const effectiveStart = Math.max(promo.startWeek,owner?.targetWeek || 0,owner?.publishedWeek || 0);
        const status = promotionStatus(state,promo);
        const pack = packs.find(pack => pack.id === promo.packId);
        const canRemove = owner && ['draft','qa','ready'].includes(owner.status);
        return '<tr data-promotion-id="' + promo.id + '"><td><strong>' + esc(preset.name) +
          '</strong><small>' + esc(pack?.name || 'All players') + ' · ' +
          preset.levels[promo.level] + (preset.pack ? '%' : ' points') + '</small></td>' +
          '<td>' + esc(owner?.name || 'Unknown') + '</td><td>Week ' + effectiveStart +
          '–' + (effectiveStart + promo.durationWeeks - 1) + '</td><td><span class="research-status">' +
          esc(status) + '</span></td><td>' +
          (canRemove ? '<button class="bt" onclick="removeLivePromotion(' + promo.id +
            ')">Remove and refund</button>' : '<small class="mu">Locked</small>') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' :
        '<p class="mu">No promotions planned yet. Add a campaign or ask your advisor.</p>') +
    '</section></section>';
}
function notice(result, success) {
  runtime.S.ui ||= {};
  runtime.S.ui.promotionError = !result.ok;
  runtime.S.ui.promotionMessage = result.ok ? success : result.error;
  R(); hud();
  return result.ok;
}
function createLivePromotion(presetId) {
  const plan = pendingReleasePlan(runtime.S);
  if (!plan) return notice({ok:false,error:'Create an update first.'},'');
  const preset = PROMOTION_PRESETS.find(item => item.id === presetId);
  if (!preset) return false;
  const level = Number($('#promo-level-' + preset.id)?.value);
  const packId = preset.pack ? $('#promo-pack-' + preset.id)?.value : null;
  const startWeek = Number($('#promo-week-' + preset.id)?.value);
  const result = addPromotion(runtime.S,{planId:plan.id,presetId,level,packId,startWeek});
  return notice(result,result.ok ? preset.name + ' scheduled for week ' + startWeek + '.' : '');
}
function removeLivePromotion(id) {
  return notice(removePromotion(runtime.S,id),'Unpublished promotion removed and fully refunded.');
}
function advisorCreatePromotion() {
  const status = advisorStatus(runtime.S), plan = pendingReleasePlan(runtime.S);
  if (!status.hired) return notice({ok:false,error:'Hire a Game advisor in Recruitment first.'},'');
  if (!plan) return notice({ok:false,error:'Create a release plan first.'},'');
  const proposal = recommendPromotion(runtime.S,plan.id,status.skill);
  if (!proposal) return notice({ok:false,error:'No affordable, non-overlapping promotion is available.'},'');
  const result = addPromotion(runtime.S,proposal);
  return notice(result,result.ok ? status.advisor.name + ' added a ' +
    PROMOTION_PRESETS.find(item => item.id === proposal.presetId).name +
    ' for week ' + proposal.startWeek + '. ' + proposal.note : '');
}
export { livePromotionsScreen, createLivePromotion, removeLivePromotion, advisorCreatePromotion,
  openLiveShopPackEditor, saveLiveShopPackEditor, openShopDiscount, saveShopDiscount };
+(cents/100).toFixed(2);
let liveShopEditorId = null;
let liveShopDiscountId = null;

// The storefront shares the same price/bonus calculations with player-wallet
// purchases; no preview here books revenue or delivers any items.
function liveShopFront(state,plan) {
  const shop = economyPacksOf(state), offers=availablePacks(state,state.gacha?.cost,state.gacha?.access);
  const currency = state.gacha?.currency || 'premium currency';
  const liveCount=shop.packs.filter(pack => pack.source === 'live').length;
  return '<section class="promotion-storefront" data-live-shop="true">' +
    '<div class="workspace-header promotion-shop-header"><div><h3>In-game shop</h3>' +
      '<p class="mu">Manage the actual packs simulated players purchase. Original Development packs are locked after launch but can receive discounts. Your Live packs remain editable.</p></div>' +
    '<button class="bt on" type="button" onclick="openLiveShopPackEditor()"' +
      (shop.packs.length >= MAX_PACKS ? ' disabled' : '') + '>+ Create new pack</button></div>' +
    '<div class="promotion-store-stats"><span>' + shop.packs.length +
      ' shop packs</span><span>' + (shop.packs.length-liveCount) + ' from Development</span>' +
      '<span>' + liveCount + ' Live-created</span></div>' +
    '<div class="promotion-shop-grid">' + offers.map((offer,index) => {
      const pack = shop.packs.find(item => item.id === offer.id) || offer;
      const isLive=pack.source === 'live', active=!!offer.promotionActive;
      const rewards=packRewardSummary(pack,state);
      const icon = pack.rewards?.weaponId ? '⚔️' : pack.rewards?.characterId ? '🌟' :
        rewards.length ? '🎁' : index % 2 ? '💠' : '💎';
      return '<article class="promotion-shop-card ' + (isLive ? 'is-live-pack' : 'is-development-pack') +
        (active ? ' is-on-sale' : '') + '" data-shop-pack="' + esc(pack.id) +
        '" data-pack-origin="' + (isLive ? 'live' : 'development') + '">' +
        '<div class="promotion-shop-top"><span class="promotion-shop-icon" aria-hidden="true">' +
          icon + '</span><span class="promotion-shop-badge">' +
          (isLive ? 'Live-created · Editable' : 'Development · Locked') + '</span></div>' +
        '<h4>' + esc(pack.name) + '</h4>' +
        '<p class="promotion-shop-currency"><b>' + offer.units.toLocaleString('en-US') +
          '</b> ' + esc(currency) + '</p>' +
        '<div class="promotion-shop-includes"><strong>Package contents</strong>' +
          (rewards.length ? '<ul>' + rewards.map(part => '<li>' + esc(part) + '</li>').join('') + '</ul>' :
            '<p class="mu">Premium currency only</p>') +
        '</div>' +
        '<div class="promotion-shop-price">' +
          (active ? '<s>' + dollars(pack.priceCents) + '</s><span class="shop-sale-tag">Sale</span>' : '') +
          '<strong>' + dollars(offer.priceCents) + '</strong>' +
        '</div>' +
        '<p class="promotion-shop-status">' +
          (pack.enabled ? active ? 'Discount or bonus active now' : 'Available in the player shop' :
            'Currently disabled for purchases') + '</p>' +
        '<div class="promotion-shop-actions">' +
          '<button class="bt on" type="button" onclick="openShopDiscount(\'' + esc(pack.id) + '\')"' +
            (!plan || !pack.enabled || state.gacha?.access === 'Earned only' ? ' disabled' : '') +
            '>🏷️ Discount</button>' +
          (isLive ? '<button class="bt" type="button" onclick="openLiveShopPackEditor(\'' +
            esc(pack.id) + '\')">Edit pack</button>' :
            '<span class="mu promotion-shop-lock">🔒 Contents locked</span>') +
        '</div></article>';
    }).join('') + '</div>' +
    '<p class="mu promotion-shop-hint">Creating or editing a Live pack changes only future purchases. Sale discounts require an active update plan and activate only after that release. Historic player orders and already-granted bonuses remain unchanged.</p>' +
    '</section>';
}
function shopModalError(message) {
  const el = $('#live-shop-pack-error') || $('#live-shop-discount-error');
  if (el) { el.textContent=message; el.hidden=false; }
  return false;
}
function shopSelect(items, current) {
  return '<option value="">None</option>' +
    items.map(item => '<option value="' + item.id + '"' +
      (current === item.id ? ' selected' : '') + '>' +
      esc(item.n)+' · '+item.r+'★</option>').join('');
}
function openLiveShopPackEditor(id = null) {
  const state=runtime.S;
  if (state?.ph !== 3) return false;
  const shop=economyPacksOf(state);
  const pack=id ? shop.packs.find(item => item.id===id) : null;
  if (id && (!pack || pack.source!=='live')) return false;
  if (!pack && shop.packs.length>=MAX_PACKS) return false;
  liveShopEditorId=id;
  const current=pack?.rewards || {};
  const fields = Object.entries(SHOP_ITEM_NAMES).map(([key,label]) =>
    '<label><span>' + esc(label) + '</span><input id="live-shop-reward-' + key +
    '" type="number" min="0" max="' + MAX_BONUS_ITEMS[key] +
    '" step="1" value="' + (current[key] || 0) + '"></label>').join('');
  const weapons=availablePackRoster(state,'weapon'), heroes=availablePackRoster(state,'character');
  const body='<div class="live-shop-editor">' +
    '<p class="mu">Compose a pack for the in-game shop. Choose premium currency, optional upgrade items and released roster members. Players receive extras only when purchasing the pack.</p>' +
    '<div class="live-shop-editor-fields">' +
      '<label><span>Pack name</span><input id="live-shop-pack-name" maxlength="40" value="' +
        esc(pack?.name || 'New Live bundle') + '"></label>' +
      '<label><span>Price (USD)</span><input id="live-shop-pack-price" type="number" min="0.99" max="99.99" step="0.01" value="' +
        ((pack?.priceCents || 499)/100).toFixed(2) + '"></label>' +
      '<label><span>' + esc(state.gacha?.currency || 'Premium currency') +
        '</span><input id="live-shop-pack-units" type="number" min="1" max="100000" step="1" value="' +
        (pack?.units || 880) + '"></label>' +
    '</div><h4>Included bonus items</h4>' +
    '<div class="live-shop-editor-fields">' + fields +
      '<label><span>Released weapon</span><select id="live-shop-reward-weaponId">' +
        shopSelect(weapons,current.weaponId) + '</select></label>' +
      '<label><span>Released character</span><select id="live-shop-reward-characterId">' +
        shopSelect(heroes,current.characterId) + '</select></label>' +
    '</div>' +
    '<label class="live-shop-enable"><input id="live-shop-pack-enabled" type="checkbox"' +
      (!pack || pack.enabled ? ' checked' : '') + '> Offer this pack to players</label>' +
    '<p id="live-shop-pack-error" class="bad" role="alert" hidden></p>' +
    '<p class="mu">Only Live-created packs can be edited. Released roster members may be bundled; planned or unreleased characters and weapons cannot be sold.</p></div>';
  modal(pack ? 'Edit Live pack' : 'Create Live pack',body,
    [[pack?'Save changes':'Create pack',saveLiveShopPackEditor],['Cancel',()=>{liveShopEditorId=null;}]],
    'design-dialog config-dialog live-shop-editor-dialog');
  return true;
}
function saveLiveShopPackEditor() {
  const fields=['materials','skillBooks','artifactCaches','cosmeticVouchers','tickets'];
  const rewards=Object.fromEntries(fields.map(key =>
    [key,Number($('#live-shop-reward-'+key)?.value)]));
  for (const key of ['weaponId','characterId']) {
    const selected=$('#live-shop-reward-'+key)?.value;
    if (selected) rewards[key]=Number(selected);
  }
  const priceText=String($('#live-shop-pack-price')?.value || '');
  const priceCents=/^[0-9]+(?:\.[0-9]{1,2})?$/.test(priceText) ?
    Math.round(Number(priceText)*100) : NaN;
  const result=commitLiveShopPack(runtime.S,{
    name:$('#live-shop-pack-name')?.value || '',
    priceCents,units:Number($('#live-shop-pack-units')?.value),
    enabled:$('#live-shop-pack-enabled')?.checked === true,rewards
  },liveShopEditorId);
  if (!result.ok) return shopModalError(result.error);
  const edited=!!liveShopEditorId;
  liveShopEditorId=null;
  return notice(result,edited ? 'Live pack updated. Future purchases use its new contents.' :
    'New Live pack added to the player shop.');
}
function openShopDiscount(packId) {
  const state=runtime.S,plan=pendingReleasePlan(state);
  const pack=economyPacksOf(state).packs.find(pack => pack.id===packId);
  if (!plan || !pack?.enabled || state?.gacha?.access==='Earned only') return false;
  liveShopDiscountId=packId;
  const preset=PROMOTION_PRESETS.find(preset=>preset.id==='discount');
  const start=Math.max(currentWeek(state),plan.targetWeek || 0);
  const body='<div class="live-shop-discount-editor">' +
    '<p class="mu">Create a two-week discount on <strong>' + esc(pack.name) +
      '</strong>. The offer goes live only after ' + esc(plan.name) + ' is published.</p>' +
    '<div class="live-shop-editor-fields"><label><span>Discount</span><select id="live-shop-discount-level">' +
      preset.levels.map((amount,index)=>'<option value="'+index+'"'+(index===1?' selected':'')+
        '>'+amount+'% off</option>').join('') + '</select></label>' +
      '<label><span>Start week</span><select id="live-shop-discount-week">' +
      Array.from({length:12},(_,index)=>start+index).map(week =>
        '<option value="'+week+'">Week '+week+'</option>').join('') +
      '</select></label></div>' +
    '<p class="mu">Regular pack price: '+dollars(pack.priceCents)+
      ' · Promotion budget from '+$f(preset.baseCost)+'</p>' +
    '<p id="live-shop-discount-error" class="bad" role="alert" hidden></p></div>';
  modal('Discount · '+esc(pack.name),body,
    [['Schedule discount',saveShopDiscount],['Cancel',()=>{liveShopDiscountId=null;}]],
    'design-dialog config-dialog live-shop-discount-dialog');
  return true;
}
function saveShopDiscount() {
  const plan=pendingReleasePlan(runtime.S);
  if (!plan) return shopModalError('Create an active update before scheduling a discount.');
  const level=Number($('#live-shop-discount-level')?.value);
  const startWeek=Number($('#live-shop-discount-week')?.value);
  const result=addPromotion(runtime.S,{planId:plan.id,presetId:'discount',
    packId:liveShopDiscountId,level,startWeek});
  if (!result.ok) return shopModalError(result.error);
  liveShopDiscountId=null;
  return notice(result,'Discount scheduled for week '+startWeek+'.');
}

function livePromotionsScreen(state) {
  const plan = pendingReleasePlan(state), advisor = advisorStatus(state);
  const packs = economyPacksOf(state).packs.filter(pack => pack.enabled);
  const firstWeek = Math.max(currentWeek(state), plan?.targetWeek || 0);
  const starts = Array.from({length:12},(_,index) => firstWeek + index);
  const items = state.livePromotions || [];
  const notice = state.ui?.promotionMessage;
  return '<section class="c live-promotion-screen" data-live-category="promotions">' +
    '<div class="workspace-header"><div><h3>Promotions</h3><p class="mu">' +
      'Prepare limited-time shop discounts, bonus packages and community goodwill campaigns. Offers activate only after their version is released, and shift with delayed releases.</p></div>' +
      '<button class="bt advisor-call" type="button" onclick="advisorCreatePromotion()"' +
      (!advisor.hired || !plan ? ' disabled' : '') + '>✦ Ask advisor to add</button></div>' +
    (plan ? '<p class="mu">Planning offers for <strong>' + esc(plan.name) + '</strong>' +
      (plan.targetWeek ? ' · release week ' + plan.targetWeek : '') + '</p>' :
      '<p class="workspace-notice">Create an update in Overview before adding a promotion. Existing offers remain active according to their schedules.</p>') +
    (!advisor.hired ? '<p class="mu">Hire a Game advisor in Training → Recruitment to unlock automatic offer recommendations.</p>' : '') +
    (notice ? '<p class="' + (state.ui.promotionError ? 'bad' : 'ok') + '" role="status">' +
      esc(notice) + '</p>' : '') +
    '<div class="promotion-options">' + PROMOTION_PRESETS.map(preset => {
      const packSelect = preset.pack ?
        '<label>Target shop pack<select id="promo-pack-' + preset.id + '">' +
        (packs.length ? packs.map(pack => '<option value="' + esc(pack.id) + '">' +
          esc(pack.name) + '</option>').join('') : '<option value="">No enabled shop packs</option>') +
        '</select></label>' : '';
      return '<article class="promotion-offer" data-promotion-type="' + preset.id + '">' +
        '<div class="promotion-offer-head"><span class="promotion-offer-icon">' + preset.icon + '</span>' +
        '<div><h4>' + esc(preset.name) + '</h4><p class="mu">' + esc(preset.description) + '</p></div></div>' +
        '<div class="promotion-config">' + packSelect +
        '<label>Offer strength<select id="promo-level-' + preset.id + '">' +
        preset.levels.map((value,index) => '<option value="' + index + '"' +
          (index === 1 ? ' selected' : '') + '>' + value + (preset.pack ? '% value' : ' satisfaction points') +
          '</option>').join('') + '</select></label>' +
        '<label>Start week<select id="promo-week-' + preset.id + '">' +
        starts.map(week => '<option value="' + week + '">Week ' + week + '</option>').join('') +
        '</select></label></div>' +
        '<div class="promotion-offer-bottom"><small>' +
        preset.durationWeeks + ' week' + (preset.durationWeeks === 1 ? '' : 's') +
        ' · Planning cost from ' + $f(preset.baseCost) + '</small>' +
        '<button class="bt on" onclick="createLivePromotion(\'' + preset.id + '\')"' +
        (!plan || preset.pack && (packs.length === 0 || state.gacha?.access === 'Earned only') ? ' disabled' : '') +
        '>Add promotion</button></div></article>';
    }).join('') + '</div>' +
    '<section class="promotion-schedule"><div class="workspace-header"><h4>Promotion schedule</h4>' +
      '<span class="research-status">' + items.filter(promo => promotionStatus(state,promo) === 'active').length +
      ' active</span></div>' +
      (items.length ? '<div class="feature-table-scroll"><table class="feature-table promotion-table">' +
      '<thead><tr><th>Campaign</th><th>Version</th><th>Dates</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
      items.slice().reverse().map(promo => {
        const preset = PROMOTION_PRESETS.find(item => item.id === promo.presetId);
        const owner = state.releasePlans?.find(plan => plan.id === promo.planId);
        const effectiveStart = Math.max(promo.startWeek,owner?.targetWeek || 0,owner?.publishedWeek || 0);
        const status = promotionStatus(state,promo);
        const pack = packs.find(pack => pack.id === promo.packId);
        const canRemove = owner && ['draft','qa','ready'].includes(owner.status);
        return '<tr data-promotion-id="' + promo.id + '"><td><strong>' + esc(preset.name) +
          '</strong><small>' + esc(pack?.name || 'All players') + ' · ' +
          preset.levels[promo.level] + (preset.pack ? '%' : ' points') + '</small></td>' +
          '<td>' + esc(owner?.name || 'Unknown') + '</td><td>Week ' + effectiveStart +
          '–' + (effectiveStart + promo.durationWeeks - 1) + '</td><td><span class="research-status">' +
          esc(status) + '</span></td><td>' +
          (canRemove ? '<button class="bt" onclick="removeLivePromotion(' + promo.id +
            ')">Remove and refund</button>' : '<small class="mu">Locked</small>') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' :
        '<p class="mu">No promotions planned yet. Add a campaign or ask your advisor.</p>') +
    '</section></section>';
}
function notice(result, success) {
  runtime.S.ui ||= {};
  runtime.S.ui.promotionError = !result.ok;
  runtime.S.ui.promotionMessage = result.ok ? success : result.error;
  R(); hud();
  return result.ok;
}
function createLivePromotion(presetId) {
  const plan = pendingReleasePlan(runtime.S);
  if (!plan) return notice({ok:false,error:'Create an update first.'},'');
  const preset = PROMOTION_PRESETS.find(item => item.id === presetId);
  if (!preset) return false;
  const level = Number($('#promo-level-' + preset.id)?.value);
  const packId = preset.pack ? $('#promo-pack-' + preset.id)?.value : null;
  const startWeek = Number($('#promo-week-' + preset.id)?.value);
  const result = addPromotion(runtime.S,{planId:plan.id,presetId,level,packId,startWeek});
  return notice(result,result.ok ? preset.name + ' scheduled for week ' + startWeek + '.' : '');
}
function removeLivePromotion(id) {
  return notice(removePromotion(runtime.S,id),'Unpublished promotion removed and fully refunded.');
}
function advisorCreatePromotion() {
  const status = advisorStatus(runtime.S), plan = pendingReleasePlan(runtime.S);
  if (!status.hired) return notice({ok:false,error:'Hire a Game advisor in Recruitment first.'},'');
  if (!plan) return notice({ok:false,error:'Create a release plan first.'},'');
  const proposal = recommendPromotion(runtime.S,plan.id,status.skill);
  if (!proposal) return notice({ok:false,error:'No affordable, non-overlapping promotion is available.'},'');
  const result = addPromotion(runtime.S,proposal);
  return notice(result,result.ok ? status.advisor.name + ' added a ' +
    PROMOTION_PRESETS.find(item => item.id === proposal.presetId).name +
    ' for week ' + proposal.startWeek + '. ' + proposal.note : '');
}
export { livePromotionsScreen, createLivePromotion, removeLivePromotion, advisorCreatePromotion };
