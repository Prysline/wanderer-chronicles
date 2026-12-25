'use strict';
// Actual release startup and selected model; historical scenario files unchanged.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
// Adapted from tests/bandit-hunt.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testB2(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 共同目標','42');assert(validRelease(s));CONFIG.visitor.maxActive=0;CONFIG.placeExploration.activeChance=1;
  let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,CONFIG.quest.huntMinDanger);g.strength=Math.max(2,CONFIG.quest.huntMinDanger);syncBanditThreat(s);makeBanditHuntOffer(0);
  const id=g.id,q=s.quests.find(x=>x.type==='hunt'&&x.banditId===id);assert(q);assert(validRelease(s));assert(!valid(s,6,'bandit-v2'));assert(!startLifeActivity('hunt',360));
  s.player.loc=q.from;observePlace(s,s.player,'town-'+q.from);reconcileLifeProgress();const treasury=s.economy.accounts[q.from].gold;accept(q.id);assert.equal(q.status,'active');assert.equal(q.escrow,q.reward);assert.equal(s.economy.accounts[q.from].gold,treasury-q.reward);
  for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  s.player.loc=2;s.player.food=30;observePlace(s,s.player,'town-2');reconcileLifeProgress();assert(!startLifeActivity('hunt',360));
  const go=id=>{assert(startLocalJourney(id),'move '+id);advanceLifeActivity(s.playerActivity.duration);assert(!s.playerActivity,'arrived '+id);};
  go('path-stream-village');go('path-woodland-stream');
  assert(startLifeActivity('explore',120));advanceLifeActivity(120);assert(s.player.placeKnowledge.routes.includes('path-woodland-cave'));
  go('path-woodland-cave');go('path-cave-inner');assert.equal(s.playerLocal.placeId,'cave-inner');assert(!startLifeActivity('hunt',360),'unknown group');
  assert(startLifeActivity('explore',CONFIG.placeExploration.activeMinutes));advanceLifeActivity(CONFIG.placeExploration.activeMinutes);
  assert.equal(banditKnownHere(s,s.player),id);assert(validRelease(s));assert(!s.npcs.some(n=>n.banditSeen?.['cave-inner']?.id===id),'private observation');
  const atBase=JSON.stringify(s);
  assert(startLifeActivity('hunt',360));advanceLifeActivity(120);const saved=JSON.stringify(s);assert(validRelease(s));s=hydrateJourney(JSON.parse(saved));assert.equal(s.playerActivity.state,'paused');s.playerActivity.state='running';advanceLifeActivity(240);
  assert(s.battle?.banditId===id&&s.battle.hunt,'fight at base');assert(validRelease(s));const bad=JSON.parse(JSON.stringify(s));bad.battle.banditId=99999;assert(!validRelease(bad));
  const loot=BigInt(s.economy.ledger.lootIn);s.battle.hp=1;attack();assert(!s.battle);assert(BigInt(s.economy.ledger.lootIn)>loot);assert(!s.quests.find(x=>x.id===q.id).done||!banditGroupById(s,id));assert(validRelease(s));
  while(banditGroupById(s,id)){s.player.food=30;s.player.hp=s.player.maxhp;assert(startLifeActivity('hunt',360));advanceLifeActivity(360);assert(s.battle?.banditId===id);s.battle.hp=1;attack();}
  const done=s.quests.find(x=>x.id===q.id);assert(done.done);assert.equal(done.status,'active');assert(!banditKnownHere(s,s.player));assert(!startLifeActivity('hunt',360));assert(validRelease(s));
  const last=JSON.stringify(s);attack();assert.equal(JSON.stringify(s),last);
  // Return along the actual paths and collect the reserved reward once.
  go('path-cave-inner');go('path-woodland-cave');go('path-woodland-stream');go('path-stream-village');
  if(s.player.loc!==done.from){assert(startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},done.from,'steady','avoid'));advanceLifeActivity(s.playerActivity.duration);assert.equal(s.player.loc,done.from);}
  const reward=done.reward,oldGold=s.player.gold,oldLedger=JSON.stringify(s.economy.ledger);
  complete(done.id);assert.equal(done.status,'done');assert.equal(done.escrow,0);assert.equal(s.player.gold,oldGold+reward);assert.equal(JSON.stringify(s.economy.ledger),oldLedger);assert(validRelease(s));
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
  let [n1,n2]=restore();put(n1,true,false);assert(startNpcBanditExpedition(n1),'known NPC expedition');assert(n1.npcActivity.kind==='localTravel'&&n1.npcLocal.path.roadId==='path-stream-village');assert(validRelease(s));
  for(let i=0;i<24&&n1.npcActivity?.kind!=='hunt';i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(validRelease(s),'NPC actual path '+i);}
  assert(n1.npcLocal.placeId==='cave-inner'&&n1.npcActivity.kind==='hunt'&&n1.npcActivity.banditId===id,'NPC arrived and locked shared target');
  // Simultaneous PC + two NPC completions: one final loss, one paid NPC, PC refund.
  [n1,n2]=restore();put(n1,false);assert(!startNpcActivity(n1,'hunt','unknown',360));put(n1);put(n2);mercChance=()=>1;
  assert(startNpcActivity(n1,'hunt','unknown',360));assert(startNpcActivity(n2,'hunt','unknown',360));assert(startLifeActivity('hunt',360));assert(validRelease(s));
  const contract=s.quests.find(x=>x.id===q.id),issuer=s.economy.accounts[contract.from],beforeRefund=issuer.gold,oldEscrow=contract.escrow,oldWins=n1.wins+n2.wins,oldNpcGold=n1.gold+n2.gold,oldLoot=s.economy.ledger.lootIn,oldLoss=s.banditState.losses;
  advanceLifeActivity(360);assert(!banditGroupById(s,id));assert.equal(s.banditState.losses,oldLoss+1);assert.equal(n1.wins+n2.wins,oldWins+1);assert.equal(n1.gold+n2.gold,oldNpcGold+CONFIG.npc.mercIncome);assert(!s.battle);assert.equal(s.activityResult.outcome,'stopped');assert.equal(s.economy.ledger.lootIn,oldLoot);assert.equal(contract.status,'expired');assert.equal(contract.escrow,0);assert.equal(issuer.gold,beforeRefund+oldEscrow);assert(validRelease(s));
  // Zero discretionary budget: elapsed preparation never creates a paid victory.
  [n1]=restore();put(n1);const account=s.economy.accounts[n1.loc];assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,n1.loc,'background'),to:townGoldCell(s.economy.accounts,4,'background'),amount:account.gold}]));assert.equal(townOperatingBudget(n1.loc).defense,0);const noPay=n1.gold,noWin=n1.wins,noLoss=s.banditState.losses;
  assert(startNpcActivity(n1,'hunt','unknown',360));advancePlayerTime(360,'wait',{playerNeeds:false});assert.equal(n1.gold,noPay);assert.equal(n1.wins,noWin);assert.equal(s.banditState.losses,noLoss);assert(banditGroupById(s,id));assert(validRelease(s));
  // NPC completes during the player's first actual combat action: no double loss.
  [n1]=restore();assert(startLifeActivity('hunt',360));advanceLifeActivity(5);put(n1);assert(startNpcActivity(n1,'hunt','unknown',360));advanceLifeActivity(355);assert(s.battle?.banditId===id);const busyGold=n1.gold,busyWins=n1.wins,busyLoss=s.banditState.losses; s.battle.hp=1;attack();assert(!s.battle);assert(!banditGroupById(s,id));assert.equal(n1.gold,busyGold);assert.equal(n1.wins,busyWins);assert.equal(s.banditState.losses,busyLoss+1);assert(s.quests.find(x=>x.id===q.id).done);assert(validRelease(s));
  return {group:id,quest:done.id,checks:'actual path, search, NPC competition, escrow, zero budget, battle reservation'};
}

