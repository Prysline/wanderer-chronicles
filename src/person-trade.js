// v0.3-A first delivery. Demand and quotes are read-only until a successful settlement.
function personPair(a,b){
  return !!(CONFIG.personTrade.enabled&&s&&!s.dead&&a&&b&&a!==b&&(sameTownPosition(s,a,b)||sameSitePosition(s,a,b)||openRoadPair(a,b))&&
    (a===s.player||s.npcs.includes(a))&&(b===s.player||s.npcs.includes(b))&&
    (!(a===s.player||b===s.player)||(!s.battle&&(!s.playerActivity||roadOfferProbe))));
}
function personNpcCanAct(n){
  return s.npcs.includes(n)&&!npcInTransit(n)&&(minuteNpcEnabled()||!isVisitor(n)||s.day>n.visitorUntil-CONFIG.visitor.stayDays);
}
// Site provisioning may use a physically present NPC without granting town-only actions.
function personNpcCanTrade(n){return personNpcCanAct(n)||minuteNpcEnabled()&&s.npcs.includes(n)&&!!n.npcLocal?.placeId;}
function personPartners(n){
  return s.npcs.filter(p=>personPair(n,p)&&personNpcCanTrade(p)).sort((a,b)=>a.id-b.id);
}
function personReserve(n,food=minuteNpcEnabled()?3:CONFIG.personTrade.reserveFood){
  return Math.max(0,food-personalFood(n))*price(roadQuoteTown(n),0);
}
function personHerbNeed(n){
  return Number.isSafeInteger(n.herbNeedDay)&&n.herbNeedDay<=s.day&&(minuteNpcEnabled()||s.day-n.herbNeedDay<=CONFIG.personTrade.herbNeedDays);
}
function personWantedGear(n){
  return n.action.id==='gather-food'?['huntingKnife']:
    n.action.id==='work'?['workTool']:
    n.role==='mercenary'?['sword','armor']:n.role==='hunter'?['herbKnife']:[];
}
// v6 demand observations are derived, never saved or cached. A shortage is
// not an order, willingness to pay, or guaranteed sale. Actor wallets already
// exclude transferred escrow; never subtract it again or count future wages.
function personSpendingCapacity(n,unitPrice,reserve=0){
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  if(!n||!integer(n.gold)||!integer(reserve)||!integer(unitPrice)||unitPrice===0)return null;
  const spendable=Math.max(0,n.gold-reserve);
  return {wallet:n.gold,reserve,spendable,unitPrice,affordableUnits:Math.floor(spendable/unitPrice)};
}
function personFoodDemand(n){
  if(!n||n===s.player||!s.npcs.includes(n)||!CONFIG.life.enabled)return null;
  const held=personalFood(n),target=npcFoodReserve(),missing=Math.max(0,target-held),
    reorderAt=minuteNpcEnabled()?lifeConfig.npcBuyBelow:CONFIG.survival.dailyFood;
  const dueMinutes=minuteNpcEnabled()?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,
    Math.ceil((n.satiety-lifeConfig.mealAt+held*lifeConfig.mealGain)/lifeConfig.hungerPerMinute))):null;
  const nextDayMissing=minuteNpcEnabled()?Math.max(0,roadMeals(n.satiety,MINUTES_PER_DAY)-held):null;
  const open=personalQuests().some(q=>q.issuer===n.id&&q.kind==='food'&&q.carrier===null&&q.until>=s.day);
  const accepted=personalQuests().some(q=>q.issuer===n.id&&q.kind==='food'&&q.carrier!==null&&q.escrow===q.reward&&q.until>=s.day);
  const pending=accepted?Math.min(1,missing):0;
  return {held,target,missing,reorderAt,needsRestock:held<reorderAt,dueMinutes,nextDayMissing,
    urgent:minuteNpcEnabled()?dueMinutes===0:held===0,openOrder:open,pending,
    uncommitted:missing-pending};
}
function personHerbDemand(n){
  if(!n||n===s.player||!s.npcs.includes(n)||!CONFIG.life.enabled||!personHerbNeed(n))return null;
  // Current NPC system records a herb-use need, not an injury severity or HP.
  return {missing:1,sinceDay:n.herbNeedDay,waitingDays:s.day-n.herbNeedDay,
    reserve:personReserve(n,minuteNpcEnabled()?3:CONFIG.survival.dailyFood)};
}
function personGearDemand(n,type){
  if(!n||n===s.player||!s.npcs.includes(n)||!CONFIG.equipment.enabled||!personWantedGear(n).includes(type))return null;
  const item=bestOwned(gearActorView(n),type)[0],threshold=CONFIG.equipment.npcRepairAt,
    reserve=personReserve(n),needsReplacement=!item||item.durability<=threshold;
  const repairCost=item?Equipment.repairPrice(item,s,n):null;
  const repairPossible=!!item&&item.maxDurability-CONFIG.equipment.repairLoss>item.durability;
  return {type,ownedId:item?.id??null,durability:item?.durability??null,needsReplacement,reserve,
    repairCost,repairPossible,repairAffordable:repairPossible&&n.gold-repairCost>=reserve,
    tradeMin:item?item.durability+CONFIG.equipment.repairLoss:0,
    procurementMin:Math.max(threshold,item?item.durability+CONFIG.equipment.repairLoss:0)};
}
// Hypothetical fixed-quote purchasing power, not a sales promise. No PC
// purchase intent is inferred. Pending delivery is counted separately from
// physical shortage and the remaining uncommitted market opportunity.
function personFoodOfferDemand(n,unitPrice){
  const need=personFoodDemand(n),budget=personSpendingCapacity(n,unitPrice);
  if(!need||!budget)return null;
  return {...need,...budget,affordable:Math.min(need.missing,budget.affordableUnits),
    uncommittedAffordable:Math.min(need.uncommitted,budget.affordableUnits)};
}
// A current-town observation, not remote merchant knowledge. Exclude actors
// on roads, local sites and expired visitors with held contracts. Each
// wallet is used once in this food-only aggregate; do not sum across goods.
function townFoodDemand(i,unitPrice=null){
  if(!Number.isSafeInteger(i)||i<0||i>=towns.length)return null;
  unitPrice=unitPrice??price(i,0);
  if(!Number.isSafeInteger(unitPrice)||unitPrice<1)return null;
  const empty=()=>({people:0,shortPeople:0,urgentPeople:0,missing:0,pending:0,affordable:0,uncommittedAffordable:0});
  const residents=empty(),visitors=empty();
  for(const n of s.npcs){
    if(n.loc!==i||!workTownPosition(s,n)||isVisitor(n)&&s.day>=n.visitorUntil)continue;
    const d=personFoodOfferDemand(n,unitPrice);if(!d)continue;
    const group=isVisitor(n)?visitors:residents;group.people++;
    if(d.missing)group.shortPeople++;
    if(d.urgent)group.urgentPeople++;
    for(const k of ['missing','pending','affordable','uncommittedAffordable'])group[k]+=d[k];
  }
  const total=empty();for(const k of Object.keys(total))total[k]=residents[k]+visitors[k];
  return {town:i,observedAt:s.worldMinute,unitPrice,marketStock:s.towns[i].stock[0],residents,visitors,total};
}
// The local quote envelope is tied to market stock, not RNG. After a market purchase,
// the cap uses the price before that unit was removed. No personal bid exceeds it;
// no personal ask is below the maximum immediate market resale or another personal bid.
function personGoodBand(loc,g){
  const upper=price(loc,g,s.towns[loc].stock[g]+1);
  return {upper,lower:Math.max(1,upper-1)};
}
// What people use a good for themselves; any other good is only merchandise.
function personalUse(g){return ['food','herb'].includes(goodIds[g])?goodIds[g]:null;}
function personGoodCount(n,g,source){
  if(n===s.player)return source==='personal'?n[inventory(g)]:0;
  // Crafted goods go to towns, not from person to person.
  if(source==='cargo'&&isCraft(goodIds[g]))return 0;
  if(source==='cargo')return n.personTradeRoute||npcPublicDelivery(s,n.id)?0:n.cargo[g];
  if(source==='food'&&g===0)return Math.max(0,personalFood(n)-npcFoodReserve());
  return 0;
}
function personGoodSources(n,g){
  return (n===s.player?['personal']:g===0?['food','cargo']:['cargo']).filter(k=>personGoodCount(n,g,k)>0);
}
// v6 provisional marginal-unit quotes. The market price is a reference,
// not a global price cap. A real town alternative requires location, stock
// or receiving capacity, and cash. No remote price knowledge is added here.
// Historical cargo acquisition costs are not yet tracked: replacement and
// resale references are opportunity costs, not accounting profit.
function personGoodMarket(n,g){
  const loc=roadQuoteTown(n),ref=price(loc,g),inTown=workTownPosition(s,n);
  return {loc,ref,inTown,canBuy:inTown&&s.towns[loc].stock[g]>0};
}
function personGoodResale(n,g){
  const m=personGoodMarket(n,g);
  if(!m.inTown||s.towns[m.loc].stock[g]>=reservedMarketCapacity(s,m.loc,g,marketCap(g,m.loc)))return 0;
  const value=n===s.player?sellPrice(m.loc,g):salePriceFor(n,m.loc,g);
  const normal=townCashAvailable(s,m.loc,n,'market',false,value)?value:0;
  const q=publicPurchaseQuote(m.loc,g);
  return q?.qty>0?Math.max(normal,q.unitPrice):normal;
}
function personGoodSellerTerms(n,g,source,qty=personGoodCount(n,g,source)){
  const m=personGoodMarket(n,g),spread=CONFIG.market.spread,
    surplus=qty>CONFIG.personTrade.surplusFood,alternative=personGoodResale(n,g);
  // Protect the value of the final saleable unit; surplus stock can be
  // discounted. Existing personGoodCount still protects personal rations
  // and cargo committed to a trade route.
  let floor=Math.max(1,m.ref-(surplus?spread:1),alternative);
  if(!m.canBuy&&!surplus)floor=Math.max(floor,m.ref);
  const own=g===0?personFoodDemand(n):null;
  if(source==='cargo'&&own?.urgent)floor=Math.max(floor,m.ref);
  const ask=Math.max(floor,m.ref+(m.canBuy?0:Math.ceil(m.ref/4))-(surplus?1:0));
  return {reference:m.ref,alternative,qty,floor,ask};
}
function personGoodWillingness(n,g,purpose){
  const m=personGoodMarket(n,g);
  if(n===s.player)return null; // explicit player consent, not inferred intent
  if(g===0&&purpose==='food'){
    const d=personFoodDemand(n);if(!d?.missing)return 0;
    const premium=m.canBuy?0:d.urgent?Math.ceil(m.ref/2):d.nextDayMissing>0?Math.ceil(m.ref/4):0;
    return Math.max(1,m.ref+premium-(d.needsRestock?0:1));
  }
  if(g===1&&purpose==='herb'){
    const d=personHerbDemand(n);if(!d)return 0;
    return m.ref+(m.canBuy?0:Math.min(Math.ceil(m.ref/2),Math.max(1,d.waitingDays)));
  }
  // Commercial route choice and quantity remain the existing model. Cargo
  // bids must still pass the actual profitable-route test at the quoted cost.
  const b=personGoodBand(m.loc,g);
  return purpose==='cargo'?Math.max(1,b.lower-1):0;
}
function personGoodBidOffer(n,g,purpose){
  const willingness=personGoodWillingness(n,g,purpose);
  if(willingness===null)return 0;
  const reserve=purpose==='food'?0:purpose==='herb'?(personHerbDemand(n)?.reserve??0):CONFIG.life.enabled?personReserve(n):0;
  const budget=personSpendingCapacity(n,1,reserve);
  return Math.min(willingness,budget?.spendable??0);
}
function personGoodAsk(n,g,source){
  if(s.v===6)return personGoodSellerTerms(n,g,source).ask;
  const b=personGoodBand(roadQuoteTown(n),g);
  return personGoodCount(n,g,source)>CONFIG.personTrade.surplusFood?b.lower:b.upper;
}
function personGoodBid(n,g,purpose){
  if(s.v===6)return Math.max(1,personGoodWillingness(n,g,purpose)??0);
  const b=personGoodBand(roadQuoteTown(n),g);
  return (purpose==='food'&&personalFood(n)<CONFIG.survival.dailyFood||purpose==='herb')?b.lower:Math.max(1,b.lower-1);
}
// A merchant observes only the town actually visited. Observations are not
// orders or promises; expire after two days (trial horizon).
function merchantObserveMarket(n){
  if(s.v!==6||n.role!=='merchant'||!personNpcCanAct(n)||!n.placeKnowledge?.places['town-'+n.loc]?.visited)return null;
  const i=n.loc,t=s.towns[i],bids=goodIds.map(()=>[]);
  for(const p of personPartners(n)){
    if(!contractOpenActor(p))continue;
    for(const g of goodIds.keys()){
      const purpose=personalUse(g),bid=purpose?personGoodBidOffer(p,g,purpose):0;
      if(!bid)continue;
      const d=g===0?personFoodDemand(p):personHerbDemand(p);
      if(!d)continue;
      const qty=Math.min(g===0?d.uncommitted:1,Math.floor(Math.max(0,p.gold-(g===0?0:d.reserve))/bid));
      for(let k=0;k<qty;k++)bids[g].push(bid);
    }
  }
  for(const a of bids)a.sort((a,b)=>b-a);
  return (n.marketKnowledge??={})[i]={at:s.worldMinute,stock:t.stock.slice(),cash:s.economy.accounts[i].gold,bids,incoming:goodIds.map((_,g)=>reservedTownDelivery(s,i,g)+(g===0?reservedWorkCount(s,i,'production'):0))};
}
// Firsthand reports can be shared only during an actual local encounter.
// Preserve the source and original timestamp; no relay or freshness reset.
function merchantExchangeKnowledge(n){
  if(s.v!==6||n.role!=='merchant'||!workTownPosition(s,n)||!personNpcCanAct(n))return 0;
  let count=0;
  for(const peer of personPartners(n)){
    if(peer.role!=='merchant'||!sameTownPosition(s,n,peer)||!contractOpenActor(peer))continue;
    for(const [i,o] of Object.entries(peer.marketKnowledge??{})){
      if(o.observer!==undefined||s.worldMinute-o.at>2*MINUTES_PER_DAY||i===String(n.loc))continue;
      if((n.marketKnowledge?.[i]?.at??-1)>=o.at)continue;
      (n.marketKnowledge??={})[i]={at:o.at,stock:o.stock.slice(),cash:o.cash,bids:o.bids.map(a=>a.slice()),...(o.incoming?{incoming:o.incoming.slice()}:{}),observer:peer.id};count++;
    }
  }
  return count;
}
function validMerchantKnowledge(w,n){
  if(!Object.hasOwn(n,'marketKnowledge'))return true;
  const k=n.marketKnowledge,int=x=>Number.isSafeInteger(x)&&x>=0;
  return w.v===6&&k&&typeof k==='object'&&!Array.isArray(k)&&Object.keys(k).length<=towns.length&&
    Object.entries(k).every(([i,o])=>String(Number(i))===i&&int(Number(i))&&Number(i)<towns.length&&o&&
      (Object.hasOwn(o,'observer')?Object.keys(o).length===(o.incoming?6:5)&&int(o.observer)&&o.observer>0&&o.observer!==n.id&&o.observer<=w.nextCharacterId:Object.keys(o).length===(o.incoming?5:4)&&n.placeKnowledge?.places['town-'+i]?.visited===true)&&int(o.at)&&o.at<=w.worldMinute&&int(o.cash)&&Array.isArray(o.stock)&&o.stock.length===goodIds.length&&o.stock.every((x,g)=>int(x)&&x<=marketCap(g,Number(i),w))&&
      (!Object.hasOwn(o,'incoming')||Array.isArray(o.incoming)&&o.incoming.length===goodIds.length&&o.incoming.every((x,g)=>int(x)&&x+o.stock[g]<=marketCap(g,Number(i),w)))&&Array.isArray(o.bids)&&o.bids.length===goodIds.length&&o.bids.every(a=>Array.isArray(a)&&a.every((x,j)=>int(x)&&x>0&&x<=CONFIG.market.buyMax*2&&(!j||a[j-1]>=x))));
}
function merchantObservedSales(n,g,to){
  const o=n.marketKnowledge?.[to];if(!o||s.worldMinute-o.at>2*MINUTES_PER_DAY)return [];
  let stock=o.stock[g]+(o.incoming?.[g]??0),cash=o.cash;const sales=o.bids[g].slice();
  while(stock<marketTarget(to,g)){
    const value=Math.min(Math.max(CONFIG.market.sellMin,price(to,g,stock)-CONFIG.market.spread)+abilityBonus(n,'trade',CONFIG.ability.tradeStep,CONFIG.ability.tradeMax),Math.max(1,price(to,g,stock+1)-1));
    if(cash<value)break;cash-=value;stock++;sales.push(value);
  }
  return sales.sort((a,b)=>b-a);
}
// Build marginal offers from one good at a time. All private asks are
// quoted at this decision node, with declining seller stock; market prices
// rise per unit. Do not use a carrier's reserved goods or a hungry seller's
// food cargo. Limit enumeration to the forecast sales count.
function merchantSupplyOffers(n,g,limit,mixed){
  const i=n.loc,stock=s.towns[i].stock[g],offers=[];
  for(let k=0;k<Math.min(stock,limit);k++)offers.push({cost:price(i,g,stock-k),market:true,order:k});
  if(mixed)for(const seller of personPartners(n)){
    if(!sameTownPosition(s,n,seller)||!contractOpenActor(seller)||contractActorHeld(seller.id))continue;
    if(g===0&&personFoodDemand(seller)?.needsRestock)continue;
    for(const source of personGoodSources(seller,g)){
      const qty=personGoodCount(seller,g,source);
      for(let k=0;k<Math.min(qty,limit);k++)offers.push({cost:personGoodSellerTerms(seller,g,source,qty-k).ask,seller,source,order:k});
    }
  }
  return offers.sort((a,b)=>a.cost-b.cost||Number(!a.market)-Number(!b.market)||(a.seller?.id??0)-(b.seller?.id??0)||a.order-b.order);
}
// One atomic gross transfer after all prices and supply have been selected.
// Cost lots mirror the actual payment amounts; no partial loss of cash.
function merchantPurchaseBatch(n,p){
  if(!p?.sources?.length||n.cargo.some(Boolean)||n.personTradeRoute||contractActorHeld(n.id)||n.gold-p.cost<p.reserve)return false;
  const i=n.loc,g=p.g,stock=s.towns[i].stock,account=s.economy.accounts,
    cargo=goodCell(n.cargo,g,g),cash=goldCell(n),moves=[],used=new Map();
  let marketUsed=0,total=0;
  for(const o of p.sources){
    if(o.market){
      if(marketUsed>=stock[g]||o.cost!==price(i,g,stock[g]-marketUsed))return false;
      moves.push({from:cash,to:townGoldCell(account,i,'market'),amount:o.cost},{from:goodCell(stock,g,g,reservedMarketCapacity(s,i,g,marketCap(g,i))),to:cargo,amount:1});marketUsed++;
    }else{
      const seller=o.seller;
      if(!personPair(seller,n)||!sameTownPosition(s,seller,n)||contractActorHeld(seller.id)||!contractOpenActor(seller))return false;
      if(g===0&&personFoodDemand(seller)?.needsRestock)return false;
      const key=seller.id+':'+o.source,previous=used.get(key)??0,qty=personGoodCount(seller,g,o.source)-previous;
      if(qty<=0||o.cost!==personGoodSellerTerms(seller,g,o.source,qty).ask)return false;
      used.set(key,previous+1);
      moves.push({from:cash,to:goldCell(seller),amount:o.cost},{from:o.source==='food'?goodCell(seller,'food',g):goodCell(seller.cargo,g,g),to:cargo,amount:1});
    }
    total+=o.cost;
  }
  if(total!==p.cost||p.sources.length!==p.qty||!settleAssetMoves(moves))return false;
  for(const o of p.sources){
    if(o.seller){if(o.source==='cargo')cargoCostRemove(s,o.seller,g,1);trainAbility(o.seller,'trade');logPersonalGoods(o.seller,n,g,o.source,'cargo',o.cost);}
    cargoCostAdd(s,n,g,1,o.cost);trainAbility(n,'trade');
  }
  return true;
}
// Compare equal elapsed work/recovery time at the current stamina, rather
// than charging a full nominal two-hour wage for every two travel hours.
function merchantTravelCost(n,trip){
  const wage=payableWorkSlots(n.loc,n)>0?workWage(n.loc,n):CONFIG.personQuest.laborBonus;
  let work=lifeConfig.duration.work,recover=0;
  if(payableWorkSlots(n.loc,n)>0){
    const units=lifeConfig.duration.work*100;
    work=Math.ceil(units/lifeEfficiency(n.stamina));
    for(let k=0;k<5;k++){
      const next=Math.ceil(units/lifeEfficiency(Math.max(0,n.stamina+work*lifeConfig.staminaRate.work)));
      if(next<=work)break;work=next;
    }
    recover=Math.ceil(Math.min(n.stamina,work*(-lifeConfig.staminaRate.work))/lifeConfig.staminaRate.rest);
  }
  const recovery=Math.ceil(Math.max(0,n.stamina-trip.stamina)/lifeConfig.staminaRate.rest);
  return {mealCost:trip.meals*price(n.loc,0),timeCost:Math.ceil((trip.minutes+recovery)*wage/(work+recover))};
}
function merchantMarketPlans(n,g,privateCost=null,mixed=false){
  if(materialRule(g)?.local)return [];
  if(s.v!==6||n.role!=='merchant'||!personNpcCanAct(n)||n.cargo.some(Boolean)||n.personTradeRoute||contractActorHeld(n.id))return [];
  const i=n.loc,stock=s.towns[i].stock[g],plans=[];
  for(const to of adj(i)){
    if(!n.placeKnowledge.routes.includes(roadBetween(i,to).id))continue;
    const sales=merchantObservedSales(n,g,to);if(!sales.length)continue;
    const o=n.marketKnowledge[to],trip=npcTravelChoice(n,to,'商貨運輸',{profit:0});
    if(!trip||trip.fare||s.worldMinute+trip.minutes-o.at>2*MINUTES_PER_DAY||isVisitor(n)&&s.worldMinute+trip.minutes>=n.visitorUntil*MINUTES_PER_DAY)continue;
    const reserve=Math.max(personReserve(n),Math.max(0,lifeConfig.npcBuyBelow-(personalFood(n)-trip.meals))*price(to,0,o.stock[0])),
      {mealCost,timeCost}=merchantTravelCost(n,trip);
    let cost=0,revenue=0,best=null,marketCost=0;
    const supply=privateCost===null?merchantSupplyOffers(n,g,sales.length,mixed):[{cost:privateCost}],sources=[],sellerTotals=new Map();
    for(const offer of supply){
      const next=offer.cost;if(sources.length>=sales.length||!Number.isSafeInteger(next)||next<=0||n.gold-cost-next<reserve)break;
      if(offer.market&&!townCashAvailable(s,i,n,'market',true,marketCost+next,reserve))continue;
      if(offer.seller&&!Number.isSafeInteger(offer.seller.gold+(sellerTotals.get(offer.seller)??0)+next))continue;
      if(offer.market)marketCost+=next;if(offer.seller)sellerTotals.set(offer.seller,(sellerTotals.get(offer.seller)??0)+next);
      cost+=next;revenue+=sales[sources.length];sources.push(offer);
      const net=revenue-cost-mealCost-timeCost;
      if(net>0&&(!best||net>best.net))best={g,to,qty:sources.length,cost,revenue,net,reserve,mealCost,timeCost,observedAt:o.at,...(mixed?{sources:sources.slice()}:{})};
    }
    if(best)plans.push(best);
  }
  return plans.sort((a,b)=>b.net-a.net||a.cost-b.cost||a.to-b.to);
}
// After real local sale attempts fail, compare available bids with known
// nearby alternatives. Acquisition cost is sunk, not a new travel cost.
// Require all held units to have forecast buyers before a deliberate detour.
function merchantUnsoldRoute(n){
  if(contractActorHeld(n.id)||n.personTradeRoute||!workTownPosition(s,n)||!n.cargo.some(Boolean))return null;
  const plans=[];
  for(const to of adj(n.loc)){
    const o=n.marketKnowledge?.[to],trip=npcTravelChoice(n,to,'商貨運輸',{profit:0});
    if(!o||!n.placeKnowledge.routes.includes(roadBetween(n.loc,to).id)||!trip||trip.fare||
       s.worldMinute+trip.minutes-o.at>2*MINUTES_PER_DAY||isVisitor(n)&&s.worldMinute+trip.minutes>=n.visitorUntil*MINUTES_PER_DAY)continue;
    const reserve=Math.max(0,lifeConfig.npcBuyBelow-(personalFood(n)-trip.meals))*price(to,0,o.stock[0]);
    if(n.gold<reserve)continue;
    // A one-good cargo avoids double counting the same destination wallet.
    if(n.cargo.filter(Boolean).length>1)continue;
    const g=n.cargo.findIndex(Boolean),qty=n.cargo[g],sales=merchantObservedSales(n,g,to);
    if(sales.length<qty)continue;
    const revenue=sales.slice(0,qty).reduce((sum,x)=>sum+x,0),{mealCost,timeCost}=merchantTravelCost(n,trip);
    const net=revenue-mealCost-timeCost;
    if(net>0)plans.push({to,net,revenue});
  }
  return plans.sort((a,b)=>b.net-a.net||a.to-b.to)[0]??null;
}
function merchantLiquidate(n){
  if(contractActorHeld(n.id)||n.personTradeRoute||!workTownPosition(s,n))return 0;
  let sold=0;
  for(const g of goodIds.keys())while(n.cargo[g]>0&&!personGoodResale(n,g)){
    // Do not sell urgently needed personal provisions or speculative cargo
    // into another merchant's route. Only actual funded consumption bids.
    if(g===0&&personFoodDemand(n)?.needsRestock)break;
    const purpose=personalUse(g),offers=[];if(!purpose)break;
    for(const b of personPartners(n)){
      if(!sameTownPosition(s,n,b)||!contractOpenActor(b))continue;
      const cost=personGoodBidOffer(b,g,purpose),need=cost&&personGoodNeed(b,g,purpose,cost);
      if(need&&b.gold-cost>=need.reserve&&Number.isSafeInteger(n.gold+cost))offers.push({b,cost});
    }
    offers.sort((a,b)=>b.cost-a.cost||a.b.id-b.b.id);
    const o=offers[0];
    if(!o||!movePersonGood(n,o.b,g,'cargo',purpose,null,[{from:goldCell(o.b),to:goldCell(n),amount:o.cost}]))break;
    trainAbility(n,'trade');trainAbility(o.b,'trade');log('journal.stock-cleared',{who:n,good:goodIds[g],cost:o.cost});sold++;
  }
  return sold;
}
function npcFundedMerchant(n){
  merchantObserveMarket(n);merchantExchangeKnowledge(n);
  if(n.personTradeRoute){const route=n.personTradeRoute;delete n.personTradeRoute;startNpcTravel(n,route.to,'haul-goods',{profit:0});return;}
  if(n.cargo.some(Boolean)){
    let sold=0;
    for(const g of goodIds.keys())while(n.cargo[g]>0){
      if(npcSellPersonalGood(n,g,'cargo',0)){sold++;continue;}
      if(settlePublicPurchase(n,g,'cargo')){sold++;continue;}
      if(!townMarketGood(s,n,g,'cargo',false,1,salePriceFor(n,n.loc,g),marketCap(g,n.loc)))break;
      sold++;trainAbility(n,'trade');
    }
    if(sold){n.action={id:'sell-cargo'};return;}
    const reroute=merchantUnsoldRoute(n);
    if(reroute&&startNpcTravel(n,reroute.to,'seek-goods-market',{profit:0}))return;
    if(merchantLiquidate(n)){n.action={id:'clear-stock'};return;}
  }else{
    const options=goodIds.flatMap((_,g)=>merchantMarketPlans(n,g,null,true));
    const p=options.sort((a,b)=>b.net-a.net||a.cost-b.cost||a.g-b.g||a.to-b.to)[0];
    const c=merchantCraftPlan(n);if(c&&c.net>(p?.net??0)&&startMerchantCraft(n,c))return;
    if(p&&merchantPurchaseBatch(n,p)){
      log('journal.stock-bought-for',{who:n,good:goodIds[p.g],qty:p.qty,cost:p.cost,town:townId(p.to)});
      startNpcTravel(n,p.to,'haul-goods',{profit:0});return;
    }
  }
  n.action={id:'seek-trade'};if(rng()<CONFIG.npc.seekChance){const to=adj(n.loc)[rand(0,adj(n.loc).length-1)];startNpcTravel(n,to,'seek-trade');}
}

