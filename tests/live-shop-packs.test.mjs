import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { economyPacksOf, configureEconomyPacks, validEconomyPacksState,
  defaultEconomyPacks, availablePacks, chooseEconomyPack } from '../src/economy-packs.js';
import { quoteLiveShopPack, saveLiveShopPack, packRewardSummary,
  availablePackRoster, validShopInventory, grantShopPackRewards } from '../src/live-shop-packs.js';
import { livePromotionsScreen, openLiveShopPackEditor, saveLiveShopPackEditor,
  openShopDiscount, saveShopDiscount } from '../src/live-promotions-ui.js';
import { addPromotion, promotionPackOffer } from '../src/live-promotions.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { majorScopeStatus } from '../src/release-scope.js';
import { runPlayerEconomyDay, validatePlayerEconomyState } from '../src/player-economy.js';
import { load } from '../src/storage.js';
import { economyScreen, openEconomyPacks } from '../src/economy-ui.js';

const bundle = (overrides={}) => ({
  name:'Star Voyage collection',priceCents:499,units:880,enabled:true,
  rewards:{ materials:25,skillBooks:3,artifactCaches:2,cosmeticVouchers:1,tickets:2,
    weaponId:12,characterId:10 },...overrides
});
function shop(t,phase=3) {
  const {state,fields}=gameFixture(t,phase);
  state.items=[
    {id:10,t:'5c',r:5,n:'Lumi',done:1,releasePending:false,pw:90},
    {id:11,t:'5c',r:5,n:'Unreleased',done:1,releasePending:true,pw:90},
    {id:12,t:'5w',r:5,n:'Starlight Blade',done:1,releasePending:false,pw:90},
    {id:13,t:'4w',r:4,n:'Under construction',done:0,pw:10}
  ];
  state.iid=13;
  return {state,fields};
}
test('Development packs are immutable after launch but remain discountable',t=>{
  const {state}=shop(t);
  const original=structuredClone(state.economyPacks),cash=state.cash;
  assert.equal(openEconomyPacks(),false);
  assert.match(economyScreen(),/Open Live Shop/);
  assert.doesNotMatch(economyScreen(),/onclick="openEconomyPacks\(\)"/);
  assert.equal(configureEconomyPacks(state,original.packs).ok,false);
  assert.equal(saveLiveShopPack(state,bundle(),'starter').ok,false);
  assert.match(quoteLiveShopPack(state,bundle(),'starter').error,/locked/);
  assert.deepEqual(state.economyPacks,original);
  assert.equal(state.cash,cash);
  const plan=createUpdatePlan(state,'Sale week','major').plan;
  const promo=addPromotion(state,{planId:plan.id,presetId:'discount',
    packId:'starter',level:1,startWeek:Math.floor(state.d/7)+1});
  assert.equal(promo.ok,true,promo.error);
  plan.status='published';plan.publishedWeek=Math.floor(state.d/7)+1;
  assert.equal(promotionPackOffer(state,original.packs[0]).priceCents,79);
  assert.equal(state.economyPacks.packs[0].priceCents,99,'discount never rewrites base price');
  assert.equal(state.economyPacks.packs[0].source,undefined);
});

