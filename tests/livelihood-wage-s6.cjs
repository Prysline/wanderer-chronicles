'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testWage(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S6 wages','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v15'));assert(valid(s,6,'bandit-v15'));assert(!valid(s,6,'bandit-v12'));assert(!livelihoodSaleEnabled());assert(publicPurchaseEnabled());assert(defenseSupportEnabled());
  for(let p=CONFIG.market.buyMin;p<=CONFIG.market.buyMax;p++){
    const legacy=Math.floor((p+CONFIG.life.workWageExtra)/2),base=baseTownWorkWage(p);
    assert.equal(base,Math.max(legacy,Math.ceil(3*p/4)));
    assert(base*4>=3*p);assert(base>=legacy);
    for(const model of ['bandit-v11','bandit-v12'])assert.equal(baseTownWorkWage(p,{v:6,banditState:{model}}),legacy);
    assert.equal(baseTownWorkWage(p,{v:5}),legacy);
  }
  for(let i=0;i<towns.length;i++){
    const q=townOperatingBudget(i);assert.equal(q.service,serviceWorkSlots(i)*Math.max(1,baseTownWorkWage(price(i,0))));assert.equal(q.reserve+q.available,q.gold);
    assert.equal(workWage(i,s.player),baseTownWorkWage(price(i,0))+abilityBonus(s.player,'work',CONFIG.ability.wageStep,CONFIG.ability.wageMax));
  }
  const p=s.player,i=p.loc,t=s.towns[i],a=s.economy.accounts[i],fee=publicTransportFee(i,adj(i)[0]),slots=regionalServiceJobs(i);s.banditState.model='bandit-v11';assert.equal(publicTransportFee(i,adj(i)[0]),fee);assert.equal(regionalServiceJobs(i),slots);s.banditState.model='bandit-v15';
  // Actual admission, locked wage despite changed quote, completion and asset conservation.
  t.stock[0]=0;const total=economyGoldTotal(s,s.economy.accounts),gold=p.gold,cash=a.gold,wage=workWage(i,p),job=reserveTownWork(s,p,wage);
  assert(job);assert.equal(job.type,'production');assert.equal(job.escrow,wage);assert.equal(a.gold,cash-wage);assert.equal(p.gold,gold);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
  t.stock[0]=marketTarget(i,0)-1;assert.equal(finishReservedTownWork(s,p),'production');assert.equal(p.gold,gold+wage);assert.equal(t.stock[0],marketTarget(i,0));assert.equal(economyGoldTotal(s,s.economy.accounts),total);
  const service=reserveTownWork(s,p,workWage(i,p));assert(service);assert.equal(service.type,'service');const stock=t.stock[0];assert.equal(finishReservedTownWork(s,p),'service');assert.equal(t.stock[0],stock);assert.equal(workServiceUsed(s,i),1);assert.equal(economyGoldTotal(s,s.economy.accounts),total);assert(valid(s,6,'bandit-v15'));
  const before=JSON.stringify(s);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(before))),before);
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testWage.toString()+'\nreturn testWage(assert);')(...args,assert);
console.log('PASS S6 wage candidate');
