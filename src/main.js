import { runtime, init } from './state.js';
import { $ } from './utils.js';
import { configureStage, refreshDesignQuote } from './design-ui.js';
import { configureRosterStage, refreshRosterStageQuote } from './roster-production-ui.js';
import { hire, beginProd, toPost, setMk, setLaunch, improve } from './development.js';
import { frameworkEditor, loadFrameworkPackage, rosterQuote, addItem, rosterDetails, delItem, randomizeRosterField, randomizeRoster, toggleRosterSignature, chooseRosterSignature } from './roster.js';
import { gachaConfig, schedBan, cancelBan } from './gacha.js';
import { setSpeed, commissionUpdate } from './simulation.js';
import { save, load, dataModal } from './storage.js';
import { mc, setup, feedModal, hud, R, setGameTheme, setGameMechanics } from './ui.js';
import { normalizeNavigation, selectTab, selectDevelopmentTab, selectSocialTab, selectTrainingTab } from './navigation.js';
import { changeSetting, manualSave, exportSave, importSave, confirmResetGame, setSaveDraft } from './settings.js';
import { researchTopic } from './training-ui.js';
import { refreshRecruitment, recruitStaff, startStaffTraining, confirmCancelStaffTraining,
  confirmDismissStaff, upgradeStaffFacility } from './staff-ui.js';
import { openBannerEditor, refreshBannerEditor, saveBannerEditor, deleteBanner } from './banner-ui.js';
import { setEconomyPolicy, openEconomyPacks, addEconomyPack, removeEconomyPack, refreshEconomyPacksQuote, saveEconomyPacks } from './economy-ui.js';
import { selectMarketingCampaign } from './marketing-ui.js';
import { reactToPost, socialFeedSelection, toggleSocialReplies } from './social-model.js';
import { setReviewSort } from './app-store-ui.js';
import { STUDIO_POST_TYPES, publishStudioPost } from './social-publicity.js';
import { openReleasePlanEditor, refreshReleasePlanEditor, saveReleasePlanEditor, startReleasePlanQA,
  openReleaseSchedule, saveReleaseSchedule, publishReleasePlanNow, cancelReleasePlanDraft } from './release-planning-ui.js';
Object.assign(window,{runtime,$,R,hud,setup,setGameTheme,setGameMechanics,setSpeed,mc,hire,configureStage,refreshDesignQuote,configureRosterStage,refreshRosterStageQuote,beginProd,toPost,setMk,setLaunch,improve,addItem,delItem,rosterDetails,rosterQuote,frameworkEditor,loadFrameworkPackage,randomizeRosterField,randomizeRoster,toggleRosterSignature,chooseRosterSignature,gachaConfig,schedBan,cancelBan,commissionUpdate,dataModal,feedModal,selectTab,selectDevelopmentTab,selectSocialTab,changeSetting,manualSave,exportSave,importSave,confirmResetGame,setSaveDraft,researchTopic,openBannerEditor,refreshBannerEditor,saveBannerEditor,deleteBanner});
Object.assign(window,{setEconomyPolicy,openEconomyPacks,refreshEconomyPacksQuote,saveEconomyPacks,selectMarketingCampaign,openReleasePlanEditor,refreshReleasePlanEditor,saveReleasePlanEditor,startReleasePlanQA,
  openReleaseSchedule,saveReleaseSchedule,publishReleasePlanNow,cancelReleasePlanDraft});
Object.assign(window,{selectTrainingTab,refreshRecruitment,recruitStaff,startStaffTraining,
  confirmCancelStaffTraining,confirmDismissStaff,upgradeStaffFacility});
function reactSocialPost(id, action) { const ok = reactToPost(runtime.S, id, action); if (ok) R(); return ok; }
function toggleSocialThread(id) { const ok = toggleSocialReplies(runtime.S, id); if (ok) R(); return ok; }
function setSocialFeed(mode) { const ok = socialFeedSelection(runtime.S, mode); if (ok) R(); return ok; }
function setStoreReviewSort(sort) { const ok = setReviewSort(runtime.S, sort); if (ok) R(); return ok; }
Object.assign(window, { reactSocialPost, toggleSocialThread, setSocialFeed, setStoreReviewSort });
function setStudioPostType(type) {
  if (!STUDIO_POST_TYPES.some(item => item.id === type)) return false;
  runtime.S.ui ||= {};
  runtime.S.ui.studioPostType = type;
  delete runtime.S.ui.studioPostError;
  R();
  return true;
}
function setStudioPostDraft(value) {
  if (typeof value !== 'string') return false;
  runtime.S.ui ||= {};
  runtime.S.ui.studioPostDraft = value.slice(0, 280);
  // Preserve focus while typing; update the existing button without re-rendering.
  const button = document.querySelector('.x-compose-submit');
  if (button) button.disabled = runtime.S.ui.studioPostDraft.trim().length < 10;
  return true;
}
function submitStudioPost() {
  const ui = runtime.S.ui || {}, type = ui.studioPostType || 'teaser';
  const result = publishStudioPost(runtime.S, type, ui.studioPostDraft || '');
  if (!result.ok) ui.studioPostError = result.error;
  else { delete ui.studioPostError; ui.studioPostDraft = ''; }
  R(); hud();
  return result.ok;
}
Object.assign(window, { setStudioPostType, setStudioPostDraft, submitStudioPost });
if(!load())init();
normalizeNavigation();
window.addEventListener('pagehide',save);
R();hud();