test('Live packs accept release-ready character and weapon bonuses and can be edited repeatedly',t=>{
  const {state}=shop(t),cash=state.cash;
  const result=saveLiveShopPack(state,bundle());
  assert.equal(result.ok,true,result.error);
  assert.equal(result.pack.id,'custom-1');
  assert.equal(result.pack.source,'live');
  assert.deepEqual(result.pack.rewards,bundle().rewards);
  assert.equal(state.economyPacks.nextId,2);
  assert.equal(validEconomyPacksState(state),true);
  assert.deepEqual(availablePackRoster(state,'weapon').map(item=>item.id),[12]);
  assert.deepEqual(availablePackRoster(state,'character').map(item=>item.id),[10]);
  assert.ok(packRewardSummary(result.pack,state).some(text=>text.includes('Starlight Blade')));
  assert.ok(packRewardSummary(result.pack,state).some(text=>text.includes('Lumi')));
  const edited=saveLiveShopPack(state,bundle({name:'Voyage II',priceCents:899,
    rewards:{materials:150,skillBooks:0,artifactCaches:0,cosmeticVouchers:4,tickets:0,
      weaponId:12,characterId:10}}),'custom-1');
  assert.equal(edited.ok,true,edited.error);
  assert.equal(edited.pack.id,'custom-1');
  assert.equal(state.economyPacks.packs.length,5);
  assert.equal(state.economyPacks.packs[4].name,'Voyage II');
  assert.equal(state.economyPacks.packs[4].priceCents,899);
  assert.equal(state.economyPacks.packs[4].rewards.materials,150);
  assert.equal(state.cash,cash,'shop configuration never creates revenue or spends studio funds');
  assert.equal(load(JSON.stringify(state)),true,'complete live bundles survive saved-game validation');
  assert.equal(runtime.S.economyPacks.packs[4].source,'live');
  assert.equal(runtime.S.economyPacks.packs[4].rewards.weaponId,12);
});

test('Pack creation and editing reject invalid prices, duplicates, unreleased roster and forged identities atomically',t=>{
  const {state}=shop(t),original=JSON.stringify(state);
  for(const input of [
    bundle({name:'Starter pack'}),bundle({priceCents:0}),bundle({priceCents:10000}),
    bundle({units:0}),bundle({rewards:{tickets:1000}}),
    bundle({rewards:{weaponId:13}}),bundle({rewards:{characterId:11}}),
    bundle({rewards:{weaponId:999}}),bundle({rewards:{materials:1.2}}),
    bundle({enabled:'yes'})
  ]) {
    assert.equal(saveLiveShopPack(state,input).ok,false,JSON.stringify(input));
    assert.equal(JSON.stringify(state),original,'rejected bundle never changes state');
  }
  assert.equal(saveLiveShopPack(state,bundle()).ok,true);
  const before=JSON.stringify(state);
  assert.equal(saveLiveShopPack(state,bundle({priceCents:0}),'custom-1').ok,false);
  assert.equal(saveLiveShopPack(state,bundle(),'deluxe').ok,false);
  assert.equal(JSON.stringify(state),before);
  const forged=structuredClone(state);
  forged.economyPacks.packs[0].source='live';
  forged.economyPacks.packs[0].rewards={materials:1};
  assert.equal(validEconomyPacksState(forged),false);
  const malformed=structuredClone(state);
  malformed.economyPacks.packs.at(-1).rewards.weaponId=-1;
  assert.equal(validEconomyPacksState(malformed),false);
  assert.equal(load(JSON.stringify(malformed)),false);
  assert.strictEqual(runtime.S,state,'save rejection does not reset game state');
});

test('A pre-launch custom pack stays locked in live mode, and old save formats are still supported',t=>{
  const {state}=shop(t,1);
  const proposal=[...defaultEconomyPacks().packs,{id:'custom-1',name:'Old expansion',
    priceCents:399,units:920,enabled:true}];
  assert.equal(configureEconomyPacks(state,proposal).ok,true);
  state.ph=3;
  assert.equal(quoteLiveShopPack(state,bundle(),'custom-1').ok,false);
  assert.equal(saveLiveShopPack(state,bundle()).ok,true);
  assert.equal(state.economyPacks.packs[4].source,undefined);
  assert.equal(state.economyPacks.packs[5].source,'live');
  const snapshot=JSON.stringify(state);
  assert.equal(load(snapshot),true);
  assert.equal(runtime.S.economyPacks.packs[4].source,undefined);
  const legacy=JSON.parse(snapshot);
  delete legacy.economyPacks;
  assert.equal(load(JSON.stringify(legacy)),true);
  assert.equal(runtime.S.economyPacks.packs.length,4);
});

