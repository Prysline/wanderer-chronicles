'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testB2(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 共同目標','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v3'));CONFIG.visitor.maxActive=0;CONFIG.placeExploration.activeChance=1;
  let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,CONFIG.quest.huntMinDanger);g.strength=Math.max(2,CONFIG.quest.huntMinDanger);syncBanditThreat(s);makeBanditHuntOffer(0);
  const id=g.id,q=s.quests.find(x=>x.type==='hunt'&&x.banditId===id);assert(q);assert(valid(s,6,'bandit-v3'));assert(!valid(s,6,'bandit-v2'));assert(!startLifeActivity('hunt',360));
  s.player.loc=q.from;observePlace(s,s.player,'town-'+q.from);reconcileLifeProgress();const treasury=s.economy.accounts[q.from].gold;accept(q.id);assert.equal(q.status,'active');assert.equal(q.escrow,q.reward);assert.equal(s.economy.accounts[q.from].gold,treasury-q.reward);
  for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  s.player.loc=2;s.player.food=30;observePlace(s,s.player,'town-2');reconcileLifeProgress();assert(!startLifeActivity('hunt',360));
  const go=id=>{assert(startLocalJourney(id),'move '+id);advanceLifeActivity(s.playerActivity.duration);assert(!s.playerActivity,'arrived '+id);};
  go('path-stream-village');go('path-woodland-stream');
  assert(startLifeActivity('explore',120));advanceLifeActivity(120);assert(s.player.placeKnowledge.routes.includes('path-woodland-cave'));
  go('path-woodland-cave');go('path-cave-inner');assert.equal(s.playerLocal.placeId,'cave-inner');assert(!startLifeActivity('hunt',360),'unknown group');
  assert(startLifeActivity('explore',CONFIG.placeExploration.activeMinutes));advanceLifeActivity(CONFIG.placeExploration.activeMinutes);
  assert.equal(banditKnownHere(s,s.player),id);assert(valid(s,6,'bandit-v3'));assert(!s.npcs.some(n=>n.banditSeen?.['cave-inner']?.id===id),'private observation');
  const atBase=JSON.stringify(s);
  assert(startLifeActivity('hunt',360));advanceLifeActivity(120);const saved=JSON.stringify(s);assert(valid(s,6,'bandit-v3'));s=hydrateJourney(JSON.parse(saved));assert.equal(s.playerActivity.state,'paused');s.playerActivity.state='running';advanceLifeActivity(240);
  assert(s.battle?.banditId===id&&s.battle.hunt,'fight at base');assert(valid(s,6,'bandit-v3'));const bad=JSON.parse(JSON.stringify(s));bad.battle.banditId=99999;assert(!valid(bad,6,'bandit-v3'));
  const loot=BigInt(s.economy.ledger.lootIn);s.battle.hp=1;attack();assert(!s.battle);assert(BigInt(s.economy.ledger.lootIn)>loot);assert(!s.quests.find(x=>x.id===q.id).done||!banditGroupById(s,id));assert(valid(s,6,'bandit-v3'));
  while(banditGroupById(s,id)){s.player.food=30;s.player.hp=s.player.maxhp;assert(startLifeActivity('hunt',360));advanceLifeActivity(360);assert(s.battle?.banditId===id);s.battle.hp=1;attack();}
  const done=s.quests.find(x=>x.id===q.id);assert(done.done);assert.equal(done.status,'active');assert(!banditKnownHere(s,s.player));assert(!startLifeActivity('hunt',360));assert(valid(s,6,'bandit-v3'));
  const last=JSON.stringify(s);attack();assert.equal(JSON.stringify(s),last);
  // Return along the actual paths and collect the reserved reward once.
  go('path-cave-inner');go('path-woodland-cave');go('path-woodland-stream');go('path-stream-village');
  if(s.player.loc!==done.from){assert(startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},done.from,'steady','avoid'));advanceLifeActivity(s.playerActivity.duration);assert.equal(s.player.loc,done.from);}
  const reward=done.reward,oldGold=s.player.gold,oldLedger=JSON.stringify(s.economy.ledger);
  complete(done.id);assert.equal(done.status,'done');assert.equal(done.escrow,0);assert.equal(s.player.gold,oldGold+reward);assert.equal(JSON.stringify(s.economy.ledger),oldLedger);assert(valid(s,6,'bandit-v3'));
  const paid=JSON.stringify(s);complete(done.id);assert.equal(JSON.stringify(s),paid);
  // Controlled actor fixtures use previously observed paths. Actual movement and
  // combat completion still use the ordinary shared clock and activity functions.
  const restore=()=>{s=hydrateJourney(JSON.parse(atBase));const group=banditGroupById(s,id);group.strength=1;syncBanditThreat(s);return s.npcs.filter(n=>n.role==='mercenary').slice(0,2);};
  const put=(n,known=true,atSite=true)=>{
    delete n.npcActivity;delete n.npcLocal;n.loc=2;n.satiety=6000;n.stamina=6000;n.food=30;resetNpcLocationProduction(n);
    n.placeKnowledge=JSON.parse(JSON.stringify(s.player.placeKnowledge));delete n.banditSeen;
    if(known)n.banditSeen=JSON.parse(JSON.stringify(s.player.banditSeen));
    if(atSite)n.npcLocal={home:2,purpose:'explore',returning:false,visited:['cave-inner'],surveyed:['cave-inner'],placeId:'cave-inner'};
  };
  let [n1,n2]=restore();put(n1,true,false);assert(startNpcBanditExpedition(n1),'known NPC expedition');assert(n1.npcActivity.kind==='localTravel'&&n1.npcLocal.path.roadId==='path-stream-village');assert(valid(s,6,'bandit-v3'));
  for(let i=0;i<24&&n1.npcActivity?.kind!=='hunt';i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(valid(s,6,'bandit-v3'),'NPC actual path '+i);}
  assert(n1.npcLocal.placeId==='cave-inner'&&n1.npcActivity.kind==='hunt'&&n1.npcActivity.banditId===id,'NPC arrived and locked shared target');
  // Simultaneous PC + two NPC completions: one final loss, one paid NPC, PC refund.
  [n1,n2]=restore();put(n1,false);assert(!startNpcActivity(n1,'hunt','unknown',360));put(n1);put(n2);mercChance=()=>1;
  assert(startNpcActivity(n1,'hunt','unknown',360));assert(startNpcActivity(n2,'hunt','unknown',360));assert(startLifeActivity('hunt',360));assert(valid(s,6,'bandit-v3'));
  const contract=s.quests.find(x=>x.id===q.id),issuer=s.economy.accounts[contract.from],beforeRefund=issuer.gold,oldEscrow=contract.escrow,oldWins=n1.wins+n2.wins,oldNpcGold=n1.gold+n2.gold,oldLoot=s.economy.ledger.lootIn,oldLoss=s.banditState.losses;
  advanceLifeActivity(360);assert(!banditGroupById(s,id));assert.equal(s.banditState.losses,oldLoss+1);assert.equal(n1.wins+n2.wins,oldWins+1);assert.equal(n1.gold+n2.gold,oldNpcGold+CONFIG.npc.mercIncome);assert(!s.battle);assert.equal(s.activityResult.outcome,'stopped');assert.equal(s.economy.ledger.lootIn,oldLoot);assert.equal(contract.status,'expired');assert.equal(contract.escrow,0);assert.equal(issuer.gold,beforeRefund+oldEscrow);assert(valid(s,6,'bandit-v3'));
  // Zero discretionary budget: elapsed preparation never creates a paid victory.
  [n1]=restore();put(n1);const account=s.economy.accounts[n1.loc];assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,n1.loc,'background'),to:townGoldCell(s.economy.accounts,4,'background'),amount:account.gold}]));assert.equal(townOperatingBudget(n1.loc).defense,0);const noPay=n1.gold,noWin=n1.wins,noLoss=s.banditState.losses;
  assert(startNpcActivity(n1,'hunt','unknown',360));advancePlayerTime(360,'wait',{playerNeeds:false});assert.equal(n1.gold,noPay);assert.equal(n1.wins,noWin);assert.equal(s.banditState.losses,noLoss);assert(banditGroupById(s,id));assert(valid(s,6,'bandit-v3'));
  // NPC completes during the player's first actual combat action: no double loss.
  [n1]=restore();assert(startLifeActivity('hunt',360));advanceLifeActivity(5);put(n1);assert(startNpcActivity(n1,'hunt','unknown',360));advanceLifeActivity(355);assert(s.battle?.banditId===id);const busyGold=n1.gold,busyWins=n1.wins,busyLoss=s.banditState.losses; s.battle.hp=1;attack();assert(!s.battle);assert(!banditGroupById(s,id));assert.equal(n1.gold,busyGold);assert.equal(n1.wins,busyWins);assert.equal(s.banditState.losses,busyLoss+1);assert(s.quests.find(x=>x.id===q.id).done);assert(valid(s,6,'bandit-v3'));
  return {group:id,quest:done.id,checks:'actual path, search, NPC competition, escrow, zero budget, battle reservation'};
}
function runB2(assert,seed,days,model,reload=false){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 固定觀測',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));
  const stats={huntActiveDaySnapshots:0,seenDays:0,groupDays:0,knownActors:0};let seen=new Set();
  for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,model),'invalid '+model+' '+seed+' '+s.day);for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert(b.reserve+b.available===b.gold&&b.available>=0);}stats.groupDays+=s.banditState.groups.length;for(const n of s.npcs){if(Object.values(n.banditSeen??{}).some(x=>x.id)){stats.seenDays++;seen.add(n.id);}if(n.npcActivity?.kind==='hunt')stats.huntActiveDaySnapshots++;}if(reload&&d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
  return {state:JSON.stringify(s),stats:{seed,days,...stats,knownActors:seen.size,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,npcEncounters:s.banditState.npcEncounters,funds:s.economy.accounts.map(a=>a.gold),wins:s.npcs.reduce((sum,n)=>sum+n.wins,0)}};
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testB2.toString()+'\nreturn testB2(assert);')(...args,assert);
const run=new Function('document','localStorage','confirm','alert','assert','seed','days','model','reload',source+'\n'+runB2.toString()+'\nreturn runB2(assert,seed,days,model,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const a=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v3',false),b=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v3',true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
