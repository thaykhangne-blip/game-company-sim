import { reviewEventDates } from './update-setup-ui.js';
import { editRosterCommission } from './roster-commission-edit-ui.js';
import { releasedBannerAction } from './released-banners.js';
import { releasedRosterAction } from './released-roster-ui.js';
import { rosterCompositionAction } from './roster-composition-ui.js';
import { filterDepartments } from './department-workspace.js';
import { openStudioResources, reviewFinanceDelegation, takeOverAllocation } from './finance-allocation-ui.js';
import { bindMetricPanel } from './game-metrics.js';
import { openGameOffice, openGameWorkspace, switchGame, switchToPendingGame, switchSocialGame, manageGameStaff, openGameTeams, transferGameStaff, recruitForGame } from './portfolio-ui.js';
import { startTutorial } from './tutorial.js';
import { focusReleaseSection } from './release-workspace-ui.js';
import { runtime, init } from './state.js';
import { showLoadingScreen, finishLoadingScreen } from './loading-screen.js';
import { isCloudActive } from './cloud-save.js';
import { startStatisticAnimations } from './statistics-motion.js';
import { $ } from './utils.js';
import { configureStage, refreshDesignQuote } from './design-ui.js';
import { reviewUpdateDesigns, configureDesignPlan, refreshDesignPlan, applyDesignPlanStrategy, consultDesignPlanAdvisor, reviewLaunchDesigns } from './design-plan-ui.js';
import { configureRosterStage, refreshRosterStageQuote } from './roster-production-ui.js';
import { hire, beginProd, toPost, setMk, setLaunch } from './development.js';
import { frameworkEditor, loadFrameworkPackage, addFrameworkEntry, updateFrameworkEntry, removeFrameworkEntry, refreshFrameworkEntries, chooseRosterFrameworkEntry, refreshFrameworkIconRows, previewFrameworkIcon, editLegacyFrameworkIcons, rosterQuote, refreshCharacterCommissionPlan, refreshRosterCommissionPlan, applyRosterCommissionPreset, toggleHeroSignature, addItem, reconfigureRosterItem, rosterDetails, delItem, randomizeRosterField, randomizeRoster, toggleRosterSignature, chooseRosterSignature,
  setCharacterOrigin, chooseCharacterBase } from './roster.js';
import { gachaConfig, schedBan, cancelBan } from './gacha.js';
import { setSpeed, commissionUpdate, presentPendingSalesReports, showMandatoryReleaseDelay } from './simulation.js';
import { hireWorkforceIntern, endWorkforceIntern, changeWorkforceRotation, changeWorkforceOutsourcing } from './workforce-teams-ui.js';
import { save, savePersisted, load, startupLoad, dataModal } from './storage.js';
import { hasStoredAccountChoice, bootAccountMode, openAccountPanel, closeAccountPanel, accountView,
  accountSubmit, accountStartTutorial, accountOpenCloud, accountUploadGuest, accountCancelLogin,
  accountContinueGuest, accountRetryStartup, accountRetrySync, accountDownloadBackup,
  accountReloadCloud, accountLogOut, updateAccountIndicator,
  renderAccountPanel } from './account-ui.js';
import { autoCommissionRoster, mc, mclose, openReadinessQA, setup, feedModal, hud, R, setGameTheme, setGameMechanics, toggleLaunchFeature, useLaunchFeatureProposal, applyFeatureCount } from './ui.js';
import { askStudioAdvisor, applyStudioAdvisor } from './advisor-ui.js';
import { openAdvisorChat, closeAdvisorChat, sendAdvisorChatMessage,
  advisorChatQuick, advisorChatKeyDown, advisorChatRecruit, advisorChatJump,
  openStudioChat, selectChatChannel, selectAdvisorGame, respondCEOEvent } from './advisor-chat-view.js';
