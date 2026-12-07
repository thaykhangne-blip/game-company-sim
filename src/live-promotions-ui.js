import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { R, hud } from './ui.js';
import { advisorStatus } from './advisor-engine.js';
import { pendingReleasePlan } from './release-planning.js';
import { economyPacksOf } from './economy-packs.js';
import { PROMOTION_PRESETS, currentWeek, quotePromotion, addPromotion, removePromotion,
  promotionStatus, recommendPromotion } from './live-promotions.js';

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
