import { C } from './config.js';
import { defaultEconomyPacks } from './economy-packs.js';
import { initialFinance } from './finance-model.js';
import { initialSalesReports } from './sales-reports.js';
import { initialMarket } from './market-model.js';
import { initialLiveHealth } from './live-pressure.js';
import { initialLiveAnalytics } from './live-analytics.js';
import { initialCEOEvents } from './ceo-events.js';

const runtime={S:undefined,timer:null,speed:0,tab:'dev',modalOpen:false,MB:[],mem:null,saveProtection:null};
function rnd(){let t=runtime.S.rs+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}
const pick=a=>a[Math.floor(rnd()*a.length)];
const nm=()=>pick(['Ka','Mi','Se','Lu','Ra','Vi','No','Ta','Ei','Zo'])+pick(['ra','lin','ko','ri','sha','vel','mi','dar'])+pick(['','n','x','a','el']);
const wk=()=>Math.floor(runtime.S.d/7)+1;
function init(){runtime.saveValidationError=null;runtime.S=freshState()}
function freshState(d=0){const rs=Date.now()&0xffffffff;return {rs,d,cash:C.cash,g:null,studio:null,advisorChat:{version:1,nextId:1,messages:[]},ceoEvents:initialCEOEvents({rs,d}),ph:0,inv:{},st:{des:0,art:0,eng:0,cm:0},items:[],jobs:{},q:{},mk:null,lw:0,qa:0,bans:[],act:0,hype:0,mau:0,sat:60,drev:0,bannerRevenue:0,designVersion:1,rosterVersion:1,releaseVersion:1,releasePlanningVersion:1,releasePlans:[],releasePlanId:0,releaseContent:{},designDelivered:{},designChoices:{},research:{points:0,earned:0,unlocked:{},levels:{}},releases:[],reviews:[],reviewKeys:{},economyPacks:defaultEconomyPacks(),livePromotions:[],livePromotionId:0,settings:{autoSave:true,pauseOnHidden:true,reducedMotion:false,appearance:'dark'},wr:0,lr:0,lc:0,hist:[],posts:[],socialPostId:0,finance:initialFinance({d:0,cash:C.cash}),salesReports:initialSalesReports(),market:initialMarket(),liveHealth:initialLiveHealth(),liveAnalytics:initialLiveAnalytics(),socialPublicity:{hype:0,lastPostDay:null,lastDecayDay:null,totalPosts:0,lastGain:0,lastReach:0},marketingActivities:{version:1,nextId:0,lastDay:null,history:[]},cmp:{},ui:{},iid:0,bid:0,over:0}}

export { runtime, rnd, pick, nm, wk, init, freshState };
