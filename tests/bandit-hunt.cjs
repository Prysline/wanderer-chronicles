'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testB2(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 共同目標','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v3'));CONFIG.visitor.maxActive=0;CONFIG.placeExploration.activeChance=1;
  let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,CONFIG.quest.huntMinDanger);g.strength=Math.max(2,CONFIG.quest.huntMinDanger);syncBanditThreat(s);makeBanditHuntOffer(0);
  const id=g.id,q=s.quests.find(x=>x.type==='hunt'&&x.banditId===id);assert(q);assert(valid(s,6,'bandit-v3'));assert(!valid(s,6,'bandit-v2'));assert(!startLifeActivity('hunt',360));
  s.player.loc=q.from;observePlace(s,s.player,'town-'+q.from);reconcileLifeProgress();const treasury=s.economy.accounts[q.from].gold;accept(q.id);assert.equal(q.status,'active');assert.equal(q.escrow,q.reward);assert.equal(s.economy.accounts[q.from].gold,treasury-q.reward);
  for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','測試隔離',20000);}
  s.player.loc=2;s.player.food=30;observePlace(s,s.player,'town-2');reconcileLifeProgress();assert(!startLifeActivity('hunt',360));
  const go=id=>{assert(startLocalJourney(id),'move '+id);advanceLifeActivity(s.playerActivity.duration);assert(!s.playerActivity,'arrived '+id);};
  go('path-stream-village');go('path-woodland-stream');
  assert(startLifeActivity('explore',120));advanceLifeActivity(120);assert(s.player.placeKnowledge.routes.includes('path-woodland-cave'));
  go('path-woodland-cave');go('path-cave-inner');assert.equal(s.playerLocal.placeId,'cave-inner');assert(!startLifeActivity('hunt',360),'unknown group');
  assert(startLifeActivity('explore',CONFIG.placeExploration.activeMinutes));advanceLifeActivity(CONFIG.placeExploration.activeMinutes);
  assert.equal(banditKnownHere(s,s.player),id);assert(valid(s,6,'bandit-v3'));assert(!s.npcs.some(n=>n.banditSeen?.['cave-inner']?.id===id),'private observation');
  assert(startLifeActivity('hunt',360));advanceLifeActivity(120);const saved=JSON.stringify(s);assert(valid(s,6,'bandit-v3'));s=hydrateJourney(JSON.parse(saved));assert.equal(s.playerActivity.state,'paused');s.playerActivity.state='running';advanceLifeActivity(240);
  assert(s.battle?.banditId===id&&s.battle.hunt,'fight at base');assert(valid(s,6,'bandit-v3'));const bad=JSON.parse(JSON.stringify(s));bad.battle.banditId=99999;assert(!valid(bad,6,'bandit-v3'));
  const loot=BigInt(s.economy.ledger.lootIn);s.battle.hp=1;attack();assert(!s.battle);assert(BigInt(s.economy.ledger.lootIn)>loot);assert(!s.quests.find(x=>x.id===q.id).done||!banditGroupById(s,id));assert(valid(s,6,'bandit-v3'));
  while(banditGroupById(s,id)){s.player.food=30;s.player.hp=s.player.maxhp;assert(startLifeActivity('hunt',360));advanceLifeActivity(360);assert(s.battle?.banditId===id);s.battle.hp=1;attack();}
  const done=s.quests.find(x=>x.id===q.id);assert(done.done);assert.equal(done.status,'active');assert(!banditKnownHere(s,s.player));assert(!startLifeActivity('hunt',360));assert(valid(s,6,'bandit-v3'));
  const last=JSON.stringify(s);attack();assert.equal(JSON.stringify(s),last);
  return {group:id,quest:done.id,checks:'player actual path, search, battle, escrow, final removal'};
}
function runB2(assert,seed,days,model,reload=false){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 固定觀測',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));
  const stats={npcHuntMinutes:0,seenDays:0,groupDays:0,knownActors:0};let seen=new Set();
  for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,model),'invalid '+model+' '+seed+' '+s.day);for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert(b.reserve+b.available===b.gold&&b.available>=0);}stats.groupDays+=s.banditState.groups.length;for(const n of s.npcs){if(Object.values(n.banditSeen??{}).some(x=>x.id)){stats.seenDays++;seen.add(n.id);}if(n.npcActivity?.kind==='hunt')stats.npcHuntMinutes++;}if(reload&&d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
  return {state:JSON.stringify(s),stats:{seed,days,...stats,knownActors:seen.size,huntActiveDaySnapshots:stats.npcHuntMinutes,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,npcEncounters:s.banditState.npcEncounters,funds:s.economy.accounts.map(a=>a.gold),wins:s.npcs.reduce((sum,n)=>sum+n.wins,0)}};
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testB2.toString()+'\nreturn testB2(assert);')(...args,assert);
const run=new Function('document','localStorage','confirm','alert','assert','seed','days','model','reload',source+'\n'+runB2.toString()+'\nreturn runB2(assert,seed,days,model,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const a=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v3',false),b=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v3',true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