import { changeTechnology, openTechnologyResearch } from './game-technology-ui.js';
import { searchCatalog, catalogSearchKey } from './catalog-finder.js';
import { openFeatureLab, showFeature, trackResearch, learnGoalStep, addLearnedFeature } from './catalog-navigation.js';
import { selectFeatureResearch } from './feature-research-ui.js';
import { chooseFeatureArea, toggleLiveFeature } from './live-feature-ui.js';
import { openLiveProject, moveLiveOverviewCalendar, openEventCreate, createStudioEvent } from './live-ui.js';
import { toggleBugFixShortlist } from './live-bugfixes-ui.js';
import { beginEndgameRotationUI, addEndgameModeUI, changeEndgameMode, changeEndgameRewards, removeEndgameModeUI, skipEndgameRotationUI } from './live-endgame-ui.js';
import { pitchAction } from './pitch-meeting-ui.js';
import { openNewLiveUpdate, refreshNewLiveVersionChoices, refreshNewLiveReleaseTiming } from './live-update-creation.js';
import { openEventSchedule, selectLiveEvent, moveLiveEventCalendar, placeLiveEvent, clearLiveEvent, startLiveEventDrag, allowLiveEventDrop, dropLiveEvent, advisorArrangeLiveEvents } from './live-events-ui.js';
import { removeLivePromotion, advisorCreatePromotion, openLiveShopPackEditor, saveLiveShopPackEditor, openShopDiscount, saveShopDiscount } from './live-promotions-ui.js';
import { normalizeNavigation, selectTab, selectCEOTab, selectDevelopmentTab, selectDepartment, selectDepartmentTab, selectSocialTab, selectTrainingTab, selectLiveTab, selectFinanceTab, selectMarketTab } from './navigation.js';
import { replayTutorial, changeSetting, changeAppearance, copySaveDiagnostics, manualSave, importSave, confirmResetGame, exportStoredSave, restoreStoredBackup, acceptRecoveredSave } from './settings.js';
import { openReleaseResearch, researchTopic, setResearchFocus } from './training-ui.js';
import { openGroupTraining, refreshRecruitment, recruitStaff, startStaffTraining, confirmCancelStaffTraining,
  confirmDismissStaff, upgradeStaffFacility } from './staff-ui.js';
import { openBannerCreate, openBannerSchedule, openBannerReruns, requestManagerBanners, openBannerEditor, openBannerDraftEditor, refreshBannerEditor, autoChooseLimitedFourStars, toggleLimitedFourStar, saveBannerEditor, deleteBanner, linkReleaseBanner,
  selectBannerDraft, editBannerDraft, placeBannerDraft, startBannerDraftDrag, allowBannerDraftDrop, dropBannerDraft, removeBannerDraft,
  moveBannerCalendar, resetBannerCalendar, jumpToNextBanner, focusBannerCalendar, showBannerFeature } from './banner-ui.js';
import { setEconomyPolicy, openEconomyPacks, addEconomyPack, removeEconomyPack, refreshEconomyPacksQuote, saveEconomyPacks } from './economy-ui.js';
import { selectMarketingCampaign } from './marketing-ui.js';
import { startMarketingCampaign, chooseMarketingType } from './marketing-activity-ui.js';
import { reactToPost, socialFeedSelection, toggleSocialReplies, respondToSocialPost,
  reactToSocialReply, voteSocialPoll as voteSocialPollModel, socialTopicSelection, socialPostTypeSelection } from './social-model.js';
import { setReviewSort, showMoreReviews, showLessReviews } from './app-store-ui.js';
import { setCriticVersion } from './critic-model.js';
import { watchNavigate, toggleWatchSidebar, toggleWatchGroup, setWatchFilter, searchWatchVideos, clearWatchSearch,
  openWatchPlanner, updateWatchHighlights, filterWatchHighlights, clearWatchHighlights, removeWatchHighlight,
  saveWatchLivestream, publishWatchShowcase, selectWatchVideo,
  advanceWatchScene, visitPremiere, dismissPremiere } from './watch-ui.js';
import { STUDIO_POST_TYPES, publishStudioPost } from './social-publicity.js';
import { setHRWorkMode, scheduleHRLeaveFromForm, cancelHRLeave, giveHRBonus, resolveHRCase } from './hr-wellbeing-ui.js';
import { promoteHRStaff, mentorHRStaff, offerHRRetention, applyHRBenefits } from './hr-career-ui.js';
import { selectManagerDepartment, findManagerApplicants, promoteDepartmentHead, hireDepartmentHead, dismissDepartmentHead, coachDepartmentHead } from './manager-ui.js';
import { saveDepartmentPolicy, reviewDepartmentAction } from './department-automation-ui.js';
import { toggleCEOProposal, saveCEODirectives, saveLaunchEdits, saveUpdateEdits, submitCEOManagerEdits, requestCEORevision, approveCEOReport,
  openLaunchExecutiveReview, requestManagerProposals, respondManagerAdvice, applyManagerAlternative,
  chooseCoordinationTradeoff } from './executive-directives-ui.js';
