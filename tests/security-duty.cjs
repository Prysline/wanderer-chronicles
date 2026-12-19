'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testSecurity(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B3 基礎治安','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v5'));CONFIG.visitor.maxActive=0;
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','測試隔離',20000);}
  s.player.loc=4;s.player.food=30;observePlace(s,s.player,'town-4');reconcileLifeProgress();const p=s.player,acct=s.economy.accounts[4];
  const ledger=JSON.stringify(s.economy.ledger),gold=p.gold,cash=acct.gold;
  assert.equal(securityCap('guard:4'),2);assert.equal(securityCap('guard:0'),1);assert(!startLifeActivity('guard',120));
  assert(startLifeActivity('guard',120,{mode:'time'},null,'steady','avoid',null,'guard'));assert.equal(acct.gold,cash-3);assert.equal(p.gold,gold);assert(valid(s,6,'bandit-v5'));assert(!valid(s,6,'bandit-v4'));
  advanceLifeActivity(60);const snap=JSON.stringify(s);s=hydrateJourney(JSON.parse(snap));assert(valid(s,6,'bandit-v5'));s.playerActivity.state='running';advanceLifeActivity(60);
  assert.equal(s.player.gold,gold+3);assert.equal(s.securityState.totals.guard,1);assert.equal(s.securityState.totals.paid,3);assert.equal(securityRiskFactor(s,'road-3-4'),.9);assert.equal(JSON.stringify(s.economy.ledger),ledger);
  assert(startLifeActivity('guard',120,{mode:'time'},null,'steady','avoid',null,'guard'));advanceLifeActivity(120);assert.equal(s.securityState.totals.guard,2);assert(!securityQuote(s.player,'guard'));assert(valid(s,6,'bandit-v5'));
  const a=s.economy.accounts[4],old=a.gold;assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid',null,'patrol'));assert.equal(a.gold,old-6);advanceLifeActivity(30);assert(parkPlayerRoad('測試中止'));assert.equal(a.gold,old);assert.equal(s.securityState.totals.refunds,6);assert(!securityJob(s,s.player));assert(valid(s,6,'bandit-v5'));
  // Direct test fixture resets only the player to town for the next independent route.
  s=hydrateJourney(JSON.parse(snap));s.playerActivity.state='running';advanceLifeActivity(60);
  assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid',null,'patrol'));
  const initial=s.player.gold;assert(changeRoadMode('stopgo'));assert(valid(s,6,'bandit-v5'));advanceLifeActivity(s.playerActivity.duration);assert(!s.playerActivity);assert.equal(s.player.loc,1);assert.equal(s.player.gold,initial+6);assert.equal(s.securityState.totals.patrol,1);assert.equal(securityRiskFactor(s,'road-1-4'),.75);assert(valid(s,6,'bandit-v5'));
  const bad=JSON.parse(JSON.stringify(s));bad.securityState.used['patrol:road-1-4']=2;assert(!valid(bad,6,'bandit-v5'));
  const before=s.economy.accounts[1].gold;assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,1,'background'),to:townGoldCell(s.economy.accounts,4,'background'),amount:before}]));assert(!securityQuote(s.player,'guard'));assert(!startLifeActivity('guard',120,{mode:'time'},null,'steady','avoid',null,'guard'));assert(valid(s,6,'bandit-v5'));
}
function runSecurity(assert,seed,days,model,reload=false){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B3 對照',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));
  for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,model),'invalid '+model+' '+seed+' '+s.day);for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert(b.reserve+b.available===b.gold&&b.available>=0);}if(reload&&d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
  return {state:JSON.stringify(s),stats:{seed,days,security:s.securityState?.totals,groups:s.banditState.groups.length,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,npcEncounters:s.banditState.npcEncounters,funds:s.economy.accounts.map(a=>a.gold)}};
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testSecurity.toString()+'\nreturn testSecurity(assert);')(...args,assert);
const run=new Function('document','localStorage','confirm','alert','assert','seed','days','model','reload',source+'\n'+runSecurity.toString()+'\nreturn runSecurity(assert,seed,days,model,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const a=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v5',false),b=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v5',true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
