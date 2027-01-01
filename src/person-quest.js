// v0.3-A second delivery: actual procurement contracts, no parallel inventory.
function personalQuests(w=s){return Array.isArray(w?.personalQuests)?w.personalQuests:[]}
function contractHeldIn(w,id){return !!npcPublicDelivery(w,id)||personalQuests(w).some(q=>q&&Number.isSafeInteger(q.carrier)&&(q.issuer===id||q.carrier===id))}
function contractActorHeld(id){return !!npcPublicDelivery(s,id)||CONFIG.personQuest.enabled&&contractHeldIn(s,id)}
function contractActor(id){return id===s.player.id?s.player:s.npcs.find(n=>n.id===id)}
function contractOpenActor(n){return !!n&&(!isVisitor(n)||s.day<n.visitorUntil)}
function contractById(id){return personalQuests().find(q=>q.id===id)}
function contractValue(q){return q.kind==='gear'?{id:'gear',gear:q.type}:{id:'purchase',good:goodIds[q.g]}}
function contractLabel(q){return TEXT_VARIABLES.quest.show(contractValue(q))}
function contractNeed(q,n){
  if(!n)return null;
  // A funded food delivery remains a promise even if another purchase fills
  // the target. The recipient may hold more than its usual restock target.
  if(s.v===6&&q.carrier!=null&&q.escrow===q.reward){
    if(q.kind==='food')return Number.isSafeInteger(personalFood(n)+1)?{purpose:'food'}:null;
    if(q.kind==='gear'&&Number.isSafeInteger(q.deliveryMin))return {min:q.deliveryMin};
    // A commercial order promises a unit of cargo, not a profitable future
    // resale. The recipient bears price risk after acceptance.
    if(q.kind==='cargo')return !n.personTradeRoute&&Number.isSafeInteger(n.cargo[q.g]+1)?{purpose:'cargo'}:null;
  }
  if(q.kind==='food')return (s.v===6?!!personFoodDemand(n)?.missing:CONFIG.life.enabled&&personalFood(n)<npcFoodReserve())?{purpose:'food'}:null;
  if(q.kind==='cargo'){if(n.cargo[q.g])return null;const route=personMerchantPlan(n,q.g,q.reward);return route?{purpose:'cargo',route}:null}
  if(s.v===6){const d=personGearDemand(n,q.type);return d?.needsReplacement&&!d.repairAffordable?{min:d.procurementMin}:null;}
  if(!CONFIG.equipment.enabled||!personWantedGear(n).includes(q.type))return null;
  const item=bestOwned(gearActorView(n),q.type)[0];
  if(item&&item.durability>CONFIG.equipment.npcRepairAt)return null;
  if(item&&item.maxDurability-CONFIG.equipment.repairLoss>item.durability&&
     n.gold-Equipment.repairPrice(item,s,n)>=personReserve(n))return null;
  return {min:Math.max(CONFIG.equipment.npcRepairAt,item?item.durability+CONFIG.equipment.repairLoss:0)};
}
function contractGearItem(q,n,need){
  if(!need)return null;
  const gear=gearActorView(n).gear,equipped=new Set(Object.values(gear?.slots||{}));
  return (gear?.items||[]).filter(i=>i.type===q.type&&i.durability>need.min&&
    Equipment.sellPrice(i)>0&&(n===s.player||!equipped.has(i.id)))
    .sort((a,b)=>Number(equipped.has(a.id))-Number(equipped.has(b.id))||a.durability-b.durability||a.id-b.id)[0]||null;
}
function contractSource(q,n){return personGoodSources(n,q.g).find(source=>personGoodCount(n,q.g,source)>0)}
function contractLocalSupply(q,n,need){
  if(q.kind==='gear'){
    const m=gearWorldView().equipment?.markets[n.loc]||[];
    if(m.some(i=>i.type===q.type&&i.durability>need.min&&n.gold-Equipment.buyPrice(i)>=personReserve(n)))return true;
    return personPartners(n).some(p=>(p.gear?.items||[]).some(i=>i.type===q.type&&i.durability>need.min&&personGearQuote(p,n,i.id,'ask')));
  }
  if(s.towns[n.loc].stock[q.g]>0&&personGoodNeed(n,q.g,need.purpose,price(n.loc,q.g))&&
     n.gold-price(n.loc,q.g)>=(s.v===6&&q.kind==='food'?0:personReserve(n)))return true;
  return personPartners(n).some(p=>personGoodSources(p,q.g).some(source=>personGoodQuote(p,n,q.g,source,need.purpose,'ask')));
}
// Provisional v6 procurement budget. Emergency food is itself a survival
// expense. Other food requests reserve the uncovered next-day meals, not
// the entire six-ration target. Other purchases retain the ordinary reserve.
function contractBudgetReserve(q,n){
  if(s.v!==6||q.kind!=='food')return personReserve(n);
  const d=personFoodDemand(n);
  if(!d||d.urgent)return 0;
  return Math.max(0,(d.nextDayMissing??0)-1)*price(roadQuoteTown(n),0);
}
function contractAvailableReward(q,n){
  return Math.min(1000,Math.max(0,n.gold-contractBudgetReserve(q,n)));
}
function contractRewardQuote(q,n,firstPosted=s.day){
  const reference=q.kind==='gear'?Equipment.types[q.type].price:price(n.loc,q.g),
    d=q.kind==='food'?personFoodDemand(n):null,
    scarce=q.kind==='gear'?!s.equipment?.markets[n.loc]?.some(i=>i.type===q.type&&i.durability>CONFIG.equipment.npcRepairAt):!s.towns[n.loc].stock[q.g],
    age=Math.min(CONFIG.personQuest.days*2,Math.max(0,s.day-firstPosted));
  // Bounded waiting pressure scales with the reference and actual need.
  // No fixed guaranteed daily raise; a recovering situation can lower it.
  const urgency=d?.urgent?Math.ceil(reference/2):d?.nextDayMissing>0?Math.ceil(reference/4):0,
    waiting=Math.ceil(reference*age/(d?.urgent?4:8)),
    desired=reference+CONFIG.personQuest.laborBonus+(scarce?Math.ceil(reference/4):0)+urgency+waiting;
  let reward=Math.min(desired,contractAvailableReward(q,n));
  // A cargo procurement still uses the old positive-spread route constraint.
  // Do not raise its reward beyond the currently viable route.
  if(q.kind==='cargo')while(reward>0&&!contractNeed({...q,reward},n))reward--;
  return reward;
}
function contractOfferUsable(q,n){
  const need=contractNeed(q,n);
  return !!(need&&q.reward>0&&q.reward<=contractAvailableReward(q,n)&&!contractLocalSupply(q,n,need)&&
    (q.kind!=='gear'||s.equipment.markets.some(m=>m.some(i=>i.type===q.type&&i.durability>need.min&&Equipment.buyPrice(i)<q.reward))));
}
function postPersonContract(n,q,firstPosted=s.day){
  if(!Number.isSafeInteger((s.personalQuestId||0)+1)||!Number.isSafeInteger(s.day+CONFIG.personQuest.days))return null;
  s.personalQuestId=(s.personalQuestId||0)+1;
  const posted={...q,id:s.personalQuestId,issuer:n.id,carrier:null,created:s.day,until:s.day+CONFIG.personQuest.days,escrow:0,
    ...(s.v===6?{firstPosted}:{})};
  (s.personalQuests??=[]).push(posted);
  log('journal.contract-posted',{who:n,quest:contractValue(q),reward:q.reward});
  return posted;
}
// Refresh an open order only, never an accepted one. Expired orders receive
// a new identity and deadline; the original waiting date survives renewal.
function reviewOpenContract(q,n,renew=false){
  if(q.carrier!==null||!personalQuests().includes(q))return false;
  const first=q.firstPosted??q.created,reward=contractRewardQuote(q,n,first),next={...q,reward};
  if(!contractOpenActor(n)||!contractOfferUsable(next,n)){closeContract(q,'unsupported');return false;}
  if(renew){
    const spec=q.kind==='gear'?{kind:q.kind,type:q.type,reward}:{kind:q.kind,g:q.g,reward};
    if(!Number.isSafeInteger((s.personalQuestId||0)+1)||!Number.isSafeInteger(s.day+CONFIG.personQuest.days)){closeContract(q,'lapsed');return false;}
    closeContract(q,'renewed');
    return !!postPersonContract(n,spec,first);
  }
  if(reward!==q.reward){const old=q.reward;q.reward=reward;log('journal.contract-repriced',{who:n,before:old,reward});}
  return true;
}
function publishUrgentFoodContract(n){
  if(s.v!==6||!CONFIG.personQuest.enabled||!CONFIG.personTrade.enabled||!contractOpenActor(n)||!personNpcCanAct(n)||
    personalQuests().some(q=>q.issuer===n.id))return null;
  const d=personFoodDemand(n);
  if(!d?.needsRestock||!(d.urgent||d.nextDayMissing>0))return null;
  const q={kind:'food',g:0,reward:0};q.reward=contractRewardQuote(q,n);
  return contractOfferUsable(q,n)?postPersonContract(n,q):null;
}
function contractOffers(n){
  if(!CONFIG.personQuest.enabled||!CONFIG.personTrade.enabled||!contractOpenActor(n)||!personNpcCanAct(n)||
    personalQuests().some(q=>q.issuer===n.id))return [];
  const c=CONFIG.personQuest,offers=[];
  // v5 retains its historical non-emergency reserve rule.
  if(s.v===6?!!personFoodDemand(n)?.missing:personalFood(n)>=CONFIG.survival.dailyFood&&personalFood(n)<npcFoodReserve())
    offers.push({kind:'food',g:0,reward:price(n.loc,0)+c.laborBonus});
  if(n.role==='merchant')for(let g=0;g<goods.length;g++)if(!isCraft(goodIds[g]))
    offers.push({kind:'cargo',g,reward:price(n.loc,g)+c.laborBonus});
  for(const type of personWantedGear(n)){
    const possible=(s.equipment?.markets||[]).flatMap(m=>m.filter(i=>i.type===type&&i.durability>CONFIG.equipment.npcRepairAt));
    if(possible.length)offers.push({kind:'gear',type,reward:Math.min(...possible.map(Equipment.buyPrice))+c.laborBonus});
  }
  if(s.v===6)return offers.map(q=>({...q,reward:contractRewardQuote(q,n)})).filter(q=>contractOfferUsable(q,n));
  return offers.filter(q=>{
    const need=contractNeed(q,n);
    return need&&n.gold-q.reward>=personReserve(n)&&!contractLocalSupply(q,n,need)&&
      (q.kind!=='gear'||s.equipment.markets.some(m=>m.some(i=>i.type===q.type&&i.durability>need.min&&Equipment.buyPrice(i)<q.reward)));
  });
}
function publishPersonContracts(){
  if(!CONFIG.personQuest.enabled)return;
  for(const n of s.npcs){
    if(s.v===6){
      const open=personalQuests().find(q=>q.issuer===n.id);
      if(open){if(open.carrier===null&&personNpcCanAct(n))reviewOpenContract(open,n,s.day>open.until);continue;}
    }
    const q=contractOffers(n)[0];if(!q)continue;
    postPersonContract(n,q);
  }
}
function canAcceptContract(q,n){
  if(!CONFIG.personQuest.enabled||!q||!personalQuests().includes(q)||q.carrier!==null||q.escrow!==0||!n||!contractOpenActor(n)||s.day>q.until)return false;
  const issuer=contractActor(q.issuer);
  if(!contractOpenActor(issuer)||!personPair(n,issuer)||!contractNeed(q,issuer)||issuer.gold-q.reward<contractBudgetReserve(q,issuer))return false;
  if(npcPublicDelivery(s,n.id))return false;
  const count=personalQuests().filter(x=>x.carrier===n.id).length;
  return count<(n===s.player?CONFIG.personQuest.playerMax:1);
}
function acceptContract(q,n){
  if(!canAcceptContract(q,n))return false;
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(!settleAssetMoves([{from:goldCell(issuer),to:goldCell(q,'escrow',q.reward),amount:q.reward}]))return false;
  q.carrier=n.id;
  if(s.v===6&&q.kind==='gear')q.deliveryMin=need.min;
  log('journal.contract-accepted',{who:n,issuer,quest:contractValue(q)});
  return true;
}
function removeContract(q){s.personalQuests=personalQuests().filter(x=>x!==q)}
function closeContract(q,reason,penalty=false){
  if(!q||!personalQuests().includes(q))return false;
  const issuer=contractActor(q.issuer),carrier=contractActor(q.carrier);
  if(q.escrow){
    if(!issuer||!settleAssetMoves([{from:goldCell(q,'escrow',q.reward),to:goldCell(issuer),amount:q.escrow}]))return false;
  }
  if(penalty&&carrier===s.player)s.player.rep-=CONFIG.quest.expiryRepLoss;
  // A contract can only close without its issuer because the need went with them.
  log('journal.contract-'+(issuer?reason+(penalty&&carrier===s.player?'-own':''):'issuer-gone'),{issuer,quest:contractValue(q),rep:CONFIG.quest.expiryRepLoss},carrier===s.player?'player':'world',penalty);
  removeContract(q);return true;
}
function contractReady(q,n){
  if(!q||!personalQuests().includes(q)||q.carrier!==n?.id||!n||s.day>q.until)return null;
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(!need||!personPair(n,issuer)||!Number.isSafeInteger(n.gold+q.escrow)||q.escrow!==q.reward)return null;
  if(q.kind==='gear'){const item=contractGearItem(q,n,need);return item?{issuer,need,item}:null}
  const source=contractSource(q,n);return source?{issuer,need,source}:null;
}
function finishContract(q,n){
  const ready=contractReady(q,n);if(!ready)return false;
  const {issuer,need,item,source}=ready;
  if(item){
    if(!ensureEquipment()||!Equipment.transfer(s,n,issuer,item.id,q.escrow,0,q))return false;
    Equipment.equip(s,issuer,item.id);
  }else{
    if(!movePersonGood(n,issuer,q.g,source,need.purpose,need.route,[{from:goldCell(q,'escrow',q.reward),to:goldCell(n),amount:q.escrow}]))return false;
  }
  trainAbility(n,'trade');trainAbility(issuer,'trade');
  if(n===s.player){s.player.rep+=CONFIG.quest.completeRep;countChronicle('quests');}
  log('journal.contract-done',{who:n,issuer,quest:contractValue(q),reward:q.reward});
  removeContract(q);return true;
}
function refreshPersonContracts(){
  if(!CONFIG.personQuest.enabled)return;
  for(const q of personalQuests().slice()){
    const issuer=contractActor(q.issuer);
    if(s.v===6&&q.carrier===null&&issuer){
      if(!contractOpenActor(issuer)||!contractNeed(q,issuer)){closeContract(q,'unneeded');continue;}
      if(s.day>q.until){if(personNpcCanAct(issuer))reviewOpenContract(q,issuer,true);else closeContract(q,'lapsed');continue;}
      const available=contractAvailableReward(q,issuer);
      if(!available)closeContract(q,'unfunded');
      else if(q.reward>available){q.reward=available;log('journal.contract-reduced',{who:issuer,reward:available});}
      continue;
    }
    if(!issuer||!contractNeed(q,issuer))closeContract(q,'cancelled');
    else if(q.carrier===null&&(!contractOpenActor(issuer)||issuer.gold-q.reward<personReserve(issuer)))closeContract(q,'withdrawn');
    else if(s.day>q.until)closeContract(q,q.carrier===null?'lapsed':'overdue',q.carrier!==null);
  }
}
function withdrawIssuerContracts(n){
  if(!CONFIG.personQuest.enabled)return;
  for(const q of personalQuests().slice())if(q.issuer===n.id&&q.carrier===null)closeContract(q,'issuer-left');
}
function contractIssuerMoved(n,from){
  if(!CONFIG.personQuest.enabled||from===n.loc)return;
  for(const q of personalQuests().slice()){
    if(q.issuer!==n.id||q.carrier===null)continue;
    const carrier=contractActor(q.carrier);if(!carrier)continue;
    const remaining=minuteNpcEnabled()?q.until*MINUTES_PER_DAY-1-s.worldMinute:q.until-s.day+Number(carrier!==s.player&&s.npcs.indexOf(carrier)>s.npcs.indexOf(n));
    const eta=to=>minuteNpcEnabled()?roadActorEta(carrier,to):roadDistance(carrier.loc,to);
    if(eta(from)<=remaining&&eta(n.loc)>remaining)closeContract(q,'issuer-moved');
  }
}
function playerContractAction(id,action){
  if(!s||blocked())return false;
  const q=contractById(id),p=s.player;if(!q)return false;
  if(action==='finish'){const ready=contractReady(q,p);if(ready?.item&&!confirmEquippedTransfer(p,ready.item.id,'deliver'))return false}
  const ok=action==='accept'?acceptContract(q,p):action==='finish'?finishContract(q,p):
    action==='abandon'&&q.carrier===p.id?closeContract(q,'abandoned',true):false;
  if(ok){refreshPersonContracts();expireVisitors();commit()}return !!ok;
}
function contractRouteFits(q,n,via,to){
  return minuteNpcEnabled()?roadActorEta(n,to,via)<=q.until*MINUTES_PER_DAY-1-s.worldMinute:roadDistance(n.loc,via)+roadDistance(via,to)<=q.until-s.day;
}
// v6 local procurement plans: compare feasible paths, not face-value reward.
// Read-only estimates; actual settlement still uses the original asset moves.
// No new remote stock knowledge. A moving issuer or contested resource can
// invalidate a forecast; the funded contract is never repriced as a result.
function contractLocalPurchaseOptions(q,n,need){
  const options=[],reserve=personReserve(n),i=n.loc;
  if(q.kind==='gear'){
    for(const item of s.equipment.markets[i])if(item.type===q.type&&item.durability>need.min)
      options.push({item,cost:Equipment.buyPrice(item)});
    for(const p of personPartners(n))for(const item of p.gear?.items||[])
      if(item.type===q.type&&item.durability>need.min&&personGearSale(p,item))options.push({p,item,cost:personGearAsk(p,item)});
  }else{
    if(s.towns[i].stock[q.g]>0)options.push({cost:price(i,q.g)});
    for(const p of personPartners(n))for(const source of personGoodSources(p,q.g))options.push({p,source,cost:personGoodAsk(p,q.g,source)});
  }
  return options.filter(o=>o.p!==contractActor(q.issuer)&&o.cost<q.reward&&n.gold-o.cost>=reserve&&
    (o.p?Number.isSafeInteger(o.p.gold+o.cost):townCashAvailable(s,i,n,'market',true,o.cost,reserve)))
    .sort((a,b)=>a.cost-b.cost||(a.item?.id??0)-(b.item?.id??0)||(a.p?.id??0)-(b.p?.id??0));
}
function contractOwnedValue(q,n,source,item){
  if(item){
    const m=personGearSellerTerms(n,item);
    return Math.max(m.alternative,...personPartners(n).filter(p=>p.id!==q.issuer).map(p=>personGearQuote(n,p,item.id,'bid')?.cost??0));
  }
  return Math.max(personGoodResale(n,q.g),...personPartners(n).filter(p=>p.id!==q.issuer).flatMap(p=>
    personGoodPurposes(p,q.g).map(purpose=>personGoodQuote(n,p,q.g,source,purpose,'bid')?.cost??0)));
}
function contractGatherEstimate(q,n){
  const kind=goodIds[q.g];if(!isGatherKind(kind)||isMaterialWork(kind))return null;
  const p=n.npcProgress,limit=lifeConfig.duration[kind]*100,
    target=gatherRulesEnabled()?gatherSelection(s,n,kind):null;
  if(gatherRulesEnabled()&&(!target||!resourceStock(s,target.id)))return null;
  const remaining=limit-(p.loc===n.loc&&p[kind+'Purpose']==='contract'&&(!target||p[kind+'Target']===target.id)?p[kind]:0);
  let rate=gatherRate(s,n,kind,lifeEfficiency(n.stamina),{kind,resourceId:target?.id});
  if(!rate)return null;
  // Fixed-point conservative upper duration at the projected lower stamina.
  let minutes=Math.ceil(remaining/rate);
  for(let k=0;k<5;k++){
    const end=Math.max(0,n.stamina+minutes*(lifeConfig.staminaRate[kind]??0));
    rate=gatherRate(s,n,kind,lifeEfficiency(end),{kind,resourceId:target?.id});
    if(!rate)return null;
    const next=Math.ceil(remaining/rate);if(next<=minutes)break;minutes=next;
  }
  const tool=bestOwned(n,kind==='food'?'huntingKnife':'herbKnife')[0];
  if(tool&&tool.durability>0&&tool.durability<=Equipment.types[tool.type].wear&&
     lifeConfig.practiceUnits-(tool.lifeWearUnits??0)<remaining)return null;
  if(target){
    const competitors=s.npcs.filter(a=>a!==n&&a.npcActivity?.resourceId===target.id);
    const rivalDemand=competitors.reduce((sum,a)=>sum+1+gatherAbilityExtra(a,kind,a.npcProgress)+
      (npcTool(a,kind)?Equipment.types[npcTool(a,kind).type].bonus:0),0);
    if(resourceStock(s,target.id)<=rivalDemand)return null;
  }
  const meals=roadMeals(n.satiety,minutes);
  if(meals>personalFood(n))return null;
  const endStamina=Math.max(0,n.stamina+minutes*(lifeConfig.staminaRate[kind]??0));
  const recovery=Math.ceil(Math.max(0,n.stamina-endStamina)/lifeConfig.staminaRate.rest);
  const workAvailable=payableWorkSlots(n.loc,n)>0;
  const alternative=workAvailable?workWage(n.loc,n):CONFIG.personQuest.laborBonus;
  let workMinutes=lifeConfig.duration.work,workRecovery=0;
  if(workAvailable){
    const units=lifeConfig.duration.work*100;
    workMinutes=Math.ceil(units/lifeEfficiency(n.stamina));
    for(let k=0;k<5;k++){
      const end=Math.max(0,n.stamina+workMinutes*lifeConfig.staminaRate.work),next=Math.ceil(units/lifeEfficiency(end));
      if(next<=workMinutes)break;workMinutes=next;
    }
    workRecovery=Math.ceil(Math.min(n.stamina,workMinutes*(-lifeConfig.staminaRate.work))/lifeConfig.staminaRate.rest);
  }
  // A funded slot is an alternative, not an earned or guaranteed wage.
  // Compare equal elapsed activity/recovery time under the same stamina.
  const timeCost=Math.ceil((minutes+recovery)*alternative/(workMinutes+workRecovery));
  const mealCost=meals*price(n.loc,0);
  const rivals=target?s.npcs.filter(a=>a!==n&&a.npcActivity?.resourceId===target.id):[];
  const stock=target?Math.max(0,resourceStock(s,target.id)-rivals.reduce((sum,a)=>sum+1+gatherAbilityExtra(a,kind,a.npcProgress)+
    (npcTool(a,kind)?Equipment.types[npcTool(a,kind).type].bonus:0),0)):Number.MAX_SAFE_INTEGER;
  // Only base yield is credited; future tool bonus and speculative sales
  // are not guaranteed. Surplus food offsets personal replenishment, and
  // the completion path really converts those uncommitted rations.
  const yieldCount=Math.min(stock,resourceById(target?.id)?.type==='cache'?1:1+gatherAbilityExtra(n,kind,p));
  const otherObligation=personalQuests().some(x=>x!==q&&x.carrier!==null&&(x.issuer===n.id||x.carrier===n.id));
  const usefulSurplus=kind==='food'&&!otherObligation?Math.min(Math.max(0,yieldCount-1),
    Math.max(0,npcFoodReserve()-personalFood(n)+meals)):0;
  const surplusValue=Math.min(timeCost+mealCost,usefulSurplus*price(n.loc,0));
  return {kind:'gather',action:kind,resourceId:target?.id,minutes,meals,recovery,timeCost,mealCost,
    yieldCount,usefulSurplus,surplusValue,workAvailable,cost:0,total:timeCost+mealCost-surplusValue};
}
function contractNpcPlan(q,n,accepted=false){
  if(!q||!n||n===s.player||n.personTradeRoute||n.npcActivity||!workTownPosition(s,n))return null;
  if(!accepted&&!canAcceptContract(q,n))return null;
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(!need||!sameTownPosition(s,n,issuer))return null;
  const deadline=q.until*MINUTES_PER_DAY-1-s.worldMinute;
  if(deadline<0)return null;
  const source=q.kind==='gear'?null:contractSource(q,n),item=q.kind==='gear'?contractGearItem(q,n,need):null;
  if(source||item){
    if(!accepted&&q.g===0&&source==='cargo'&&personFoodDemand(n)?.nextDayMissing>0&&
       personalFood(n)<lifeConfig.npcBuyBelow)return null;
    const total=contractOwnedValue(q,n,source,item);
    const net=q.reward-total;
    return accepted||net>0?{kind:'owned',source,item,minutes:0,cost:0,total,net}:null;
  }
  const plans=contractLocalPurchaseOptions(q,n,need).slice(0,1).map(o=>({kind:'purchase',option:o,minutes:0,cost:o.cost,total:o.cost}));
  if(q.kind!=='gear'){
    const gather=contractGatherEstimate(q,n);if(gather&&gather.minutes<=deadline)plans.push(gather);
  }
  return plans.map(p=>({...p,net:q.reward-p.total})).filter(p=>accepted||p.net>0)
    .sort((a,b)=>b.net-a.net||a.minutes-b.minutes)[0]??null;
}
// Retain actual surplus from a completed food-gathering commission as
// personal provisions. No additional goods are created and no reserved
// cargo belonging to another live obligation is used.
function contractFoodSurplus(n){
  if(s.v!==6||n.personTradeRoute||contractActorHeld(n.id))return 0;
  const qty=Math.min(n.cargo[0],Math.max(0,npcFoodReserve()-personalFood(n)));
  if(qty>0){n.cargo[0]-=qty;n.food=personalFood(n)+qty;cargoCostRemove(s,n,0,qty);log('journal.contract-food-kept',{who:n,qty});}
  return qty;
}
function executeLocalContractPlan(q,n,plan){
  if(plan.kind==='owned'){if(finishContract(q,n))n.action={id:'done-personal'};return false;}
  if(plan.kind==='gather')return startNpcActivity(n,plan.action,'contract',null,plan.resourceId??null);
  const ok=q.kind==='gear'?contractBuyGear(q,n,contractNeed(q,contractActor(q.issuer)),plan.option):contractBuyGood(q,n,plan.option);
  if(ok&&finishContract(q,n))n.action={id:'done-personal'};
  return false;
}
function contractNpcCanTry(q,n){
  if(s.v===6)return !!contractNpcPlan(q,n);
  if(n.personTradeRoute||!canAcceptContract(q,n)||(!minuteNpcEnabled()&&q.created>=s.day))return false;
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(q.kind!=='gear')return !!contractSource(q,n)||personalFood(n)>=CONFIG.survival.dailyFood||n.gold>=personReserve(n)+price(n.loc,0);
  if(contractGearItem(q,n,need))return true;
  return (s.equipment?.markets||[]).some((m,i)=>contractRouteFits(q,n,i,issuer.loc)&&m.some(item=>item.type===q.type&&item.durability>need.min&&Equipment.buyPrice(item)<q.reward&&n.gold-Equipment.buyPrice(item)>=personReserve(n)));
}
function contractMove(n,to,q){
  if(n.loc===to)return false;
  const next=adj(n.loc).slice().sort((a,b)=>roadDistance(a,to)-roadDistance(b,to)||a-b)[0];
  if(next===undefined||roadDistance(next,to)>=roadDistance(n.loc,to))return false;
  delete n.personTradeRoute;if(minuteNpcEnabled()){const contract=q??personalQuests().find(x=>x.carrier===n.id);return startNpcTravel(n,next,'personal-quest',contract?{deadline:contract.until*MINUTES_PER_DAY-1,target:to}:{});}n.loc=next;n.action={id:'travel-contract',to:'town-'+next};if(q)finishContract(q,n);return true;
}
function contractBuyGear(q,n,need,selected=null){
  const market=s.equipment.markets[n.loc],options=[];
  for(const item of market)if(item.type===q.type&&item.durability>need.min)
    options.push({item,cost:Equipment.buyPrice(item)});
  for(const p of personPartners(n))for(const item of p.gear?.items||[])if(item.type===q.type&&item.durability>need.min&&personGearSale(p,item))
    options.push({item,p,cost:personGearAsk(p,item)});
  const o=selected??options.filter(o=>o.cost<q.reward&&n.gold-o.cost>=personReserve(n)).sort((a,b)=>a.cost-b.cost||a.item.id-b.item.id)[0];
  if(!o)return false;
  const ok=o.p?Equipment.transfer(s,o.p,n,o.item.id,o.cost,personReserve(n)):Equipment.buy(s,n,o.item.id,personReserve(n));
  if(ok){trainAbility(n,'trade');if(o.p)trainAbility(o.p,'trade');log('journal.gear-for-contract',{who:n,gear:q.type,item:o.item.id})}
  return ok;
}
function contractBuyGood(q,n,selected=null){
  const t=s.towns[n.loc],g=q.g,options=[];
  if(t.stock[g]>0)options.push({cost:price(n.loc,g)});
  for(const p of personPartners(n))for(const source of personGoodSources(p,g))
    options.push({p,source,cost:personGoodAsk(p,g,source)});
  const o=selected??options.filter(o=>o.cost<q.reward&&n.gold-o.cost>=personReserve(n)&&(!o.p||Number.isSafeInteger(o.p.gold+o.cost))).sort((a,b)=>a.cost-b.cost||(a.p?.id||0)-(b.p?.id||0))[0];
  if(!o||n.personTradeRoute||!Number.isSafeInteger(n.cargo[g]+1))return false;
  if(o.p){if(!movePersonGood(o.p,n,g,o.source,'cargo',undefined,[{from:goldCell(n),to:goldCell(o.p),amount:o.cost}]))return false;trainAbility(o.p,'trade')}
  else if(!townMarketGood(s,n,g,'cargo',true,1,o.cost,marketCap(g,n.loc),personReserve(n)))return false;
  trainAbility(n,'trade');log('journal.goods-for-contract',{who:n,good:goodIds[g]});return true;
}
function npcContractStep(n){
  if(!CONFIG.personQuest.enabled)return false;
  let q=personalQuests().find(q=>q.carrier===n.id);
  if(!q){
    if(s.v===6){
      const candidates=personalQuests().map(q=>({q,plan:contractNpcPlan(q,n)})).filter(x=>x.plan)
        .sort((a,b)=>b.plan.net-a.plan.net||a.plan.minutes-b.plan.minutes||a.q.id-b.q.id);
      const choice=candidates[0];if(!choice||!acceptContract(choice.q,n))return false;
      return executeLocalContractPlan(choice.q,n,choice.plan);
    }
    q=personalQuests().find(q=>contractNpcCanTry(q,n));if(!q||!acceptContract(q,n))return false
  }
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(!need){closeContract(q,'cancelled');return false}
  if(finishContract(q,n)){n.action={id:'done-personal'};return false}
  if(s.v===6&&sameTownPosition(s,n,issuer)){
    const plan=contractNpcPlan(q,n,true);return plan?executeLocalContractPlan(q,n,plan):false;
  }
  if(q.kind==='gear'){
    if(!contractGearItem(q,n,need))contractBuyGear(q,n,need);
    if(finishContract(q,n)){n.action={id:'done-personal'};return false}
    if(contractGearItem(q,n,need))return contractMove(n,issuer.loc,q);
    const market=(s.equipment?.markets||[]).map((m,i)=>({i,m})).filter(o=>o.i!==n.loc&&contractRouteFits(q,n,o.i,issuer.loc)&&o.m.some(i=>i.type===q.type&&i.durability>need.min&&Equipment.buyPrice(i)<q.reward&&n.gold-Equipment.buyPrice(i)>=personReserve(n))).sort((a,b)=>roadDistance(n.loc,a.i)-roadDistance(n.loc,b.i)||a.i-b.i)[0];
    return !!market&&contractMove(n,market.i);
  }
  if(contractSource(q,n))return contractMove(n,issuer.loc,q);
  const g=q.g;
  if(contractBuyGood(q,n)){
    if(finishContract(q,n)){n.action={id:'done-personal'};return false}
    return contractMove(n,issuer.loc,q);
  }
  // Gathering consumes the one existing major action, and uses normal yield/wear.
  if(n.personTradeRoute)return false;
  const action=goodIds[g];if(!isGatherKind(action)||isMaterialWork(action))return false;
  if(minuteNpcEnabled())return startNpcActivity(n,action,'contract');prepareNpcGear(n,action);
  const qty=gatherYield(g,n);if(!Number.isSafeInteger(n.cargo[g]+qty))return false;
  n.cargo[g]+=qty;trainAbility(n,action);gearWear(n,action);n.action={id:'gather-contract-'+action};
  log('journal.gathered-for-contract',{who:n,good:goodIds[g],qty});finishContract(q,n);return true;
}
function validPersonQuests(w){
  const has=Object.hasOwn(w,'personalQuests'),hasId=Object.hasOwn(w,'personalQuestId');
  if(!has&&!hasId)return true;
  if(!has||!hasId||!Array.isArray(w.personalQuests)||!Number.isSafeInteger(w.personalQuestId)||w.personalQuestId<1)return false;
  const qs=w.personalQuests,ids=new Set(),issuers=new Set(),carriers=new Map(),npcs=new Map(w.npcs.map(n=>[n.id,n]));
  for(const q of qs){
    if(!q||typeof q!=='object'||Array.isArray(q)||!Number.isSafeInteger(q.id)||q.id<1||q.id>w.personalQuestId||ids.has(q.id)||!npcs.has(q.issuer)||issuers.has(q.issuer)||
      !Number.isSafeInteger(q.created)||q.created<1||q.created>w.day||q.until!==q.created+CONFIG.personQuest.days||q.until<w.day-(w.dead?1:0)||
      !Number.isSafeInteger(q.reward)||q.reward<1||q.reward>1000||!['food','cargo','gear'].includes(q.kind))return false;
    if(Object.hasOwn(q,'firstPosted')&&(w.v!==6||!Number.isSafeInteger(q.firstPosted)||q.firstPosted<1||q.firstPosted>q.created))return false;
    if(Object.hasOwn(q,'deliveryMin')&&(w.v!==6||q.kind!=='gear'||q.carrier===null||!Number.isSafeInteger(q.deliveryMin)||q.deliveryMin<CONFIG.equipment.npcRepairAt||q.deliveryMin>=CONFIG.equipment.maxDurability))return false;
    if(q.kind==='gear'?!Object.hasOwn(Equipment.types,q.type)||Object.hasOwn(q,'g'):!validGood(q.g)||q.kind==='food'&&q.g!==0||Object.hasOwn(q,'type'))return false;
    if(q.carrier===null){if(q.escrow!==0||isVisitor(npcs.get(q.issuer))&&npcs.get(q.issuer).visitorUntil<=w.day&&!w.dead)return false}
    else{
      if(q.carrier===q.issuer||(!npcs.has(q.carrier)&&q.carrier!==w.player.id)||q.escrow!==q.reward||!Number.isSafeInteger(npcs.get(q.issuer).gold+q.escrow))return false;
      const count=(carriers.get(q.carrier)||0)+1;carriers.set(q.carrier,count);
      if(count>(q.carrier===w.player.id?CONFIG.personQuest.playerMax:1))return false;
    }
    ids.add(q.id);issuers.add(q.issuer);
  }
  return true;
}