// Adapted from tests/bandit-search.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testSearch(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 主動搜索','42');assert(validRelease(s));CONFIG.visitor.maxActive=0;CONFIG.placeExploration.activeChance=1;
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,2);g.strength=2;syncBanditThreat(s);makeBanditHuntOffer(2);
  const n=s.npcs.find(n=>n.role==='mercenary');delete n.npcActivity;n.loc=2;n.satiety=6000;n.food=30;n.stamina=6000;n.placeKnowledge=initialPlaceKnowledge(s,2);resetNpcLocationProduction(n);n.bold=20;
  const q=s.quests.find(q=>q.type==='hunt'&&q.banditId===g.id);assert(q);assert(banditClueText(q).includes('青石鎮'));assert(!banditClueText(q).includes('洞穴'));assert(!n.placeKnowledge.routes.includes('path-woodland-cave'));assert(!n.banditSeen);assert(startNpcActiveBanditSearch(n));assert(n.npcLocal.banditSearch);assert.equal(n.npcActivity.kind,'localTravel');assert(!searchDue(n,'town-2'));assert(validRelease(s));
  const start=JSON.stringify(s);let found=false;for(let i=0;i<60;i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(validRelease(s),'search '+i);if(n.npcActivity?.kind==='hunt'){found=true;break;}}
  assert(found,'natural path search reached hunt');assert.equal(n.npcLocal.placeId,'cave-inner');assert.equal(n.npcActivity.banditId,g.id);assert(n.placeKnowledge.routes.includes('path-woodland-cave'));assert(n.banditSeen['cave-inner'].id===g.id);
  const bad=JSON.parse(JSON.stringify(s));bad.npcs.find(x=>x.id===n.id).banditSearchDay.fake=1;assert(!validRelease(bad));assert(!valid(s,6,'bandit-v3'));
  // A previously visited road site is still eligible without curiosity; no unknown route is injected.
  s=hydrateJourney(JSON.parse(start));const m=s.npcs.find(x=>x.id===n.id);delete m.npcActivity;delete m.npcLocal;m.loc=1;m.stamina=6000;m.food=30;m.satiety=6000;m.placeKnowledge=initialPlaceKnowledge(s,1);resetNpcLocationProduction(m);
  let river=s.banditState.groups.find(x=>x.site===1)??formBandit(s,1,2);river.strength=2;syncBanditThreat(s);m.placeKnowledge.places.riverbank={located:true,visited:true,observedAt:s.worldMinute};m.placeKnowledge.routes.push('path-riverbank-entry');
  assert(startNpcTravel(m,3,BANDIT_SEARCH_GOAL,{mode:'steady'}));markBanditSearch(m,'road-1-3');assert(npcRoadDetourLinks(m,m.npcActivity).some(e=>e.id==='path-riverbank-entry'));assert(!m.placeKnowledge.routes.includes('path-mine-entry'));
  let visited=false;for(let i=0;i<48;i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(validRelease(s),'road search '+i);if(m.npcLocal?.placeId==='riverbank'&&m.banditSeen?.riverbank){visited=true;break;}}
  assert(visited,'actual road revisit and survey');assert(!searchDue(m,'path-riverbank-entry'));
}

// Adapted from tests/security-duty.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testSecurity(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B3 基礎治安','42');assert(validRelease(s));CONFIG.visitor.maxActive=0;
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  s.player.loc=4;s.player.food=30;observePlace(s,s.player,'town-4');reconcileLifeProgress();const p=s.player,acct=s.economy.accounts[4];
  const ledger=JSON.stringify(s.economy.ledger),gold=p.gold,cash=acct.gold;
  assert.equal(securityCap('guard:4'),2);assert.equal(securityCap('guard:0'),1);assert(!startLifeActivity('guard',120));
  assert(startLifeActivity('guard',120,{mode:'time'},null,'steady','avoid',null,'guard'));assert.equal(acct.gold,cash-3);assert.equal(p.gold,gold);assert(validRelease(s));assert(!valid(s,6,'bandit-v4'));
  advanceLifeActivity(60);const snap=JSON.stringify(s);s=hydrateJourney(JSON.parse(snap));assert(validRelease(s));s.playerActivity.state='running';advanceLifeActivity(60);
  assert.equal(s.player.gold,gold+3);assert.equal(s.securityState.totals.guard,1);assert.equal(s.securityState.totals.paid,3);assert.equal(securityRiskFactor(s,'road-3-4'),.9);assert.equal(JSON.stringify(s.economy.ledger),ledger);
  assert(startLifeActivity('guard',120,{mode:'time'},null,'steady','avoid',null,'guard'));advanceLifeActivity(120);assert.equal(s.securityState.totals.guard,2);assert(!securityQuote(s.player,'guard'));assert(validRelease(s));
  const a=s.economy.accounts[4],old=a.gold;assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid',null,'patrol'));assert.equal(a.gold,old-6);advanceLifeActivity(30);assert(parkPlayerRoad());assert.equal(a.gold,old);assert.equal(s.securityState.totals.refunds,6);assert(!securityJob(s,s.player));assert(validRelease(s));
  // Direct test fixture resets only the player to town for the next independent route.
  s=hydrateJourney(JSON.parse(snap));s.playerActivity.state='running';advanceLifeActivity(60);
  assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid',null,'patrol'));
  const initial=s.player.gold;assert(changeRoadMode('stopgo'));assert(validRelease(s));advanceLifeActivity(s.playerActivity.duration);assert(!s.playerActivity);assert.equal(s.player.loc,1);assert.equal(s.player.gold,initial+6);assert.equal(s.securityState.totals.patrol,1);assert.equal(securityRiskFactor(s,'road-1-4'),.75);assert(validRelease(s));
  const bad=JSON.parse(JSON.stringify(s));bad.securityState.used['patrol:road-1-4']=2;assert(!validRelease(bad));
  const before=s.economy.accounts[1].gold;assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,1,'background'),to:townGoldCell(s.economy.accounts,4,'background'),amount:before}]));assert(!securityQuote(s.player,'guard'));assert(!startLifeActivity('guard',120,{mode:'time'},null,'steady','avoid',null,'guard'));assert(validRelease(s));
}

