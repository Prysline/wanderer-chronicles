// D: daily rations, gathering and limited productive town work.
// Missing optional v:2 fields mean no personal reserve / no claimed job.
function personalFood(n){return n.food??0}
// Food: a bounded quantity increase. Herbs: at most one extra unit in four game days,
// identity/day phased, no additional RNG, same rule for player and hunter; no gathering failure.
function gatherYield(g,n=s.player){if(!isGatherKind(goodIds[g]))return 0;const c=CONFIG.ability,base=g===0?CONFIG.life.gatherFood:CONFIG.life.gatherHerb;if(g===0)return base+abilityBonus(n,'food',c.gatherStep,c.gatherMax)+gearBonus(n,'food');return base+gearBonus(n,'herb')+Number(c.enabled&&abilityScore(n,'herb')>=c.start+c.herbBonusStep&&(s.day%c.herbBonusPeriod+n.id%c.herbBonusPeriod)%c.herbBonusPeriod===0)}
function workAvailable(i,n=s.player){if(CONFIG.minuteLife.enabled&&(n===s.player||minuteNpcEnabled()))return playerWorkAvailable(i,n);const t=s.towns[i],c=CONFIG.life;return c.enabled&&t.workDay!==s.day&&t.stock[0]<=c.workStockLimit&&t.stock[0]+c.workOutput<=CONFIG.market.stockCap}
// S6-A: independent wage candidate on S4-2C (no S5-A early sales).
// Four two-hour effective work results cover three daily rations at the quote.
// Preserve the legacy minimum and skill/tool bonuses; admission locks the wage.
function livelihoodWageEnabled(w=s){return w?.v===6&&['bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function baseTownWorkWage(foodPrice,w=s){
  const legacy=Math.floor((foodPrice+CONFIG.life.workWageExtra)/2);
  return livelihoodWageEnabled(w)?Math.max(legacy,Math.ceil(3*foodPrice/4)):legacy;
}
function workWage(i,n=s.player){const c=CONFIG.ability;if(CONFIG.minuteLife.enabled&&(n===s.player||minuteNpcEnabled()))return baseTownWorkWage(price(i,0))+abilityBonus(n,'work',c.wageStep,c.wageMax);return price(i,0)+CONFIG.life.workWageExtra+abilityBonus(n,'work',c.wageStep,c.wageMax)+gearBonus(n,'work')}
function performTownWork(n){const i=n.loc,t=s.towns[i];if(!workAvailable(i,n)||n===s.player&&!Number.isSafeInteger(n.gold+workWage(i,n)))return 0;ensureEquipment();prepareNpcGear(n,'work');const w=workWage(i,n);if(!Number.isSafeInteger(n.gold+w))return 0;t.workDay=s.day;t.stock[0]+=CONFIG.life.workOutput;n.gold+=w;trainAbility(n,'work');gearWear(n,'work');return w}
function buyNpcFood(n){
  const t=s.towns[n.loc];let bought=0,marketBought=0;
  while(personalFood(n)<npcFoodReserve()){
    const p=price(n.loc,0);
    if(npcBuyPersonalGood(n,0,'food',t.stock[0]>0?p:Infinity)){bought++;continue}
    if(!t.stock[0]||n.gold<p)break;
    if(!townMarketGood(s,n,0,'personal',true,1,p,marketCap(0,n.loc)))break;
    bought++;marketBought++;
  }
  if(marketBought)trainAbility(n,'trade');return bought;
}
// Provisioning replaces this day's occupation; no dormant or arrival-day updates.
function npcProvision(n){
  const daily=CONFIG.survival.dailyFood;
  if(personalFood(n)>=daily){n.food-=daily;return false}
  if(buyNpcFood(n)){n.action={id:'buy-food'};}
  else if(performTownWork(n)){buyNpcFood(n);n.action={id:'work'};}
  else{prepareNpcGear(n,'food');n.food=personalFood(n)+gatherYield(0,n);n.action={id:'gather-food'};trainAbility(n,'food');gearWear(n,'food');}
  n.food=Math.max(0,personalFood(n)-daily);
  return true;
}
// Abstract minor injuries/maintenance: no health state or personal herb inventory.
function npcHerbChance(n){
  const c=CONFIG.life;
  if(minuteNpcEnabled()&&n.npcDayKind)return n.npcDayKind==='hunt'?c.herbCombatChance:c.herbLaborChance;
  return n.action.id==='clear-bandits'?c.herbCombatChance:['gather-sell-herb','gather-herb','gather-food','work'].includes(n.action.id)?c.herbLaborChance:c.herbOtherChance;
}
function npcUseHerb(n,roll=true){
  const chance=npcHerbChance(n);
  if(!CONFIG.life.enabled)return false;
  const rolled=roll&&chance>0&&rng()<chance;
  if(CONFIG.personTrade.enabled){
    if(Object.hasOwn(n,'herbNeedDay')&&!personHerbNeed(n))delete n.herbNeedDay;
    if(rolled)n.herbNeedDay=s.day;
    if(!personHerbNeed(n))return false;
  }else if(!rolled)return false;
  if(npcInTransit(n))return false;
  const t=s.towns[n.loc],cost=price(n.loc,1);
  if(CONFIG.personTrade.enabled&&npcBuyPersonalGood(n,1,'herb',t.stock[1]?cost:Infinity))return true;
  const reserve=minuteNpcEnabled()?personReserve(n,3):personalFood(n)<CONFIG.survival.dailyFood?price(n.loc,0):0;
  if(!t.stock[1]||n.gold<cost+reserve)return false;
  if(!townMarketHerbUse(s,n,cost,reserve,marketCap(1,n.loc)))return false;
  if(CONFIG.personTrade.enabled)delete n.herbNeedDay;
  log('journal.herb-used',{who:n,cost});
  return true;
}
function gather(g){
  if(blocked()||!CONFIG.life.enabled||!isGatherKind(goodIds[g]))return;
  if(CONFIG.minuteLife.enabled){runLifeActivity(goodIds[g]);return;}
  const k=inventory(g),qty=gatherYield(g);if(!Number.isSafeInteger(s.player[k]+qty))return;
  ensureEquipment();s.player[k]+=qty;trainAbility(s.player,k);gearWear(s.player,k);log('journal.gathered-own',{good:goodIds[g],qty});tick();commit();
}
function townWork(){
  if(townBlocked())return;
  if(CONFIG.minuteLife.enabled){runLifeActivity('work');return;}
  const wage=performTownWork(s.player);if(!wage)return;
  log('journal.work-done-own',{wage,stock:CONFIG.life.workOutput});tick();commit();
}
function refreshHuntObjectives(){for(const q of s.quests){if(q.type==='hunt'&&!q.done&&['open','active'].includes(q.status)&&huntObjectiveGone(q)){if(q.status==='active')log('journal.quest-cancelled',{quest:questValue(q)});expireTownQuest(q);}}}
function updateWorld(){const externalAccessToday=externalEconomyEnabled()?towns.map((_,i)=>externalAccess(s,i)):null;if(banditEnabled())advanceBanditDay(s);recoverResourceStocks(s);ensureEquipment();refreshPersonContracts();expireVisitors();if(CONFIG.equipment.enabled)Equipment.restock(s);for(let i=0;i<towns.length;i++){let t=s.towns[i];for(let g=0;g<goods.length;g++){if(materialRule(g)){if(!settleRegionalBackground(s,i,g,0,materialRule(g).production[i]))throw Error('invalid background settlement');continue}let food=minuteNpcEnabled()&&g===0,cheap=goodBasePrice(i,g)<=CONFIG.market.cheapBaseMax;let production=food?(cheap?lifeConfig.foodCheapProduction:lifeConfig.foodProduction):(cheap?CONFIG.market.cheapProduction:CONFIG.market.normalProduction);const requested=rand(...(food?lifeConfig.foodConsumption:CONFIG.market.consumption));if(s.v===6){if(!settleRegionalBackground(s,i,g,requested,production))throw Error('invalid background settlement')}else t.stock[g]=clamp(t.stock[g]+production-requested,0,marketCap(g))}if(!banditEnabled()&&rng()<CONFIG.world.dangerRiseChance){t.danger=clamp(t.danger+CONFIG.world.dangerRise,0,CONFIG.world.dangerMax);log('journal.bandits-appeared',{town:townId(i)},'world')}}if(externalAccessToday)advanceExternalEconomy(s,externalAccessToday);if(!minuteNpcEnabled())for(let n of s.npcs){const from=n.loc;try{if(CONFIG.life.enabled&&npcProvision(n))continue;if(npcContractStep(n))continue;let i=n.loc,t=s.towns[i];if(n.role==='merchant'){if(CONFIG.personTrade.enabled){npcPersonalMerchant(n);continue}let g=n.cargo[0]>0?0:n.cargo[1]>0?1:-1;if(g>=0&&t.stock[g]<CONFIG.npc.sellStockBelow){let amt=Math.min(n.cargo[g],CONFIG.market.stockCap-t.stock[g]),revenue=salePriceFor(n,i,g)*amt;if(amt>0&&Number.isSafeInteger(n.gold+revenue)){n.gold+=revenue;t.stock[g]+=amt;n.cargo[g]-=amt;n.action={id:'sell',good:goodIds[g]};trainAbility(n,'trade')}else n.action={id:'seek-trade'};}else{let opts=[];for(let j of adj(i))for(let k=0;k<goods.length;k++)opts.push({j,k,profit:salePriceFor(n,j,k)-price(i,k)});opts.sort((a,b)=>b.profit-a.profit);let o=opts[0];if(g<0&&o.profit>0&&t.stock[o.k]>=CONFIG.npc.tradeQty&&n.gold>=price(i,o.k)*CONFIG.npc.tradeQty){n.gold-=price(i,o.k)*CONFIG.npc.tradeQty;t.stock[o.k]-=CONFIG.npc.tradeQty;n.cargo[o.k]=CONFIG.npc.tradeQty;trainAbility(n,'trade');n.loc=o.j;n.action={id:'haul',good:goodIds[o.k],to:'town-'+(o.j)};log('journal.left-with-goods',{who:n,good:goodIds[o.k],town:townId(i)})}else{n.action={id:'seek-trade'};if(rng()<CONFIG.npc.seekChance)n.loc=adj(i)[rand(0,adj(i).length-1)]}}}else if(n.role==='hunter'){if(CONFIG.personTrade.enabled){npcPersonalHunter(n);continue}if(t.stock[1]<CONFIG.market.stockCap){prepareNpcGear(n,'herb');let qty=Math.min(CONFIG.market.stockCap-t.stock[1],CONFIG.ability.enabled?gatherYield(1,n):1);t.stock[1]+=qty;n.gold+=CONFIG.npc.hunterIncome*qty;n.action={id:'gather-sell-herb'};trainAbility(n,'herb');gearWear(n,'herb')}else{n.action={id:'relocate'};n.loc=adj(i)[rand(0,adj(i).length-1)]}}else{if(t.danger>0){prepareNpcGear(n,'attack');prepareNpcGear(n,'defend')}if(t.danger>0&&rng()<mercChance(n)){t.danger--;n.gold+=CONFIG.npc.mercIncome;n.wins++;n.action={id:'clear-bandits'};trainAbility(n,'attack');trainAbility(n,'defend');gearWear(n,'attack');gearWear(n,'defend');equipmentDrop(n);log('journal.bandits-cleared',{who:n,town:townId(i)})}else{n.action={id:'patrol'};if(rng()<CONFIG.npc.patrolMoveChance)n.loc=adj(i)[rand(0,adj(i).length-1)]}}}finally{contractIssuerMoved(n,from);refreshPersonContracts()}}if(CONFIG.life.enabled)for(const n of s.npcs){npcUseHerb(n);if(minuteNpcEnabled())delete n.npcDayKind;}if(CONFIG.equipment.enabled)for(const n of s.npcs)if(!npcInTransit(n)&&(!minuteNpcEnabled()||!n.npcActivity))npcEquipmentDecision(n);for(let q of s.quests){if(q.type==='hunt'&&!q.done&&['open','active'].includes(q.status)&&huntObjectiveGone(q)){if(q.status==='active')log('journal.quest-cancelled',{quest:questValue(q)});expireTownQuest(q);continue}if(['open','active'].includes(q.status)&&s.day>q.until&&!(transportQuest(q)&&q.returning)){if(playerTownQuest(q)){s.player.rep-=CONFIG.quest.expiryRepLoss;log('journal.quest-expired',{quest:questValue(q),rep:CONFIG.quest.expiryRepLoss},'player',true)}expireTownQuest(q)}}s.quests=s.quests.filter(q=>['open','active'].includes(q.status)||s.day-q.until<CONFIG.quest.historyDays);if(s.v===6)refreshPublicDeliveryOffers();for(let i=0;i<towns.length;i++)makeQuests(i);refreshPersonContracts();expireVisitors();publishPersonContracts();spawnVisitor()}
function travel(i){if(townBlocked()||!adj(s.player.loc).includes(i))return;if(minuteNpcEnabled()){if(startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},i))playLifeActivity();return;}s.player.loc=i;reconcileLifeProgress();tick('travel');if(!s.dead){log('journal.arrived',{place:townId(i)});if(rng()<s.towns[i].danger*CONFIG.world.travelEncounterPerDanger)startBattle(false)}commit()}
function trade(g,buy){if(townBlocked()||!validGood(g))return;let t=s.towns[s.player.loc],k=inventory(g),p=buy?price(s.player.loc,g):salePriceFor(s.player,s.player.loc,g);if(townMarketGood(s,s.player,g,'personal',buy,1,p,marketCap(g,s.player.loc))){trainAbility(s.player,'trade');logMarketTrade(g,buy,p)}commit()}
function rest(){if(playerOutsideTown())return;if(CONFIG.minuteLife.enabled){runLifeActivity('inn');return;}if(blocked()||!settleTownCash(s,s.player.loc,s.player,'background',true,CONFIG.survival.innCost))return;tick();if(!s.dead){s.player.hp=s.player.maxhp;log('journal.inn-rest')}commit()}// Legacy daily test/simulation entry, until all action policies use minute activities.
function waitDay(){if(!CONFIG.minuteLife.enabled){if(!blocked()){tick();commit()}return;}runLifeActivity('wait',MINUTES_PER_DAY)}function heal(){if(s.dead||s.playerActivity||s.player.herb<CONFIG.survival.herbCost||s.player.hp===s.player.maxhp)return;if(s.battle&&!battleActionTime())return;s.player.herb-=CONFIG.survival.herbCost;s.player.hp=Math.min(s.player.maxhp,s.player.hp+CONFIG.survival.herbRecovery);if(s.battle){battleMessage('battle.herb-healed');enemyTurn()}else log('journal.herb-healed');commit()}
function blocked(){return s.dead||!!s.battle||!!s.playerActivity}function accept(id,own=false){if(townBlocked())return;let q=s.quests.find(q=>q.id===id);if(!q||q.status!=='open'||s.day>q.until||q.from!==s.player.loc||s.quests.filter(playerTownQuest).length>=CONFIG.quest.activeMax)return;if(!(demandProcurementEnabled()&&q.type==='delivery'?reservePlayerProcurement(q,own):reserveTownQuest(q)))return;q.status='active';log('journal.quest-accepted',{quest:questValue(q)});commit()}function abandonTown(id){
  if(blocked())return false;
  const q=s.quests.find(q=>q.id===id);
  if(!q||!playerTownQuest(q)||s.day>q.until||transportQuest(q)&&q.returning)return false;
  if(!askConfirm('放棄城鎮委託將降低聲望，確定？'))return false;
  if(!refundTownQuest(q))return false;
  if(!transportQuest(q))q.status='abandoned';s.player.rep-=CONFIG.quest.expiryRepLoss;
  log('journal.quest-abandoned',{quest:questValue(q),rep:CONFIG.quest.expiryRepLoss},'player',true);commit();return true;
}
function questValue(q){return q.type==='delivery'?{id:'delivery',good:goodIds[q.g],to:townId(q.to)}:{id:'hunt',town:townId(q.from)}}function questName(q){return TEXT_VARIABLES.quest.show(questValue(q))}function complete(id){if(townBlocked())return;let q=s.quests.find(q=>q.id===id);if(!q||!playerTownQuest(q))return;if(transportQuest(q)&&q.returning){if(handoffTransport(q,s.player))commit();return;}if(s.day>q.until||q.to!==s.player.loc)return;if(s.v===6){if(!settleTownQuestReward(q,s.player))return;}else{if(q.type==='delivery'){let k=inventory(q.g);if(s.player[k]<q.qty)return;s.player[k]-=q.qty;s.towns[q.to].stock[q.g]=Math.min(marketCap(q.g),s.towns[q.to].stock[q.g]+q.qty)}else if(!q.done)return;s.player.gold+=q.reward;}q.status='done';countChronicle('quests');s.player.rep+=CONFIG.quest.completeRep;gain(CONFIG.quest.completeXp);log('journal.quest-done',{quest:questValue(q),reward:q.reward,rep:CONFIG.quest.completeRep});commit()}
function gain(x){if(CONFIG.ability.enabled)return;s.player.xp+=x;while(s.player.xp>=s.player.level*CONFIG.growth.xpPerLevel){s.player.xp-=s.player.level*CONFIG.growth.xpPerLevel;s.player.level++;s.player.maxhp+=CONFIG.growth.hpPerLevel;s.player.hp=Math.min(s.player.maxhp,s.player.hp+CONFIG.growth.hpPerLevel);log('journal.level-up',{level:s.player.level})}}function hunt(){if(banditHuntEnabled()){if(!blocked()&&banditKnownHere(s,s.player))runLifeActivity('hunt');return;}if(townBlocked()||s.towns[s.player.loc].danger===0)return;if(minuteNpcEnabled()){runLifeActivity('hunt');return;}tick('hunt');if(!s.dead){if(s.towns[s.player.loc].danger>0)startBattle(true);else{log('journal.bandits-gone');let q=s.quests.find(q=>q.type==='hunt'&&q.status==='active'&&q.from===s.player.loc&&!q.done);if(q){expireTownQuest(q);log('journal.quest-cancelled',{quest:questValue(q)})}}}commit()}function startBattle(h,district=null,roadDanger=null,targetId=null){if(h&&banditHuntEnabled()&&banditKnownHere(s,s.player)!==targetId)return false;const g=banditEnabled()?(h?(banditHuntEnabled()?banditGroupAt(s,s.player,targetId):banditTarget(s,banditTownGroups(s,s.player.loc))):s.banditState.groups.find(g=>g.id===s.playerRoad?.risk?.banditId)):null;if(banditEnabled()&&!g)return false;let d=g?.strength??roadDanger??s.towns[district??s.player.loc].danger;s.battle={hp:CONFIG.combat.enemyBaseHp+d*CONFIG.combat.enemyHpPerDanger,max:CONFIG.combat.enemyBaseHp+d*CONFIG.combat.enemyHpPerDanger,atk:CONFIG.combat.enemyBaseAtk+d,hunt:h,...(g?{banditId:g.id}:{}),...(district===null?{}:{district})};beginBattleRecord(h,district??s.player.loc);log(h?'journal.bandits-found':'journal.bandit-ambush')}function enemyTurn(){let b=s.battle;if(!b)return;ensureEquipment();let dmg=Math.max(1,rand(CONFIG.combat.enemyDamageMin,b.atk)-defenseBonus(s.player)-gearBonus(s.player,'defend'));s.player.hp=Math.max(0,s.player.hp-dmg);trainAbility(s.player,'defend');gearWear(s.player,'defend');battleMessage('battle.hurt',{damage:dmg},true);if(s.player.hp===0){endBattleRecord('dead','battle.died');s.dead=true;s.battle=null;closeNpcWorkOnDeath();log('battle.died',{},'player',true)}}function battleActionTime(){if(!minuteNpcEnabled())return true;advancePlayerTime(5,'battle');if(s.dead){endBattleRecord('dead','battle.starved');s.battle=null;commit();return false;}return true;}
function attack(){if(!s.battle||s.dead||!battleActionTime())return;ensureEquipment();let b=s.battle,dmg=rand(...CONFIG.combat.playerDamage)+Math.min(Number.MAX_SAFE_INTEGER-Math.max(...CONFIG.combat.playerDamage),attackBonus(s.player)+gearBonus(s.player,'attack'));b.hp=Math.max(0,b.hp-dmg);trainAbility(s.player,'attack');gearWear(s.player,'attack');battleMessage('battle.hit',{damage:dmg});if(!b.hp){let loot=rand(...CONFIG.combat.loot);grantBattleLoot(s,s.player,loot);const district=b.district??s.player.loc;if(banditEnabled()){if(!loseBanditStrength(s,b.banditId))throw Error('missing battle group');}else s.towns[district].danger=Math.max(0,s.towns[district].danger-CONFIG.combat.dangerReduction);let q=s.quests.find(q=>q.type==='hunt'&&q.status==='active'&&!q.done&&(banditHuntEnabled()?q.banditId===b.banditId&&!banditGroupById(s,b.banditId):q.from===district));if(q)q.done=true;if(banditHuntEnabled()&&b.hunt)observeBanditSite(s,s.player);if(minuteNpcEnabled())refreshHuntObjectives();equipmentDrop(s.player);endBattleRecord('victory','battle.victory',{gold:loot});s.battle=null;gain(CONFIG.combat.victoryXp);log('battle.victory',{gold:loot})}else enemyTurn();commit()}function flee(){if(!s.battle||s.dead||!battleActionTime())return;if(rng()<CONFIG.combat.fleeChance){endBattleRecord('fled','battle.fled');s.battle=null;log('battle.fled')}else{battleMessage('battle.flee-failed',{},true);enemyTurn()}commit()}