import { reserveTransfer, dayYear, YEAR_DAYS } from './finance-model.js';
import { toggleFinanceBannerList } from './finance-live-report.js';
import { marketPeriod } from './market-model.js';
import { includeUpdateCommissions, setMajorCheckpointChoice, approveMajorCheckpointPlan, openReleasePlanEditor, refreshReleasePlanEditor, saveReleasePlanEditor, startReleasePlanQA,
  openReleaseSchedule, saveReleaseSchedule, chooseReleaseBanners, toggleReleaseLivestream,
  publishReleasePlanNow, cancelReleasePlanDraft, reopenReleaseCEOBrief } from './release-planning-ui.js';
Object.assign(window,{openAdvisorChat,closeAdvisorChat,sendAdvisorChatMessage,
  advisorChatQuick,advisorChatKeyDown,advisorChatRecruit,advisorChatJump,
  openStudioChat,selectChatChannel,selectAdvisorGame,respondCEOEvent});
bindMetricPanel(runtime);
Object.assign(window,{reviewEventDates,reviewUpdateDesigns,includeUpdateCommissions,reviewLaunchDesigns,saveLaunchEdits,saveUpdateEdits});
Object.assign(window,{releasedBannerAction,releasedRosterAction,rosterCompositionAction,pitchAction,filterDepartments,openGameOffice,openGameWorkspace,switchGame,switchToPendingGame,switchSocialGame,openStudioResources,reviewFinanceDelegation,takeOverAllocation,manageGameStaff,openGameTeams,transferGameStaff,recruitForGame});
Object.assign(window,{openReleaseResearch,showMandatoryReleaseDelay,focusReleaseSection,hireWorkforceIntern,endWorkforceIntern,changeWorkforceRotation,changeWorkforceOutsourcing,presentPendingSalesReports,autoCommissionRoster,runtime,$,R,hud,setup,setGameTheme,setGameMechanics,toggleLaunchFeature, useLaunchFeatureProposal, applyFeatureCount,setSpeed,mc,mclose,openReadinessQA,openLiveProject,openNewLiveUpdate,refreshNewLiveVersionChoices,refreshNewLiveReleaseTiming,askStudioAdvisor,applyStudioAdvisor,hire,configureStage,refreshDesignQuote,configureDesignPlan,refreshDesignPlan,applyDesignPlanStrategy,consultDesignPlanAdvisor,configureRosterStage,refreshRosterStageQuote,beginProd,toPost,setMk,setLaunch,addItem,editRosterCommission,reconfigureRosterItem,delItem,rosterDetails,rosterQuote,refreshCharacterCommissionPlan,refreshRosterCommissionPlan,applyRosterCommissionPreset,toggleHeroSignature,frameworkEditor,loadFrameworkPackage,addFrameworkEntry,updateFrameworkEntry,removeFrameworkEntry,refreshFrameworkEntries,chooseRosterFrameworkEntry,refreshFrameworkIconRows,previewFrameworkIcon,editLegacyFrameworkIcons,randomizeRosterField,randomizeRoster,toggleRosterSignature,chooseRosterSignature,setCharacterOrigin,chooseCharacterBase,gachaConfig,schedBan,cancelBan,commissionUpdate,dataModal,feedModal,selectTab,selectCEOTab,selectDevelopmentTab,selectDepartment,selectDepartmentTab,selectSocialTab,selectLiveTab,selectFinanceTab,selectMarketTab,changeSetting,changeAppearance,copySaveDiagnostics,manualSave,importSave,confirmResetGame,exportStoredSave,restoreStoredBackup,acceptRecoveredSave,researchTopic,setResearchFocus,openBannerEditor,refreshBannerEditor,autoChooseLimitedFourStars,toggleLimitedFourStar,saveBannerEditor,deleteBanner,linkReleaseBanner,
  moveBannerCalendar,resetBannerCalendar,jumpToNextBanner,focusBannerCalendar,showBannerFeature});