// Adapted from tests/garrison.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testGarrison(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B3 北境駐防','42');assert(validRelease(s));CONFIG.visitor.maxActive=0;
  const qualify=n=>{n.ability=abilityInitial(n);n.ability.attrs.fill(350);n.ability.skills.fill(350);n.ability.day=s.day;n.ability.uses[0]=1;};
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  s.player.loc=4;s.player.food=0;observePlace(s,s.player,'town-4');reconcileLifeProgress();assert(!garrisonQuote(s.player));qualify(s.player);
  const initial=JSON.stringify(s),p=s.player,stock=s.towns[4].stock[0],cash=s.economy.accounts[4].gold,gold=p.gold,ledger=JSON.stringify(s.economy.ledger);
  assert(validRelease(s),'valid fixture before hire');assert(garrisonQuote(p),'hire quote');assert(hireGarrison(p));assert.equal(s.towns[4].stock[0],stock-10);assert.equal(s.economy.accounts[4].gold,cash-21);assert.equal(garrisonFoodHeld(s,4),10);assert(!garrisonQuote(p));assert(!securityQuote(p,'guard'));assert(validRelease(s),'valid hire');assert(!valid(s,6,'bandit-v5'));
  assert(startLifeActivity('garrison',240));advanceLifeActivity(120);const snap=JSON.stringify(s);assert(validRelease(s),'valid shift');s=hydrateJourney(JSON.parse(snap));s.playerActivity.state='running';advanceLifeActivity(120);assert.equal(s.player.gold,gold+7);assert.equal(garrisonContract(s,s.player).mask,1);assert.equal(securityRiskFactor(s,'road-1-4'),.85);assert(!startLifeActivity('garrison',240));assert(validRelease(s));
  const hp=s.player.hp;s.player.hp=Math.max(1,hp-5);s.player.stamina=3000;assert(startLifeActivity('barracks',120));advanceLifeActivity(120);assert.equal(s.player.stamina,4200);assert(s.player.hp>hp-5);assert(validRelease(s));
  const q=garrisonContract(s,s.player),remaining=q.food,refund=q.escrow,stock2=s.towns[4].stock[0],cash2=s.economy.accounts[4].gold;assert(closeGarrison(s.player));assert.equal(s.towns[4].stock[0],stock2+remaining);assert.equal(s.economy.accounts[4].gold,cash2+refund);assert.equal(s.player.gold,gold+7);assert(!closeGarrison(s.player));assert.equal(JSON.stringify(s.economy.ledger),ledger);assert(validRelease(s));
  s=hydrateJourney(JSON.parse(initial));assert(hireGarrison(s.player));for(let d=0;d<3;d++){assert(startLifeActivity('garrison',240));advanceLifeActivity(240);advancePlayerTime(1200,'rest');assert(validRelease(s),'day '+d);}
  assert(!garrisonContract(s,s.player));assert.equal(s.garrisonState.totals.completed,1);assert.equal(s.garrisonState.totals.shifts,3);assert.equal(s.player.gold,gold+21);assert.equal(s.garrisonState.totals.foodConsumed+s.garrisonState.totals.foodReturned,10);
  s=hydrateJourney(JSON.parse(initial));s.towns[4].stock[0]=9;assert(!garrisonQuote(s.player));s=hydrateJourney(JSON.parse(initial));const amount=s.economy.accounts[4].gold;assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,4,'background'),to:townGoldCell(s.economy.accounts,0,'background'),amount}]));assert(!garrisonQuote(s.player));assert(validRelease(s));
  s=hydrateJourney(JSON.parse(initial));let n=s.npcs.find(n=>n.role==='mercenary');delete n.npcActivity;n.loc=4;observePlace(s,n,'town-4');resetNpcLocationProduction(n);qualify(n);assert(hireGarrison(n));assert(!garrisonQuote(s.player));assert(garrisonNpcDecision(n));assert.equal(n.npcActivity.kind,'garrison');assert(validRelease(s));advancePlayerTime(240,'wait',{playerNeeds:false});assert.equal(garrisonContract(s,n).mask,1);assert(validRelease(s));
  s=hydrateJourney(JSON.parse(initial));assert(hireGarrison(s.player));assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));assert(!garrisonContract(s,s.player));assert.equal(s.garrisonState.totals.cancelled,1);assert(validRelease(s));
}