function carriesOtherGood(n,g){return n.cargo.some((qty,k)=>k!==g&&qty);}
function personMerchantPlan(n,g,cost){
  if(s.v===6){const p=merchantMarketPlans(n,g,cost)[0];return p?{g,to:p.to}:null;}
  // A carrier may still gather delivery goods. Do not give that actor a
  // conflicting speculative route through another NPC's unsolicited sale.
  if(s.v===6&&personalQuests().some(q=>q.carrier!==null&&(q.carrier===n.id||q.kind==='cargo'&&q.issuer===n.id)))return null;
  if(n.role!=='merchant'||carriesOtherGood(n,g)||n.cargo[g]>=CONFIG.npc.tradeQty||
    (n.personTradeRoute&&n.personTradeRoute.g!==g)||(!n.personTradeRoute&&n.cargo[g]))return null;
  const destinations=n.personTradeRoute?[n.personTradeRoute.to]:adj(n.loc);
  const to=destinations.filter(j=>adj(n.loc).includes(j)).map(j=>({to:j,profit:salePriceFor(n,j,g)-cost}))
    .filter(x=>x.profit>0).sort((a,b)=>b.profit-a.profit||a.to-b.to)[0];
  return to?{g,to:to.to}:null;
}
function personGoodNeed(n,g,purpose,cost){
  if(n===s.player)return purpose==='personal'&&Number.isSafeInteger(n[inventory(g)]+1)?{qty:1,reserve:0}:null;
  if(s.v===6&&purpose==='food'&&g===0){const d=personFoodDemand(n);return d?.missing?{qty:d.missing,reserve:0}:null;}
  if(s.v===6&&purpose==='herb'&&g===1){const d=personHerbDemand(n);return d?{qty:d.missing,reserve:d.reserve}:null;}
  if(purpose==='food'&&g===0&&CONFIG.life.enabled&&personalFood(n)<npcFoodReserve())
    return {qty:npcFoodReserve()-personalFood(n),reserve:0};
  if(purpose==='herb'&&g===1&&CONFIG.life.enabled&&personHerbNeed(n))
    return {qty:1,reserve:personReserve(n,minuteNpcEnabled()?3:CONFIG.survival.dailyFood)};
  if(purpose==='cargo'){
    if(npcInTransit(n))return null;
    const route=personMerchantPlan(n,g,cost);
    if(route){if(s.v===6){const p=merchantMarketPlans(n,g,cost)[0];return p?{qty:p.qty,reserve:p.reserve,route}:null;}return {qty:CONFIG.npc.tradeQty-n.cargo[g],reserve:CONFIG.life.enabled?personReserve(n):0,route};}
  }
  return null;
}
function personGoodPurposes(n,g){
  return n===s.player?['personal']:isCraft(goodIds[g])?[]:[personalUse(g),'cargo'].filter(Boolean);
}
function personGoodQuote(seller,buyer,g,source,purpose,side){
  if(!personPair(seller,buyer)||!validGood(g)||!personGoodCount(seller,g,source))return null;
  if(s.v===6&&!['bid','ask'].includes(side))return null;
  const cost=side==='bid'?(s.v===6?personGoodBidOffer(buyer,g,purpose):personGoodBid(buyer,g,purpose)):personGoodAsk(seller,g,source);
  if(s.v===6){
    if(!cost)return null;
    if(buyer!==s.player&&cost>personGoodBidOffer(buyer,g,purpose))return null;
    if(seller!==s.player&&cost<personGoodSellerTerms(seller,g,source).floor)return null;
  }
  const need=personGoodNeed(buyer,g,purpose,cost);
  if(!need||(s.v===6?!personSpendingCapacity(buyer,cost,need.reserve)?.affordableUnits:buyer.gold-cost<need.reserve)||!Number.isSafeInteger(seller.gold+cost))return null;
  return {cost,need};
}
// Shared physical movement for trade and funded procurement; callers validate price/need.
function movePersonGood(seller,buyer,g,source,purpose,route,payments=[]){
  if(!personPair(seller,buyer)||!validGood(g)||!personGoodCount(seller,g,source))return false;
  if(buyer!==s.player&&purpose==='cargo'&&buyer.personTradeRoute&&(!route||buyer.personTradeRoute.g!==route.g))return false;
  const from=seller===s.player?goodCell(seller,inventory(g),g):
    source==='food'?goodCell(seller,'food',g):goodCell(seller.cargo,g,g);
  const consumed=buyer!==s.player&&purpose==='herb';
  const to=buyer===s.player?goodCell(buyer,inventory(g),g):
    purpose==='food'?goodCell(buyer,'food',g,Number.MAX_SAFE_INTEGER,true):
    consumed?null:goodCell(buyer.cargo,g,g);
  if(!settleAssetMoves([{from,to,amount:1,...(consumed?{reason:'herb-use'}:{})},...payments]))return false;
  if(s.v===6){
    if(source==='cargo')cargoCostRemove(s,seller,g,1);
    if(buyer!==s.player&&purpose==='cargo'){const payment=payments.find(m=>m.to.holder===seller&&(m.from.holder===buyer||m.from.key==='escrow'));if(payment)cargoCostAdd(s,buyer,g,1,payment.amount);}
  }
  if(consumed)delete buyer.herbNeedDay;
  else if(buyer!==s.player&&purpose==='cargo'&&route)buyer.personTradeRoute=route;
  return true;
}
function settlePersonGood(seller,buyer,g,source,purpose,side){
  const q=personGoodQuote(seller,buyer,g,source,purpose,side);if(!q)return false;
  if(!movePersonGood(seller,buyer,g,source,purpose,q.need.route,[{from:goldCell(buyer),to:goldCell(seller),amount:q.cost}]))return false;
  trainAbility(seller,'trade');trainAbility(buyer,'trade');
  logPersonalGoods(seller,buyer,g,source,purpose,q.cost);
  return true;
}
// Autonomous routines never include the PC as a counterparty. They select finite
// offers at existing provisioning, occupation and equipment decision opportunities.
function npcBuyPersonalGood(n,g,purpose,maxPrice){
  if(!CONFIG.personTrade.enabled||!personNpcCanTrade(n))return false;
  const offers=[];
  for(const p of personPartners(n))for(const source of personGoodSources(p,g)){
    const q=personGoodQuote(p,n,g,source,purpose,'ask');
    if(q&&q.cost<=maxPrice)offers.push({p,source,cost:q.cost});
  }
  offers.sort((a,b)=>a.cost-b.cost||a.p.id-b.p.id||a.source.localeCompare(b.source));
  const o=offers[0];return !!o&&settlePersonGood(o.p,n,g,o.source,purpose,'ask');
}
function npcSellPersonalGood(n,g,source,minPrice){
  if(!CONFIG.personTrade.enabled||!personNpcCanAct(n))return false;
  // All current callers pass a town-market alternative, not a sunk-cost floor.
  if(s.v===6)minPrice=personGoodResale(n,g);
  const offers=[];
  for(const p of personPartners(n))for(const purpose of personGoodPurposes(p,g)){
    const q=personGoodQuote(n,p,g,source,purpose,'bid');
    if(q&&q.cost>=minPrice)offers.push({p,purpose,cost:q.cost});
  }
  offers.sort((a,b)=>b.cost-a.cost||a.p.id-b.p.id);
  const o=offers[0];return !!o&&settlePersonGood(n,o.p,g,source,o.purpose,'bid');
}
function personGearSale(n,item){
  if(!item||!Equipment.sellPrice(item))return false;
  if(n===s.player)return true;
  const v=gearActorView(n);
  return !Object.values(v.gear?.slots||{}).includes(item.id)&&bestOwned(v,item.type).some(i=>i.id!==item.id&&i.durability>=item.durability);
}
function personGearNeed(n,item,cost){
  if(n===s.player)return n.gold>=cost;
  if(s.v===6){const d=personGearDemand(n,item.type);return !!(d?.needsReplacement&&personSpendingCapacity(n,cost,d.reserve)?.affordableUnits&&(d.ownedId===null||item.durability>d.tradeMin));}
  if(!personWantedGear(n).includes(item.type)||n.gold-cost<personReserve(n))return false;
  const best=bestOwned(gearActorView(n),item.type)[0];
  return !best||best.durability<=CONFIG.equipment.npcRepairAt&&item.durability>best.durability+CONFIG.equipment.repairLoss;
}
function personGearPrice(item,side){
  const bid=Math.floor((Equipment.buyPrice(item)+Equipment.sellPrice(item))/2);
  return side==='bid'?bid:Math.min(Equipment.buyPrice(item),bid+1);
}
// v6 equipment quotes compare genuinely usable substitutes, including repair.
// The existing durability schedule supplies a reference, not a compulsory deal.
function personGearMarket(n,item){
  const loc=roadQuoteTown(n),inTown=workTownPosition(s,n),market=gearWorldView().equipment?.markets[loc]??[];
  const equivalent=inTown?market.filter(x=>x.type===item.type&&x.durability>=item.durability).map(Equipment.buyPrice):[];
  return {loc,inTown,market,buyAlternative:equivalent.length?Math.min(...equivalent):null};
}
function personGearSellerTerms(n,item){
  const m=personGearMarket(n,item),ref=Equipment.buyPrice(item),resale=Equipment.sellPrice(item),
    alternative=m.inTown&&m.market.filter(x=>x.type===item.type).length<CONFIG.equipment.stockPerType&&
      townCashAvailable(s,m.loc,n,'market',false,resale)?resale:0;
  const copies=bestOwned(gearActorView(n),item.type).filter(x=>x.durability>=item.durability).length;
  const floor=Math.max(1,resale,alternative);
  const ask=Math.max(floor,personGearPrice(item,'ask')+
    (m.buyAlternative===null?Math.ceil((ref-resale)/4):0)-Math.max(0,Math.min(2,copies-2)));
  return {reference:ref,alternative,floor,ask};
}
function personGearAsk(n,item){return s.v===6?personGearSellerTerms(n,item).ask:personGearPrice(item,'ask');}
function personGearWillingness(n,item){
  const d=personGearDemand(n,item.type);
  if(!d?.needsReplacement||d.ownedId!==null&&item.durability<=d.tradeMin)return 0;
  const m=personGearMarket(n,item),ref=Equipment.buyPrice(item);
  let ceiling=m.buyAlternative!==null?m.buyAlternative:ref+(!d.durability?Math.ceil(ref/4):0);
  const owned=bestOwned(gearActorView(n),item.type)[0];
  if(d.repairAffordable&&owned.maxDurability-CONFIG.equipment.repairLoss>=item.durability)ceiling=Math.min(ceiling,d.repairCost);
  return Math.min(ceiling,personSpendingCapacity(n,1,d.reserve)?.spendable??0);
}
function personGearQuote(seller,buyer,id,side){
  if(!CONFIG.equipment.enabled||!personPair(seller,buyer))return null;
  const item=gearActorView(seller).gear?.items.find(i=>i.id===id);
  if(!personGearSale(seller,item))return null;
  if(s.v===6&&!['ask','bid'].includes(side))return null;
  const cost=s.v===6?(side==='ask'?personGearAsk(seller,item):buyer===s.player?0:personGearWillingness(buyer,item)):personGearPrice(item,side);
  if(s.v===6&&(!cost||buyer!==s.player&&cost>personGearWillingness(buyer,item)||
    seller!==s.player&&cost<personGearSellerTerms(seller,item).floor))return null;
  if(!personGearNeed(buyer,item,cost)||!Number.isSafeInteger(seller.gold+cost))return null;
  return {item,cost};
}
function settlePersonGear(seller,buyer,id,side){
  const q=personGearQuote(seller,buyer,id,side);if(!q)return false;
  if(!ensureEquipment()||!Equipment.transfer(s,seller,buyer,id,q.cost,buyer===s.player?0:personReserve(buyer)))return false;
  if(buyer!==s.player)Equipment.equip(s,buyer,id);
  trainAbility(seller,'trade');trainAbility(buyer,'trade');
  log('journal.gear-traded',{buyer,seller,gear:q.item.type,item:id,cost:q.cost});
  return true;
}
function npcBuyPersonalGear(n,type,marketOffer,reserve){
  if(!personNpcCanAct(n))return false;
  const offers=[];
  const marketUsable=marketOffer&&n.gold-Equipment.buyPrice(marketOffer)>=reserve;
  for(const p of personPartners(n))for(const i of p.gear?.items||[]){
    if(i.type!==type)continue;const q=personGearQuote(p,n,i.id,'ask');
    if(q&&(!marketUsable||i.durability>=marketOffer.durability&&q.cost<=Equipment.buyPrice(marketOffer)))offers.push({p,i,cost:q.cost});
  }
  offers.sort((a,b)=>b.i.durability-a.i.durability||a.cost-b.cost||a.i.id-b.i.id);
  const o=offers[0];return !!o&&settlePersonGear(o.p,n,o.i.id,'ask');
}
function npcSellPersonalGear(n,item){
  if(!personNpcCanAct(n))return false;
  const p=personPartners(n).find(p=>personGearQuote(n,p,item.id,'bid'));
  return !!p&&settlePersonGear(n,p,item.id,'bid');
}
function personTradeAction(id,side,kind,item,source,purpose){
  if(!s||blocked()||!['buy','sell'].includes(side))return false;
  const n=s.npcs.find(n=>n.id===id),p=s.player;
  if(!personPair(n,p))return false;
  const seller=side==='buy'?n:p,buyer=side==='buy'?p:n,quoteSide=side==='buy'?'ask':'bid';
  if(side==='sell'&&kind==='gear'&&personGearQuote(seller,buyer,item,quoteSide)&&!confirmEquippedTransfer(p,item,'sell'))return false;
  const ok=kind==='good'?settlePersonGood(seller,buyer,item,source,purpose,quoteSide):
    kind==='gear'?settlePersonGear(seller,buyer,item,quoteSide):false;
  if(ok){refreshRoadEta(n);refreshRoadEta(p);refreshPersonContracts();expireVisitors();commit()}return ok;
}
// Minimal persisted state. A pending herb use is not an inventory item; a commercial
// purchase carries its existing cargo to the adjacent intended market on a later action.
function validPersonTrade(w){
  const dormant=w.dormantVisitors||[];
  if(Object.hasOwn(w.player,'herbNeedDay')||Object.hasOwn(w.player,'personTradeRoute')||Object.hasOwn(w.player,'cargoCosts')||Object.hasOwn(w.player,'marketKnowledge'))return false;
  for(const n of [...w.npcs,...dormant]){
    if(!validCargoCosts(w,n)||!validMerchantKnowledge(w,n))return false;
    if(Object.hasOwn(n,'herbNeedDay')&&(!Number.isSafeInteger(n.herbNeedDay)||n.herbNeedDay<1||n.herbNeedDay>(dormant.includes(n)?n.visitorUntil:w.day)))return false;
    if(Object.hasOwn(n,'personTradeRoute')){
      const r=n.personTradeRoute;
      if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==2||n.role!=='merchant'||!validGood(r.g)||!adj(n.loc).includes(r.to)||!n.cargo[r.g]||w.v!==6&&n.cargo[r.g]>CONFIG.npc.tradeQty||carriesOtherGood(n,r.g))return false;
    }
  }
  return true;
}
function npcPersonalMerchant(n){
  if(s.v===6)return npcFundedMerchant(n);
  const i=n.loc,t=s.towns[i],g=n.cargo[0]>0?0:n.cargo[1]>0?1:-1;
  if(n.personTradeRoute){
    const route=n.personTradeRoute;delete n.personTradeRoute;
    if(minuteNpcEnabled()){const profit=Math.max(0,(salePriceFor(n,route.to,route.g)-price(i,route.g))*n.cargo[route.g]);startNpcTravel(n,route.to,'haul-goods',{profit});return;}
    n.loc=route.to;n.action={id:'haul',good:goodIds[route.g],to:'town-'+route.to};
    log('journal.left-with-goods',{who:n,good:goodIds[route.g],town:townId(i)});return;
  }
  if(g>=0){
    let sold=0;
    for(let k=0;k<CONFIG.npc.tradeQty&&n.cargo[g]>0;k++){
      const marketOpen=t.stock[g]<(s.v===6?marketCap(g,i):minuteNpcEnabled()&&g===0?lifeConfig.workDemand:CONFIG.npc.sellStockBelow)&&t.stock[g]<marketCap(g,i);
      const value=salePriceFor(n,i,g);
      if(npcSellPersonalGood(n,g,'cargo',marketOpen?value:0)){sold++;continue}
      if(!marketOpen||!townMarketGood(s,n,g,'cargo',false,1,value,marketCap(g,i)))break;
      sold++;trainAbility(n,'trade');
    }
    if(sold){n.action={id:'sell',good:goodIds[g]};return}
  }else{
    // The same profitable adjacent-market test governs commercial requests and purchases.
    const options=[];
    for(let k=0;k<goods.length;k++){
      const marketCost=price(i,k),mp=personMerchantPlan(n,k,marketCost);
      if(mp&&t.stock[k]>=CONFIG.npc.tradeQty&&n.gold>=marketCost*CONFIG.npc.tradeQty+personReserve(n))
        options.push({g:k,to:mp.to,profit:salePriceFor(n,mp.to,k)-marketCost,market:true});
      for(const p of personPartners(n))for(const source of personGoodSources(p,k)){
        const q=personGoodQuote(p,n,k,source,'cargo','ask');
        if(q)options.push({g:k,to:q.need.route.to,profit:salePriceFor(n,q.need.route.to,k)-q.cost,p,source});
      }
    }
    options.sort((a,b)=>b.profit-a.profit||a.g-b.g||a.to-b.to||Number(!!a.market)-Number(!!b.market)||(a.p?.id||0)-(b.p?.id||0));
    const o=options[0];
    if(o){
      if(o.market){
        if(!townMarketGood(s,n,o.g,'cargo',true,CONFIG.npc.tradeQty,price(i,o.g),marketCap(o.g,i),personReserve(n)))return;
        trainAbility(n,'trade');
      }else{
        if(!settlePersonGood(o.p,n,o.g,o.source,'cargo','ask'))return;
        // Additional units are optional; never exceed the same commercial capacity.
        for(let k=1;k<CONFIG.npc.tradeQty;k++)if(!npcBuyPersonalGood(n,o.g,'cargo',price(i,o.g)))break;
        delete n.personTradeRoute;
      }
      if(minuteNpcEnabled()){startNpcTravel(n,o.to,'haul-goods',{profit:Math.max(0,o.profit*n.cargo[o.g])});return;}
      n.loc=o.to;n.action={id:'haul',good:goodIds[o.g],to:'town-'+o.to};
      log('journal.left-with-goods',{who:n,good:goodIds[o.g],town:townId(i)});return;
    }
  }
  n.action={id:'seek-trade'};if(rng()<CONFIG.npc.seekChance){const to=adj(i)[rand(0,adj(i).length-1)];if(minuteNpcEnabled())startNpcTravel(n,to,'seek-trade');else n.loc=to;}
}
function npcPersonalHunter(n){
  const i=n.loc,t=s.towns[i],cap=CONFIG.market.stockCap;
  // Existing cargo is a real stock, not an extra source of generated herbs.
  let gathered=false;
  if(!n.cargo[1]){
    const buyer=personPartners(n).some(p=>personGoodPurposes(p,1).some(purpose=>{
      const cost=personGoodBid(p,1,purpose),need=personGoodNeed(p,1,purpose,cost);
      return need&&p.gold-cost>=need.reserve;
    }));
    if(t.stock[1]>=cap&&!buyer){n.action={id:'relocate'};n.loc=adj(i)[rand(0,adj(i).length-1)];return}
    prepareNpcGear(n,'herb');
    const qty=Math.min(cap-t.stock[1]+(buyer?gatherYield(1,n):0),CONFIG.ability.enabled?gatherYield(1,n):1);
    if(qty>0){n.cargo[1]=qty;gathered=true;trainAbility(n,'herb');gearWear(n,'herb')}
  }
  let sold=0;
  for(let k=0;k<CONFIG.npc.tradeQty+1&&n.cargo[1]>0;k++){
    if(npcSellPersonalGood(n,1,'cargo',t.stock[1]<cap?CONFIG.npc.hunterIncome:0)){sold++;continue}
    if(!townMarketGood(s,n,1,'cargo',false,1,CONFIG.npc.hunterIncome,cap))break;
    sold++;
  }
  n.action=sold?(gathered?{id:'gather-sell-herb'}:{id:'sell',good:'herb'}):{id:'gather-herb'};
  if(!sold&&n.cargo[1]){n.action={id:'relocate'};n.loc=adj(i)[rand(0,adj(i).length-1)]}
}