function commissionCosmeticPreset(id) {
  const target = $('#cosmetic-target-' + id)?.value;
  return commissionUpdate('cosmetic', id, target == null || target === '' ? null : Number(target));
}
Object.assign(window,{searchCatalog,catalogSearchKey,openFeatureLab,showFeature,trackResearch,learnGoalStep,addLearnedFeature});
Object.assign(window,{changeTechnology,openTechnologyResearch,selectFeatureResearch,chooseFeatureArea,toggleLiveFeature,commissionCosmeticPreset,toggleBugFixShortlist,beginEndgameRotationUI,addEndgameModeUI,changeEndgameMode,changeEndgameRewards,removeEndgameModeUI,skipEndgameRotationUI});
Object.assign(window,{openEventCreate,createStudioEvent,openEventSchedule,selectLiveEvent,moveLiveEventCalendar,moveLiveOverviewCalendar,placeLiveEvent,clearLiveEvent,startLiveEventDrag,allowLiveEventDrop,dropLiveEvent,advisorArrangeLiveEvents,removeLivePromotion,advisorCreatePromotion,openLiveShopPackEditor,saveLiveShopPackEditor,openShopDiscount,saveShopDiscount});
Object.assign(window,{setEconomyPolicy,openEconomyPacks,addEconomyPack,removeEconomyPack,
  refreshEconomyPacksQuote,saveEconomyPacks,selectMarketingCampaign,startMarketingCampaign,chooseMarketingType,setMajorCheckpointChoice,approveMajorCheckpointPlan,openReleasePlanEditor,refreshReleasePlanEditor,saveReleasePlanEditor,startReleasePlanQA,
  openReleaseSchedule,saveReleaseSchedule,chooseReleaseBanners,toggleReleaseLivestream,
  publishReleasePlanNow,cancelReleasePlanDraft,reopenReleaseCEOBrief});
Object.assign(window,{openBannerCreate,openBannerSchedule,openBannerReruns,requestManagerBanners,openBannerDraftEditor,selectBannerDraft,editBannerDraft,placeBannerDraft,startBannerDraftDrag,allowBannerDraftDrop,dropBannerDraft,removeBannerDraft});
Object.assign(window,{watchNavigate,toggleWatchSidebar,toggleWatchGroup,setWatchFilter,searchWatchVideos,clearWatchSearch,
  openWatchPlanner,updateWatchHighlights,filterWatchHighlights,clearWatchHighlights,removeWatchHighlight,
  saveWatchLivestream,publishWatchShowcase,selectWatchVideo,
  advanceWatchScene,visitPremiere,dismissPremiere});
Object.assign(window,{selectTrainingTab,openGroupTraining,refreshRecruitment,recruitStaff,startStaffTraining,
  confirmCancelStaffTraining,confirmDismissStaff,upgradeStaffFacility,
  setHRWorkMode,scheduleHRLeaveFromForm,cancelHRLeave,giveHRBonus,resolveHRCase,
  promoteHRStaff,mentorHRStaff,offerHRRetention,applyHRBenefits,
  selectManagerDepartment,findManagerApplicants,promoteDepartmentHead,hireDepartmentHead,dismissDepartmentHead,coachDepartmentHead,
  saveDepartmentPolicy,reviewDepartmentAction,
  requestManagerProposals,respondManagerAdvice,applyManagerAlternative,chooseCoordinationTradeoff,
  toggleCEOProposal,saveCEODirectives,submitCEOManagerEdits,requestCEORevision,approveCEOReport,openLaunchExecutiveReview});