// Adapted from tests/transport-service.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testTransport(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S4-2A 運送','42');assert(validRelease(s));CONFIG.visitor.maxActive=0;
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  for(const g of s.banditState.groups.slice())while(banditGroupById(s,g.id))loseBanditStrength(s,g.id);
  for(const q of s.quests)expireTownQuest(q);s.quests=[];s.player.loc=0;observePlace(s,s.player,'town-0');reconcileLifeProgress();s.player.food=30;
  for(let i=0;i<towns.length;i++)for(let g=0;g<2;g++)s.towns[i].stock[g]=marketTarget(i,g);
  s.towns[0].stock[0]+=4;s.towns[1].stock[0]-=3;
  const terms=publicDeliveryTerms(0,1,0,3);assert(terms);const q={type:'delivery',from:0,to:1,g:0,...terms,until:s.day+7,status:'open',procurement:true,id:++s.qid};s.quests.push(q);
  assert(settleAssetMoves([{from:goldCell(s.player),to:townGoldCell(s.economy.accounts,0,'market'),amount:s.player.gold}]));
  assert(validRelease(s),'initial');assert(!valid(s,6,'bandit-v8'));assert.equal(q.reward,q.transportReward);
  const initial=JSON.stringify(s),source=s.economy.accounts[0].gold,dest=s.economy.accounts[1].gold,stock=s.towns[0].stock[0],food=s.player.food,cost=transportPurchaseCost(q),ledger=JSON.stringify(s.economy.ledger);
  assert(cost>0);assert.equal(s.player.gold,0);accept(q.id);assert.equal(q.status,'active');assert.equal(q.heldCargo,q.qty);assert.equal(q.escrow,q.reward);assert.equal(s.player.gold,0);assert.equal(s.player.food,food);assert.equal(s.economy.accounts[0].gold,source+cost);assert.equal(s.economy.accounts[1].gold,dest-cost-q.reward);assert.equal(s.towns[0].stock[0],stock-q.qty);assert.equal(reservedTownDelivery(s,1,0),q.qty);assert(validRelease(s),'accepted');
  const snap=JSON.stringify(s);assert(!reserveTransport(q,s.player));assert(!settleTownQuestReward(q,s.player));assert.equal(JSON.stringify(s),snap);
  const bad=JSON.parse(snap);bad.quests.find(x=>x.id===q.id).heldCargo--;assert(!validRelease(bad));
  s=hydrateJourney(JSON.parse(snap));let active=s.quests.find(x=>x.id===q.id);assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));advanceLifeActivity(s.playerActivity.duration);assert.equal(s.player.loc,1);const stockAt=s.towns[1].stock[0];complete(active.id);assert.equal(active.status,'done');assert.equal(active.escrow,0);assert(!Object.hasOwn(active,'heldCargo'));assert.equal(s.player.gold,active.reward);assert.equal(s.towns[1].stock[0],stockAt+active.qty);assert.equal(JSON.stringify(s.economy.ledger),ledger);assert(validRelease(s));const done=JSON.stringify(s);complete(active.id);assert.equal(JSON.stringify(s),done);
  s=hydrateJourney(JSON.parse(snap));active=s.quests.find(x=>x.id===q.id);assert(abandonTown(active.id));assert.equal(active.status,'open');assert.equal(active.heldCargo,active.qty);assert.equal(active.escrow,0);assert.equal(s.player.food,food);assert.equal(s.economy.accounts[0].gold,source+cost);assert.equal(s.economy.accounts[1].gold,dest-cost);assert.equal(s.towns[0].stock[0],stock-active.qty);assert.equal(reservedTownDelivery(s,1,0),active.qty);assert.equal(transportPurchaseCost(active),0);assert(validRelease(s),'depot');
  accept(active.id);assert.equal(active.status,'active');assert.equal(s.economy.accounts[0].gold,source+cost);assert.equal(s.economy.accounts[1].gold,dest-cost-active.reward);assert(validRelease(s),'reassigned');
  assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));advanceLifeActivity(30);assert(parkPlayerRoad());assert(abandonTown(active.id));assert(active.returning);assert.equal(active.status,'active');assert.equal(active.escrow,0);assert.equal(active.heldCargo,active.qty);assert(!handoffTransport(active,s.player));assert(validRelease(s),'road return');
  const roadSnap=JSON.stringify(s);s=hydrateJourney(JSON.parse(roadSnap));active=s.quests.find(x=>x.id===q.id);assert(active.returning);assert(!returnTransport(active));assert.equal(reservedTownDelivery(s,1,0),active.qty);
  // Actually continue to the destination and surrender, without a wage.
  assert(startRoadContinuation());if(s.playerActivity)advanceLifeActivity(s.playerActivity.duration);
  assert.equal(s.player.loc,1);const handoffStock=s.towns[1].stock[0];complete(active.id);
  assert.equal(active.status,'abandoned');assert(!Object.hasOwn(active,'heldCargo'));assert.equal(s.player.gold,0);assert.equal(s.towns[1].stock[0],handoffStock+active.qty);assert(validRelease(s));
  // Actual midnight expiry on a parked road keeps ownership and destination
  // capacity; one refund and one reputation consequence, never repeated.
  s=hydrateJourney(JSON.parse(snap));active=s.quests.find(x=>x.id===q.id);active.until=s.day;
  assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));advanceLifeActivity(30);assert(parkPlayerRoad());
  const rep0=s.player.rep;advancePlayerTime(nextWorldMidnight(s.worldMinute)-s.worldMinute,'wait',{playerNeeds:false});
  assert(active.returning);assert.equal(active.escrow,0);assert.equal(active.heldCargo,active.qty);assert.equal(s.player.rep,rep0-CONFIG.quest.expiryRepLoss);assert(validRelease(s),'expiry road');
  advancePlayerTime(MINUTES_PER_DAY,'wait',{playerNeeds:false});assert.equal(s.player.rep,rep0-CONFIG.quest.expiryRepLoss);assert(active.returning);assert(validRelease(s));
  // Reverse on the actual road, hand over at original source; no repurchase.
  assert(turnRoadTrip());assert(startRoadContinuation());if(s.playerActivity)advanceLifeActivity(s.playerActivity.duration);
  assert.equal(s.player.loc,0);complete(active.id);assert.equal(active.status,'open');assert.equal(active.heldCargo,active.qty);assert.equal(transportPurchaseCost(active),0);assert.equal(active.origin,0);assert(validRelease(s),'expiry handoff');
  const walletBefore=s.economy.accounts[0].gold;accept(active.id);assert.equal(active.status,'active');assert.equal(s.economy.accounts[0].gold,walletBefore);assert(validRelease(s));
  s=hydrateJourney(JSON.parse(initial));active=s.quests.find(x=>x.id===q.id);assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,1,'market'),to:townGoldCell(s.economy.accounts,0,'market'),amount:dest}]));const refused=JSON.stringify(s);assert(!canReserveTownQuest(active));accept(active.id);assert.equal(JSON.stringify(s),refused);
  s=hydrateJourney(JSON.parse(initial));active=s.quests.find(x=>x.id===q.id);const n=s.npcs.find(x=>x.role==='merchant');delete n.npcActivity;n.loc=0;resetNpcLocationProduction(n);observePlace(s,n,'town-0');n.placeKnowledge.routes=roadProfiles.map(r=>r.id);n.food=30;n.stamina=6000;n.satiety=6000;assert(settleAssetMoves([{from:goldCell(n),to:townGoldCell(s.economy.accounts,0,'market'),amount:n.gold}]));
  const a0=s.economy.accounts[0].gold,a1=s.economy.accounts[1].gold;const plan=publicDeliveryNpcPlan(active,n);assert(plan,'NPC plan');assert.equal(plan.cost,0);assert(acceptNpcPublicDelivery(active,n));assert.equal(n.gold,0);assert.equal(n.cargo[0],0);assert.equal(s.economy.accounts[0].gold,a0+cost);assert.equal(s.economy.accounts[1].gold,a1-cost-active.reward);assert.equal(active.heldCargo,active.qty);assert(validRelease(s));assert(!acceptNpcPublicDelivery(active,n));
  const saved=JSON.stringify(s);s=hydrateJourney(JSON.parse(saved));const nn=s.npcs.find(x=>x.id===n.id);assert(npcPublicDeliveryStep(nn));for(let i=0;i<50&&npcPublicDelivery(s,nn.id);i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(validRelease(s),'NPC travel '+i);}
  assert.equal(s.quests.find(x=>x.id===q.id).status,'done');assert.equal(nn.loc,1);assert.equal(nn.cargo[0],0);assert(validRelease(s));
}

