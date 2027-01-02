// v0.4-A: persistent NPC activities on the same clock as the PC.
// Legacy helpers remain available only for the original isolated regression.
function minuteNpcEnabled(){return CONFIG.minuteLife.enabled&&CONFIG.minuteLife.npcEnabled;}
function npcFoodReserve(){return minuteNpcEnabled()?lifeConfig.npcReserve:CONFIG.life.npcReserve;}
function initialNpcLife(loc){return {satiety:6000,stamina:6000,npcGoal:'provision',npcProgress:{loc,food:0,herb:0,work:0,...noMaterialWork(),gatherPractice:0,workPractice:0}};}
function npcInTransit(n){return !!(minuteNpcEnabled()&&n&&actorPosition(s,n).kind!=='town');}
function validNpcRoadStop(w,n){
  const a=n.npcActivity;if(!a||!Object.hasOwn(a,'roadStop'))return true;
  const r=a.roadStop;
  return w.npcs.includes(n)&&!n.npcLocal&&a.kind==='food'&&a.goal===NPC_SUPPLY_GOAL&&
    r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).length===2&&
    adj(n.loc).includes(r.to)&&validTripRoad(r.road,n.loc,r.to,n.stamina)&&r.road.mode!=='carriage'&&
    r.road.distance===Math.floor(roadById(r.road.roadId).length/2)&&
    a.resourceId===r.road.roadId+':food'&&n.npcProgress?.foodTarget===a.resourceId;
}
function validNpcLife(w){
  if(!minuteNpcEnabled())return true;
  const int=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
  for(const n of [...w.npcs,...dormantVisitors(w)]){
    const q=n.npcProgress,a=n.npcActivity;
    if(!int(n.satiety,6000)||!int(n.stamina,6000)||!hasText('goal',n.npcGoal)||!q||typeof q!=='object'||Array.isArray(q)||
      !int(q.loc,towns.length-1)||!validNpcRoadStop(w,n)||!LIFE_PRODUCTION.every(k=>int(q[k],lifeConfig.duration[k]*100-1))||
      !int(q.gatherPractice,lifeConfig.practiceUnits-1)||!int(q.workPractice,lifeConfig.practiceUnits-1)||!validGatherProgress(w,n,q)||!validNpcLocal(w,n)||!validCraft(n,a)||!validCraftJob(n))return false;
    if(q.loc!==n.loc&&LIFE_PRODUCTION.some(k=>q[k]!==0))return false;
    if(Object.hasOwn(q,'foodPurpose')&&!['contract','personal'].includes(q.foodPurpose))return false;
    if(Object.hasOwn(q,'herbPurpose')&&!['contract','market'].includes(q.herbPurpose))return false;
    if(Object.hasOwn(q,'herbAbilityDay')&&(!Number.isSafeInteger(q.herbAbilityDay)||q.herbAbilityDay<1||q.herbAbilityDay>w.day))return false;
    if(Object.hasOwn(n,'npcDayKind')&&!['hunt','labor'].includes(n.npcDayKind))return false;
    if(Object.hasOwn(n,'npcActivity')){
      if(!a||!w.npcs.includes(n)||!isGatherKind(a.kind)&&!isCraft(a.kind)&&!['work','rest','travel','localTravel','explore','hunt','wait','guard','garrison','barracks'].includes(a.kind)||
        !validGatherTarget(w,n,a)||!int(a.startMinute,w.worldMinute)||!int(a.loc,towns.length-1)||a.loc!==n.loc||!hasText('goal',a.goal))return false;
      if(isProduction(a.kind)){if(Object.hasOwn(a,'endMinute')||Object.hasOwn(a,'to'))return false;}
      else if(!Number.isSafeInteger(a.endMinute)||a.endMinute<=w.worldMinute||a.endMinute<=a.startMinute)return false;
      if(a.kind==='travel'){
        if(!adj(n.loc).includes(a.to)||!validTripRoad(a.road,a.loc,a.to,n.stamina))return false;
        if(a.endMinute!==w.worldMinute+roadEstimate(a.road,n.stamina,...actorRoadStatsForSave(w,n)).minutes)return false;
        if(a.road.mode==='carriage'?a.carriagePaid!==roadFare(roadById(a.road.roadId).length):Object.hasOwn(a,'carriagePaid'))return false;
        if(Object.hasOwn(a,'supplyChecked')&&(a.goal!==NPC_SUPPLY_GOAL||a.supplyChecked!==true||a.road.mode==='carriage'))return false;
      }else if(Object.hasOwn(a,'to')||Object.hasOwn(a,'road')||Object.hasOwn(a,'carriagePaid')||Object.hasOwn(a,'supplyChecked'))return false;
    }
  }
  return true;
}
function npcTool(n,kind){const i=n.gear?.items.find(i=>i.id===n.gear.slots.tool);return CONFIG.equipment.enabled&&i&&i.durability>0&&Equipment.types[i.type].action===toolAction(kind)?i:null;}
function npcMeal(n){
  let ate=garrisonEnabled()?garrisonMeal(n):false;while(n.satiety<=lifeConfig.mealAt&&personalFood(n)>0){n.food--;n.satiety=Math.min(6000,n.satiety+lifeConfig.mealGain);ate=true;}return ate;
}
let pendingWorkRequests=null,rejectedWorkRequests=null;
function npcWorkRequested(n){return !!pendingWorkRequests?.some(x=>x.actor===n);}
function startNpcActivity(n,kind,goal,minutes=null,targetResource=null){
  if(s.v===6&&npcWorkRequested(n))return kind==='work';
  if(s.v===6&&kind==='work'&&(rejectedWorkRequests?.has(n.id)||!playerWorkAvailable(n.loc,n)))return false;
  if(n.npcActivity||kind==='localTravel'||n.npcLocal&&!isGatherKind(kind)&&!['rest','wait','explore'].includes(kind)&&!(banditHuntEnabled()&&kind==='hunt')||kind==='explore'&&!n.npcLocal?.placeId)return false;
  if(kind==='guard'&&(!securityEnabled()||securityJob(s,n)?.type!=='guard'))return false;
  if(kind==='garrison'&&(!garrisonEnabled()||minutes!==GARRISON.shift||!garrisonShiftAvailable(n))||kind==='barracks'&&(!garrisonEnabled()||!garrisonBarracksAvailable(n,minutes)))return false;
  const banditId=banditHuntEnabled()&&kind==='hunt'?banditKnownHere(s,n):null;if(banditHuntEnabled()&&kind==='hunt'&&!banditId)return false;
  const resourceId=gatherRulesEnabled()&&isGatherKind(kind)?gatherSelection(s,n,kind,targetResource)?.id??null:null;
  if(resourceId)observeKnownResource(s,n,resourceId);
  if(gatherRulesEnabled()&&isGatherKind(kind)&&(!resourceId||!resourceStock(s,resourceId)))return false;
  if(n.npcProgress.loc!==n.loc)n.npcProgress={...n.npcProgress,loc:n.loc,food:0,herb:0,work:0,...noMaterialWork()};
  if(kind==='food'||kind==='herb'){
    const purpose=goal==='contract'?'contract':kind==='food'?'personal':'market',key=kind+'Purpose';
    if(n.npcProgress[key]!==purpose||resourceId&&n.npcProgress[kind+'Target']&&n.npcProgress[kind+'Target']!==resourceId)n.npcProgress[kind]=0;
    n.npcProgress[key]=purpose;
    if(resourceId)n.npcProgress[kind+'Target']=resourceId;
  }
  if(isCraft(kind)&&!craftBegin(n,kind))return false;
  if(LIFE_PRODUCTION.includes(kind))prepareNpcGear(n,kind);
  if(s.v===6&&kind==='work'&&!workReservationFor(s,n)){
    if(pendingWorkRequests){pendingWorkRequests.push({actor:n,goal});return true;}
    if(!reserveTownWork(s,n,workWage(n.loc,n),workActivityBonus(n)))return false;
  }
  if(s.v===6&&kind==='work')n.npcProgress.work=0;
  if(securityEnabled()&&kind==='explore'&&goal===BANDIT_SEARCH_GOAL&&(minutes??lifeConfig.duration.explore)===120)reserveSecurity(n,'search');
  n.npcGoal=goal;
  n.npcActivity={kind,goal,loc:n.loc,startMinute:s.worldMinute,...(banditId?{banditId}:{}),...(resourceId?{resourceId}:{})};
  if(!isProduction(kind))n.npcActivity.endMinute=s.worldMinute+(minutes??lifeConfig.duration[kind]);
  const labels={garrison:'garrison',barracks:'barracks',guard:'guard',explore:'explore',food:goal==='contract'?'gather-contract-food':'gather-food',herb:goal==='contract'?'gather-contract-herb':'gather-herb',...MATERIAL_ACTIONS,salve:'make-salve',barrel:'make-barrel',pot:'make-pot',work:'work',rest:'rest',hunt:'prepare-hunt',wait:'wait',travel:'travel'};
  n.action={id:labels[kind]};return true;
}
// The same estimator used for the PC; no random choice or mutations while evaluating.
// Provision cost is evaluated against actual destination prices and predicted meals.
function roadMeals(satiety,minutes){
  return Math.max(0,1+Math.floor((lifeConfig.mealAt-satiety+minutes*lifeConfig.hungerPerMinute)/lifeConfig.mealGain));
}
function npcTravelOptions(n,to,{profit=Infinity,survival=false}={}){
  const r=roadBetween(n.loc,to);if(!r)return [];
  const stats=actorRoadStats(n),food=personalFood(n);
  return ROAD_MODES.filter(mode=>mode!=='carriage'||r.carriage).map(mode=>{
    const road=roadDeparture(n.loc,to,mode),estimate=roadEstimate(road,n.stamina,...stats);
    const fare=mode==='carriage'?roadFare(r.length):0,meals=roadMeals(n.satiety,estimate.minutes);
    const reserve=Math.max(0,lifeConfig.npcBuyBelow-(food-meals))*price(to,0);
    return {mode,road,...estimate,fare,meals,reserve};
  }).filter(x=>survival?!x.fare:x.meals<=food&&(!x.fare||x.fare<=profit&&n.gold-x.fare>=x.reserve));
}
// Bounded route estimate: retain real remaining distance for actors already in transit,
// and explore the small existing graph with the same affordable movement alternatives.
// This is a forecast, not a guarantee of future market prices or NPC decisions.
function roadActorEta(n,to,via=null){
  if(n===s.player?s.playerLocal:n.npcLocal||n.npcActivity?.roadStop)return Infinity;
  let from=n.loc,minutes=0,stamina=n.stamina,satiety=n.satiety,food=personalFood(n),gold=n.gold;
  const active=n===s.player?playerTrip():n.npcActivity?.kind==='travel'?n.npcActivity:null;
  if(active?.road){
    const x=roadEstimate(active.road,stamina,...actorRoadStats(n)),meals=roadMeals(satiety,x.minutes);
    from=roadDestination(active.road);minutes=x.minutes;stamina=x.stamina;food=Math.max(0,food-meals);
    satiety=clamp(satiety-x.minutes*lifeConfig.hungerPerMinute+Math.min(personalFood(n),meals)*lifeConfig.mealGain,0,6000);
  }
  let best=Infinity;
  function visit(loc,st,sa,f,g,elapsed,seen,passed){
    passed=passed||via===null||loc===via;
    if(loc===to&&passed){best=Math.min(best,elapsed);return;}
    if(elapsed>=best)return;
    for(const next of adj(loc)){
      const key=next+':'+Number(passed||next===via);if(seen.has(key))continue;
      const actor={...n,loc,stamina:st,satiety:sa,food:f,gold:g};
      for(const x of npcTravelOptions(actor,next)){
        const remaining=new Set(seen);remaining.add(key);
        visit(next,x.stamina,clamp(sa-x.minutes*lifeConfig.hungerPerMinute+x.meals*lifeConfig.mealGain,0,6000),f-x.meals,g-x.fare,elapsed+x.minutes,remaining,passed);
      }
    }
  }
  const passed=via===null||from===via;
  visit(from,stamina,satiety,food,gold,minutes,new Set([from+':'+Number(passed)]),passed);
  return best;
}
function npcTravelChoice(n,to,goal,context={}){
  const options=npcTravelOptions(n,to,context).filter(x=>!context.mode||x.mode===context.mode);if(!options.length)return null;
  // Convert costs to existing recovery/work minutes instead of a profession-specific mode.
  const wage=Math.max(1,workWage(n.loc,n)),deadline=context.deadline??Infinity,target=context.target??to;
  for(const x of options){
    let onward=0;
    if(target!==to){
      const projected={...n,loc:to,stamina:x.stamina,satiety:clamp(n.satiety-x.minutes*lifeConfig.hungerPerMinute+x.meals*lifeConfig.mealGain,0,6000),food:personalFood(n)-x.meals,gold:n.gold-x.fare};
      onward=roadActorEta(projected,target);
    }
    x.late=s.worldMinute+x.minutes+onward>deadline;
    x.score=x.minutes+Math.max(0,n.stamina-x.stamina)/lifeConfig.staminaRate.rest+x.fare*lifeConfig.duration.work/wage;
  }
  return options.sort((a,b)=>Number(a.late)-Number(b.late)||a.score-b.score||a.fare-b.fare||ROAD_MODES.indexOf(a.mode)-ROAD_MODES.indexOf(b.mode))[0];
}
function startNpcTravel(n,to,goal,context={}){
  if(n.npcActivity||n.npcLocal||!adj(n.loc).includes(to))return false;
  const choice=npcTravelChoice(n,to,goal,context);
  if(!choice){
    // No feasible food budget: earn/gather provisions before attempting the road.
    return startNpcActivity(n,'food','provision')||(playerWorkAvailable(n.loc,n)&&startNpcActivity(n,'work','earn-provision'))||startNpcActivity(n,'wait','await-provision',60);
  }
  if(choice.fare&&!townCashAvailable(s,n.loc,n,'background',true,choice.fare))return false;
  if(!startNpcActivity(n,'travel',goal,choice.minutes))return false;
  resetNpcLocationProduction(n);
  const a=n.npcActivity;a.to=to;a.road=choice.road;if(banditEnabled())n.banditRoadRisk=newNpcBanditRisk(s,a.road);
  if(choice.fare){if(!settleTownCash(s,n.loc,n,'background',true,choice.fare))throw Error('carriage payment changed after validation');a.carriagePaid=choice.fare;}
  n.action={id:'travel',to:'town-'+to,goal};return true;
}
function npcSellHerbs(n){
  const t=s.towns[n.loc];let sold=0;
  for(let k=0;k<CONFIG.npc.tradeQty&&n.cargo[1]>0;k++){
    const value=salePriceFor(n,n.loc,1);
    if(npcSellPersonalGood(n,1,'cargo',t.stock[1]<marketCap(1,n.loc)?value:0)){sold++;continue;}
    if(settlePublicPurchase(n,1,'cargo')){sold++;continue;}
    if(!townMarketGood(s,n,1,'cargo',false,1,value,marketCap(1,n.loc)))break;
    sold++;trainAbility(n,'trade');
  }
  if(sold)log('journal.herb-sold',{who:n,qty:sold});
  return sold;
}
// Materials someone other than a merchant came by: one sale of whatever the town takes.
function npcSellMaterials(n){
  if(n.role==='merchant'||n.npcLocal||contractActorHeld(n.id))return;
  for(const g of goodIds.keys()){
    if(!materialRule(g)||!n.cargo[g])continue;
    let sold=0;const kept=Math.max(npcCraftKeeps(n,g),npcPotKeeps(n,g));
    while(n.cargo[g]>kept&&(settlePublicPurchase(n,g,'cargo')||townMarketGood(s,n,g,'cargo',false,1,salePriceFor(n,n.loc,g),marketCap(g,n.loc))&&++sold));
    if(sold)log('journal.goods-sold',{who:n,good:goodIds[g],qty:sold});
  }
}
// When regular purchases cannot cover basic provisions, use only the
// actor's uncommitted stock and ordinary sales. Never consume escrow cargo
// or cancel a commercial delivery merely to obtain food.
function npcEmergencyProvision(n){
  if(npcInTransit(n)||contractActorHeld(n.id)||n.personTradeRoute)return false;
  const qty=Math.min(n.cargo[0],lifeConfig.npcReserve-personalFood(n));
  if(qty>0){
    n.cargo[0]-=qty;n.food=personalFood(n)+qty;if(s.v===6)cargoCostRemove(s,n,0,qty);
    log('journal.cargo-to-food',{who:n,qty});
  }
  if(personalFood(n)<lifeConfig.npcBuyBelow&&n.cargo[1]>0)npcSellHerbs(n);
  buyNpcFood(n);npcMeal(n);
  return personalFood(n)>=lifeConfig.npcBuyBelow;
}
const NPC_SUPPLY_GOAL='seek-provision';
// Emergency movement is an exception for actual survival need, never commercial
// travel. Rank only personally observed opportunities and public/known routes.
function npcSurvivalTravel(n){
  if(!explorationEnabled()||n.npcActivity||n.npcLocal||personalFood(n)>=lifeConfig.npcBuyBelow||
    n.personTradeRoute||contractActorHeld(n.id)||personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id))return false;
  const k=n.placeKnowledge,options=[];
  for(const to of adj(n.loc)){
    const road=roadBetween(n.loc,to);
    if(!k.routes.includes(road.id))continue;
    const id='town-'+to,p=k.places[id];
    const known=npcObservedOpportunity(n,id,'food');
    const site=localLinks.some(l=>{
      const e=npcRoadDetourEndpoint(l.id);
      return e?.anchor.roadId===road.id&&k.routes.includes(l.id)&&
        (!k.places[e.site.placeId]?.visited||npcObservedOpportunity(n,e.site.placeId,'food'));
    });
    const choice=npcTravelChoice(n,to,NPC_SUPPLY_GOAL,{survival:true});
    if(!choice||isVisitor(n)&&s.worldMinute+choice.minutes>=n.visitorUntil*MINUTES_PER_DAY)continue;
    // Known food beats uncertainty; recent unsuccessful visits lose priority.
    const age=p?.observedAt??-1;
    options.push({to,known,site,unvisited:!p?.visited,age,minutes:choice.minutes,deficit:Math.max(0,choice.meals-personalFood(n))});
  }
  options.sort((a,b)=>Number(b.known)-Number(a.known)||Number(b.site)-Number(a.site)||
    Number(b.unvisited)-Number(a.unvisited)||a.deficit-b.deficit||
    a.age-b.age||a.minutes-b.minutes||a.to-b.to);
  if(!options.length)return false;
  return startNpcTravel(n,options[0].to,NPC_SUPPLY_GOAL,{survival:true});
}
// Earn a restocking buffer before a shortage becomes urgent. Keep existing
// survival, accepted obligations, cargo sales and profitable contracts ahead
// of this fallback; all wages still require a real funded job.
function npcPrepareProvisionIncome(n){
  return s.v===6&&!contractActorHeld(n.id)&&!n.personTradeRoute&&!n.cargo.some(Boolean)&&
    n.gold<personReserve(n,npcFoodReserve())&&playerWorkAvailable(n.loc,n)&&
    startNpcActivity(n,'work','save-provision');
}
// S5-A: turn already-owned cargo into usable income before voluntary new
// work or exploration. Food kept for self-provision and commitments take priority.
function livelihoodSaleEnabled(w=s){return w?.v===6&&worldModelOf(w)==='bandit-v12';}
function npcSellReadyPublicGoods(n){
  if(!livelihoodSaleEnabled()||!['merchant','hunter'].includes(n.role)||!contractOpenActor(n)||
    n.npcActivity||!workTownPosition(s,n)||contractActorHeld(n.id)||n.personTradeRoute)return 0;
  let sold=0;
  for(const g of goodIds.keys()){
    if(g===0&&personalFood(n)<npcFoodReserve())continue;
    for(let k=0;k<CONFIG.npc.tradeQty&&canPublicPurchase(n,g,'cargo');k++){
      // Existing private buyers retain priority if they meet the local resale reference.
      if(npcSellPersonalGood(n,g,'cargo',0)||settlePublicPurchase(n,g,'cargo'))sold++;
      else break;
    }
  }
  return sold;
}
function chooseNpcActivity(n){
  if(n.npcActivity)return;
  npcMeal(n);
  if(garrisonEnabled()&&garrisonNpcDecision(n))return;
  if(s.v===6)finishNpcPublicDelivery(n);
  if(s.v===6){const held=personalQuests().find(q=>q.carrier===n.id);if(held&&finishContract(held,n))n.action={id:'done-personal'};}
  if(n.npcLocal){chooseNpcLocalAction(n);return;}
  if(s.v===6&&n.role==='merchant'){merchantObserveMarket(n);merchantExchangeKnowledge(n);}
  if(CONFIG.life.enabled&&personalFood(n)<lifeConfig.npcBuyBelow){buyNpcFood(n);npcMeal(n);if(gatherRulesEnabled()&&personalFood(n)<lifeConfig.npcBuyBelow)npcEmergencyProvision(n);}
  if(s.v===6)publishUrgentFoodContract(n);
  if(n.stamina<lifeConfig.npcRestBelow){startNpcActivity(n,'rest','recover',Math.ceil((lifeConfig.npcRestTarget-n.stamina)/lifeConfig.staminaRate.rest));return;}
  if(s.v===6&&npcPublicDelivery(s,n.id)&&npcPublicDeliveryStep(n))return;
  if(CONFIG.life.enabled&&personalFood(n)<lifeConfig.npcBuyBelow){
    if((n.satiety<=lifeConfig.mealAt||!playerWorkAvailable(n.loc,n))&&startNpcActivity(n,'food','provision'))return;
    if(playerWorkAvailable(n.loc,n)&&startNpcActivity(n,'work','earn-provision'))return;
    if(startNpcActivity(n,'food','provision')||startNpcExpedition(n,'food')||npcSurvivalTravel(n))return;
    startNpcActivity(n,'wait','await-provision',60);return;
  }
  if(s.v===6&&npcPublicDelivery(s,n.id)){
    if(playerWorkAvailable(n.loc,n)&&startNpcActivity(n,'work','earn-contract-provision'))return;
    startNpcActivity(n,'wait','await-provision',60);return;
  }
  if(livelihoodSaleEnabled()&&npcSellReadyPublicGoods(n))n.action={id:'sell-own'};
  if(CONFIG.life.enabled&&personHerbNeed(n))npcUseHerb(n,false);
  if(CONFIG.equipment.enabled)npcEquipmentDecision(n);
  if(npcCraftJob(n))return;
  npcSellMaterials(n);
  if(s.v===6&&s.quests.some(q=>publicDeliveryNpcPlan(q,n))){
    const p=npcProcurementOpportunity(n);
    if(p?.kind==='public'&&acceptNpcPublicDelivery(s.quests.find(q=>q.id===p.questId),n)){
      if(!npcPublicDeliveryStep(n))startNpcActivity(n,'wait','await-provision',60);return;
    }
    if(p?.kind==='trade'&&merchantPurchaseBatch(n,p)){
      log('journal.stock-bought',{who:n,good:goodIds[p.g],qty:p.qty,cost:p.cost});
      if(!startNpcTravel(n,p.to,'haul-goods',{profit:0}))startNpcActivity(n,'wait','seek-chance',60);return;
    }
  }
  if(npcContractStep(n)&&(n.npcActivity||s.v===6&&npcWorkRequested(n)))return;
  if(s.v===6&&npcWorkRequested(n))return;
  if(securityEnabled()&&startNpcSecurity(n,'guard'))return;
  if(banditSearchEnabled()&&n.role==='mercenary'&&startNpcActiveBanditSearch(n))return;
  if(securityEnabled()&&startNpcSecurity(n,'patrol'))return;
  if(npcPrepareProvisionIncome(n))return;
  if(banditHuntEnabled()&&n.role==='mercenary'&&startNpcBanditExpedition(n))return;
  if(npcCraftDecision(n))return;
  if((banditHuntEnabled()||!(n.role==='mercenary'&&s.towns[n.loc].danger>0))&&startNpcExpedition(n,'explore'))return;
  if(n.role!=='hunter'&&npcMaterialDecision(n))return;
  if(n.role==='merchant'&&CONFIG.personTrade.enabled){
    npcPersonalMerchant(n);
    if(n.npcActivity||s.v===6&&npcWorkRequested(n))return;
    // A market transaction is instant, but a new autonomous decision cannot be.
    if(playerWorkAvailable(n.loc,n)&&n.gold<personReserve(n)+price(n.loc,0)*2){if(startNpcActivity(n,'work','earn-travel')||s.v!==6)return;}
  }else if(n.role==='hunter'){
    if(n.cargo[1])npcSellHerbs(n);
    if(!n.cargo[1]&&s.towns[n.loc].stock[1]<marketCap(1,n.loc)&&(startNpcActivity(n,'herb','sell-herb')||startNpcExpedition(n,'herb')))return;
    if(npcMaterialDecision(n))return;
    if(n.cargo[1]||s.towns[n.loc].stock[1]>=marketCap(1,n.loc)||gatherRulesEnabled()){const a=adj(n.loc);startNpcTravel(n,a[rand(0,a.length-1)],'seek-herb-market');return;}
  }else if(n.role==='mercenary'){
    if(!banditHuntEnabled()&&s.towns[n.loc].danger>0){prepareNpcGear(n,'attack');prepareNpcGear(n,'defend');startNpcActivity(n,'hunt','clear-bandits',lifeConfig.huntMinutes);return;}
    const a=adj(n.loc);if(rng()<CONFIG.npc.patrolMoveChance){startNpcTravel(n,a[rand(0,a.length-1)],'patrol');return;}
  }
  startNpcActivity(n,'wait','seek-chance',60);
}
// Cutting wood and mining, only when it pays better than this town's own work. People go by the
// prices here and the usual price elsewhere, and only to places they have seen themselves.
const MATERIAL_ACTIONS={wood:'cut-wood',iron:'mine-iron'};
function npcMaterialSite(id){return WOOD_GOODS?({woodland:'wood','abandoned-mine':'iron'})[id]??null:null;}
function materialTripMinutes(kind){return lifeConfig.duration[kind]*CONFIG.materialWork.tripUnits;}
function npcMaterialFree(n){
  return WOOD_GOODS&&n.role!=='merchant'&&!n.npcLocal&&!n.personTradeRoute&&!contractActorHeld(n.id)&&!npcPublicDelivery(s,n.id)&&
    !personalQuests().some(q=>q.carrier===n.id)&&n.stamina>=lifeConfig.npcRestBelow&&personalFood(n)>=lifeConfig.npcBuyBelow;
}
// What selling this many would bring: at the real price here, or from the usual stock of another town.
function npcMaterialValue(kind,town,qty,here){
  const g=goodIds.indexOf(kind),stock=here?s.towns[town].stock[g]:marketTarget(town,g);let sum=0;
  for(let k=0;k<qty&&stock+k<marketCap(g,town);k++)sum+=Math.max(1,price(town,g,stock+k)-CONFIG.market.spread);
  return sum;
}
function npcMaterialDecision(n){
  if(!npcMaterialFree(n))return false;
  const wage=payableWorkSlots(n.loc,n)>0?workWage(n.loc,n)/2:0,units=CONFIG.materialWork.tripUnits,here='town-'+n.loc;
  // Beside the town: one piece at a time, while there is plenty.
  if(gatherSelection(s,n,'wood')&&resourceCondition(s,here+':wood')==='available'&&Math.max(npcMaterialValue('wood',n.loc,1,true),npcBarrelRate(n))>wage&&startNpcActivity(n,'wood',MATERIAL_ACTIONS.wood))return true;
  const options=[],near=npcLocalCandidates(n,here,'wood').find(x=>x.known);
  if(near){
    const minutes=npcLocalRouteEstimate(n,here,near.route.links).minutes*2+materialTripMinutes('wood');
    options.push({rate:npcMaterialValue('wood',n.loc,units,true)*60/minutes,go:()=>startNpcExpedition(n,'wood')});
  }
  // On the way to the next town, stopping at a known place. Visitors stay near the town.
  if(!isVisitor(n))for(const l of localLinks){
    const e=npcRoadDetourEndpoint(l.id),kind=e&&npcMaterialSite(e.site.placeId);
    if(!kind||!n.placeKnowledge.routes.includes(l.id)||!npcObservedOpportunity(n,e.site.placeId,kind))continue;
    const road=roadById(e.anchor.roadId);if(![road.a,road.b].includes(n.loc))continue;
    const to=road.a===n.loc?road.b:road.a,trip=npcTravelChoice(n,to,MATERIAL_ACTIONS[kind],{mode:'steady'});
    if(trip)options.push({rate:npcMaterialValue(kind,to,units,false)*60/(trip.minutes+2*l.length+materialTripMinutes(kind)),go:()=>startNpcTravel(n,to,MATERIAL_ACTIONS[kind],{mode:'steady'})});
  }
  options.sort((a,b)=>b.rate-a.rate);
  return !!options.length&&options[0].rate>wage&&options[0].go();
}
// A traveller passing a known place turns off when it pays better than ordinary work at the destination.
function npcMaterialDetour(n,a,l,e){
  if(!npcMaterialFree(n)||isVisitor(n)||a.kind!=='travel'||a.road.mode==='carriage'||a.goal===NPC_SUPPLY_GOAL||a.goal===BANDIT_SEARCH_GOAL||securityEnabled()&&securityJob(s,n))return null;
  const kind=npcMaterialSite(e.site.placeId);
  if(!kind||!n.placeKnowledge.routes.includes(l.id)||!npcObservedOpportunity(n,e.site.placeId,kind))return null;
  return npcMaterialValue(kind,a.to,CONFIG.materialWork.tripUnits,false)*60/(2*l.length+materialTripMinutes(kind))>baseTownWorkWage(goodBasePrice(a.to,0))/2?kind:null;
}
// Waiting is a real activity: unchanged hunger is not a new interruption.
function npcWaitNeedsReview(n){
  const a=n.npcActivity;
  if(a?.kind!=='wait')return false;
  if(s.v===6&&a.goal==='await-work')return false;
  if(n.stamina<lifeConfig.npcRestBelow)return true;
  if(n.npcLocal||!CONFIG.life.enabled)return false;
  if(a.goal!=='await-provision')return n.satiety===0&&!personalFood(n);
  // A travel-budget wait can also occur with adequate local provisions.
  // Do not restart it merely because that unchanged balance is above the threshold.
  if(personalFood(n)>=lifeConfig.npcBuyBelow)return false;
  if(playerWorkAvailable(n.loc,n))return true;
  const target=gatherRulesEnabled()?gatherSelection(s,n,'food'):null;
  return !gatherRulesEnabled()||!!(target&&resourceStock(s,target.id))||
    (s.towns[n.loc].stock[0]>0&&n.gold>=price(n.loc,0));
}
// Use a deterministic, actually reached point on the current road. One batch
// per survival leg; known/visible site detours still have first refusal.
function npcRoadSupplyPoint(n,a){
  if(a?.goal!==NPC_SUPPLY_GOAL||!npcRoadDetourEligible(n,a)||!resourceById(a.road.roadId+':food'))return null;
  return Math.floor(roadById(a.road.roadId).length/2);
}
function npcRoadSupplyNode(n,a){
  const point=npcRoadSupplyPoint(n,a);
  if(point===null)return Infinity;
  const p=a.road,d=(point-p.distance)*p.direction;
  const speed=roadRates(p,n.stamina*ROAD_STAMINA_UNIT+p.staminaRemainder,...actorRoadStats(n)).speed;
  return d>0&&speed?Math.max(1,Math.ceil(d/speed)):Infinity;
}
function npcReachedRoadSupply(n,a,next){
  const point=npcRoadSupplyPoint(n,a),p=a.road;
  return point!==null&&(point-p.distance)*p.direction>0&&(next.distance-point)*p.direction>=0?point:null;
}
function startNpcRoadGather(n){
  const a=n.npcActivity,point=npcRoadSupplyPoint(n,a);
  if(point===null||a.road.distance!==point)return false;
  a.supplyChecked=true;
  const id=a.road.roadId+':food';observeKnownResource(s,n,id);
  if(!resourceStock(s,id)||n.stamina<lifeConfig.npcRestBelow)return false;
  const rate=resourceEfficiency(s,id,Math.floor(lifeEfficiency(n.stamina)/2));
  const minutes=Math.ceil(lifeConfig.duration.food*100/rate);
  if(isVisitor(n)&&s.worldMinute+minutes+roadEstimate(a.road,Math.max(0,n.stamina+minutes*lifeConfig.staminaRate.food),...actorRoadStats(n)).minutes>=n.visitorUntil*MINUTES_PER_DAY)return false;
  const roadStop={to:a.to,road:{...a.road}};
  resetNpcLocationProduction(n);n.npcProgress.foodPurpose='personal';n.npcProgress.foodTarget=id;
  prepareNpcGear(n,'food');
  n.npcActivity={kind:'food',goal:NPC_SUPPLY_GOAL,loc:n.loc,startMinute:s.worldMinute,resourceId:id,roadStop};
  n.action={id:'gather-road-food'};log('journal.road-forage',{who:n});return true;
}
function resumeNpcRoadGather(n,a){
  const {to,road}=a.roadStop;
  resetNpcLocationProduction(n);
  n.npcActivity={kind:'travel',goal:NPC_SUPPLY_GOAL,loc:n.loc,to,road,startMinute:s.worldMinute,endMinute:s.worldMinute+roadEstimate(road,n.stamina,...actorRoadStats(n)).minutes,supplyChecked:true};
  n.action={id:'travel-resume'};
}
function npcLifeGatherRate(n,a){return gatherRate(s,n,a.kind,a.roadStop?Math.floor(lifeEfficiency(n.stamina)/2):lifeEfficiency(n.stamina),a);}
// All candidates reaching this decision node compete before any work time.
// Exact D100 ties are all-or-none, never resolved by PC or iteration order.
function admitWorkRequests(requests){
  const awarded=new Set(),ordered=requests.slice().sort((a,b)=>a.actor.id-b.actor.id);
  for(const loc of new Set(ordered.map(x=>x.actor.loc))){
    const group=ordered.filter(x=>x.actor.loc===loc).map(x=>({...x,score:abilityScore(x.actor,'work'),roll:0}));
    for(const x of group)if(group.filter(y=>y.score===x.score).length>1)x.roll=rand(1,100);
    group.sort((a,b)=>b.score-a.score||b.roll-a.roll);
    for(let i=0;i<group.length;){
      let j=i+1;while(j<group.length&&group[j].score===group[i].score&&group[j].roll===group[i].roll)j++;
      const booked=[];
      for(const x of group.slice(i,j)){
        if(!reserveTownWork(s,x.actor,workWage(loc,x.actor),workActivityBonus(x.actor)))break;
        booked.push(x);
      }
      if(booked.length!==j-i){
        for(const x of booked)if(!releaseUnstartedTownWork(s,x.actor))throw Error('work tie rollback failed');
        if(j-i>1){log('journal.hiring-tie',{},'world');break;}
      }else for(const x of booked)awarded.add(x.actor.id);
      i=j;
    }
  }
  return awarded;
}
function prepareNpcActivities(playerRequest=false){
  if(!minuteNpcEnabled()||s.dead)return;
  if(s.v===6&&s.npcs.some(n=>isVisitor(n)&&s.day>=n.visitorUntil&&!contractActorHeld(n.id)))expireVisitors();
  if(s.v===6)pendingWorkRequests=playerRequest?[{actor:s.player,goal:'work'}]:[];
  for(const n of s.npcs.slice().sort((a,b)=>a.id-b.id)){
    if(n.npcActivity?.kind==='work'&&!playerWorkAvailable(n.loc,n)){delete n.npcActivity;n.npcProgress.work=0;}
    if(gatherRulesEnabled()&&isGatherKind(n.npcActivity?.kind)&&!resourceStock(s,n.npcActivity.resourceId)){const a=n.npcActivity;observeKnownResource(s,n,a.resourceId);n.npcProgress[a.kind]=0;if(a.roadStop)resumeNpcRoadGather(n,a);else delete n.npcActivity;}
    if(n.npcActivity?.kind==='hunt'&&!banditHuntEnabled()&&s.towns[n.loc].danger===0)delete n.npcActivity;
    if(npcWaitNeedsReview(n))delete n.npcActivity;
    if(n.npcActivity&&n.satiety===0&&!personalFood(n)&&!['food','work','rest','travel','localTravel','wait'].includes(n.npcActivity.kind)){if(securityEnabled())finishSecurity(n);delete n.npcActivity;}
    if(n.npcActivity?.kind==='travel'&&!startNpcRoadDetour(n))startNpcRoadGather(n);
    if(!n.npcActivity)chooseNpcActivity(n);
  }
  if(s.v===6){
    if(s.npcs.some(n=>isVisitor(n)&&s.day>=n.visitorUntil&&!contractActorHeld(n.id)))expireVisitors();
    const requests=pendingWorkRequests.filter(x=>x.actor===s.player||s.npcs.includes(x.actor));pendingWorkRequests=null;
    const awarded=admitWorkRequests(requests);
    rejectedWorkRequests=new Set(requests.filter(x=>!awarded.has(x.actor.id)).map(x=>x.actor.id));
    try{
      for(const x of requests){
        const n=x.actor;if(n===s.player)continue;
        if(awarded.has(n.id)){
          if(!startNpcActivity(n,'work',x.goal))throw Error('funded NPC admission failed');
        }else if(personalFood(n)>=lifeConfig.npcBuyBelow||
            !startNpcActivity(n,'food','provision')&&!startNpcExpedition(n,'food')&&!npcSurvivalTravel(n)){
          if(!n.npcActivity)startNpcActivity(n,'wait','await-work',60);
        }
      }
    }finally{rejectedWorkRequests=null;}
  }
  for(const n of s.npcs)npcMeal(n);
}
function npcProductionNode(n,kind){
  const e=npcLifeGatherRate(n,n.npcActivity),q=n.npcProgress,tool=npcTool(n,kind),practice=kind==='work'?'workPractice':'gatherPractice';
  if(!e)return Infinity;
  return Math.min(Math.ceil((lifeConfig.duration[kind]*100-q[kind])/e),Math.ceil((lifeConfig.practiceUnits-q[practice])/e),tool?Math.ceil((lifeConfig.practiceUnits-(tool.lifeWearUnits??0))/e):Infinity);
}
function nextNpcLifeNode(){
  let next=Infinity;
  for(const n of s.npcs){
    const a=n.npcActivity;if(!a)continue;
    const rate=lifeConfig.staminaRate[a.kind]??0;
    next=Math.min(next,a.kind==='travel'?explorationTravelNode(n,a.road):a.kind==='localTravel'?explorationTravelNode(n,n.npcLocal.path,localLinkById(n.npcLocal.path.roadId)):explorationTimeNode(n,a.kind));
    if(n.satiety<=lifeConfig.mealAt&&personalFood(n)>0)next=Math.min(next,1);
    else if(n.satiety>lifeConfig.mealAt)next=Math.min(next,Math.ceil((n.satiety-lifeConfig.mealAt)/lifeConfig.hungerPerMinute));
    else if(n.satiety>0)next=Math.min(next,Math.ceil(n.satiety/lifeConfig.hungerPerMinute));
    if(isProduction(a.kind)){
      next=Math.min(next,isCraft(a.kind)?Math.min(craftNode(n,lifeEfficiency(n.stamina)),isComplex(a.kind)?rentLeft(n,a.kind):Infinity):npcProductionNode(n,a.kind));
      if(rate<0){
        const st=n.stamina,loss=-rate;
        if(st>=3000)next=Math.min(next,Math.floor((st-3000)/loss)+1);
        else if(st>=1500)next=Math.min(next,Math.floor((st-1500)/loss)+1);
        else if(st>0)next=Math.min(next,Math.ceil(st/loss));
      }
    }else if(a.kind==='travel')next=Math.min(next,roadNextSegment(a.road,n.stamina,...actorRoadStats(n)).minutes,roadPracticeNode(n,a.road),npcRoadEntranceNode(n,a),npcRoadSupplyNode(n,a),npcBanditRiskNode(n,a));
    else if(a.kind==='localTravel')next=Math.min(next,localTravelStep(n.npcLocal.path,n.stamina,...actorRoadStats(n)).minutes,roadPracticeNode(n,n.npcLocal.path));
    else{
      next=Math.min(next,a.endMinute-s.worldMinute);
      // Crossing the strict rest threshold is a shared-clock event in its own right.
      if(a.kind==='wait'&&rate<0&&n.stamina>=lifeConfig.npcRestBelow)
        next=Math.min(next,Math.floor((n.stamina-lifeConfig.npcRestBelow)/(-rate))+1);
    }
  }
  return next;
}
function advanceNpcNeeds(step){
  return s.npcs.slice().sort((a,b)=>a.id-b.id).filter(n=>n.npcActivity).map(n=>{
    const a=n.npcActivity,e=npcLifeGatherRate(n,a);
    n.satiety=Math.max(0,n.satiety-step*lifeConfig.hungerPerMinute);
    if(a.kind==='travel'){
      const x=roadNextSegment(a.road,n.stamina,...actorRoadStats(n),step);
      if(x.minutes!==step)throw Error('NPC 道路節點不一致');
      const entry=npcReachedRoadEntrance(n,a,x.position),supply=npcReachedRoadSupply(n,a,x.position);
      const points=[entry?.anchor.distance,supply].filter(Number.isSafeInteger).sort((a0,b0)=>Math.abs(a0-a.road.distance)-Math.abs(b0-a.road.distance));
      if(points.length){x.distance=Math.abs(points[0]-a.road.distance);x.position.distance=points[0];}
      settleExplorationTravel(n,a.road,x.position,x.distance);
      a.road=x.position;n.stamina=x.stamina;
      const encountered=settleNpcBanditRisk(n,a,x.distance);
      const grew=settleRoadPractice(n,x.walkingMinutes);
      if(grew||points.length||encountered)a.endMinute=s.worldMinute+roadEstimate(a.road,n.stamina,...actorRoadStats(n)).minutes;
    }else if(a.kind==='localTravel'){
      const p=n.npcLocal.path,x=localTravelStep(p,n.stamina,...actorRoadStats(n),step);
      if(x.minutes!==step)throw Error('NPC 通路結算節點不一致');
      settleExplorationTravel(n,p,x.position,x.distance);n.npcLocal.path=x.position;n.stamina=x.stamina;
      if(settleRoadPractice(n,x.walkingMinutes))a.endMinute=s.worldMinute+localEstimate(x.position,n.stamina,actorRoadStats(n)).minutes;
    }else n.stamina=clamp(n.stamina+(lifeConfig.staminaRate[a.kind]??0)*step,0,6000);
    if(a.kind!=='travel'&&a.kind!=='localTravel')settleExplorationTime(n,a.kind,step);
    npcMeal(n);return {n,a,units:step*e};
  });
}
// Resolve simultaneous last work opportunities before any stock or wage is settled.
function sharedWorkResults(steps,step,playerEfficiency){
  if(s.v===6)return new Map();
  const contenders=steps.filter(({n,a,units})=>a.kind==='work'&&n.npcProgress.work+units>=lifeConfig.duration.work*100).map(x=>x.n);
  if(!s.dead&&s.playerActivity?.kind==='work'&&s.player.lifeProgress.work+step*playerEfficiency>=lifeConfig.duration.work*100)contenders.push(s.player);
  const result=new Map();
  for(const loc of new Set(contenders.map(n=>n.loc))){
    const group=contenders.filter(n=>n.loc===loc).sort((a,b)=>a.id-b.id),slots=townWorkSlots(loc);
    if(group.length<=slots){for(const n of group)result.set(n.id,workWage(loc,n));continue;}
    const ranked=group.map(n=>({n,score:abilityScore(n,'work'),roll:0}));
    for(const a of ranked)if(ranked.filter(b=>b.score===a.score).length>1)a.roll=rand(1,100);
    ranked.sort((a,b)=>b.score-a.score||b.roll-a.roll);
    let cutoff=slots;
    if(cutoff>0&&cutoff<ranked.length&&ranked[cutoff-1].score===ranked[cutoff].score&&ranked[cutoff-1].roll===ranked[cutoff].roll){
      const tie=ranked[cutoff];while(cutoff>0&&ranked[cutoff-1].score===tie.score&&ranked[cutoff-1].roll===tie.roll)cutoff--;
      log('journal.work-tie',{},'world');
    }
    for(let i=0;i<ranked.length;i++){const n=ranked[i].n;result.set(n.id,i<cutoff?workWage(loc,n):null);}
  }
  return result;
}
function npcProduce(n,a,units,work,gather){
  if(s.v===6&&a.kind==='work'){
    const result=workActivityStep(n,units);if(n.npcDayKind!=='hunt')n.npcDayKind='labor';
    if(result.toolBroken&&!result.completed)closeWorkActivity(n);
    return result.completed||result.toolBroken;
  }
  const k=a.kind,q=n.npcProgress,limit=lifeConfig.duration[k]*100,practice=k==='work'?'workPractice':'gatherPractice',tool=npcTool(n,k);
  const denied=k==='work'&&work?.has(n.id)&&work.get(n.id)===null;
  q[k]+=units;q[practice]+=units;
  const claim=gather?.get(n.id);
  let completed=false,workType=null,unpaid=false;
  const give=qty=>{
    if(k==='food'&&a.goal!=='contract'){if(Number.isSafeInteger(personalFood(n)+qty))n.food=personalFood(n)+qty;}
    else{const g=goodIds.indexOf(k);if(Number.isSafeInteger(n.cargo[g]+qty))n.cargo[g]+=qty;}
  };
  if(q[k]>=limit){
    q[k]-=limit;completed=true;
    if(k==='work'){
      const wage=work?.get(n.id)??workWage(n.loc,n);
      const type=!denied?settleFundedTownWork(n.loc,n,wage):null;workType=type;
      if(type){log(type==='service'?'journal.service-done':'journal.work-paid',{who:n,wage});}
      else{q.work=0;unpaid=true;}
    }else{
      const bonus=gatherAbilityExtra(n,k,q);const qty=claim?claim.baseGranted:1+bonus;if(k==='herb'&&bonus&&qty>1)q.herbAbilityDay=s.day;if(qty){give(qty);logGathered(n,k,qty);gatherMaterials(n,claim);}
    }
  }
  if(q[practice]>=lifeConfig.practiceUnits){q[practice]-=lifeConfig.practiceUnits;trainAbility(n,k);}
  if(tool){
    tool.lifeWearUnits=(tool.lifeWearUnits??0)+units;
    if(tool.lifeWearUnits>=lifeConfig.practiceUnits){
      tool.lifeWearUnits-=lifeConfig.practiceUnits;
      const bonus=gatherToolBonus(tool,k);
      if(k==='work'){if(!denied&&(s.v!==6||!unpaid)&&!settleWorkToolBonus(n.loc,n,bonus,workType)&&s.v===6)completed=true;}
      else if(!claim||claim.toolGranted)give(claim?claim.toolGranted:bonus);
      gearWear(n,k);if(tool.durability===0)completed=true;
    }
  }
  if(n.npcDayKind!=='hunt')n.npcDayKind='labor';
  if(claim&&resourceStock(s,claim.id)===0){q[k]=0;completed=true;}
  return completed;
}
function settleNpcActivities(steps,work,gather){
  for(const {n,a,units} of steps){
    if(!s.npcs.includes(n)||n.npcActivity!==a)continue;
    let complete=false;
    if(LIFE_PRODUCTION.includes(a.kind))complete=npcProduce(n,a,units,work,gather);
    else if(isCraft(a.kind)){complete=craftStep(n,units)>0||isComplex(a.kind)&&!rentalHere(n,a.kind);if(n.npcDayKind!=='hunt')n.npcDayKind='labor';}
    else if(a.kind==='travel'?roadRemaining(a.road)===0:a.kind==='localTravel'?localRemaining(n.npcLocal.path)===0:s.worldMinute>=a.endMinute){
      complete=true;
      if(securityEnabled())finishSecurity(n,true);
      if(garrisonEnabled())finishGarrisonShift(n,a,true);
      if(a.kind==='travel'){
        const from=n.loc;n.loc=a.to;observePlace(s,n,'town-'+a.to);resetNpcLocationProduction(n);n.action={id:'arrive',town:'town-'+n.loc};
        delete n.npcActivity;delete n.banditRoadRisk;contractIssuerMoved(n,from);log('journal.person-arrived',{who:n,town:townId(n.loc)});if(s.v===6)finishNpcPublicDelivery(n);
      }else if(a.kind==='localTravel'){
        settleNpcLocalArrival(n);
      }else if(a.kind==='explore'){
        const l=n.npcLocal;if(l&&!l.surveyed.includes(l.placeId))l.surveyed.push(l.placeId);
      }else if(a.kind==='hunt'){
        n.npcDayKind='hunt';
        const t=s.towns[n.loc],g=banditEnabled()&&!banditHuntEnabled()?banditTarget(s,banditTownGroups(s,n.loc)):null;
        if(banditHuntEnabled()){resolveNpcBanditHunt(n,a);if(banditSearchEnabled()&&n.npcLocal?.banditSearch)n.npcLocal.returning=true;}
        else if(t.danger>0&&(!banditEnabled()||g)&&rng()<mercChance(n)&&(s.v!==6||townOperatingBudget(n.loc).defense>=CONFIG.npc.mercIncome)&&settleTownCash(s,n.loc,n,'background',false,CONFIG.npc.mercIncome)){if(g){if(!loseBanditStrength(s,g.id))throw Error('missing NPC group');}else t.danger--;n.wins++;trainAbility(n,'attack');trainAbility(n,'defend');gearWear(n,'attack');gearWear(n,'defend');equipmentDrop(n);log('journal.bandits-cleared',{who:n,town:townId(n.loc)});}
      }
    }
    if(complete){if(n.npcActivity===a){if(a.roadStop)resumeNpcRoadGather(n,a);else delete n.npcActivity;}npcMeal(n);if(a.goal==='contract'||a.goal==='personal-quest'){const q=personalQuests().find(q=>q.carrier===n.id);if(q&&finishContract(q,n)&&s.v===6&&a.kind==='food'&&a.goal==='contract')contractFoodSurplus(n);}}
  }
  refreshPersonContracts();
  if(s.v===6&&s.npcs.some(n=>isVisitor(n)&&s.day>=n.visitorUntil&&!contractActorHeld(n.id)))expireVisitors();
}
