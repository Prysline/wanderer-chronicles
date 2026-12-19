'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testTransport(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S4-2A 運送','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v9'));CONFIG.visitor.maxActive=0;
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','測試隔離',20000);}
  for(const g of s.banditState.groups.slice())while(banditGroupById(s,g.id))loseBanditStrength(s,g.id);
  s.quests=[];s.player.loc=0;observePlace(s,s.player,'town-0');reconcileLifeProgress();s.player.food=30;
  for(let i=0;i<towns.length;i++)for(let g=0;g<2;g++)s.towns[i].stock[g]=marketTarget(i,g);
  s.towns[0].stock[0]+=4;s.towns[1].stock[0]-=3;
  const terms=publicDeliveryTerms(0,1,0,3);assert(terms);const q={type:'delivery',from:0,to:1,g:0,...terms,until:s.day+7,status:'open',procurement:true,id:++s.qid};s.quests.push(q);
  assert(settleAssetMoves([{from:goldCell(s.player),to:townGoldCell(s.economy.accounts,0,'market'),amount:s.player.gold}]));
  assert(valid(s,6,'bandit-v9'),'initial');assert(!valid(s,6,'bandit-v8'));assert.equal(q.reward,q.transportReward);
  const initial=JSON.stringify(s),source=s.economy.accounts[0].gold,dest=s.economy.accounts[1].gold,stock=s.towns[0].stock[0],food=s.player.food,cost=transportPurchaseCost(q),ledger=JSON.stringify(s.economy.ledger);
  assert(cost>0);assert.equal(s.player.gold,0);accept(q.id);assert.equal(q.status,'active');assert.equal(q.heldCargo,q.qty);assert.equal(q.escrow,q.reward);assert.equal(s.player.gold,0);assert.equal(s.player.food,food);assert.equal(s.economy.accounts[0].gold,source+cost);assert.equal(s.economy.accounts[1].gold,dest-cost-q.reward);assert.equal(s.towns[0].stock[0],stock-q.qty);assert.equal(reservedTownDelivery(s,1,0),q.qty);assert(valid(s,6,'bandit-v9'),'accepted');
  const snap=JSON.stringify(s);assert(!reserveTransport(q,s.player));assert(!settleTownQuestReward(q,s.player));assert.equal(JSON.stringify(s),snap);
  const bad=JSON.parse(snap);bad.quests.find(x=>x.id===q.id).heldCargo--;assert(!valid(bad,6,'bandit-v9'));
  s=hydrateJourney(JSON.parse(snap));let active=s.quests.find(x=>x.id===q.id);assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));advanceLifeActivity(s.playerActivity.duration);assert.equal(s.player.loc,1);const stockAt=s.towns[1].stock[0];complete(active.id);assert.equal(active.status,'done');assert.equal(active.escrow,0);assert(!Object.hasOwn(active,'heldCargo'));assert.equal(s.player.gold,active.reward);assert.equal(s.towns[1].stock[0],stockAt+active.qty);assert.equal(JSON.stringify(s.economy.ledger),ledger);assert(valid(s,6,'bandit-v9'));const done=JSON.stringify(s);complete(active.id);assert.equal(JSON.stringify(s),done);
  s=hydrateJourney(JSON.parse(snap));active=s.quests.find(x=>x.id===q.id);assert(abandonTown(active.id));assert.equal(active.status,'open');assert.equal(active.heldCargo,active.qty);assert.equal(active.escrow,0);assert.equal(s.player.food,food);assert.equal(s.economy.accounts[0].gold,source+cost);assert.equal(s.economy.accounts[1].gold,dest-cost);assert.equal(s.towns[0].stock[0],stock-active.qty);assert.equal(reservedTownDelivery(s,1,0),active.qty);assert.equal(transportPurchaseCost(active),0);assert(valid(s,6,'bandit-v9'),'depot');
  accept(active.id);assert.equal(active.status,'active');assert.equal(s.economy.accounts[0].gold,source+cost);assert.equal(s.economy.accounts[1].gold,dest-cost-active.reward);assert(valid(s,6,'bandit-v9'),'reassigned');
  assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));advanceLifeActivity(30);assert(parkPlayerRoad('測試中斷'));assert(abandonTown(active.id));assert(active.returning);assert.equal(active.status,'active');assert.equal(active.escrow,0);assert.equal(active.heldCargo,active.qty);assert(!handoffTransport(active,s.player));assert(valid(s,6,'bandit-v9'),'road return');
  const roadSnap=JSON.stringify(s);s=hydrateJourney(JSON.parse(roadSnap));active=s.quests.find(x=>x.id===q.id);assert(active.returning);assert(!returnTransport(active));assert.equal(reservedTownDelivery(s,1,0),active.qty);
  // Actually continue to the destination and surrender, without a wage.
  assert(startRoadContinuation());if(s.playerActivity)advanceLifeActivity(s.playerActivity.duration);
  assert.equal(s.player.loc,1);const handoffStock=s.towns[1].stock[0];complete(active.id);
  assert.equal(active.status,'abandoned');assert(!Object.hasOwn(active,'heldCargo'));assert.equal(s.player.gold,0);assert.equal(s.towns[1].stock[0],handoffStock+active.qty);assert(valid(s,6,'bandit-v9'));
  // Actual midnight expiry on a parked road keeps ownership and destination
  // capacity; one refund and one reputation consequence, never repeated.
  s=hydrateJourney(JSON.parse(snap));active=s.quests.find(x=>x.id===q.id);active.until=s.day;
  assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));advanceLifeActivity(30);assert(parkPlayerRoad('逾期測試'));
  const rep0=s.player.rep;advancePlayerTime(nextWorldMidnight(s.worldMinute)-s.worldMinute,'wait',{playerNeeds:false});
  assert(active.returning);assert.equal(active.escrow,0);assert.equal(active.heldCargo,active.qty);assert.equal(s.player.rep,rep0-CONFIG.quest.expiryRepLoss);assert(valid(s,6,'bandit-v9'),'expiry road');
  advancePlayerTime(MINUTES_PER_DAY,'wait',{playerNeeds:false});assert.equal(s.player.rep,rep0-CONFIG.quest.expiryRepLoss);assert(active.returning);assert(valid(s,6,'bandit-v9'));
  // Reverse on the actual road, hand over at original source; no repurchase.
  assert(turnRoadTrip());assert(startRoadContinuation());if(s.playerActivity)advanceLifeActivity(s.playerActivity.duration);
  assert.equal(s.player.loc,0);complete(active.id);assert.equal(active.status,'open');assert.equal(active.heldCargo,active.qty);assert.equal(transportPurchaseCost(active),0);assert.equal(active.origin,0);assert(valid(s,6,'bandit-v9'),'expiry handoff');
  const walletBefore=s.economy.accounts[0].gold;accept(active.id);assert.equal(active.status,'active');assert.equal(s.economy.accounts[0].gold,walletBefore);assert(valid(s,6,'bandit-v9'));
  s=hydrateJourney(JSON.parse(initial));active=s.quests.find(x=>x.id===q.id);assert(settleAssetMoves([{from:townGoldCell(s.economy.accounts,1,'market'),to:townGoldCell(s.economy.accounts,0,'market'),amount:dest}]));const refused=JSON.stringify(s);assert(!canReserveTownQuest(active));accept(active.id);assert.equal(JSON.stringify(s),refused);
  s=hydrateJourney(JSON.parse(initial));active=s.quests.find(x=>x.id===q.id);const n=s.npcs.find(x=>x.role==='商人');delete n.npcActivity;n.loc=0;resetNpcLocationProduction(n);observePlace(s,n,'town-0');n.placeKnowledge.routes=roadProfiles.map(r=>r.id);n.food=30;n.stamina=6000;n.satiety=6000;assert(settleAssetMoves([{from:goldCell(n),to:townGoldCell(s.economy.accounts,0,'market'),amount:n.gold}]));
  const a0=s.economy.accounts[0].gold,a1=s.economy.accounts[1].gold;const plan=publicDeliveryNpcPlan(active,n);assert(plan,'NPC plan');assert.equal(plan.cost,0);assert(acceptNpcPublicDelivery(active,n));assert.equal(n.gold,0);assert.equal(n.cargo[0],0);assert.equal(s.economy.accounts[0].gold,a0+cost);assert.equal(s.economy.accounts[1].gold,a1-cost-active.reward);assert.equal(active.heldCargo,active.qty);assert(valid(s,6,'bandit-v9'));assert(!acceptNpcPublicDelivery(active,n));
  const saved=JSON.stringify(s);s=hydrateJourney(JSON.parse(saved));const nn=s.npcs.find(x=>x.id===n.id);assert(npcPublicDeliveryStep(nn));for(let i=0;i<50&&npcPublicDelivery(s,nn.id);i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(valid(s,6,'bandit-v9'),'NPC travel '+i);}
  assert.equal(s.quests.find(x=>x.id===q.id).status,'done');assert.equal(nn.loc,1);assert.equal(nn.cargo[0],0);assert(valid(s,6,'bandit-v9'));
}
function runProcurement(assert,seed,days,model,reload=false){commit=()=>{};render=()=>{};save=()=>{};newGame('S4 對照',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,model),'invalid '+model+' '+seed+' '+s.day);for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert(b.reserve+b.available===b.gold&&b.available>=0);}if(reload&&d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}return {state:JSON.stringify(s),stats:{seed,days,funds:s.economy.accounts.map(a=>a.gold),stocks:s.towns.map(t=>t.stock.slice()),net:String(externalNetGold(s))}};}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testTransport.toString()+'\nreturn testTransport(assert);')(...args,assert);
const run=new Function('document','localStorage','confirm','alert','assert','seed','days','model','reload',source+'\n'+runProcurement.toString()+'\nreturn runProcurement(assert,seed,days,model,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const a=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v9',false),b=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v9',true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