// Adapted from tests/defense-support.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testDefenseSupport(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S4-2B 國防','42');assert(validRelease(s));
  assert(validRelease(s));assert(!valid(s,6,'bandit-v9'));assert.equal(defenseSupportQuote().period,3);assert.equal(defenseSupportQuote().wages,21);assert.equal(defenseSupportQuote().rations,89);assert.equal(defenseSupportQuote().amount,110);assert.equal(defenseSupportTotal(s),0n);
  {const old=JSON.parse(JSON.stringify(s));setWorldModel(old,'world-v25');assert.equal(defenseSupportQuote(old).amount,61);}
  const initial=JSON.stringify(s),i=GARRISON.loc;
  assert.equal(defenseSupportDue(s,i),0);assert(!advanceExternalEconomy(s,[100,100,100,100,100]));assert.equal(JSON.stringify(s),initial);
  const minute=s.worldMinute;s.worldMinute=minute+3*MINUTES_PER_DAY;assert.equal(defenseSupportDue(s,i),110);assert.equal(defenseSupportDue(s,0),0);
  const cash=s.economy.accounts[i].gold,danger=s.towns[i].danger;
  s.economy.accounts[i].gold=0;s.towns[i].danger=0;assert.equal(defenseSupportDue(s,i),110);assert.equal(externalTownPlan(s,i,50).grant,110);
  s.economy.accounts[i].gold=cash+10000;s.towns[i].danger=5;assert.equal(defenseSupportDue(s,i),110);assert.equal(externalTownPlan(s,i,100).grant,110);assert.equal(externalTownPlan(s,0,100).grant,0);
  s.economy.accounts[i].gold=cash;s.towns[i].danger=danger;s.worldMinute=minute;assert.equal(JSON.stringify(s),initial);
  for(let d=1;d<=9;d++){
    advanceWorldDay();assert(validRelease(s),'day '+s.day);assert.equal(defenseSupportTotal(s),BigInt(Math.floor(d/3)*110));
    const l=s.economy.ledger;assert.equal(economyGoldTotal(s,s.economy.accounts),BigInt(l.opening)+BigInt(l.visitorIn)+BigInt(l.lootIn)-BigInt(l.visitorOut)+externalNetGold(s));
    if(d===3){const snap=JSON.stringify(s);assert(!advanceExternalEconomy(s,[100,100,100,100,100]));assert.equal(JSON.stringify(s),snap);s=hydrateJourney(JSON.parse(snap));assert.equal(JSON.stringify(s),snap);}
  }
  const snap=JSON.stringify(s),bad=JSON.parse(snap);bad.externalEconomy.defenseSupport='331';assert(!validRelease(bad));bad.externalEconomy.defenseSupport='183';assert(!validRelease(bad));delete bad.externalEconomy.defenseSupport;assert(!validRelease(bad));
  const bad2=JSON.parse(snap);bad2.externalEconomy.defenseSupport='0330';assert(!validRelease(bad2));
  s=hydrateJourney(JSON.parse(initial));s.worldMinute=minute+3*MINUTES_PER_DAY;
  // v9 has different market capacity; check v22's actual asset equation.
  const yes=externalTownPlan(s,i,100);assert(yes);assert.equal(yes.grant,110);
  assert.equal(yes.gold,s.economy.accounts[i].gold+yes.row.revenue+yes.grant+yes.row.exportGold.reduce((a,b)=>a+b,0)-yes.row.importGold.reduce((a,b)=>a+b,0)-yes.row.maintenance);
  for(let g=0;g<2;g++)assert.equal(yes.stock[g],s.towns[i].stock[g]+yes.row.imports[g]-yes.row.exports[g]);
  s=hydrateJourney(JSON.parse(initial));assert(externalEconomyPanel().indexOf('國防撥款')<0);s.player.loc=i;observePlace(s,s.player,'town-'+i);reconcileLifeProgress();assert(externalEconomyPanel().includes('每 3 日 110 G'));
}

// Adapted from tests/public-purchase.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testPublic(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S4-2C','42');assert(validRelease(s));
  assert(validRelease(s));assert(!valid(s,6,'bandit-v10'));assert.equal(defenseSupportQuote().amount,110);
  const i=s.player.loc,g=1;for(const q of s.quests)expireTownQuest(q);s.quests=[];s.towns[i].stock[g]=marketTarget(i,g)-2;s.player.herb=3;
  const q=publicPurchaseQuote(i,g);assert.equal(q.remaining,2);assert(q.qty>=2);assert(q.unitPrice<=price(i,g));
  const gold=s.player.gold,town=s.economy.accounts[i].gold,stock=s.towns[i].stock[g],ledger=JSON.stringify(s.economy.ledger),total=economyGoldTotal(s,s.economy.accounts);
  assert(settlePublicPurchase(s.player,g,'personal'));assert.equal(s.player.herb,2);assert.equal(s.player.gold,gold+q.unitPrice);assert.equal(s.economy.accounts[i].gold,town-q.unitPrice);assert.equal(s.towns[i].stock[g],stock+1);assert.equal(economyGoldTotal(s,s.economy.accounts),total);assert.equal(JSON.stringify(s.economy.ledger),ledger);
  assert.equal(publicPurchaseQuote(i,g).remaining,1);assert(settlePublicPurchase(s.player,g,'personal'));assert.equal(publicPurchaseQuote(i,g).qty,0);
  let snap=JSON.stringify(s);assert(!settlePublicPurchase(s.player,g,'personal'));assert.equal(JSON.stringify(s),snap);
  s.towns[i].stock[g]--;let cash=s.economy.accounts[i].gold;s.economy.accounts[i].gold=0;snap=JSON.stringify(s);assert(!settlePublicPurchase(s.player,g,'personal'));assert.equal(JSON.stringify(s),snap);s.economy.accounts[i].gold=cash;
  const n=s.npcs.find(x=>x.role==='hunter');n.loc=i;delete n.npcActivity;delete n.npcLocal;n.cargo[g]=1;cargoCostAdd(s,n,g,1,0);assert(settlePublicPurchase(n,g,'cargo'));assert.equal(n.cargo[g],0);
  s.towns[i].stock[g]--;s.player.herb=1;const src=towns.findIndex((_,j)=>j!==i);s.towns[src].stock[g]=marketTarget(src,g)+1;
  const terms=publicDeliveryTerms(src,i,g,1);assert(terms);const delivery={type:'delivery',from:src,to:i,g,...terms,until:s.day+7,status:'open',procurement:true,id:++s.qid};s.quests.push(delivery);
  assert.equal(publicPurchaseQuote(i,g).remaining,1);s.player.loc=src;observePlace(s,s.player,'town-'+src);reconcileLifeProgress();accept(delivery.id);assert.equal(delivery.status,'active');assert.equal(publicPurchaseQuote(i,g).remaining,0);assert.equal(reservedTownDelivery(s,i,g),1);
  assert(!settlePublicPurchase(s.player,g,'cargo'));assert(publicPurchaseMarkup().includes('公開收購'));
}

// Adapted from tests/livelihood-wage-s6.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testWage(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S6 wages','42');assert(validRelease(s));assert(validRelease(s));assert(!valid(s,6,'bandit-v12'));assert(!livelihoodSaleEnabled());assert(publicPurchaseEnabled());assert(defenseSupportEnabled());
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
  // v22 includes S6-B/C; historical v11 comparison remains in the original test.
  const p=s.player,i=p.loc,t=s.towns[i],a=s.economy.accounts[i];assert.equal(regionalServiceJobs(i),4);assert(!northFreightEnabled(s));assert(publicTransportFee(i,adj(i)[0])>0);
  // Actual admission, locked wage despite changed quote, completion and asset conservation.
  t.stock[0]=0;const total=economyGoldTotal(s,s.economy.accounts),gold=p.gold,cash=a.gold,wage=workWage(i,p),job=reserveTownWork(s,p,wage);
  assert(job);assert.equal(job.type,'production');assert.equal(job.escrow,wage);assert.equal(a.gold,cash-wage);assert.equal(p.gold,gold);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
  t.stock[0]=marketTarget(i,0)-1;assert.equal(finishReservedTownWork(s,p),'production');assert.equal(p.gold,gold+wage);assert.equal(t.stock[0],marketTarget(i,0));assert.equal(economyGoldTotal(s,s.economy.accounts),total);
  const service=reserveTownWork(s,p,workWage(i,p));assert(service);assert.equal(service.type,'service');const stock=t.stock[0];assert.equal(finishReservedTownWork(s,p),'service');assert.equal(t.stock[0],stock);assert.equal(workServiceUsed(s,i),1);assert.equal(economyGoldTotal(s,s.economy.accounts),total);assert(validRelease(s));
  const before=JSON.stringify(s);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(before))),before);
}