test('Shop items and released roster copies are delivered only on genuine player purchases',t=>{
  const {state}=shop(t);
  const sale=saveLiveShopPack(state,bundle({priceCents:99,units:960}));
  assert.equal(sale.ok,true,sale.error);
  state.economyPacks.packs.filter(pack=>pack.source!=='live')
    .forEach(pack=>{pack.enabled=false;});
  assert.equal(validEconomyPacksState(state),true);
  state.bans=[{id:1,kind:'standard',name:'Permanent',pool:[10],item:10,s:1,w:null,rate:.8}];
  state.mau=10000;
  const before=state.cash;
  const report=runPlayerEconomyDay(state,{random:()=>0});
  assert.ok(report.revenue>0,'a player with spending budget buys the pack');
  const row=report.packSales.find(entry=>entry.id==='custom-1');
  assert.ok(row.purchases>0);
  assert.ok(row.revenue>0);
  assert.equal(state.cash,before,'simulated revenue is booked by the existing game tick, not pack creation');
  const wallets=state.playerEconomy.wallets.filter(wallet=>wallet.shopInventory);
  assert.ok(wallets.length>0,'purchased item rewards reach actual representative wallets');
  assert.ok(wallets.some(wallet=>wallet.shopInventory.materials>=25));
  assert.ok(wallets.some(wallet=>wallet.shopInventory.skillBooks>=3));
  assert.ok(wallets.some(wallet=>wallet.shopInventory.weaponId===undefined &&
    wallet.shopInventory.weapons['12']>=1));
  assert.ok(wallets.some(wallet=>wallet.shopInventory.characters['10']>=1));
  assert.ok(wallets.some(wallet=>wallet.shopInventory.tickets>=2));
  assert.equal(validatePlayerEconomyState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.ok(runtime.S.playerEconomy.wallets.some(wallet=>wallet.shopInventory?.weapons['12']>=1));
  const repeated=runPlayerEconomyDay(runtime.S,{random:()=>0});
  assert.equal(repeated.processed,false,'same-day repeat cannot grant free item copies or extra sales');
});

test('Granting bonuses does not run during previews and cannot double grant without a purchase',t=>{
  const {state}=shop(t);
  const result=saveLiveShopPack(state,bundle());
  const wallet={paidTickets:0,earned:0,shopInventory:undefined};
  assert.equal(chooseEconomyPack(state,{budgetCents:0,shortage:200,pullCost:160,
    access:'Earned and purchased',profileId:'light'}),null);
  assert.equal(wallet.shopInventory,undefined);
  const preview=availablePacks(state,160);
  assert.equal(preview.length,5);
  assert.equal(wallet.shopInventory,undefined,'rendering shop does not grant rewards');
  assert.equal(grantShopPackRewards(wallet,result.pack),2);
  assert.equal(wallet.shopInventory.materials,25);
  assert.equal(wallet.shopInventory.weapons['12'],1);
  assert.equal(wallet.shopInventory.characters['10'],1);
  assert.equal(wallet.paidTickets,2);
  assert.equal(validShopInventory(wallet.shopInventory),true);
  wallet.shopInventory.weapons['-1']=100;
  assert.equal(validShopInventory(wallet.shopInventory),false);
});

test('Promotion UI resembles a shop and exposes Edit only for Live-created packs',t=>{
  const {state,fields}=shop(t);
  assert.equal(saveLiveShopPack(state,bundle()).ok,true);
  const html=livePromotionsScreen(state);
  assert.match(html,/data-live-shop="true"/);
  assert.equal((html.match(/class="promotion-shop-card /g)||[]).length,5);
  assert.match(html,/data-shop-pack="starter" data-pack-origin="development"/);
  assert.match(html,/data-shop-pack="custom-1" data-pack-origin="live"/);
  assert.match(html,/Live-created · Editable/);
  assert.match(html,/Development · Locked/);
  assert.match(html,/openShopDiscount\('starter'\)/);
  assert.match(html,/openLiveShopPackEditor\('custom-1'\)/);
  assert.doesNotMatch(html,/openLiveShopPackEditor\('starter'\)/);
  assert.match(html,/upgrade materials/i);
  assert.match(html,/Starlight Blade/);
  assert.match(html,/Create new pack/);
  assert.match(html,/Promotion schedule/);
  assert.doesNotMatch(html,/data-promotion-type=|promotion-campaigns|Additional promotional campaigns/,
    'the redundant four-card campaign builder has been removed');
  assert.doesNotMatch(html,/createLivePromotion\\(/);
  assert.equal(openLiveShopPackEditor('starter'),false);
  assert.equal(openLiveShopPackEditor('custom-1'),true);
  assert.match(fields.get('#md').innerHTML,/Edit Live pack/);
  assert.match(fields.get('#md').innerHTML,/Released weapon/);
});

test('Removed extra campaign builder leaves no dead startup action', async () => {
  const { readFileSync } = await import('node:fs');
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  const promotionUI=readFileSync(new URL('../src/live-promotions-ui.js',import.meta.url),'utf8');
  assert.doesNotMatch(main,/createLivePromotion/, 'unused global handler must not break startup');
  assert.doesNotMatch(promotionUI,/createLivePromotion|promotion-campaigns/,
    'hidden builder and its event handlers are removed instead of merely hidden');
});

test('Live pack editor and quick discount apply real model actions',t=>{
  const {state,fields}=shop(t);
  assert.equal(openLiveShopPackEditor(),true);
  assert.match(fields.get('#md').innerHTML,/Create Live pack/);
  for(const [id,value] of Object.entries({
    '#live-shop-pack-name':'Holiday collector pack',
    '#live-shop-pack-price':'7.99',
    '#live-shop-pack-units':'1280',
    '#live-shop-reward-materials':'55',
    '#live-shop-reward-skillBooks':'5',
    '#live-shop-reward-artifactCaches':'2',
    '#live-shop-reward-cosmeticVouchers':'1',
    '#live-shop-reward-tickets':'1',
    '#live-shop-reward-weaponId':'12',
    '#live-shop-reward-characterId':'10'
  })) fields.set(id,{value});
  fields.set('#live-shop-pack-enabled',{checked:true});
  assert.equal(saveLiveShopPackEditor(),true);
  assert.equal(state.economyPacks.packs.length,5);
  assert.equal(state.economyPacks.packs[4].name,'Holiday collector pack');
  assert.equal(state.economyPacks.packs[4].rewards.weaponId,12);
  assert.equal(state.economyPacks.packs[4].rewards.materials,55);
  const plan=createUpdatePlan(state,'Launch new discounts','major').plan;
  assert.equal(openShopDiscount('starter'),true);
  assert.match(fields.get('#md').innerHTML,/Discount · Starter pack/);
  fields.set('#live-shop-discount-level',{value:'1'});
  fields.set('#live-shop-discount-week',{value:String(Math.floor(state.d/7)+1)});
  assert.equal(saveShopDiscount(),true);
  assert.equal(state.livePromotions.length,1);
  assert.equal(state.livePromotions[0].packId,'starter');
  assert.equal(state.livePromotions[0].planId,plan.id);
  assert.equal(state.livePromotions[0].presetId,'discount');
  assert.equal(majorScopeStatus(state,plan).counts.promotions,1,
    'a discount scheduled on the shop pack still satisfies the major release promotion requirement');
  const html=livePromotionsScreen(state);
  assert.match(html,/data-promotion-id="1"/);
  assert.match(html,/Discount packs/);
  assert.doesNotMatch(html,/Additional promotional campaigns|data-promotion-type=/);
});
