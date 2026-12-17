'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testServiceOpportunity(assert){
 commit=()=>{};render=()=>{};save=()=>{};newGame('S6 service','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v16'));assert(valid(s,6,'bandit-v16'));assert(!valid(s,6,'bandit-v15'));assert(livelihoodWageEnabled());assert(!livelihoodSaleEnabled());assert(publicPurchaseEnabled());
 const caps=[4,5,3,6,4],old=[2,3,2,3,2];
 for(let i=0;i<towns.length;i++){
   assert.equal(regionalServiceJobs(i),caps[i]);assert.equal(regionalServiceJobs(i,{v:6,banditState:{model:'bandit-v15'}}),old[i]);assert.equal(regionalServiceJobs(i,{v:5}),2);
   assert.equal(townOperatingBudget(i).service,serviceWorkSlots(i)*baseTownWorkWage(price(i,0)));
 }
 for(let p=2;p<=25;p++)assert.equal(baseTownWorkWage(p),baseTownWorkWage(p,{v:6,banditState:{model:'bandit-v15'}}));
 const p=s.player,i=p.loc,t=s.towns[i],a=s.economy.accounts[i],actors=[p,...s.npcs.filter(n=>n.loc===i)];t.stock[0]=marketTarget(i,0);
 const total=economyGoldTotal(s,s.economy.accounts),stock=t.stock[0],wage=workWage(i,p),before=a.gold;
 for(let k=0;k<caps[i];k++){const q=reserveTownWork(s,p,wage);assert(q);assert.equal(q.type,'service');assert.equal(q.escrow,wage);assert.equal(serviceWorkSlots(i),caps[i]-k-1);assert.equal(finishReservedTownWork(s,p),'service');assert.equal(workServiceUsed(s,i),k+1);assert.equal(t.stock[0],stock);assert.equal(economyGoldTotal(s,s.economy.accounts),total);}
 assert.equal(a.gold,before-wage*caps[i]);assert.equal(serviceWorkSlots(i),0);assert.equal(reserveTownWork(s,p,wage),null);assert(valid(s,6,'bandit-v16'));const snap=JSON.stringify(s);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(snap))),snap);
 // Slots are a shared capacity, not free per actor or per reload.
 for(const n of actors.slice(1))assert.equal(reserveTownWork(s,n,workWage(i,n)),null);
 t.serviceWork={day:s.day,used:2};const saved=JSON.stringify(s);assert.equal(serviceWorkSlots(i),2);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(saved))),saved);
 const q=reserveTownWork(s,p,wage);assert(q);assert.equal(serviceWorkSlots(i),1);assert.equal(releaseUnstartedTownWork(s,p),true);assert.equal(serviceWorkSlots(i),2);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
 const cash=a.gold;a.gold=0;assert.equal(payableWorkSlots(i,p),0);assert.equal(reserveTownWork(s,p,wage),null);a.gold=cash;
 // Prioritize real food production; do not create stock for service work.
 t.stock[0]--;const production=reserveTownWork(s,p,workWage(i,p));assert(production);assert.equal(production.type,'production');assert.equal(finishReservedTownWork(s,p),'production');assert.equal(t.stock[0],stock);assert.equal(workServiceUsed(s,i),2);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
 t.serviceWork.day=s.day-1;assert.equal(workServiceUsed(s,i),0);assert.equal(serviceWorkSlots(i),caps[i]);
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testServiceOpportunity.toString()+'\nreturn testServiceOpportunity(assert);')(...args,assert);
console.log('PASS S6 service opportunity candidate');