// Adapted from tests/livelihood-service-s6.cjs at 20221a0304ea107b28e5f09c7abe6b9d3ad66673; historical entry unchanged.
function testServiceOpportunity(assert){
 commit=()=>{};render=()=>{};save=()=>{};newGame('S6 service','42');assert(validRelease(s));assert(validRelease(s));assert(!valid(s,6,'bandit-v15'));assert(livelihoodWageEnabled());assert(!livelihoodSaleEnabled());assert(publicPurchaseEnabled());
 const caps=[4,5,3,6,4],old=[2,3,2,3,2];
 for(let i=0;i<towns.length;i++){
   assert.equal(regionalServiceJobs(i),caps[i]);assert.equal(regionalServiceJobs(i,{v:6,banditState:{model:'bandit-v15'}}),old[i]);assert.equal(regionalServiceJobs(i,{v:5}),2);
   assert.equal(townOperatingBudget(i).service,serviceWorkSlots(i)*baseTownWorkWage(price(i,0)));
 }
 for(let p=2;p<=25;p++)assert.equal(baseTownWorkWage(p),baseTownWorkWage(p,{v:6,banditState:{model:'bandit-v15'}}));
 const p=s.player,i=p.loc,t=s.towns[i],a=s.economy.accounts[i],actors=[p,...s.npcs.filter(n=>n.loc===i)];t.stock[0]=marketTarget(i,0);
 const total=economyGoldTotal(s,s.economy.accounts),stock=t.stock[0],wage=workWage(i,p),before=a.gold;
 for(let k=0;k<caps[i];k++){const q=reserveTownWork(s,p,wage);assert(q);assert.equal(q.type,'service');assert.equal(q.escrow,wage);assert.equal(serviceWorkSlots(i),caps[i]-k-1);assert.equal(finishReservedTownWork(s,p),'service');assert.equal(workServiceUsed(s,i),k+1);assert.equal(t.stock[0],stock);assert.equal(economyGoldTotal(s,s.economy.accounts),total);}
 assert.equal(a.gold,before-wage*caps[i]);assert.equal(serviceWorkSlots(i),0);assert.equal(reserveTownWork(s,p,wage),null);assert(validRelease(s));const snap=JSON.stringify(s);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(snap))),snap);
 // Slots are a shared capacity, not free per actor or per reload.
 for(const n of actors.slice(1))assert.equal(reserveTownWork(s,n,workWage(i,n)),null);
 t.serviceWork={day:s.day,used:2};const saved=JSON.stringify(s);assert.equal(serviceWorkSlots(i),2);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(saved))),saved);
 const q=reserveTownWork(s,p,wage);assert(q);assert.equal(serviceWorkSlots(i),1);assert.equal(releaseUnstartedTownWork(s,p),true);assert.equal(serviceWorkSlots(i),2);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
 const cash=a.gold;a.gold=0;assert.equal(payableWorkSlots(i,p),0);assert.equal(reserveTownWork(s,p,wage),null);a.gold=cash;
 // Prioritize real food production; do not create stock for service work.
 t.stock[0]--;const production=reserveTownWork(s,p,workWage(i,p));assert(production);assert.equal(production.type,'production');assert.equal(finishReservedTownWork(s,p),'production');assert.equal(t.stock[0],stock);assert.equal(workServiceUsed(s,i),2);assert.equal(economyGoldTotal(s,s.economy.accounts),total);
 t.serviceWork.day=s.day-1;assert.equal(workServiceUsed(s,i),0);assert.equal(serviceWorkSlots(i),caps[i]);
}
function testSelectedSaveAndPressure(assert){
  render=()=>{};commit=()=>{};newGame('正式存檔與壓力驗收','42');
  const clean=JSON.stringify(s);assert(validRelease(s));
  const corruptions=[x=>delete x.economy,x=>x.economy.accounts[0].gold=-1,x=>x.economy.accounts[0].gold++,x=>x.economy.ledger.opening='01',x=>delete x.externalEconomy,x=>x.externalEconomy.defenseSupport='61',x=>delete x.banditState,x=>setWorldModel(x,'bandit-v17'),x=>x.banditState.model='world-v27',x=>{delete x.worldModel;x.banditState.model='world-v27'},x=>delete x.garrisonState,x=>delete x.securityState,x=>x.player.gold=-1,x=>x.player.id=x.npcs[0].id,x=>x.towns[0].stock[0]=-1,x=>x.towns[0].stock[0]=100000,x=>delete x.player.placeKnowledge,x=>x.worldMinute=-1,x=>x.v=5];
  for(const change of corruptions){const x=JSON.parse(clean);change(x);assert(!validRelease(x));assert.equal(JSON.stringify(s),clean);}
  s=hydrateJourney(JSON.parse(clean));assert.equal(JSON.stringify(s),clean);
  // Synthetic stress fixture: transfer existing money and empty local stocks.
  const i=4,a=s.economy.accounts[i],p=s.player;
  p.loc=i;observePlace(s,p,'town-'+i);reconcileLifeProgress();
  assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,i,'market'),to:goldCell(p),amount:a.gold}]));
  s.towns[i].stock=goodIds.map(()=>0);assert(validRelease(s));assert.equal(townOperatingBudget(i).available,0);
  const total=economyGoldTotal(s,s.economy.accounts);assert(!canPublicPurchase(p,1,'personal'));assert.equal(economyGoldTotal(s,s.economy.accounts),total);
  const opening=JSON.stringify(s);
  for(let d=0;d<7;d++){advanceWorldDay();assert(validRelease(s));assert(townOperatingBudget(i).available>=0);}
  const end=JSON.stringify(s);s=hydrateJourney(JSON.parse(opening));
  for(let d=0;d<7;d++){advanceWorldDay();assert(validRelease(s));if(d===2)s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
  assert.equal(JSON.stringify(s),end);assert.equal(Number(defenseSupportTotal(s)),220);
}
function testLocalScale(assert){
  render=()=>{};commit=()=>{};newGame('局部背景倍率','42');
  const initial=JSON.stringify(s);
  for(let i=0;i<towns.length;i++){
    s=hydrateJourney(JSON.parse(initial));
    const stock=4;s.towns[i].stock[1]=stock;
    const actual=settleRegionalBackground(s,i,1,1,2),after=s.towns[i].stock[1];
    s=hydrateJourney(JSON.parse(initial));setWorldModel(s,'bandit-v17');s.towns[i].stock[1]=stock;
    const baseline=settleRegionalBackground(s,i,1,1,2);
    const factor=i===3?2:1;
    assert.equal(actual.consumed,baseline.consumed*factor);assert.equal(actual.produced,baseline.produced*factor);
    assert.equal(after,stock+(s.towns[i].stock[1]-stock)*factor);
  }
  s=hydrateJourney(JSON.parse(initial));assert(validRelease(s));
}
// UI hints: reasons must agree with the actual eligibility checks and the notice
// may only repeat what the player personally observed.
function testHintGaps(assert){
  commit=()=>{};render=()=>{};save=()=>{};
  const fresh=(loc=4)=>{newGame('提示','42');CONFIG.visitor.maxActive=0;for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}s.player.loc=loc;s.player.food=30;observePlace(s,s.player,'town-'+loc);reconcileLifeProgress();assert(validRelease(s));};
  const drain=i=>assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,i,'background'),to:townGoldCell(s.economy.accounts,i===0?1:0,'background'),amount:s.economy.accounts[i].gold}]));
  const agree=label=>{
    const before=JSON.stringify(s),p=s.player;
    for(const [type,road] of [['guard',null],['search',null],...adj(p.loc).map(to=>['patrol',roadBetween(p.loc,to).id])])
      assert.equal(!securityReasons(type,road).length,!blocked()&&!!securityQuote(p,type,road),label+' '+type);
    if(p.loc===GARRISON.loc&&!garrisonContract(s,p))assert.equal(!garrisonHireReasons().length,!!garrisonQuote(p),label+' hire');
    if(garrisonContract(s,p)){assert.equal(!garrisonShiftReasons().length,!blocked()&&garrisonShiftAvailable(p),label+' shift');assert.equal(!garrisonBarracksReasons().length,!blocked()&&garrisonBarracksAvailable(p),label+' barracks');}
    const html=securityPanel()+garrisonPanel();assert.equal(JSON.stringify(s),before,'hints are read only');
    assert.equal(html.includes('action-reason'),/ disabled>/.test(html),label+' disabled actions carry a reason');return html;
  };
  const able=()=>{s.player.ability=abilityInitial(s.player);s.player.ability.attrs.fill(350);s.player.ability.skills.fill(350);};
  fresh(1);assert(!agree('open').includes('action-reason'));
  s.securityState.used['guard:1']=securityCap('guard:1');const cap=agree('cap');assert(/<strong>城鎮警戒<\/strong> <small>[^<]*<\/small><div class="action-reason">今日名額已滿<\/div>/.test(cap)&&cap.split('今日名額已滿').length===2);
  drain(1);assert(agree('budget').includes('城鎮預算不足'));
  fresh(1);assert(startLifeActivity('wait',60));assert(agree('busy').includes('>活動進行中<'));
  fresh(2);for(const g of s.banditState.groups.slice())while(banditGroupById(s,g.id))loseBanditStrength(s,g.id);
  assert(startLocalJourney('path-stream-village'));advanceLifeActivity(s.playerActivity.duration);assert(s.playerLocal.placeId);assert(agree('no search').includes('當地目前沒有搜索需求'));
  fresh();const weak=agree('ability');assert(weak.includes('攻擊能力不足')&&weak.includes('防禦能力不足'));
  able();assert(!garrisonHireReasons().length);agree('hire');
  const stock=s.towns[4].stock[0];s.towns[4].stock[0]=0;assert(agree('stock').includes('要塞糧食庫存不足'));s.towns[4].stock[0]=stock;
  const rival=s.npcs.find(n=>n.role==='mercenary');s.garrisonState.contracts.push({actor:rival.id,started:s.worldMinute,until:s.worldMinute+4320,mask:0,escrow:0,food:0});assert(agree('slot').includes('駐防名額已滿'));s.garrisonState.contracts.pop();
  assert(playerHireGarrison());assert(agree('contract').includes('駐防契約期間不能承接治安勤務'));assert(!garrisonShiftReasons().length);
  const q=garrisonContract(s,s.player);
  for(let i=0;i<GARRISON.days;i++){
    const start=q.started+i*MINUTES_PER_DAY;if(s.worldMinute<start)advancePlayerTime(start-s.worldMinute,'wait',{playerNeeds:false});
    assert(startLifeActivity('garrison',GARRISON.shift));agree('on duty');advanceLifeActivity(GARRISON.shift);
    const text=agree('shift done '+i);assert(text.includes('守備：本日班次已完成'));
    assert(text.includes(i<2?'下一班'+worldTimeLabel(start+MINUTES_PER_DAY)+' 起':'契約已無後續班次'));
  }
  advancePlayerTime(q.until-60-s.worldMinute,'wait',{playerNeeds:false});assert(agree('ending').includes('契約剩餘時間不足'));
  fresh();able();assert(playerHireGarrison());advancePlayerTime(MINUTES_PER_DAY-120,'wait',{playerNeeds:false});assert(agree('late').includes('本日剩餘時間不足一班'));
  // Notice knowledge: hidden until this exact group is seen by the player.
  fresh(0);let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,2);g.strength=2;syncBanditThreat(s);makeBanditHuntOffer(0);
  const hunt=s.quests.find(x=>x.type==='hunt'&&x.banditId===g.id),place=placeById('cave-inner').name,unknown=banditClueText(hunt);
  assert(unknown.includes('據點未確認')&&!unknown.includes(place));
  s.npcs[0].banditSeen={'cave-inner':{id:g.id,observedAt:s.worldMinute}};assert.equal(banditClueText(hunt),unknown,'others know');
  for(const id of [null,g.id+999]){s.player.banditSeen={'cave-inner':{id,observedAt:s.worldMinute}};assert.equal(banditClueText(hunt),unknown,'other observation stays private');}
  s.player.banditSeen={'cave-inner':{id:g.id,observedAt:s.worldMinute}};const known=banditClueText(hunt);
  assert(known.includes('你於'+worldTimeLabel(s.worldMinute)+' 在'+place+'發現目標')&&!known.includes('據點未確認'));
  hunt.done=true;assert.equal(banditClueText(hunt),'');
}
// A visitor leaving in the very minute of a road meeting must not stay in the records.
function testDepartedMeeting(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('離開','42');
  for(let k=0;k<40&&!s.npcs.some(isVisitor);k++)spawnVisitor();
  const visitor=s.npcs.find(isVisitor),[a,b]=s.npcs.filter(n=>!isVisitor(n));assert(visitor);
  const meeting=(x,y)=>({a:Math.min(x.id,y.id),b:Math.max(x.id,y.id),roadId:'road-0-1',range:ROAD_UNIT,at:s.worldMinute,status:'passed'});
  visitor.visitorUntil=s.day;s.roadContacts=[meeting(a,visitor),meeting(a,b)];expireVisitors();
  assert(!s.npcs.includes(visitor));assert.deepEqual(s.roadContacts,[meeting(a,b)]);
  delete s.roadContacts;assert(validRelease(s));
  for(let k=0;k<40&&!s.npcs.some(isVisitor);k++)spawnVisitor();
  const next=s.npcs.find(isVisitor);assert(next);next.visitorUntil=s.day;s.roadContacts=[meeting(a,next)];assert(!validRelease(s));
  expireVisitors();assert(!Object.hasOwn(s,'roadContacts'));assert(validRelease(s));
}
// A new visitor brings rations from outside; the town's stock is untouched. Earlier models bring none.
function testVisitorRations(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('訪客口糧','42');
  const clean=JSON.stringify(s),arrive=()=>{for(let k=0;k<40&&!s.npcs.some(isVisitor);k++)spawnVisitor();return s.npcs.find(isVisitor);};
  const stock=JSON.stringify(s.towns),n=arrive();assert(n);assert.equal(n.food,3);assert.equal(CONFIG.visitor.rations,3);assert(n.cargo.every(q=>q===0));
  assert.equal(JSON.stringify(s.towns),stock);assert(validRelease(s));
  const saved=JSON.stringify(s);s=hydrateJourney(JSON.parse(saved));assert.equal(JSON.stringify(s),saved);
  s=hydrateJourney(JSON.parse(clean));setWorldModel(s,'world-v26');const old=arrive();assert(old);assert(!old.food);
}
// The premium is reserved when work starts. A tool that arrives later, or a second one, still wears but earns none.
function testToolDuringWork(assert){
  commit=()=>{};render=()=>{};save=()=>{};prepareNpcActivities=()=>{};
  const total=lifeConfig.practiceUnits,near=total-1000,copy=x=>JSON.parse(JSON.stringify(x)),reload=()=>{const saved=JSON.stringify(s);assert(validRelease(copy(s)));s=hydrateJourney(JSON.parse(saved));assert.equal(JSON.stringify(s),saved);};
  const give=(n,wear,durability=60)=>{const item=Equipment.grant(s,n,'workTool');item.durability=durability;item.lifeWearUnits=wear;return item;};
  const begin=(own)=>{
    newGame('途中換工具','42');for(const n of s.npcs){n.food=20;n.satiety=6000;n.stamina=6000;n.loc=0;n.npcProgress.loc=0;observePlace(s,n,'town-0');}
    const [worker,friend]=s.npcs;s.player.loc=0;s.towns[0].stock[0]=0;assert(validRelease(s));
    for(const n of s.npcs)if(n!==worker)startNpcActivity(n,'wait','await-work',360);
    const extra=200;worker.gold+=extra;s.economy.ledger.opening=String(BigInt(s.economy.ledger.opening)+BigInt(extra));
    const first=own?give(worker,...own):null,town=s.economy.accounts[0].gold;
    assert(startNpcActivity(worker,'work','earn-provision'));const q=workReservationFor(s,worker);assert(q);
    assert.equal(s.economy.accounts[0].gold,town-q.wage-q.bonus);
    return {id:worker.id,friend,first:first?.id,town,wage:q.wage,bonus:q.bonus};
  };
  const worker=c=>s.npcs.find(n=>n.id===c.id),tool=(c,id)=>worker(c).gear.items.find(i=>i.id===id);
  // Finish the job: the town pays exactly the wage plus one reserved premium, and the threshold costs one use.
  const finish=(c,item,durability,wear)=>{
    reload();const gold=worker(c).gold;advancePlayerTime(60,'wait',{playerNeeds:false});
    assert.equal(tool(c,item).durability,durability-Equipment.types.workTool.wear);reload();
    advancePlayerTime(60,'wait',{playerNeeds:false});
    assert(!workReservationFor(s,worker(c)));assert(!worker(c).npcActivity);
    assert.equal(tool(c,item).lifeWearUnits,wear);assert.equal(tool(c,item).durability,durability-Equipment.types.workTool.wear);
    return worker(c).gold-gold;
  };
  // Another NPC, the player, or a delivered request hands over a tool about to reach the threshold.
  for(const from of ['npc','player','contract']){
    const c=begin();assert.equal(c.bonus,0);advancePlayerTime(1,'wait',{playerNeeds:false});
    const n=worker(c),seller=from==='player'?s.player:c.friend,item=give(seller,near);
    if(from==='npc'){give(seller,0,60);assert(settlePersonGear(seller,n,item.id,'ask'));}
    else if(from==='player')assert(personTradeAction(n.id,'sell','gear',item.id));
    else{
      const reward=20;s.personalQuestId=(s.personalQuestId??0)+1;s.personalQuests=[{id:s.personalQuestId,created:s.day,kind:'gear',type:'workTool',issuer:n.id,carrier:seller.id,reward,escrow:reward,until:s.day+CONFIG.personQuest.days,deliveryMin:CONFIG.equipment.npcRepairAt}];n.gold-=reward;
      assert(finishContract(s.personalQuests[0],seller));
    }
    assert.equal(n.gear.slots.tool,item.id);const account=s.economy.accounts[0].gold;
    assert.equal(finish(c,item.id,60,(near+11900)%total),c.wage,from);assert.equal(s.economy.accounts[0].gold,account,from);
    assert(!s.log.some(e=>e.m==='journal.work-bonus'),from);assert(validRelease(s));
  }
  // Held from the start: the reserved premium is paid once, as before.
  {const c=begin([near]);assert.equal(c.bonus,2);assert.equal(finish(c,c.first,60,(near+12000)%total),c.wage+2);assert.equal(s.economy.accounts[0].gold,c.town-c.wage-2);assert(validRelease(s));}
  // Premium already paid, then a better tool also reaches the threshold: no second premium.
  {const c=begin([near,20]);advancePlayerTime(20,'wait',{playerNeeds:false});assert(workReservationFor(s,worker(c)).bonusPaid);assert.equal(tool(c,c.first).durability,12);
    const item=give(s.player,near);assert(personTradeAction(c.id,'sell','gear',item.id));assert.equal(finish(c,item.id,60,(near+10000)%total),c.wage);
    assert.equal(s.economy.accounts[0].gold,c.town-c.wage-2);assert.equal(s.log.filter(e=>e.m==='journal.work-bonus').length,1);assert(validRelease(s));}
  // The tool with a reserved premium is replaced by one far from the threshold: the unused premium goes back to the town.
  {const c=begin([near,20]);const item=give(s.player,0);assert(personTradeAction(c.id,'sell','gear',item.id));const gold=worker(c).gold;
    advancePlayerTime(120,'wait',{playerNeeds:false});assert.equal(worker(c).gold,gold+c.wage);assert.equal(s.economy.accounts[0].gold,c.town-c.wage);assert.equal(tool(c,item.id).durability,60);assert(validRelease(s));}
}
for(const test of [testB2,testSearch,testSecurity,testGarrison,testHintGaps,testTransport,testDefenseSupport,testPublic,testWage,testServiceOpportunity,testSelectedSaveAndPressure,testLocalScale,testDepartedMeeting,testVisitorRations,testToolDuringWork]){
 const run=new Function('document','localStorage','confirm','alert','assert',source+'\naskConfirm=m=>confirm(m);showNotice=m=>alert(m);\n'+test.toString()+'\nreturn '+test.name+'(assert);');
 run({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert);
 console.log('PASS selected v6 '+test.name);
}
