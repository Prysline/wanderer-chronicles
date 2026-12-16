'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function exercise(assert){
  commit=()=>{};newGame('資產原子結算','42');
  const p=s.player,n=s.npcs[0],t=s.towns[0];n.loc=p.loc;p.gold=20;p.food=6;n.gold=10;delete n.food;
  t.stock[0]=marketCap(0)-1;
  // Synthetic account objects are not game/save fields; test the future two-account boundary.
  const market={gold:5},background={gold:9};
  const food=()=>goodCell(t.stock,0,0,marketCap(0)),wallet=()=>goldCell(p);
  const snap=()=>JSON.stringify({world:s,market,background});
  function reject(moves){const before=snap();assert.equal(settleAssetMoves(moves),false);assert.equal(snap(),before);}
  const sell=qty=>[{from:goodCell(p,'food',0),to:food(),amount:qty},{from:goldCell(market),to:wallet(),amount:qty*3}];
  reject(sell(2));
  assert.equal(settleAssetMoves(sell(1)),true);assert.equal(t.stock[0],marketCap(0));assert.equal(p.food,5);assert.equal(p.gold,23);assert.equal(market.gold,2);
  reject([{from:food(),to:goodCell(n,'food',0,Number.MAX_SAFE_INTEGER,true),amount:1},{from:goldCell(n),to:goldCell(market),amount:11}]);
  assert.equal(Object.hasOwn(n,'food'),false);
  assert.equal(settleAssetMoves([{from:food(),to:goodCell(n,'food',0,Number.MAX_SAFE_INTEGER,true),amount:1},{from:goldCell(n),to:goldCell(market),amount:4}]),true);
  assert.equal(n.food,1);assert.equal(n.gold,6);assert.equal(market.gold,6);
  reject([{from:goldCell(market),to:goldCell(background),amount:4},{from:goldCell(market),to:goldCell(n),amount:4}]);
  reject([{from:goldCell(background),to:goldCell(market),amount:9},{from:goldCell(market),to:wallet(),amount:9}]);
  reject([{from:wallet(),to:wallet(),amount:1}]);
  reject([{from:wallet(),to:goodCell(n,'food',0),amount:1}]);
  reject([{from:wallet(),to:null,amount:1,reason:'herb-use'}]);
  reject([{from:goodCell(p,'food',0),to:null,amount:1,reason:'herb-use'}]);
  reject([{from:wallet(),to:goldCell(n),amount:0}]);
  reject([{from:wallet(),to:goldCell(n),amount:0.25}]);
  const frozen=Object.freeze({gold:1});reject([{from:wallet(),to:goldCell(frozen),amount:1}]);
  const huge={gold:Number.MAX_SAFE_INTEGER};reject([{from:wallet(),to:goldCell(huge),amount:1}]);
  assert.equal(huge.gold,Number.MAX_SAFE_INTEGER);
  const q={escrow:0};
  assert.equal(settleAssetMoves([{from:goldCell(background),to:goldCell(q,'escrow',4),amount:4}]),true);
  reject([{from:goldCell(background),to:goldCell(q,'escrow',4),amount:4}]);assert.equal(q.escrow,4);
  assert.equal(settleAssetMoves([{from:goldCell(q,'escrow',4),to:wallet(),amount:4}]),true);
  reject([{from:goldCell(q,'escrow',4),to:wallet(),amount:4}]);assert.equal(q.escrow,0);
  n.loc=p.loc;n.gold=200;delete n.food;p.food=8;
  const oldGold=p.gold+n.gold,oldMinute=s.worldMinute,oldR=s.r;
  assert(personGoodQuote(p,n,0,'personal','food','bid'));
  assert(settlePersonGood(p,n,0,'personal','food','bid'));
  assert.equal(p.food,7);assert.equal(n.food,1);assert.equal(p.gold+n.gold,oldGold);
  n.food=6;n.gold=200;n.herbNeedDay=s.day;p.herb=1;
  assert(settlePersonGood(p,n,1,'personal','herb','bid'));
  assert.equal(p.herb,0);assert.equal(n.herbNeedDay,undefined);assert.equal(n.herb,undefined);
  assert.equal(s.worldMinute,oldMinute);assert.equal(s.r,oldR);assert(valid(s));
  const before=JSON.stringify(s);assert.equal(settlePersonGood(p,n,1,'personal','herb','bid'),false);assert.equal(JSON.stringify(s),before);
  // Account-only candidate: explicit opening values are fixture data, not gameplay parameters.
  const opening=towns.map((_,i)=>({marketGold:10+i,backgroundGold:20+i})),accounts=createTownAccounts(opening);
  assert(accounts&&validTownAccounts(accounts));assert(accounts.every((a,i)=>a!==opening[i]));
  assert.equal(createTownAccounts(opening.slice(1)),null);
  const sparse=opening.slice();delete sparse[1];assert.equal(createTownAccounts(sparse),null);
  const alias=opening.map(()=>opening[0]);assert.equal(createTownAccounts(alias),null);
  assert.equal(createTownAccounts(opening.map((a,i)=>i===1?{...a,marketGold:-1}:a)),null);
  assert.equal(createTownAccounts(opening.map((a,i)=>i===1?{...a,backgroundGold:0.5}:a)),null);
  assert.equal(townGoldCell(accounts,5,'market'),null);
  assert.equal(townGoldCell(accounts,0,'tax'),null);
  const assetTotal=()=>accounts.reduce((a,x)=>a+x.marketGold+x.backgroundGold,0)+p.gold+n.gold;
  const total=assetTotal(),snapshot=()=>JSON.stringify({s,accounts});
  const marketTrade=(i,who,buy,qty,price,cap,reserve=0)=>settleTownGoodTrade(s,accounts,i,who,0,goodCell(who,'food',0,Number.MAX_SAFE_INTEGER,true),buy,qty,price,cap,reserve);
  p.food=8;t.stock[0]=marketCap(0)-1;
  let prior=snapshot();
  assert.equal(marketTrade(0,p,false,2,3,marketCap(0)),false);assert.equal(snapshot(),prior);
  assert(marketTrade(0,p,false,1,3,marketCap(0)));assert.equal(accounts[0].marketGold,7);
  assert.equal(accounts[0].backgroundGold,20);assert.equal(accounts[1].marketGold,11);assert.equal(p.food,7);
  prior=snapshot();assert.equal(marketTrade(0,p,true,1,p.gold+1,marketCap(0)),false);assert.equal(snapshot(),prior);
  assert.equal(marketTrade(0,p,true,1,1,marketCap(0),p.gold),false);assert.equal(snapshot(),prior);
  assert(marketTrade(0,p,true,1,4,marketCap(0)));assert.equal(accounts[0].marketGold,11);assert.equal(p.food,8);
  assert.equal(assetTotal(),total);
  // Pay a real service, then circulate between the two accounts: no money is created.
  assert(settleAssetMoves([{from:goldCell(p),to:townGoldCell(accounts,0,'background'),amount:2}]));
  assert(settleAssetMoves([{from:townGoldCell(accounts,0,'background'),to:townGoldCell(accounts,0,'market'),amount:2}]));
  assert.equal(assetTotal(),total);assert.equal(accounts[0].backgroundGold,20);
  prior=snapshot();assert.equal(settleAssetMoves([{from:townGoldCell(accounts,0,'background'),to:goldCell(n),amount:21}]),false);assert.equal(snapshot(),prior);
  assert(settleAssetMoves([{from:townGoldCell(accounts,0,'background'),to:goldCell(n),amount:5}]));
  assert.equal(assetTotal(),total);assert.equal(accounts[0].backgroundGold,15);
  // No fields were added to the world/save. Reloading these explicit accounts alone is exact.
  assert(valid(s));assert.equal(JSON.stringify(createTownAccounts(JSON.parse(JSON.stringify(accounts)))),JSON.stringify(accounts));
  // Verify that a caller cannot label a wallet or unrelated asset as market food.
  const wrongHolding=goodCell(p,'gold',0),wrongBefore=snapshot();
  assert.equal(settleTownGoodTrade(s,accounts,0,p,0,wrongHolding,false,1,3,marketCap(0)),false);
  assert.equal(snapshot(),wrongBefore);
  // New-version schema is tested independently; the live v:5 game is unchanged.
  newGame('v6 開局契約測試','42');
  const fresh=JSON.parse(JSON.stringify(s));
  const legacyBefore=JSON.stringify(fresh);
  assert.equal(initializeNewEconomy(fresh,opening),false);assert.equal(JSON.stringify(fresh),legacyBefore);
  fresh.v=6;
  assert(initializeNewEconomy(fresh,opening));assert(validEconomyState(fresh));
  const initial=JSON.stringify(fresh),initialTotal=economyGoldTotal(fresh,fresh.economy.accounts);
  assert.equal(fresh.economy.ledger.opening,String(initialTotal));
  assert.equal(initializeNewEconomy(fresh,opening),false);assert.equal(JSON.stringify(fresh),initial);
  const resumed=JSON.parse(initial);assert(validEconomyState(resumed));
  assert.equal(initializeNewEconomy(resumed,opening),false);assert.equal(JSON.stringify(resumed),initial);
  assert(settleAssetMoves([{from:goldCell(resumed.player),to:townGoldCell(resumed.economy.accounts,0,'background'),amount:1}]));
  assert(validEconomyState(resumed));assert.equal(economyGoldTotal(resumed,resumed.economy.accounts),initialTotal);
  resumed.player.gold++;assert.equal(validEconomyState(resumed),false);resumed.player.gold--;
  const escrow={escrow:0};resumed.personalQuests=[escrow];
  assert(settleAssetMoves([{from:goldCell(resumed.npcs[0]),to:goldCell(escrow,'escrow',1),amount:1}]));
  assert(validEconomyState(resumed));
  const publicEscrow={escrow:0};resumed.quests.push(publicEscrow);
  assert(settleAssetMoves([{from:townGoldCell(resumed.economy.accounts,0,'background'),to:goldCell(publicEscrow,'escrow',2),amount:2}]));
  assert(validEconomyState(resumed));
  // Explicit source/sink accounting is checked, not inferred from unexplained deltas.
  const guest={id:resumed.nextCharacterId,gold:7};resumed.npcs.push(guest);
  assert.equal(validEconomyState(resumed),false);
  resumed.economy.ledger.visitorIn='7';assert(validEconomyState(resumed));
  resumed.npcs.pop();resumed.dormantVisitors=[guest];assert(validEconomyState(resumed));
  resumed.dormantVisitors=[];assert.equal(validEconomyState(resumed),false);
  resumed.economy.ledger.visitorOut='7';assert(validEconomyState(resumed));
  resumed.player.gold+=3;assert.equal(validEconomyState(resumed),false);
  resumed.economy.ledger.lootIn='3';assert(validEconomyState(resumed));
  const bads=[x=>delete x.economy,x=>delete x.economy.accounts[0].marketGold,
    x=>x.economy.accounts[0].backgroundGold=-1,x=>x.economy.ledger.opening='01',
    x=>x.economy.ledger.visitorIn=7,x=>x.economy.ledger.lootIn='4',x=>x.v=5,
    x=>x.npcs[0].id=x.player.id,x=>x.personalQuests[0].escrow=-1,x=>delete x.quests.at(-1).escrow,
    x=>x.economy.accounts[0].marketGold++,
    x=>x.economy.accounts.pop()];
  for(const mutate of bads){const invalid=JSON.parse(JSON.stringify(resumed));mutate(invalid);assert.equal(validEconomyState(invalid),false);}
  const later=JSON.parse(legacyBefore);later.v=6;later.worldMinute+=1;
  assert.equal(initializeNewEconomy(later,opening),false);
  const hugeOpening=opening.map(()=>({marketGold:Number.MAX_SAFE_INTEGER,backgroundGold:Number.MAX_SAFE_INTEGER}));
  const hugeWorld=JSON.parse(legacyBefore);hugeWorld.v=6;assert(initializeNewEconomy(hugeWorld,hugeOpening));assert(validEconomyState(hugeWorld));
  assert(economyGoldTotal(hugeWorld,hugeWorld.economy.accounts)>BigInt(Number.MAX_SAFE_INTEGER));
  // Explicit funded candidate: exercise real entry points without enabling v6 saves.
  newGame('雙帳戶實際入口','42');
  const profiles=regionalEconomyProfiles();
  assert.equal(profiles.length,5);assert(profiles.every(x=>x.target.every((q,g)=>q<x.capacity[g])));
  assert.equal(new Set(profiles.map(x=>x.capacity[0])).size,4);
  s.v=6;assert(initializeNewEconomy(s,profiles.map(x=>x.opening)));
  const W=s.economy.accounts,P=s.player,T=s.towns[P.loc],N=s.npcs[0];
  let initialSum=economyGoldTotal(s,W);
  const conserved=()=>{assert(validEconomyState(s));assert.equal(economyGoldTotal(s,W),initialSum);};
  const marketBefore=W[0].marketGold,priceBefore=price(0,0),foodBefore=P.food;
  trade(0,true);assert.equal(P.food,foodBefore+1);assert.equal(W[0].marketGold,marketBefore+priceBefore);conserved();
  const marketSale=salePriceFor(P,0,0),cashBefore=P.gold;
  trade(0,false);assert.equal(P.gold,cashBefore+marketSale);assert.equal(W[0].marketGold,marketBefore+priceBefore-marketSale);conserved();
  // NPC provisioning and instant herb consumption credit the market.
  N.loc=0;N.food=0;
  const fundBefore=N.gold,marketBeforeFood=W[0].marketGold;
  const purchased=buyNpcFood(N);assert(purchased>0);assert.equal(N.food,purchased);
  assert.equal(W[0].marketGold-marketBeforeFood,fundBefore-N.gold);conserved();
  const herbBefore=T.stock[1],herbPrice=price(0,1),marketBeforeHerb=W[0].marketGold;
  assert(townMarketHerbUse(s,P,herbPrice,0,marketCap(1)));assert.equal(T.stock[1],herbBefore-1);
  assert.equal(W[0].marketGold,marketBeforeHerb+herbPrice);conserved();
  // Gear sales must preserve identity; repair costs belong to background services.
  const item=s.equipment.markets[0].find(i=>i.type==='huntingKnife'),cost=Equipment.buyPrice(item);
  assert(P.gold>=cost);const prevMarket=W[0].marketGold;
  assert(Equipment.buy(s,P,item.id));assert(P.gear.items.includes(item));assert.equal(W[0].marketGold,prevMarket+cost);conserved();
  const value=Equipment.sellPrice(item);assert(Equipment.sell(s,P,item.id));assert(s.equipment.markets[0].includes(item));assert.equal(W[0].marketGold,prevMarket+cost-value);conserved();
  const sword=P.gear.items.find(i=>i.type==='sword');sword.durability=20;
  const repair=Equipment.repairPrice(sword),bg=W[0].backgroundGold;
  assert(P.gold>=repair);assert(Equipment.repair(s,P,sword.id));assert.equal(W[0].backgroundGold,bg+repair);conserved();
  const beforeInn=W[0].backgroundGold;assert(startLifeActivity('inn'));assert.equal(W[0].backgroundGold,beforeInn+CONFIG.survival.innCost);conserved();
  // Empty the market by a real internal transfer: refusal cannot destroy goods or gold.
  assert(settleAssetMoves([{from:townGoldCell(W,0,'market'),to:townGoldCell(W,0,'background'),amount:W[0].marketGold}]));
  const refused=JSON.stringify(s);assert.equal(townMarketGood(s,P,0,'personal',false,1,3,marketCap(0)),false);
  assert.equal(JSON.stringify(s),refused);conserved();
  // Actual visitor lifecycle and combat awards, no inferred residual accounting.
  newGame('外部資金實際入口','1');s.v=6;assert(initializeNewEconomy(s,profiles.map(x=>x.opening)));
  const ledger=s.economy.ledger,base=economyGoldTotal(s,s.economy.accounts);
  spawnVisitor();const guest1=s.npcs.find(isVisitor);assert(guest1);
  const guestGold=guest1.gold;assert.equal(ledger.visitorIn,String(guestGold));assert(validEconomyState(s));
  guest1.followed=true;s.worldMinute=minuteAt(guest1.visitorUntil,8);expireVisitors();
  assert(dormantVisitors().some(n=>n.id===guest1.id));assert.equal(ledger.visitorOut,'0');assert(validEconomyState(s));
  const priorReunion=CONFIG.visitor.reunionChance;CONFIG.visitor.reunionChance=1;
  s.worldMinute=minuteAt(s.day+CONFIG.visitor.reunionDays,8);spawnVisitor();CONFIG.visitor.reunionChance=priorReunion;
  const returning=s.npcs.find(n=>n.id===guest1.id);assert(returning);assert.equal(returning.gold,guestGold);
  assert.equal(ledger.visitorIn,String(guestGold));assert(validEconomyState(s));
  s.worldMinute=minuteAt(returning.visitorUntil,8);expireVisitors();assert(validEconomyState(s));
  toggleFollow(returning.id);assert.equal(dormantVisitors().length,0);assert.equal(ledger.visitorOut,String(guestGold));
  assert(validEconomyState(s));assert.equal(economyGoldTotal(s,s.economy.accounts),base);
  spawnVisitor();const guest2=s.npcs.find(isVisitor);assert(guest2);
  const guest2Gold=guest2.gold;assert.equal(ledger.visitorIn,String(guestGold+guest2Gold));assert(validEconomyState(s));
  s.worldMinute=minuteAt(guest2.visitorUntil,8);expireVisitors();assert.equal(ledger.visitorOut,String(guestGold+guest2Gold));
  assert(validEconomyState(s));assert.equal(economyGoldTotal(s,s.economy.accounts),base);
  // Isolate the actual completed victory from unrelated minute-world updates.
  const realBattleTime=battleActionTime;battleActionTime=()=>true;startBattle(false);s.battle.hp=1;
  const beforeLoot=s.player.gold;attack();battleActionTime=realBattleTime;
  const actualLoot=s.player.gold-beforeLoot;assert(actualLoot>=CONFIG.combat.loot[0]&&actualLoot<=CONFIG.combat.loot[1]);
  assert.equal(ledger.lootIn,String(actualLoot));assert.equal(s.battle,null);assert(validEconomyState(s));
  assert.equal(economyGoldTotal(s,s.economy.accounts),base+BigInt(actualLoot));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(s)).economy),JSON.stringify(s.economy));
  // Invalid v6 state must never fall back to the old unfunded money path.
  const invalidWorld=JSON.parse(JSON.stringify(s));delete invalidWorld.economy;
  const beforeInvalid=JSON.stringify(invalidWorld);
  assert.equal(settleTownCash(invalidWorld,0,invalidWorld.player,'background',true,1),false);
  assert.equal(townMarketGood(invalidWorld,invalidWorld.player,0,'personal',false,1,3,marketCap(0)),false);
  assert.equal(JSON.stringify(invalidWorld),beforeInvalid);
  let threw=false;try{grantBattleLoot(invalidWorld,invalidWorld.player,1)}catch(e){threw=true}assert(threw);
  assert.equal(JSON.stringify(invalidWorld),beforeInvalid);
  // Work and daily background production: actual paid quantities and funded wages.
  newGame('有限資金生產','42');s.v=6;assert(initializeNewEconomy(s,profiles.map(x=>x.opening)));
  const A=s.economy.accounts,worker=s.player,stock=s.towns[0].stock;
  stock[0]=10;const w=workWage(0,worker),m0=A[0].marketGold,g0=worker.gold;
  assert.equal(settleFundedTownWork(0,worker,w),'production');assert.equal(stock[0],11);
  assert.equal(A[0].marketGold,m0-w);assert.equal(worker.gold,g0+w);assert(validEconomyState(s));
  const b0=A[0].backgroundGold;
  stock[0]=lifeConfig.workDemand;assert.equal(settleFundedTownWork(0,worker,w),'service');
  assert.equal(stock[0],lifeConfig.workDemand);assert.equal(A[0].backgroundGold,b0-w);assert(validEconomyState(s));
  assert(settleWorkToolBonus(0,worker,1,'service'));assert.equal(A[0].backgroundGold,b0-w-1);assert(validEconomyState(s));
  // All balances are moved, not overwritten, in refusal stress cases.
  assert(settleAssetMoves([{from:townGoldCell(A,0,'market'),to:townGoldCell(A,1,'market'),amount:A[0].marketGold},
    {from:townGoldCell(A,0,'background'),to:townGoldCell(A,1,'background'),amount:A[0].backgroundGold}]));
  stock[0]=10;const unfunded=JSON.stringify(s);
  assert.equal(settleFundedTownWork(0,worker,w),null);assert.equal(settleWorkToolBonus(0,worker,1),false);
  assert.equal(JSON.stringify(s),unfunded);assert(validEconomyState(s));
  const none=settleBackgroundGood(s,0,0,4,4,marketCap(0));assert.equal(none.consumed,0);assert.equal(none.produced,0);
  assert.equal(JSON.stringify(s),unfunded);
  // A full store consumes first and produces only affordable available room.
  const i=1,B=A[i],S=s.towns[i].stock;S[0]=marketCap(0);const c0=B.marketGold,d0=B.backgroundGold,unit=towns[i].food;
  const result=settleBackgroundGood(s,i,0,2,8,marketCap(0));
  assert.equal(result.consumed,2);assert.equal(result.produced,2);assert.equal(S[0],marketCap(0));
  assert.equal(B.marketGold,c0+2*unit-2*(unit-CONFIG.market.spread));
  assert.equal(B.backgroundGold,d0-2*unit+2*(unit-CONFIG.market.spread));assert(validEconomyState(s));
  // Actual player and NPC effective work completion nodes with paid stock.
  newGame('共同工作節點','42');s.v=6;assert(initializeNewEconomy(s,profiles.map(x=>x.opening)));
  const wp=s.player,wn=s.npcs[0],wa=s.economy.accounts;wn.loc=0;s.towns[0].stock[0]=10;
  wp.lifeProgress.work=lifeConfig.duration.work*100-100;
  const act={kind:'work',wage:0,produced:0},beforeW=wa[0].marketGold;
  assert(reserveTownWork(s,wp,workWage(0,wp)));
  assert.equal(productionStep(act,1,100),null);assert.equal(act.produced,1);assert.equal(beforeW-wa[0].marketGold,act.wage);assert(validEconomyState(s));
  wn.npcProgress.work=lifeConfig.duration.work*100-100;
  const beforeNpc=wn.gold;assert(reserveTownWork(s,wn,workWage(0,wn)));assert(npcProduce(wn,{kind:'work'},100,null,null));assert(wn.gold>beforeNpc);assert(validEconomyState(s));
  // Test a completed NPC hunt with a deterministic successful check.
  const savedMerc=mercChance;mercChance=()=>1;wn.npcActivity={kind:'hunt',endMinute:s.worldMinute};s.towns[0].danger=2;
  const beforeHunt=wa[0].backgroundGold;settleNpcActivities([{n:wn,a:wn.npcActivity,units:0}],null,null);mercChance=savedMerc;
  assert.equal(wa[0].backgroundGold,beforeHunt-CONFIG.npc.mercIncome);assert.equal(s.towns[0].danger,1);assert(validEconomyState(s));
  // Town obligations use real reserved money and exact delivery, never clamp away cargo.
  newGame('城鎮委託預留','42');s.v=6;assert(initializeNewEconomy(s,profiles.map(x=>x.opening)));
  const Q=s.quests.find(q=>q.from===0&&q.type==='delivery'),F=s.economy.accounts,pc=s.player;
  const beforeAccept=F[0].backgroundGold,initialQGold=economyGoldTotal(s,F);
  s.towns[Q.to].stock[Q.g]=Math.min(s.towns[Q.to].stock[Q.g],marketCap(Q.g,Q.to)-Q.qty);
  assert(canReserveTownQuest(Q));accept(Q.id);assert.equal(Q.status,'active');assert.equal(Q.escrow,Q.reward);
  assert.equal(F[0].backgroundGold,beforeAccept-Q.reward);assert(validEconomyState(s));
  const once=JSON.stringify(s);accept(Q.id);assert.equal(JSON.stringify(s),once);
  pc.loc=Q.to;pc[inventory(Q.g)]=Q.qty+1;s.towns[Q.to].stock[Q.g]=marketCap(Q.g,Q.to)-1;
  assert.equal(validEconomyState(s),false);
  const overflow=JSON.stringify(s);complete(Q.id);assert.equal(JSON.stringify(s),overflow);assert(townQuestReasons(Q).some(x=>x.includes('空間不足')));
  s.towns[Q.to].stock[Q.g]=marketCap(Q.g,Q.to)-Q.qty;
  const rewardBefore=pc.gold;complete(Q.id);assert.equal(Q.status,'done');assert.equal(Q.escrow,0);
  assert.equal(pc.gold,rewardBefore+Q.reward);assert.equal(pc[inventory(Q.g)],1);
  assert.equal(s.towns[Q.to].stock[Q.g],marketCap(Q.g,Q.to));assert(validEconomyState(s));
  assert.equal(economyGoldTotal(s,F),initialQGold);
  const completed=JSON.stringify(s);complete(Q.id);assert.equal(JSON.stringify(s),completed);
  const other=s.quests.find(q=>q.from===Q.to&&q.status==='open');assert(other);
  if(other.type==='delivery')s.towns[other.to].stock[other.g]=Math.min(s.towns[other.to].stock[other.g],marketCap(other.g,other.to)-other.qty);
  const otherBudget=F[other.from].backgroundGold;accept(other.id);assert.equal(other.status,'active');
  assert(abandonTown(other.id));assert.equal(other.escrow,0);assert.equal(F[other.from].backgroundGold,otherBudget);assert(validEconomyState(s));
  const exp=s.quests.find(q=>q.status==='open');assert(exp);pc.loc=exp.from;
  if(exp.type==='delivery')s.towns[exp.to].stock[exp.g]=Math.min(s.towns[exp.to].stock[exp.g],marketCap(exp.g,exp.to)-exp.qty);
  const refund=F[exp.from].backgroundGold;accept(exp.id);assert.equal(exp.status,'active');
  expireTownQuest(exp);assert.equal(exp.status,'expired');assert.equal(exp.escrow,0);assert.equal(F[exp.from].backgroundGold,refund);assert(validEconomyState(s));
  // A promised amount can never be accepted twice or borrow from another account.
  const blockedQuest=s.quests.find(q=>q.status==='open');assert(blockedQuest);pc.loc=blockedQuest.from;
  if(blockedQuest.type==='delivery')s.towns[blockedQuest.to].stock[blockedQuest.g]=Math.min(s.towns[blockedQuest.to].stock[blockedQuest.g],marketCap(blockedQuest.g,blockedQuest.to)-blockedQuest.qty);
  const srcTown=blockedQuest.from,dstTown=(srcTown+1)%towns.length;
  assert(settleAssetMoves([{from:townGoldCell(F,srcTown,'background'),to:townGoldCell(F,dstTown,'background'),amount:F[srcTown].backgroundGold}]));
  const noBudget=JSON.stringify(s);assert.equal(canReserveTownQuest(blockedQuest),false);accept(blockedQuest.id);
  assert.equal(JSON.stringify(s),noBudget);assert(townQuestReasons(blockedQuest).some(x=>x.includes('預算不足')));assert(validEconomyState(s));
  // Actual regional capacities, price normalization, local service limits and strict candidate validation.
  newGame('區域市場候選','42');s.v=6;assert(initializeNewEconomy(s,profiles.map(x=>x.opening)));
  assert(valid(s,6));assert.equal(valid(s),false);
  for(let i=0;i<towns.length;i++)for(let g=0;g<goods.length;g++){
    assert.equal(marketCap(g,i),profiles[i].capacity[g]);assert.equal(marketTarget(i,g),profiles[i].target[g]);
    assert.equal(price(i,g,marketTarget(i,g)),g===0?towns[i].food:towns[i].herb);
    assert(price(i,g,0)>=price(i,g,marketTarget(i,g)));assert(price(i,g,marketTarget(i,g))>=price(i,g,marketCap(g,i)));
    const original=s.towns[i].stock[g];s.towns[i].stock[g]=marketCap(g,i);assert(valid(s,6));
    s.towns[i].stock[g]++;assert.equal(valid(s,6),false);s.towns[i].stock[g]=original;
  }
  assert.equal(regionalServiceJobs(1),3);assert.equal(regionalServiceJobs(3),3);
  const rstock=s.towns[2].stock,rcap=marketCap(0,2),rtarget=marketTarget(2,0);
  const buffer=Math.round(8*CONFIG.regionalEconomy.size[2]/100);
  rstock[0]=rtarget+buffer;const beforeRegional=rstock[0];
  const noOverfill=settleRegionalBackground(s,2,0,0,8);assert.equal(noOverfill.produced,0);assert.equal(rstock[0],beforeRegional);
  rstock[0]=rtarget+buffer-2;const replenish=settleRegionalBackground(s,2,0,0,8);
  assert.equal(replenish.produced,2);assert.equal(rstock[0],rtarget+buffer);
  assert.equal(replenish.productionGold,2*towns[2].food);assert.equal(replenish.consumptionGold,0);
  assert(valid(s,6));
  s.player.loc=2;rstock[0]=rcap-1;const saveP=s.player.food;
  assert(townMarketGood(s,s.player,0,'personal',false,1,1,rcap));assert.equal(rstock[0],rcap);assert.equal(s.player.food,saveP-1);
  const capped=JSON.stringify(s);assert.equal(townMarketGood(s,s.player,0,'personal',false,1,1,rcap),false);assert.equal(JSON.stringify(s),capped);
  const rw=workWage(2,s.player),fund=s.economy.accounts; rstock[0]=0;
  assert(payableWorkSlots(2)>0);assert(settleAssetMoves([{from:townGoldCell(fund,2,'market'),to:townGoldCell(fund,1,'market'),amount:fund[2].marketGold},{from:townGoldCell(fund,2,'background'),to:townGoldCell(fund,1,'background'),amount:fund[2].backgroundGold}]));
  assert(townWorkSlots(2)>0);assert.equal(payableWorkSlots(2),0);assert.equal(playerWorkAvailable(2),false);assert.equal(settleFundedTownWork(2,s.player,rw),null);
  assert(validEconomyState(s));
  {
  // Work reservation kernel: actual world state, not artificial wallets.
  newGame('聘僱預留核心','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
  const A=s.npcs[0],B=s.player,I=B.loc,stock=s.towns[I].stock,F=s.economy.accounts;
  A.loc=I;stock[0]=marketTarget(I,0)-2;s.towns[I].serviceWork={day:s.day,used:regionalServiceJobs(I)};
  assert(settleAssetMoves([{from:townGoldCell(F,I,'market'),to:townGoldCell(F,(I+1)%towns.length,'market'),amount:F[I].marketGold-6}]));
  const goldA=A.gold,start=s.worldMinute,rngBefore=s.r,total=economyGoldTotal(s,F);
  const first=reserveTownWork(s,A,6);assert(first);assert.equal(first.type,'production');assert.equal(first.escrow,6);assert.equal(F[I].marketGold,0);
  const booked=JSON.stringify(s);assert.equal(reserveTownWork(s,B,4),null);assert.equal(reserveTownWork(s,A,1),null);assert.equal(JSON.stringify(s),booked);
  assert.equal(s.worldMinute,start);assert.equal(s.r,rngBefore);assert.equal(A.gold,goldA);assert(validEconomyState(s));assert.equal(valid(s,6),false);
  const saved=JSON.parse(booked);assert(validEconomyState(saved));assert.equal(economyGoldTotal(saved,saved.economy.accounts),total);
  saved.workReservations[0].escrow--;assert.equal(valid(saved,6),false);
  stock[0]=marketCap(0,I)-1;B.food=2;
  assert(settleAssetMoves([{from:townGoldCell(F,(I+1)%towns.length,'market'),to:townGoldCell(F,I,'market'),amount:20}]));
  const protectedState=JSON.stringify(s);
  assert.equal(townMarketGood(s,B,0,'personal',false,1,1,marketCap(0,I)),false);assert.equal(JSON.stringify(s),protectedState);
  assert.equal(settleBackgroundGood(s,I,0,0,5,marketCap(0,I)).produced,0);
  const stockBefore=stock[0];assert.equal(finishReservedTownWork(s,A),'production');assert.equal(A.gold,goldA+6);assert.equal(stock[0],stockBefore+1);
  assert.equal(finishReservedTownWork(s,A),null);assert.equal(s.workReservations,undefined);assert.equal(economyGoldTotal(s,F),total);assert(valid(s,6));
  s.towns[I].serviceWork={day:s.day,used:regionalServiceJobs(I)-1};
  const serviceBudget=F[I].backgroundGold,actorGold=B.gold,serviceStock=stock[0];
  const svc=reserveTownWork(s,B,4,2);assert(svc);assert.equal(svc.type,'service');assert.equal(F[I].backgroundGold,serviceBudget-6);
  assert.equal(serviceWorkSlots(I),0);assert.equal(reserveTownWork(s,A,1),null);
  assert(settleReservedWorkBonus(s,B));assert.equal(B.gold,actorGold+2);assert.equal(svc.escrow,4);assert.equal(settleReservedWorkBonus(s,B),false);
  assert.equal(finishReservedTownWork(s,B),'service');assert.equal(B.gold,actorGold+6);assert.equal(stock[0],serviceStock);assert.equal(workServiceUsed(s,I),regionalServiceJobs(I));
  stock[0]=marketTarget(I,0)-2;const oldBudget=F[I].marketGold;
  assert(reserveTownWork(s,A,4,2));assert(releaseUnstartedTownWork(s,A));assert.equal(F[I].marketGold,oldBudget);assert.equal(s.workReservations,undefined);
  assert(reserveTownWork(s,A,4,2));assert.equal(finishReservedTownWork(s,A),'production');assert.equal(F[I].marketGold,oldBudget-4);
  assert(valid(s,6));assert.equal(economyGoldTotal(s,F),total);
  }

  // Actual player/NPC shared-clock funded admission and settlement.
  {
    render=()=>{};
    const freshWork=(seed=42)=>{
      newGame('聘僱流程整合',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
      for(const n of s.npcs){n.food=6;assert(startNpcActivity(n,'wait','測試等待',1000));}
      s.towns[s.player.loc].stock[0]=0;
    };
    const competition=(tie=false)=>{
      freshWork();const p=s.player,n=s.npcs[0],i=p.loc,F=s.economy.accounts,t=s.towns[i];
      delete n.npcActivity;n.loc=i;n.npcProgress.loc=i;n.food=0;n.satiety=6000;
      assert(settleAssetMoves([{from:goldCell(n),to:townGoldCell(F,1,'market'),amount:n.gold}]));
      t.stock[0]=marketTarget(i,0)-2;t.serviceWork={day:s.day,used:regionalServiceJobs(i)};
      const originalAbility=abilityScore,oldRand=rand;
      abilityScore=(actor,action)=>action==='work'?(tie?1000:actor===n?1000:200):originalAbility(actor,action);
      if(tie)rand=(lo,hi)=>lo===1&&hi===100?55:oldRand(lo,hi);
      try{
        const wa=workWage(i,n),wb=workWage(i,p);assert.equal(wa,6);assert.equal(wb,tie?6:4);
        assert(settleAssetMoves([{from:townGoldCell(F,i,'market'),to:townGoldCell(F,1,'market'),amount:F[i].marketGold-wa}]));
        const start=s.worldMinute,gold=p.gold,stamina=p.stamina;
        assert.equal(startLifeActivity('work',240),false);
        assert.equal(s.worldMinute,start);assert.equal(p.gold,gold);assert.equal(p.stamina,stamina);assert.equal(s.playerActivity,undefined);
        if(tie){assert.equal(workReservations(s).length,0);assert.equal(F[i].marketGold,wa);assert.notEqual(n.npcActivity?.kind,'work');}
        else{assert.equal(n.npcActivity?.kind,'work');assert.equal(workReservationFor(s,n).wage,wa);assert.equal(F[i].marketGold,0);}
        assert(valid(s,6));const state=JSON.stringify(s);assert.equal(startLifeActivity('work',240),false);assert.equal(JSON.stringify(s),state);
        if(!tie){
          const complete=finishReservedTownWork,results=[];
          finishReservedTownWork=(world,actor)=>{const q=workReservationFor(world,actor),g=actor.gold,result=complete(world,actor);if(result)results.push({id:actor.id,wage:actor.gold-g,quote:q.wage});return result;};
          try{assert(startLifeActivity('wait',120));assert(advanceLifeActivity(120));}finally{finishReservedTownWork=complete;}
          assert(results.some(x=>x.id===n.id&&x.wage===wa&&x.quote===wa));assert(valid(s,6));
        }
      }finally{abilityScore=originalAbility;rand=oldRand;}
    };
    competition();competition(true);
    freshWork();let p=s.player,i=p.loc,t=s.towns[i],F=s.economy.accounts;
    const initialGold=p.gold,start=s.worldMinute;
    assert(startLifeActivity('work',240));let q=workReservationFor(s,p),locked=q.wage;
    assert.equal(s.worldMinute,start);assert(valid(s,6));assert(advanceLifeActivity(60));assert.equal(p.lifeProgress.work,6000);
    assert(pauseWaitActivity());const snapshot=JSON.stringify(s);const bad=JSON.parse(snapshot);delete bad.workReservations;assert.equal(valid(bad,6),false);
    s=hydrateJourney(JSON.parse(snapshot));assert(valid(s,6));p=s.player;t=s.towns[i];F=s.economy.accounts;
    assert.equal(s.worldMinute,start+60);assert.equal(workReservationFor(s,p).wage,locked);
    t.stock[0]=marketCap(0,i)-1;t.serviceWork={day:s.day,used:regionalServiceJobs(i)};
    assert(settleAssetMoves([{from:townGoldCell(F,i,'market'),to:townGoldCell(F,1,'market'),amount:F[i].marketGold}]));
    assert.notEqual(workWage(i,p),locked);
    assert(resumeWaitActivity());assert.equal(s.worldMinute,start+120);assert.equal(p.gold,initialGold+locked);assert.equal(t.stock[0],marketCap(0,i));
    assert.equal(s.activityResult.produced,1);assert.equal(s.activityResult.workGoods,1);assert.equal(s.activityResult.wage,locked);assert.equal(workReservations(s).length,0);assert(valid(s,6));
    freshWork();p=s.player;i=p.loc;t=s.towns[i];F=s.economy.accounts;
    const cancelGold=p.gold,cancelCash=F[i].marketGold,cancelStock=t.stock[0];
    assert(startLifeActivity('work',240));locked=workReservationFor(s,p).wage;assert(advanceLifeActivity(60));assert(endWaitActivity());
    assert.equal(p.gold,cancelGold+Math.floor(locked/2));assert.equal(F[i].marketGold,cancelCash-Math.floor(locked/2));
    assert.equal(t.stock[0],cancelStock);assert.equal(p.lifeProgress.work,0);assert.equal(s.activityResult.workGoods,0);assert(valid(s,6));
    freshWork();p=s.player;i=p.loc;t=s.towns[i];t.stock[0]=marketCap(0,i);
    const svcStock=t.stock[0];assert(startLifeActivity('work',120));assert.equal(workReservationFor(s,p).type,'service');
    assert(advanceLifeActivity(120));assert.equal(s.activityResult.produced,1);assert.equal(s.activityResult.workGoods,0);assert.equal(t.stock[0],svcStock);assert(valid(s,6));
    freshWork();p=s.player;i=p.loc;F=s.economy.accounts;
    const tool=s.equipment.markets[i].find(x=>x.type==='workTool');assert(tool);
    assert(Equipment.buy(s,p,tool.id));assert(Equipment.equip(s,p,tool.id));tool.lifeWearUnits=lifeConfig.practiceUnits-100;
    const toolGold=p.gold;assert(startLifeActivity('work',120));q=workReservationFor(s,p);locked=q.wage;const bonus=q.bonus;
    assert.equal(bonus,Equipment.types.workTool.bonus);assert.equal(q.escrow,locked+bonus);
    assert(advanceLifeActivity(1));assert.equal(p.gold,toolGold+bonus);assert.equal(workReservationFor(s,p).escrow,locked);assert(valid(s,6));
    assert(advanceLifeActivity(119));assert.equal(p.gold,toolGold+bonus+locked);assert.equal(s.activityResult.wage,bonus+locked);assert(valid(s,6));
  }
  {
    // Same activity, different UI frame lengths: exact whole-world equality.
    const playWork=(chunk,frozen)=>{
      newGame('分段播放','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
      if(frozen)for(const n of s.npcs){n.food=6;assert(startNpcActivity(n,'wait','測試等待',1000));}
      s.towns[s.player.loc].stock[0]=0;assert(startLifeActivity('work',360));
      let steps=0;while(s.playerActivity&&steps++<500){assert(advanceLifeActivity(chunk));assert(valid(s,6));}
      assert.equal(s.playerActivity,undefined);assert.equal(s.activityResult.produced,3);
      return JSON.stringify(s);
    };
    for(const frozen of [true,false]){
      const whole=playWork(360,frozen);
      for(const chunk of [1,7,13,60])assert.equal(playWork(chunk,frozen),whole);
    }
    const fresh=()=>{newGame('死亡與訪客','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));};
    fresh();let p=s.player,i=p.loc,t=s.towns[i],n=s.npcs[0];
    for(const x of s.npcs){x.food=6;startNpcActivity(x,'wait','測試等待',1000);}
    delete n.npcActivity;n.loc=i;n.npcProgress.loc=i;t.stock[0]=0;
    assert(startNpcActivity(n,'work','測試工作'));p.food=0;p.satiety=0;p.starvationMinutes=330;p.hp=1;
    assert(startLifeActivity('work',120));const g=p.gold,w=workReservationFor(s,p).wage,ng=n.gold,nw=workReservationFor(s,n).wage;
    assert(advanceLifeActivity(30));assert(s.dead&&!s.playerActivity);assert.equal(p.gold,g+Math.floor(w/4));assert.equal(n.gold,ng+Math.floor(nw/4));
    assert(!workReservations(s).length&&!n.npcActivity);assert(valid(s,6));
    for(const retained of [false,true]){
      fresh();s.worldMinute=nextWorldMidnight(s.worldMinute)-60;p=s.player;i=p.loc;t=s.towns[i];t.stock[0]=0;
      for(const x of s.npcs){x.food=6;startNpcActivity(x,'wait','測試等待',1000);}
      spawnVisitor();const guest=s.npcs.find(isVisitor);assert(guest);guest.visitorUntil=s.day+1;guest.food=6;if(retained)guest.followed=true;
      assert(startNpcActivity(guest,'work','測試工作'));const wage=workReservationFor(s,guest).wage,gold=guest.gold,old=BigInt(s.economy.ledger.visitorOut);
      advancePlayerTime(60,'wait',{playerNeeds:false});
      assert(!s.npcs.some(n=>n.id===guest.id));assert(!workReservationFor(s,guest));
      if(retained){const d=dormantVisitors().find(n=>n.id===guest.id);assert(d&&d.gold===gold+Math.floor(wage/2)&&d.npcProgress.work===0&&!d.npcActivity);assert.equal(BigInt(s.economy.ledger.visitorOut),old);}
      else assert.equal(BigInt(s.economy.ledger.visitorOut)-old,BigInt(gold+Math.floor(wage/2)));
      assert(valid(s,6));
    }
  }
  {
    // Demand is not an asset or an executed purchase. No saved state or RNG
    // changes when reading needs, including repeated remote-free observations.
    newGame('人物需求核心','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const a=s.npcs[0],b=s.npcs[1],pc=s.player,i=pc.loc,F=s.economy.accounts;
    for(const n of s.npcs){n.loc=(i+1)%towns.length;n.npcProgress.loc=n.loc;n.food=npcFoodReserve();}
    a.loc=b.loc=i;a.npcProgress.loc=b.npcProgress.loc=i;
    a.food=0;a.satiety=lifeConfig.mealAt;b.food=2;b.satiety=lifeConfig.mealAt;
    a.cargo[0]=4; // commercial holdings are not personal rations
    const moveCash=(n,wanted)=>{
      const delta=n.gold-wanted;if(!delta)return;
      assert(settleAssetMoves([{from:delta>0?goldCell(n):townGoldCell(F,i,'market'),to:delta>0?townGoldCell(F,i,'market'):goldCell(n),amount:Math.abs(delta)}]));
    };
    moveCash(a,0);moveCash(b,10);
    const before=JSON.stringify(s),d=personFoodOfferDemand(a,5),e=personFoodOfferDemand(b,5);
    assert.equal(d.held,0);assert.equal(d.missing,6);assert.equal(d.urgent,true);assert.equal(d.dueMinutes,0);assert.equal(d.affordable,0);
    assert.equal(d.nextDayMissing,4);assert.equal(e.missing,4);assert.equal(e.dueMinutes,960);assert.equal(e.affordable,2);
    assert.equal(e.needsRestock,true);assert.equal(personFoodDemand(pc),null);
    assert.equal(personSpendingCapacity(b,5,6).affordableUnits,0);assert.equal(personSpendingCapacity(b,5,5).affordableUnits,1);
    assert.equal(personSpendingCapacity(b,0),null);assert.equal(townFoodDemand(-1),null);
    let obs=townFoodDemand(i,5);
    assert.equal(obs.total.people,2);assert.equal(obs.total.missing,10);assert.equal(obs.total.affordable,2);
    assert.equal(obs.total.urgentPeople,1);assert.equal(obs.residents.people,2);assert.equal(obs.visitors.people,0);
    assert.equal(JSON.stringify(s),before);
    // A resident's shortage does not appear in another town's actual demand.
    assert.equal(townFoodDemand((i+1)%towns.length,5).total.missing,0);
    // Real visitor and active accepted food order. Cash already left the issuer.
    spawnVisitor();const visitor=s.npcs.find(isVisitor);assert(visitor);visitor.food=3;visitor.satiety=6000;
    moveCash(visitor,20);const reward=6;
    const order={id:1,issuer:visitor.id,carrier:null,kind:'food',g:0,reward,created:s.day,until:s.day+CONFIG.personQuest.days,escrow:0};
    s.personalQuestId=1;s.personalQuests=[order];
    assert(personFoodDemand(visitor).openOrder);assert.equal(personFoodDemand(visitor).pending,0);
    assert(acceptContract(order,pc));
    assert.equal(visitor.gold,14);assert.equal(order.escrow,6);
    const covered=personFoodOfferDemand(visitor,5);
    assert.equal(covered.missing,3);assert.equal(covered.pending,1);assert.equal(covered.uncommitted,2);
    assert.equal(covered.wallet,14);assert.equal(covered.affordable,2);assert.equal(covered.uncommittedAffordable,2);
    obs=townFoodDemand(i,5);assert.equal(obs.visitors.people,1);assert.equal(obs.total.missing,13);assert.equal(obs.total.pending,1);
    assert.equal(obs.total.uncommittedAffordable,4);
    assert(contractNeed(order,visitor));assert(closeContract(order,'測試退款'));assert.equal(visitor.gold,20);assert.equal(personFoodDemand(visitor).pending,0);
    // No invented herb urgency or HP. Existing need and reserve are preserved.
    assert.equal(personHerbDemand(b),null);b.herbNeedDay=s.day;
    const herb=personHerbDemand(b);assert.equal(herb.missing,1);assert.equal(herb.waitingDays,0);assert.equal(herb.reserve,personReserve(b));
    assert.deepEqual(personGoodNeed(b,1,'herb',1),{qty:1,reserve:herb.reserve});
    b.action='城鎮工作並補給';const gear=personGearDemand(b,'workTool');
    assert(gear?.needsReplacement);assert.equal(gear.ownedId,null);assert.equal(personGearDemand(b,'armor'),null);
    assert.deepEqual(contractNeed({kind:'gear',type:'workTool'},b),{min:CONFIG.equipment.npcRepairAt});
    assert(validEconomyState(s));assert(valid(s,6));
  }
  {
    // Dynamic ordinary goods quotes: actual stock, actual wallets, no RNG.
    newGame('動態人物交易','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const seller=s.npcs[0],buyer=s.npcs[1],pc=s.player,i=pc.loc,F=s.economy.accounts,town=s.towns[i];
    for(const n of s.npcs){n.loc=(i+1)%towns.length;n.npcProgress.loc=n.loc;n.food=6;n.cargo=[0,0];}
    seller.loc=buyer.loc=i;seller.npcProgress.loc=buyer.npcProgress.loc=i;
    seller.cargo[0]=3;buyer.food=0;buyer.satiety=lifeConfig.mealAt;
    const cash=(n,wanted)=>{const delta=n.gold-wanted;if(delta)assert(settleAssetMoves([{from:delta>0?goldCell(n):townGoldCell(F,1,'market'),to:delta>0?townGoldCell(F,1,'market'):goldCell(n),amount:Math.abs(delta)}]));};
    cash(buyer,100);cash(seller,10);
    town.stock[0]=0;const reference=price(i,0),before=JSON.stringify(s);
    const urgent=personGoodWillingness(buyer,0,'food'),terms=personGoodSellerTerms(seller,0,'cargo'),ask=personGoodQuote(seller,buyer,0,'cargo','food','ask');
    assert(urgent>reference);assert(terms.ask>reference);assert(ask);assert.equal(ask.cost,terms.ask);assert.equal(JSON.stringify(s),before);
    buyer.food=4;buyer.satiety=lifeConfig.scale;assert(personGoodWillingness(buyer,0,'food')<urgent);
    const reluctant=JSON.stringify(s);assert.equal(personGoodQuote(seller,buyer,0,'cargo','food','ask'),null);assert.equal(JSON.stringify(s),reluctant);
    buyer.food=0;buyer.satiety=lifeConfig.mealAt;cash(buyer,1);
    const poor=JSON.stringify(s);assert.equal(personGoodQuote(seller,buyer,0,'cargo','food','bid'),null);assert.equal(settlePersonGood(seller,buyer,0,'cargo','food','ask'),false);assert.equal(JSON.stringify(s),poor);
    cash(buyer,100);const g=buyer.gold,sg=seller.gold,c=seller.cargo[0],clock=s.worldMinute,rng=s.r;
    assert(settlePersonGood(seller,buyer,0,'cargo','food','ask'));assert.equal(buyer.gold,g-terms.ask);assert.equal(seller.gold,sg+terms.ask);
    assert.equal(seller.cargo[0],c-1);assert.equal(buyer.food,1);assert.equal(s.worldMinute,clock);assert.equal(s.r,rng);assert(validEconomyState(s));
    town.stock[0]=marketTarget(i,0);buyer.food=0;buyer.satiety=lifeConfig.mealAt;
    assert.equal(personGoodWillingness(buyer,0,'food'),price(i,0));assert(personGoodResale(seller,0)>0);
    const money=F[i].marketGold;assert(settleAssetMoves([{from:townGoldCell(F,i,'market'),to:townGoldCell(F,1,'market'),amount:money}]));
    assert.equal(personGoodResale(seller,0),0);assert(validEconomyState(s));
    const q=personGoodQuote(seller,pc,0,'cargo','personal','ask');assert(q);assert.equal(q.cost,personGoodAsk(seller,0,'cargo'));
    assert(personTradeMarkup(seller).includes(String(q.cost)+' G'));
    // A player explicitly offering food accepts the NPC's funded bid; an
    // unaffordable reference price must never be charged.
    cash(buyer,2);pc.food=6;const low=personGoodQuote(pc,buyer,0,'personal','food','bid');
    assert(low);assert.equal(low.cost,2);assert(settlePersonGood(pc,buyer,0,'personal','food','bid'));assert.equal(buyer.gold,0);assert(validEconomyState(s));
    // Herb need preserves food reserve, and waiting can raise willingness
    // without inventing HP or requiring a new stored field.
    buyer.herbNeedDay=s.day;buyer.food=3;cash(buyer,100);seller.cargo[1]=2;town.stock[1]=0;
    const herb=personGoodWillingness(buyer,1,'herb');assert(herb>price(i,1));const hq=personGoodQuote(seller,buyer,1,'cargo','herb','bid');
    assert(hq);assert(settlePersonGood(seller,buyer,1,'cargo','herb','bid'));assert.equal(buyer.herbNeedDay,undefined);
    assert(valid(s,6));
  }
  {
    // Equipment quotations: a funded repair is a genuine competing option.
    newGame('裝備報價','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const a=s.npcs[0],b=s.npcs[1],pc=s.player,i=pc.loc,F=s.economy.accounts;
    a.loc=b.loc=i;a.npcProgress.loc=b.npcProgress.loc=i;a.food=b.food=6;b.action='城鎮工作並補給';
    const cash=(n,wanted)=>{const delta=n.gold-wanted;if(delta)assert(settleAssetMoves([{from:delta>0?goldCell(n):townGoldCell(F,1,'market'),to:delta>0?townGoldCell(F,1,'market'):goldCell(n),amount:Math.abs(delta)}]));};
    cash(a,100);cash(b,100);
    const x=Equipment.grant(s,a,'workTool'),y=Equipment.grant(s,a,'workTool');assert(x&&y);
    const withMarket=personGearSellerTerms(a,x);
    assert(personGearQuote(a,b,x.id,'ask'));
    const marketItem=s.equipment.markets[i].find(x=>x.type==='workTool');assert(marketItem);assert(Equipment.buy(s,a,marketItem.id));
    assert(personGearMarket(b,x).buyAlternative===null);
    const noMarket=personGearSellerTerms(a,x);assert(noMarket.ask>withMarket.ask);
    assert(personGearWillingness(b,x)>Equipment.buyPrice(x));
    const own=Equipment.grant(s,b,'workTool');own.durability=10;x.durability=70;
    const expected=Equipment.repairPrice(own);
    const before=JSON.stringify(s);assert.equal(personGearWillingness(b,x),expected);assert.equal(personGearQuote(a,b,x.id,'ask'),null);assert.equal(JSON.stringify(s),before);
    cash(b,0);assert.equal(personGearWillingness(b,x),0);assert.equal(personGearQuote(a,b,x.id,'bid'),null);
    cash(b,100);const chosen=personGearQuote(a,pc,y.id,'ask');assert(chosen);assert.equal(chosen.cost,personGearAsk(a,y));assert(personTradeMarkup(a).includes(String(chosen.cost)+' G'));
    const buyerGold=pc.gold,sellerGold=a.gold;assert(settlePersonGear(a,pc,y.id,'ask'));
    assert.equal(pc.gold,buyerGold-chosen.cost);assert.equal(a.gold,sellerGold+chosen.cost);assert(pc.gear.items.includes(y));assert(!a.gear.items.includes(y));assert(valid(s,6));
  }
  {
    // v6 open demand can be funded even at zero personal rations.
    newGame('動態委託','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const p=s.player,n=s.npcs[0],i=p.loc,F=s.economy.accounts;
    for(const a of s.npcs){a.loc=(i+1)%towns.length;a.npcProgress.loc=a.loc;a.food=6;a.cargo=[0,0];}
    n.loc=i;n.npcProgress.loc=i;n.role='傭兵';n.action='巡邏';n.food=0;n.satiety=lifeConfig.mealAt;s.towns[i].stock[0]=0;
    const cash=(a,wanted)=>{const delta=a.gold-wanted;if(delta)assert(settleAssetMoves([{from:delta>0?goldCell(a):townGoldCell(F,1,'market'),to:delta>0?townGoldCell(F,1,'market'):goldCell(a),amount:Math.abs(delta)}]));};
    cash(n,0);assert.equal(publishUrgentFoodContract(n),null);
    cash(n,50);const wallet=n.gold,opening=JSON.stringify(s),quote=contractRewardQuote({kind:'food',g:0},n);
    assert(quote>price(i,0));assert.equal(JSON.stringify(s),opening);
    let order=publishUrgentFoodContract(n);assert(order);assert.equal(order.reward,quote);assert.equal(order.escrow,0);assert.equal(n.gold,wallet);
    assert.equal(publishUrgentFoodContract(n),null);assert.equal(personalQuests().length,1);assert(valid(s,6));
    const initialId=order.id,first=order.firstPosted;
    s.worldMinute+=MINUTES_PER_DAY;publishPersonContracts();assert(order.reward>quote);assert.equal(order.id,initialId);assert.equal(order.escrow,0);
    const raised=order.reward;n.food=3;n.satiety=lifeConfig.scale;publishPersonContracts();assert(order.reward<raised);
    n.food=0;n.satiety=lifeConfig.mealAt;cash(n,3);refreshPersonContracts();assert.equal(order.reward,3);assert(canAcceptContract(order,p));assert(validEconomyState(s));
    cash(n,50);s.worldMinute=minuteAt(order.until+1,8);refreshPersonContracts();
    order=personalQuests().find(q=>q.issuer===n.id);assert(order);assert.notEqual(order.id,initialId);assert.equal(order.firstPosted,first);assert.equal(order.created,s.day);assert.equal(order.until,s.day+CONFIG.personQuest.days);
    assert(order.reward>quote);assert.equal(order.escrow,0);
    assert(acceptContract(order,p));const locked=order.reward,paidWallet=n.gold;
    assert.equal(order.escrow,locked);assert(validEconomyState(s));n.food=npcFoodReserve();s.towns[i].stock[0]=marketTarget(i,0);
    refreshPersonContracts();publishPersonContracts();assert(personalQuests().includes(order));assert.equal(order.reward,locked);assert.equal(order.escrow,locked);
    p.food=Math.max(p.food,1);const gold=p.gold;assert(finishContract(order,p));assert.equal(n.food,npcFoodReserve()+1);assert.equal(n.gold,paidWallet);assert.equal(p.gold,gold+locked);
    assert.equal(personalQuests().some(q=>q.issuer===n.id),false);assert(validEconomyState(s));
    n.food=0;n.satiety=lifeConfig.mealAt;s.towns[i].stock[0]=0;cash(n,50);order=publishUrgentFoodContract(n);assert(order);
    s.towns[i].stock[0]=1;publishPersonContracts();assert(!personalQuests().includes(order));
    s.towns[i].stock[0]=0;order=publishUrgentFoodContract(n);assert(order);cash(n,0);refreshPersonContracts();assert(!personalQuests().includes(order));assert(validEconomyState(s));
  }
  {
    // Locked goods and equipment terms survive later economic changes.
    newGame('委託契約履約','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const p=s.player,n=s.npcs[0],i=p.loc,F=s.economy.accounts;
    n.loc=i;n.npcProgress.loc=i;n.role='商人';n.food=6;n.cargo=[0,0];
    assert(settleAssetMoves([{from:townGoldCell(F,i,'market'),to:goldCell(n),amount:100}]));
    const dest=adj(i)[0];n.loc=dest;n.npcProgress.loc=dest;observePlace(s,n,'town-'+dest);s.towns[dest].stock[0]=0;merchantObserveMarket(n);
    n.loc=i;n.npcProgress.loc=i;observePlace(s,n,'town-'+i);s.towns[i].stock[0]=marketCap(0,i);s.towns[i].serviceWork={day:s.day,used:regionalServiceJobs(i)};
    let q=postPersonContract(n,{kind:'cargo',g:0,reward:1});assert(q);assert(contractNeed(q,n));assert(acceptContract(q,p));
    assert.equal(personMerchantPlan(n,1,1),null);
    n.cargo[1]=2;refreshPersonContracts();assert(personalQuests().includes(q));assert.equal(q.escrow,1);
    p.food=Math.max(1,p.food);const pg=p.gold;assert(finishContract(q,p));assert.equal(n.cargo[0],1);assert.equal(n.cargo[1],2);assert.equal(p.gold,pg+1);
    assert.equal(n.personTradeRoute,undefined);assert(valid(s,6));
    n.action='城鎮工作並補給';const tool=Equipment.grant(s,p,'workTool');assert(tool);
    q=postPersonContract(n,{kind:'gear',type:'workTool',reward:20});assert(q);assert(acceptContract(q,p));assert.equal(q.deliveryMin,CONFIG.equipment.npcRepairAt);
    assert(valid(s,6));const save=JSON.parse(JSON.stringify(s));save.personalQuests[0].deliveryMin=-1;assert.equal(valid(save,6),false);
    n.action='尋找商機';assert(Equipment.grant(s,n,'workTool'));refreshPersonContracts();assert(personalQuests().includes(q));assert.equal(q.escrow,20);
    assert(finishContract(q,p));assert(n.gear.items.includes(tool));assert(valid(s,6));
    // A visitor on a funded obligation may stay past departure. Once it
    // completes, the next activity decision releases the visitor immediately.
    for(const a of s.npcs){a.loc=i;a.npcProgress.loc=i;a.food=6;}
    spawnVisitor();const guest=s.npcs.find(isVisitor);assert(guest);guest.food=6;guest.visitorUntil=s.day+1;
    n.role='傭兵';n.food=0;n.satiety=lifeConfig.mealAt;s.towns[i].stock[0]=0;
    q=postPersonContract(n,{kind:'food',g:0,reward:3});assert(q);assert(acceptContract(q,guest));
    assert.equal(personMerchantPlan(guest,1,1),null);
    guest.cargo[0]=1;s.worldMinute=minuteAt(guest.visitorUntil,8);assert(contractActorHeld(guest.id));expireVisitors();assert(s.npcs.includes(guest));
    const guestGold=guest.gold,boundary=BigInt(s.economy.ledger.visitorOut);
    assert(finishContract(q,guest));assert(!contractActorHeld(guest.id));
    prepareNpcActivities();assert(!s.npcs.includes(guest));assert.equal(BigInt(s.economy.ledger.visitorOut)-boundary,BigInt(guestGold+3));assert(valid(s,6));
  }
  {
    newGame('委託成本效益','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const p=s.player,n=s.npcs[0],issuer=s.npcs[1],i=p.loc,F=s.economy.accounts;
    for(const a of s.npcs){a.loc=(i+1)%towns.length;a.npcProgress.loc=a.loc;a.food=6;a.cargo=[0,0];}
    n.loc=issuer.loc=i;n.npcProgress.loc=issuer.npcProgress.loc=i;n.food=6;n.satiety=6000;n.stamina=6000;issuer.food=0;issuer.satiety=lifeConfig.mealAt;
    assert(settleAssetMoves([{from:townGoldCell(F,i,'market'),to:goldCell(issuer),amount:100}]));
    const low=postPersonContract(issuer,{kind:'food',g:0,reward:1});assert(low);
    s.towns[i].stock[0]=0;const before=JSON.stringify(s);
    assert.equal(contractNpcPlan(low,n),null);assert.equal(JSON.stringify(s),before);
    low.reward=30;const plan=contractNpcPlan(low,n);assert(plan);assert.equal(plan.kind,'gather');assert(plan.minutes>0&&plan.net>0);
    const snapshot=JSON.stringify(s);assert.equal(contractNpcPlan(low,n).net,plan.net);assert.equal(JSON.stringify(s),snapshot);
    n.food=0;n.satiety=0;assert.equal(contractNpcPlan(low,n),null);n.food=6;n.satiety=6000;
    const clock=s.worldMinute;s.worldMinute=low.until*MINUTES_PER_DAY-2;assert.equal(contractNpcPlan(low,n),null);s.worldMinute=clock;
    n.cargo[0]=1;const owned=contractNpcPlan(low,n);assert.equal(owned.kind,'owned');assert.equal(owned.minutes,0);
    const g=n.gold;assert.equal(npcContractStep(n),false);assert.equal(n.gold,g+30);assert.equal(issuer.food,1);assert.equal(n.cargo[0],0);assert(valid(s,6));
    // Choose the better of two orders rather than the first ID.
    const other=s.npcs[2];other.loc=i;other.npcProgress.loc=i;other.food=0;other.satiety=lifeConfig.mealAt;
    assert(settleAssetMoves([{from:townGoldCell(F,i,'market'),to:goldCell(other),amount:100}]));
    const a=postPersonContract(issuer,{kind:'food',g:0,reward:20}),b=postPersonContract(other,{kind:'food',g:0,reward:40});
    n.cargo[0]=1;assert(contractNpcPlan(a,n));assert(contractNpcPlan(b,n));assert.equal(npcContractStep(n),false);assert(personalQuests().includes(a));assert(!personalQuests().includes(b));
    // Feasible direct purchase costs less than work time, uses real funds.
    s.towns[i].stock[0]=marketTarget(i,0);const target=gatherSelection(s,n,'food');if(target)s.placeState.stocks[target.id]=0;const purchase=contractNpcPlan(a,n);
    assert(purchase);assert.equal(purchase.kind,'purchase');const cash=n.gold,stock=s.towns[i].stock[0];
    assert.equal(npcContractStep(n),false);assert.equal(n.gold,cash+20-purchase.cost);assert.equal(s.towns[i].stock[0],stock-1);
    assert(valid(s,6));
    // Surplus is real cargo, not virtual income or an extra resource grant.
    n.food=3;n.cargo[0]=2;const beforeFood=n.food+n.cargo[0],beforeGold=n.gold;
    assert.equal(contractFoodSurplus(n),2);assert.equal(n.food,5);assert.equal(n.cargo[0],0);
    assert.equal(n.food+n.cargo[0],beforeFood);assert.equal(n.gold,beforeGold);
    assert(valid(s,6));
  }
  {
    // Capital and marginal-price experiment on one observed route.
    newGame('商人資本測試','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const n=s.npcs.find(a=>a.role==='商人'),F=s.economy.accounts,i=2,j=3;
    for(const a of s.npcs){a.loc=4;a.npcProgress.loc=4;a.food=6;}
    n.loc=j;n.npcProgress.loc=j;observePlace(s,n,'town-'+j);s.towns[j].stock[0]=0;n.food=6;n.stamina=6000;n.satiety=6000;
    assert(merchantObserveMarket(n));n.loc=i;n.npcProgress.loc=i;observePlace(s,n,'town-'+i);s.towns[i].stock[0]=marketCap(0,i);
    const cash=v=>{const d=n.gold-v;if(d)assert(settleAssetMoves([{from:d>0?goldCell(n):townGoldCell(F,0,'market'),to:d>0?townGoldCell(F,0,'market'):goldCell(n),amount:Math.abs(d)}]));};
    const counts=[];for(const v of [0,5,15,30,60,120,200]){cash(v);const p=merchantMarketPlans(n,0)[0];counts.push(p?.qty??0);if(p)assert(p.cost+p.reserve<=n.gold&&p.net>0);}
    assert.deepEqual(counts,[0,2,7,15,27,36,36]);
    const plan=merchantMarketPlans(n,0)[0],before=JSON.stringify(s);
    assert.deepEqual(merchantMarketPlans(n,0)[0],plan);assert.equal(JSON.stringify(s),before);
    // Distant live values must not become new information.
    s.towns[j].stock[0]=marketCap(0,j);const oldCash=F[j].marketGold;assert(settleAssetMoves([{from:townGoldCell(F,j,'market'),to:townGoldCell(F,0,'market'),amount:oldCash}]));
    assert.deepEqual(merchantMarketPlans(n,0)[0],plan);
    const known=n.marketKnowledge[j];delete n.marketKnowledge[j];assert.equal(merchantMarketPlans(n,0).length,0);assert.equal(personMerchantPlan(n,0,1),null);n.marketKnowledge[j]=known;
    const minute=s.worldMinute;s.worldMinute+=2*MINUTES_PER_DAY+1;assert.equal(merchantMarketPlans(n,0).length,0);s.worldMinute=minute;
    // Actual sequential purchases and persisted known lots, not virtual cargo.
    const g=n.gold,stock=s.towns[i].stock[0];npcPersonalMerchant(n);
    assert.equal(n.cargo[0],plan.qty);assert.equal(n.gold,g-plan.cost);assert.equal(s.towns[i].stock[0],stock-plan.qty);
    assert.equal(n.npcActivity.kind,'travel');assert.equal(n.npcActivity.to,j);
    assert.equal(n.cargoCosts[0].reduce((a,x)=>a+x.qty*x.price,0),plan.cost);assert(valid(s,6));
    const save=JSON.parse(JSON.stringify(s));assert(valid(save,6));save.npcs.find(a=>a.id===n.id).cargoCosts[0][0].qty=Number.MAX_SAFE_INTEGER;assert.equal(valid(save,6),false);
    // Restore the merchant to town and sell one actual unit: FIFO cost leaves.
    delete n.npcActivity;const first=n.cargoCosts[0][0].price,knownQty=n.cargoCosts[0].reduce((a,x)=>a+x.qty,0),gold=n.gold;
    assert(townMarketGood(s,n,0,'cargo',false,1,salePriceFor(n,i,0),marketCap(0,i)));
    assert.equal(n.cargoCosts[0].reduce((a,x)=>a+x.qty,0),knownQty-1);assert(n.gold>gold);assert(first>0);assert(valid(s,6));
    const noMutation=JSON.stringify(s);assert.equal(townMarketGood(s,n,0,'cargo',true,1,Number.MAX_SAFE_INTEGER,marketCap(0,i)),false);assert.equal(JSON.stringify(s),noMutation);
  }
  {
    // Firsthand report exchange: actual co-location, original age, no relay.
    newGame('商人混合進貨測試','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const ms=s.npcs.filter(a=>a.role==='商人'),n=ms[0],peer=ms[1],relay=ms[2],seller=s.npcs.find(a=>a.role==='獵人'),F=s.economy.accounts,i=2,j=3;
    for(const a of s.npcs){a.loc=4;a.npcProgress.loc=4;a.food=6;a.cargo=[0,0];}
    peer.loc=j;peer.npcProgress.loc=j;observePlace(s,peer,'town-'+j);s.towns[j].stock[0]=0;
    const original=merchantObserveMarket(peer);assert(original);
    n.loc=i;n.npcProgress.loc=i;observePlace(s,n,'town-'+i);n.stamina=6000;n.satiety=6000;
    assert.equal(merchantExchangeKnowledge(n),0);
    peer.loc=i;peer.npcProgress.loc=i;observePlace(s,peer,'town-'+i);
    assert.equal(merchantExchangeKnowledge(n),1);assert.equal(n.marketKnowledge[j].observer,peer.id);assert.equal(n.marketKnowledge[j].at,original.at);
    assert.notEqual(n.marketKnowledge[j].stock,original.stock);
    peer.loc=4;peer.npcProgress.loc=4;relay.loc=i;relay.npcProgress.loc=i;observePlace(s,relay,'town-'+i);
    assert.equal(merchantExchangeKnowledge(relay),0);assert.equal(relay.marketKnowledge?.[j],undefined);
    relay.loc=4;relay.npcProgress.loc=4;
    // A cheap private lot and a small market stock can be combined atomically.
    seller.loc=i;seller.npcProgress.loc=i;seller.cargo[0]=5;seller.food=6;
    s.towns[i].stock[0]=2;
    assert(settleAssetMoves([{from:townGoldCell(F,0,'market'),to:goldCell(n),amount:120}]));
    const plan=merchantMarketPlans(n,0,null,true)[0];assert(plan);assert(plan.sources.some(x=>x.market));assert(plan.sources.some(x=>x.seller===seller));assert(plan.qty>2);
    const priceBefore=JSON.stringify(s);assert.deepEqual(merchantMarketPlans(n,0,null,true)[0].cost,plan.cost);assert.equal(JSON.stringify(s),priceBefore);
    const oldStock=s.towns[i].stock[0],oldCargo=seller.cargo[0],oldCash=n.gold,oldSellerCash=seller.gold;
    const bad={...plan,cost:plan.cost+1};assert.equal(merchantPurchaseBatch(n,bad),false);assert.equal(JSON.stringify(s),priceBefore);
    assert(merchantPurchaseBatch(n,plan));assert.equal(n.cargo[0],plan.qty);assert.equal(n.gold,oldCash-plan.cost);
    assert.equal(s.towns[i].stock[0],oldStock-plan.sources.filter(x=>x.market).length);
    const personal=plan.sources.filter(x=>x.seller===seller);assert.equal(seller.cargo[0],oldCargo-personal.length);assert.equal(seller.gold,oldSellerCash+personal.reduce((a,x)=>a+x.cost,0));
    assert.equal(n.cargoCosts[0].reduce((a,x)=>a+x.price*x.qty,0),plan.cost);assert(valid(s,6));
    const save=JSON.parse(JSON.stringify(s));save.npcs.find(x=>x.id===n.id).marketKnowledge[j].observer=n.id;assert.equal(valid(save,6),false);
    // A real observed alternative is available for unsold cargo.
    s.towns[i].stock[0]=marketCap(0,i);assert.equal(personGoodResale(n,0),0);
    assert.equal(merchantUnsoldRoute(n)?.to,j);
    delete n.marketKnowledge[j];assert.equal(merchantUnsoldRoute(n),null);
    // A below-floor bid is accepted only in the absence of a market outlet.
    seller.food=0;seller.satiety=lifeConfig.mealAt;
    const delta=seller.gold-2;assert(settleAssetMoves([{from:goldCell(seller),to:townGoldCell(F,0,'market'),amount:delta}]));
    const q=n.cargo[0],g=n.gold;assert.equal(merchantLiquidate(n),1);assert.equal(n.cargo[0],q-1);assert.equal(n.gold,g+2);assert.equal(seller.food,1);assert(valid(s,6));
  }
  {
    // Public and private demand are separate, funded deliveries reserve
    // capacity without creating any food before completion.
    newGame('公共採購協調','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const pc=s.player,F=s.economy.accounts,i=0,j=2,g=0;
    for(const q of s.quests)if(q.type==='delivery')expireTownQuest(q);
    for(let k=0;k<towns.length;k++)for(const good of [0,1])s.towns[k].stock[good]=marketTarget(k,good);
    s.towns[i].stock[g]=marketTarget(i,g)+2;s.towns[j].stock[g]=marketTarget(j,g)-3;
    const q=makeFundedDeliveryQuest(i);assert(q);assert.equal(q.to,j);assert.equal(q.g,g);assert.equal(q.qty,2);assert.equal(q.procurement,true);
    const d=publicDeliveryDemand(j,g);assert.equal(d.missing,3);assert.equal(d.open,2);assert.equal(d.uncommitted,3);assert.equal(d.accepted,0);
    pc.loc=i;pc.lifeProgress.loc=i;
    const cash=F[i].backgroundGold;accept(q.id);assert.equal(q.status,'active');assert.equal(F[i].backgroundGold,cash-q.reward);
    assert.equal(reservedTownDelivery(s,j,g),2);assert.equal(publicDeliveryDemand(j,g).uncommitted,1);assert.equal(s.towns[j].stock[g],d.stock);
    const n=s.npcs.find(a=>a.role==='商人');n.loc=j;n.npcProgress.loc=j;observePlace(s,n,'town-'+j);const observation=merchantObserveMarket(n);
    assert.equal(observation.incoming[g],2);assert.equal(observation.stock[g],d.stock);
    const municipal=merchantObservedSales(n,g,j).length-observation.bids[g].length;assert.equal(municipal,1);
    // A second open offer cannot duplicate the already promised demand.
    const k=1;s.towns[k].stock[g]=marketTarget(k,g)+5;
    const second=makeFundedDeliveryQuest(k);assert(second);assert.equal(second.to,j);assert.equal(second.qty,1);
    s.towns[j].stock[g]++;refreshPublicDeliveryOffers();assert.equal(second.status,'expired');assert.equal(q.status,'active');
    assert.equal(reservedTownDelivery(s,j,g),2);assert.equal(publicDeliveryDemand(j,g).uncommitted,0);assert.equal(productionWorkSlots(j),0);
    // No other sale can consume the reserved space.
    s.towns[j].stock[g]=marketCap(g,j)-q.qty;pc.loc=j;pc.lifeProgress.loc=j;pc.food=q.qty+1;
    const before=JSON.stringify(s);assert.equal(townMarketGood(s,pc,g,'personal',false,1,1,marketCap(g,j)),false);assert.equal(JSON.stringify(s),before);
    const saved=JSON.parse(before);assert(valid(saved,6));saved.towns[j].stock[g]++;assert.equal(valid(saved,6),false);
    const gold=pc.gold;complete(q.id);assert.equal(q.status,'done');assert.equal(pc.gold,gold+q.reward);assert.equal(pc.food,1);assert.equal(s.towns[j].stock[g],marketCap(g,j));assert.equal(reservedTownDelivery(s,j,g),0);assert(valid(s,6));
  }
  {
    // Exercise the actual public acceptance / overnight world / reload /
    // shared travel / delivery path, rather than teleporting the player.
    render=()=>{};
    newGame('實際公共運輸','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const p=s.player,i=p.loc,j=adj(i)[0];
    for(const q of s.quests)if(q.type==='delivery')expireTownQuest(q);
    for(let k=0;k<towns.length;k++)for(const g of [0,1])s.towns[k].stock[g]=marketTarget(k,g);
    s.towns[i].stock[0]+=4;s.towns[j].stock[0]-=3;
    const q=makeFundedDeliveryQuest(i);assert(q);assert.equal(q.to,j);
    accept(q.id);assert.equal(q.status,'active');const id=q.id,reward=q.reward;
    for(let k=0;k<q.qty;k++)assert(townMarketGood(s,p,0,'personal',true,1,price(i,0),marketCap(0,i)));
    const begin=s.worldMinute;advanceWorldDay();assert(valid(s,6));assert.equal(reservedTownDelivery(s,j,0),q.qty);
    s=hydrateJourney(JSON.parse(JSON.stringify(s)));assert(valid(s,6));
    assert(startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},j,'steady','avoid'));
    let steps=0;while(s.playerActivity&&steps++<100){assert(advanceLifeActivity(60));assert(valid(s,6));}
    const q2=s.quests.find(x=>x.id===id);assert.equal(s.player.loc,j);assert.equal(s.playerActivity,undefined);assert.equal(q2.status,'active');
    const gold=s.player.gold,stock=s.towns[j].stock[0],food=s.player.food;assert(food>=q2.qty);
    complete(id);assert.equal(q2.status,'done');assert.equal(s.player.gold,gold+reward);assert.equal(s.towns[j].stock[0],stock+q2.qty);assert.equal(reservedTownDelivery(s,j,0),0);assert(valid(s,6));
    assert.equal(s.worldMinute-begin,1920);
  }
  {
    // Public route/cost planning must be read-only and use known roads.
    newGame('NPC公共採購規劃','42');
    const n=s.npcs.find(x=>x.role==='商人'),i=0,j=adj(i)[0];
    n.loc=i;n.npcProgress.loc=i;n.food=30;n.gold=200;n.stamina=6000;n.satiety=6000;n.cargo=[0,0];
    delete n.npcActivity;delete n.personTradeRoute;
    s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    for(const q of s.quests)if(q.type==='delivery')expireTownQuest(q);
    for(let k=0;k<towns.length;k++)for(const g of [0,1])s.towns[k].stock[g]=marketTarget(k,g);
    s.towns[i].stock[0]+=4;s.towns[j].stock[0]-=3;
    const q=makeFundedDeliveryQuest(i);assert(q);assert.equal(q.to,j);
    n.placeKnowledge.routes=roadProfiles.map(r=>r.id);
    delete q.unitReward;delete q.transportReward;q.reward=1000;const before=JSON.stringify(s);
    const plan=publicDeliveryNpcPlan(q,n);assert(plan);assert.equal(plan.qty,q.qty);assert.equal(plan.to,j);
    assert.equal(plan.cost,plan.sources.reduce((sum,o)=>sum+o.cost,0));
    assert.equal(plan.net,q.reward-plan.cost-plan.mealCost-plan.timeCost);
    assert(plan.minutes>0);assert(plan.legs.length>0);assert(plan.legs.every(l=>l.mode!=='carriage'));
    assert.equal(JSON.stringify(s),before);
    const ranked=npcProcurementOpportunity(n);assert.equal(ranked.kind,'public');assert.equal(ranked.questId,q.id);
    assert.equal(JSON.stringify(s),before);
    s.towns[j].stock[0]=marketTarget(j,0);assert.deepEqual(publicDeliveryNpcPlan(q,n),plan);
    n.placeKnowledge.routes=[];assert.equal(publicDeliveryNpcPlan(q,n),null);
    n.placeKnowledge.routes=roadProfiles.map(r=>r.id);
    n.food=0;assert.equal(publicDeliveryNpcPlan(q,n),null);n.food=30;
    n.gold=0;assert.equal(publicDeliveryNpcPlan(q,n),null);n.gold=200;
    s.towns[i].stock[0]=marketTarget(i,0);assert.equal(publicDeliveryNpcPlan(q,n),null);
    s.towns[i].stock[0]+=4;q.reward=1;assert.equal(publicDeliveryNpcPlan(q,n),null);q.reward=1000;
    n.cargo[0]=1;assert.equal(publicDeliveryNpcPlan(q,n),null);n.cargo[0]=0;
    const far=towns.findIndex((_,k)=>k!==i&&!adj(i).includes(k));
    assert(far>=0);q.to=far;
    const long=publicDeliveryNpcPlan(q,n);assert(long);assert(long.legs.length>1);assert.equal(long.legs[0].from,i);
    assert.equal(long.legs[long.legs.length-1].to,far);
    assert(long.legs.every((l,k)=>k===0||l.from===long.legs[k-1].to));
    s.v=5;assert.equal(publicDeliveryNpcPlan(q,n),null);
  }

  {
    newGame('NPC公共履約','42');const n=s.npcs.find(x=>x.role==='商人'),i=0,j=adj(i)[0];
    n.loc=i;n.npcProgress.loc=i;n.food=30;n.gold=200;n.stamina=6000;n.satiety=6000;n.cargo=[0,0];
    delete n.npcActivity;delete n.personTradeRoute;observePlace(s,n,'town-'+i);
    n.placeKnowledge.routes=roadProfiles.map(r=>r.id);
    s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    for(const q of s.quests)if(q.type==='delivery')expireTownQuest(q);
    for(let k=0;k<towns.length;k++)for(const g of [0,1])s.towns[k].stock[g]=marketTarget(k,g);
    s.towns[i].stock[0]+=4;s.towns[j].stock[0]-=3;
    const q=makeFundedDeliveryQuest(i),F=s.economy.accounts;assert(q);assert.equal(q.to,j);
    delete q.unitReward;delete q.transportReward;q.reward=Math.min(500,F[i].backgroundGold);const plan=publicDeliveryNpcPlan(q,n);assert(plan);
    const cash=n.gold,stock=s.towns[i].stock[0],bg=F[i].backgroundGold,market=F[i].marketGold,rep=s.player.rep,id=q.id,nid=n.id,qty=q.qty,reward=q.reward;
    const before=JSON.stringify(s);q.reward=F[i].backgroundGold+1;
    const refused=JSON.stringify(s);assert.equal(acceptNpcPublicDelivery(q,n),false);assert.equal(JSON.stringify(s),refused);q.reward=reward;assert.equal(JSON.stringify(s),before);
    assert(acceptNpcPublicDelivery(q,n));assert.equal(q.carrier,n.id);assert.equal(q.status,'active');assert.equal(q.escrow,reward);
    assert.equal(n.gold,cash-plan.cost);assert.equal(F[i].backgroundGold,bg-reward);assert.equal(F[i].marketGold,market+plan.cost);
    assert.equal(n.cargo[0],qty);assert.equal(s.towns[i].stock[0],stock-qty);assert.equal(reservedTownDelivery(s,j,0),qty);
    assert.equal(s.quests.filter(playerTownQuest).length,0);assert.equal(personGoodCount(n,0,'cargo'),0);assert(contractActorHeld(n.id));
    const locked=JSON.stringify(s);assert.equal(acceptNpcPublicDelivery(q,n),false);assert.equal(townMarketGood(s,n,0,'cargo',false,1,1,marketCap(0,i)),false);
    assert.equal(settleTownQuestReward(q,s.player),false);assert.equal(abandonTown(q.id),false);assert.equal(npcEmergencyProvision(n),false);assert.equal(JSON.stringify(s),locked);assert(valid(s,6));
    const bad=JSON.parse(locked);bad.quests.find(x=>x.id===id).carrier=s.player.id;assert.equal(valid(bad,6),false);
    const bad2=JSON.parse(locked);bad2.npcs.find(x=>x.id===nid).cargo[0]=0;assert.equal(valid(bad2,6),false);
    assert(npcPublicDeliveryStep(n));assert.equal(n.npcActivity.kind,'travel');assert(valid(s,6));
    s=hydrateJourney(JSON.parse(JSON.stringify(s)));assert(valid(s,6));
    const live=s.npcs.find(x=>x.id===nid),begin=s.worldMinute;
    let loops=0;while(s.quests.find(x=>x.id===id)?.status==='active'&&loops++<80){
      advancePlayerTime(30,'wait',{playerNeeds:false});assert(valid(s,6));
    }
    const done=s.quests.find(x=>x.id===id);assert.equal(done.status,'done');assert.equal(done.escrow,0);
    assert.equal(done.carrier,undefined);assert.equal(live.loc,j);assert.equal(live.cargo[0],0);assert.equal(s.player.rep,rep);
    assert(s.worldMinute>begin);assert(valid(s,6));assert.equal(npcPublicDelivery(s,nid),null);
    s=hydrateJourney(JSON.parse(before));const actor=s.npcs.find(x=>x.id===nid);
    chooseNpcActivity(actor);assert.equal(npcPublicDelivery(s,nid)?.id,id);assert.equal(actor.npcActivity.kind,'travel');assert(valid(s,6));
  }

  {
    newGame('動態公共採購','42');const n=s.npcs.find(x=>x.role==='商人'),i=0,j=adj(i)[0];
    n.loc=i;n.npcProgress.loc=i;n.food=30;n.gold=200;n.stamina=6000;n.satiety=6000;n.cargo=[0,0];
    observePlace(s,n,'town-'+i);n.placeKnowledge.routes=roadProfiles.map(r=>r.id);
    s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    for(const q of s.quests)if(q.type==='delivery')expireTownQuest(q);
    for(let k=0;k<towns.length;k++)for(const g of [0,1])s.towns[k].stock[g]=marketTarget(k,g);
    s.towns[i].stock[0]+=8;s.towns[j].stock[0]-=7;
    const q=makeFundedDeliveryQuest(i);assert(q);assert.equal(q.qty,7);assert(publicDeliveryHasTerms(q));assert(valid(s,6));
    const id=q.id,original=q.qty;
    s.towns[i].stock[0]=marketTarget(i,0)+4;refreshPublicDeliveryOffers();
    assert.equal(q.id,id);assert.equal(q.qty,4);assert(publicDeliveryHasTerms(q));assert.equal(q.status,'open');
    s.towns[i].stock[0]+=3;refreshPublicDeliveryOffers();assert.equal(q.qty,7);
    const max=q.qty,unit=q.unitReward,fee=q.transportReward;
    // Controlled wallet: exactly two units at current marginal price.
    const cost=price(i,0)+price(i,0,s.towns[i].stock[0]-1);
    assert(settleAssetMoves([{from:goldCell(n),to:townGoldCell(s.economy.accounts,i,'market'),amount:n.gold-cost}]));
    const before=JSON.stringify(s);let plan=publicDeliveryNpcPlan(q,n);
    assert(plan);assert.equal(plan.qty,2);assert(plan.qty<max);assert.equal(plan.revenue,fee+unit*plan.qty);assert.equal(JSON.stringify(s),before);
    const source=s.towns[i].stock[0],account=s.economy.accounts[i],cash=account.backgroundGold;
    assert(acceptNpcPublicDelivery(q,n));assert.equal(q.qty,plan.qty);assert.equal(q.reward,plan.revenue);
    assert.equal(account.backgroundGold,cash-q.reward);assert.equal(q.escrow,q.reward);assert.equal(s.towns[i].stock[0],source-q.qty);
    assert.equal(reservedTownDelivery(s,j,0),q.qty);assert(publicDeliveryHasTerms(q));assert(valid(s,6));
    const accepted=JSON.stringify(q);s.towns[j].stock[0]=marketTarget(j,0);refreshPublicDeliveryOffers();assert.equal(JSON.stringify(q),accepted);
    const bad=JSON.parse(JSON.stringify(s));bad.quests.find(x=>x.id===id).unitReward++;assert.equal(valid(bad,6),false);
    const expiredReward=q.reward,expiredQty=q.qty,paid=account.backgroundGold;
    expireTownQuest(q);assert.equal(account.backgroundGold,paid+expiredReward);assert.equal(n.cargo[0],expiredQty);assert.equal(reservedTownDelivery(s,j,0),0);assert(valid(s,6));
  }

  {
    // A fed but cash-poor NPC can earn a provision buffer, without invented
    // work or consuming cargo reserved for other obligations.
    newGame('預備補給收入','42');
    const n=s.npcs.find(x=>x.role==='獵人'),i=n.loc;
    n.food=3;n.gold=0;n.stamina=6000;n.satiety=6000;n.cargo=[0,0];
    s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    s.towns[i].stock[0]=marketTarget(i,0)-2;
    n.food=npcFoodReserve();const full=JSON.stringify(s);assert.equal(npcPrepareProvisionIncome(n),false);assert.equal(JSON.stringify(s),full);
    n.food=3;n.cargo[1]=1;const cargo=JSON.stringify(s);assert.equal(npcPrepareProvisionIncome(n),false);assert.equal(JSON.stringify(s),cargo);
    n.cargo[1]=0;const before=JSON.stringify(s),market=s.economy.accounts[i].marketGold;
    chooseNpcActivity(n);
    const q=workReservationFor(s,n);assert(q);assert.equal(q.type,'production');assert.equal(n.npcActivity.kind,'work');assert.equal(n.npcActivity.goal,'預備補給費');
    assert.equal(n.gold,0);assert.equal(s.economy.accounts[i].marketGold,market-q.escrow);assert(valid(s,6));
    s=hydrateJourney(JSON.parse(before));const actor=s.npcs.find(x=>x.id===n.id);
    const account=s.economy.accounts[i],other=(i+1)%towns.length;
    const transfers=[{from:townGoldCell(s.economy.accounts,i,'market'),to:townGoldCell(s.economy.accounts,other,'market'),amount:account.marketGold},
      {from:townGoldCell(s.economy.accounts,i,'background'),to:townGoldCell(s.economy.accounts,other,'background'),amount:account.backgroundGold}];
    assert(settleAssetMoves(transfers));const noFunds=JSON.stringify(s);assert.equal(npcPrepareProvisionIncome(actor),false);assert.equal(JSON.stringify(s),noFunds);assert(valid(s,6));
  }

  {
    // Shared service capacity, actual market operating surplus, correct refunds.
    newGame('市集服務資金','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const n=s.npcs[0],i=n.loc,j=(i+1)%towns.length,A=s.economy.accounts;
    s.towns[i].stock[0]=marketTarget(i,0);
    const base=A[i].marketGold,background=A[i].backgroundGold;
    assert(settleAssetMoves([{from:townGoldCell(A,i,'background'),to:townGoldCell(A,j,'background'),amount:background}]));
    const wage=workWage(i,n),before=JSON.stringify(s);assert.equal(reserveTownWork(s,n,wage),null);assert.equal(JSON.stringify(s),before);
    assert(settleAssetMoves([{from:townGoldCell(A,j,'market'),to:townGoldCell(A,i,'market'),amount:wage*3}]));
    assert(payableWorkSlots(i,n)>0);
    const q=reserveTownWork(s,n,wage,1);assert(q);assert.equal(q.type,'service');assert.equal(q.payer,'market');
    assert.equal(A[i].marketGold,base+wage*3-wage-1);assert.equal(A[i].backgroundGold,0);
    const gold=n.gold,stock=s.towns[i].stock[0],used=workServiceUsed(s,i);
    const r=cancelReservedTownWork(s,n,lifeConfig.duration.work*50);assert(r);assert.equal(r.paid,Math.floor(wage/2));assert.equal(A[i].marketGold,base+wage*3-r.paid);assert.equal(n.gold,gold+r.paid);
    const q2=reserveTownWork(s,n,wage);assert(q2);assert.equal(q2.payer,'market');assert.equal(finishReservedTownWork(s,n),'service');
    assert.equal(s.towns[i].stock[0],stock);assert.equal(workServiceUsed(s,i),used+1);assert.equal(n.gold,gold+r.paid+wage);assert(validEconomyState(s));assert(valid(s,6));
  }

  {
    // Role weights use only public local opportunity; no role is excluded.
    newGame('訪客職業機會','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));
    const i=0,j=adj(i)[0],A=s.economy.accounts,merc=roles.indexOf('傭兵'),merchant=roles.indexOf('商人');
    for(const q of s.quests)if(q.type==='delivery')expireTownQuest(q);
    for(let k=0;k<towns.length;k++){s.towns[k].danger=0;for(const g of [0,1])s.towns[k].stock[g]=marketTarget(k,g);}
    const quiet=visitorRoleWeights(i);assert.equal(quiet[merc],1);assert(quiet.every(w=>Number.isSafeInteger(w)&&w>=1));assert.equal(quiet[merchant],2);assert.equal(quiet[roles.indexOf('獵人')],2);
    s.towns[i].danger=4;const before=JSON.stringify(s),danger=visitorRoleWeights(i);
    assert(danger[merc]>quiet[merc]);assert.equal(JSON.stringify(s),before);
    const cash=A[i].backgroundGold;assert(settleAssetMoves([{from:townGoldCell(A,i,'background'),to:townGoldCell(A,j,'background'),amount:cash}]));
    assert.equal(visitorRoleWeights(i)[merc],1);
    assert(settleAssetMoves([{from:townGoldCell(A,j,'background'),to:townGoldCell(A,i,'background'),amount:cash}]));
    s.towns[i].stock[0]+=4;s.towns[j].stock[0]-=3;const q=makeFundedDeliveryQuest(i);assert(q);
    assert(visitorRoleWeights(i)[merchant]>quiet[merchant]);
    const w=visitorRoleWeights(i);s.towns[j].stock[0]=marketTarget(j,0);assert.deepEqual(visitorRoleWeights(i),w);
    const existing=s.npcs.map(n=>[n.id,n.role]);const oldSeed=s.r,draws={};
    for(let k=0;k<300;k++){const role=visitorArrivalRole(i);draws[role]=(draws[role]??0)+1;}
    assert(roles.every(role=>draws[role]>0));s.r=oldSeed;assert.deepEqual(s.npcs.map(n=>[n.id,n.role]),existing);
    s.towns[i].danger=0;const k=resourceDefinitions.find(d=>d.type==='ordinary'&&d.scope.startsWith('town-')&&d.kind==='herb');
    assert(k);const loc=Number(k.scope.slice(5)),hunter=roles.indexOf('獵人');
    s.towns[loc].stock[1]=0;assert(visitorRoleWeights(loc)[hunter]>2);
    s.placeState.stocks[k.id]=0;assert.equal(visitorRoleWeights(loc)[hunter],2);
    const count=s.npcs.length,ledger=BigInt(s.economy.ledger.visitorIn);spawnVisitor();
    assert.equal(s.npcs.length,count+1);const v=s.npcs.at(-1);assert(isVisitor(v));assert(roles.includes(v.role));
    assert.equal(BigInt(s.economy.ledger.visitorIn),ledger+BigInt(v.gold));assert(valid(s,6));
  }

  return true;
}
const run=new Function('document','localStorage','confirm','alert','assert',source+'\nreturn ('+exercise.toString()+')(assert);');
assert(run({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert));
console.log('PASS: integer asset settlement, atomic refusal, capacity, explicit herb use, escrow and existing direct trade');