function reactSocialPost(id, action) { const ok = reactToPost(runtime.S, id, action); if (ok) R(); return ok; }
function toggleSocialThread(id) { const ok = toggleSocialReplies(runtime.S, id); if (ok) R(); return ok; }
function setSocialFeed(mode) { const ok = socialFeedSelection(runtime.S, mode); if (ok) R(); return ok; }
function setSocialPostType(type) { const ok = socialPostTypeSelection(runtime.S, type); if (ok) R(); return ok; }
function setSocialTopic(topic) { const ok = socialTopicSelection(runtime.S, topic); if (ok) R(); return ok; }
function reactSocialReply(id, index) { const ok = reactToSocialReply(runtime.S, id, index); if (ok) R(); return ok; }
function respondSocialPost(id, tone) { const ok = respondToSocialPost(runtime.S, id, tone); if (ok) { R(); hud(); } return ok; }
function voteSocialPoll(id, index) { const ok = voteSocialPollModel(runtime.S, id, index); if (ok) R(); return ok; }
function setStoreReviewSort(sort) { const ok = setReviewSort(runtime.S, sort); if (ok) R(); return ok; }
// Re-render the review list without jumping the user back to the top of the
// storefront. Keep keyboard focus on an available paging control.
function updateStoreReviewPages(change) {
  const main = document.querySelector?.('#main');
  const scroll = main?.scrollTop || 0;
  if (!change(runtime.S)) return false;
  R();
  const next = document.querySelector?.('[data-store-more], .store-review-less');
  next?.focus?.({preventScroll:true});
  if (main) main.scrollTop = scroll;
  return true;
}
function showMoreStoreReviews() { return updateStoreReviewPages(showMoreReviews); }
function showLessStoreReviews() { return updateStoreReviewPages(showLessReviews); }
function changeCriticVersion(version) {
  const ok = setCriticVersion(runtime.S, version);
  if (ok) R();
  return ok;
}
function openStoreVersionHistory() {
  selectSocialTab('reviews');
  const section = document.querySelector?.('#store-version-history');
  if (section) {
    section.open = true;
    section.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }
  return !!section;
}
Object.assign(window, { reactSocialPost, reactSocialReply, respondSocialPost, voteSocialPoll,
  toggleSocialThread, setSocialFeed, setSocialPostType, setSocialTopic, setStoreReviewSort,
  showMoreStoreReviews, showLessStoreReviews,
  changeCriticVersion, openStoreVersionHistory });
function setStudioPostType(type) {
  if (!STUDIO_POST_TYPES.some(item => item.id === type)) return false;
  runtime.S.ui ||= {};
  runtime.S.ui.studioPostType = type;
  delete runtime.S.ui.studioPostError;
  delete runtime.S.ui.studioPostMessage;
  R();
  return true;
}
function submitStudioPost() {
  runtime.S.ui ||= {};
  const ui = runtime.S.ui, type = ui.studioPostType || 'hype';
  // User selects the type; the content is generated from game state.
  const result = publishStudioPost(runtime.S,type);
  ui.studioPostError = result.ok ? '' : result.error;
  ui.studioPostMessage = result.ok ? 'Published · +'+result.gain.toFixed(1)+
    ' publicity · '+result.reach.toLocaleString()+' estimated reach' : '';
  R(); hud();
  return result.ok;
}
Object.assign(window, { setStudioPostType, submitStudioPost });
function transferStudioSavings(direction) {
  const amount = Number($('#finance-amount')?.value);
  const result = reserveTransfer(runtime.S, amount, direction);
  runtime.S.ui ||= {};
  runtime.S.ui.financeError = result.ok ? '' : result.error;
  runtime.S.ui.financeMessage = result.ok ?
    (direction === 'deposit' ? 'Deposit added to savings.' : 'Savings returned to operating cash.') : '';
  R(); hud();
  return result.ok;
}
function setFinanceRevenueView(view) {
  if (!['day', 'month', 'year'].includes(view)) return false;
  runtime.S.ui ||= {};
  runtime.S.ui.financeRevenueView = view;
  R(); return true;
}
function setFinanceLedgerYear(year) {
  if (!Number.isSafeInteger(year) || year < 0 || year > dayYear(runtime.S.d)) return false;
  runtime.S.ui.financeLedgerYear = year; R(); return true;
}
function setMarketRankingYear(year) {
  if (!Number.isSafeInteger(year) || year < 1 || year > dayYear(runtime.S.d)) return false;
  runtime.S.ui.marketRankingHistory = year < dayYear(runtime.S.d);
  runtime.S.ui.marketRankingYear = year; R(); return true;
}
function setMarketView(view) {
  if (!['day', 'month', 'year'].includes(view)) return false;
  runtime.S.ui.marketView = view;
  R(); return true;
}
function moveMarketPeriod(direction) {
  if (direction !== 1 && direction !== -1) return false;
  const ui = runtime.S.ui || {}, focus = Number.isSafeInteger(ui.marketFocusDay) ? ui.marketFocusDay : runtime.S.d;
  const period = marketPeriod(ui.marketView || 'month', focus);
  const next = Math.max(0, focus + direction * period.step);
  if (next > runtime.S.d + 2 * YEAR_DAYS) return false;
  ui.marketFocusDay = next;
  R(); return true;
}
function resetMarketPeriod() {
  delete runtime.S.ui.marketFocusDay; R(); return true;
}
Object.assign(window, { toggleFinanceBannerList, transferStudioSavings, setFinanceLedgerYear, setFinanceRevenueView, setMarketRankingYear,
  setMarketView, moveMarketPeriod, resetMarketPeriod });
