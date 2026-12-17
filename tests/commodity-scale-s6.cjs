'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testCommodityScale(assert){
 commit=()=>{};render=()=>{};save=()=>{};
 const init=model=>{newGame('S6 commodity','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));assert(valid(s,6,model));return JSON.stringify(s);};
 const old=init('bandit-v16'),snap=JSON.parse(old),oldTargets=towns.map((_,i)=>[0,1].map(g=>marketTarget(i,g))),oldCaps=towns.map((_,i)=>[0,1].map(g=>marketCap(g,i))),oldPrices=towns.map((_,i)=>[0,1].map(g=>Array.from({length:marketCap(g,i)+1},(_,k)=>price(i,g,k)))),oldSlots=towns.map((_,i)=>regionalServiceJobs(i)),oldGrant=defenseSupportQuote().amount;
 for(const model of ['bandit-v17','bandit-v18']){
   const state=init(model),flow=model==='bandit-v18'?2:1;
   assert.equal(marketVolumeScale(),2);assert.equal(backgroundThroughputScale(),flow);assert(livelihoodServiceEnabled());assert(livelihoodWageEnabled());assert(!livelihoodSaleEnabled());assert(publicPurchaseEnabled());
   assert.equal(JSON.stringify(s.economy),JSON.stringify(snap.economy));assert.equal(JSON.stringify(s.player),JSON.stringify(snap.player));assert.equal(JSON.stringify(s.npcs),JSON.stringify(snap.npcs));assert.equal(JSON.stringify(s.placeState),JSON.stringify(snap.placeState));assert.equal(defenseSupportQuote().amount,oldGrant);
   for(let i=0;i<towns.length;i++){
     assert.equal(regionalServiceJobs(i),oldSlots[i]);
     for(const g of [0,1]){
       assert.equal(marketTarget(i,g),oldTargets[i][g]*2);assert.equal(marketCap(g,i),oldCaps[i][g]*2);assert.equal(s.towns[i].stock[g],snap.towns[i].stock[g]*2);
       for(let k=0;k<=oldCaps[i][g];k++)assert.equal(price(i,g,k*2),oldPrices[i][g][k]);
     }
   }
   assert.equal(JSON.stringify(hydrateJourney(JSON.parse(state))),state);
   const i=0,g=1,t=s.towns[i],total=economyGoldTotal(s,s.economy.accounts);t.stock[g]=5;
   const out=settleRegionalBackground(s,i,g,2,3);assert.equal(out.consumed,2*flow);assert.equal(out.produced,3*flow);assert.equal(t.stock[g],5+flow);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
   t.stock[g]=marketCap(g,i);const capped=settleRegionalBackground(s,i,g,0,3);assert.equal(capped.produced,0);
   t.stock[g]=marketTarget(i,g)+1;assert.equal(publicDeliverySource(i,g),1);assert.equal(publicPurchaseQuote(i,g).qty,0);
   t.stock[g]=marketTarget(i,g)-1;assert.equal(publicDeliverySource(i,g),0);assert.equal(publicPurchaseQuote(i,g).qty,1);
   const a=s.economy.accounts[i].gold,plan=externalTownPlan(s,i,100);assert(plan);for(const k of [0,1]){assert(plan.row.imports[k]<=CONFIG.externalEconomy.imports[i][k]);assert(plan.row.exports[k]<=CONFIG.externalEconomy.exports[i][k]);}assert.equal(s.economy.accounts[i].gold,a);
 }
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testCommodityScale.toString()+'\nreturn testCommodityScale(assert);')(...args,assert);
console.log('PASS S6 commodity scale candidates');