Object.assign(window, {replayTutorial,openAccountPanel,closeAccountPanel,accountView,accountSubmit,
  accountStartTutorial,accountOpenCloud,accountUploadGuest,accountCancelLogin,accountContinueGuest,
  accountRetryStartup,accountRetrySync,accountDownloadBackup,accountReloadCloud,accountLogOut,
  updateAccountIndicator});
const resumingAccount = hasStoredAccountChoice();
if(resumingAccount)showLoadingScreen('Restoring your studio…');
await bootAccountMode();
normalizeNavigation();
// Periodic cloud writes are simulation-driven. On tab hide, attempt a final
// validated upload only if it differs from the last confirmed snapshot.
 // Browsers can cancel in-flight unload requests; manual Save now is still
 // recommended before closing after important decisions.
function saveBeforeLeaving() {
  if(runtime.entryPending || runtime.accountMode==='practice')return;
  if(isCloudActive()) {
    if(runtime.S?.settings?.autoSave!==false)void savePersisted({force:true});
  } else save();
}
window.addEventListener('pagehide',saveBeforeLeaving);
document.addEventListener?.('visibilitychange', () => {
  if (document.hidden) saveBeforeLeaving();
});
if(!runtime.entryPending){R();hud();}
renderAccountPanel();
startStatisticAnimations();
if(resumingAccount)finishLoadingScreen();
// A saved period-end report must still require acknowledgement, but an
// unselected guest snapshot must never open game UI before login/guest consent.
if(!runtime.entryPending)presentPendingSalesReports();
if(runtime.accountMode==='practice')startTutorial();

// Close navigation popovers on an outside click or Escape. Native details
// keeps Enter, Space and disclosure state in sync with the browser.
const openNavMenus = '#nav .rnd-nav-dropdown[open], #main .subnav-dropdown[open]';
document.addEventListener?.('toggle', event => {
  if (event.target.matches?.('[data-department-nav]:not([open])')) {
    const input=event.target.querySelector('.department-search');
    if(input?.value) { input.value=''; filterDepartments(input); }
  }
  if (!event.target.matches?.(openNavMenus)) return;
  const list = event.target.querySelector('.rnd-nav-list, .subnav-dropdown-menu');
  if (list && list.getBoundingClientRect().bottom > window.innerHeight)
    list.scrollIntoView({block:'nearest', inline:'nearest'});
}, true);
document.addEventListener?.('click', event => {
  for (const menu of document.querySelectorAll(openNavMenus)) {
    if (!menu.contains(event.target) || event.target.closest('button'))
      menu.open = false;
  }
}, true);
document.addEventListener?.('keydown', event => {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.target.matches?.('.department-search') && ['Enter','ArrowDown'].includes(event.key)) {
    const match=event.target.closest('.department-nav-list').querySelector('button:not([hidden])');
    if(match && event.key==='ArrowDown') match.focus();
    else if(match && event.target.value.trim()) match.click();
    event.preventDefault();
    return;
  }
  if (event.key !== 'Escape') return;
  if (runtime.modalOpen && document.querySelector('#md .research-confirm-dialog')) {
    event.preventDefault();
    mc(1);
    return;
  }
  const menu = document.querySelector(openNavMenus);
  if (menu) {
    menu.open = false;
    menu.querySelector('summary')?.focus({preventScroll:true});
  } else if (document.querySelector('#advisor-chat-panel:not([hidden])')) {
    closeAdvisorChat();
  } else return;
  event.preventDefault();
});
