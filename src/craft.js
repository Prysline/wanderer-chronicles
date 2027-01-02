// Crafting. Simple work, herbs into salve and wood into barrels, needs no equipment, so it can be done
// wherever somebody can stop; complex work needs a rented place (workshop.js). The player and NPCs
// share one set of recipes and times.
const CRAFT_KINDS=CRAFT_GOODS?Object.keys(CONFIG.craft.recipes):[];
function isCraft(kind){return CRAFT_KINDS.includes(kind)||isComplex(kind);}
// Work that goes on in effective time: gathering, town work and crafting.
function isProduction(kind){return LIFE_PRODUCTION.includes(kind)||isCraft(kind);}
function craftRecipe(kind){return CONFIG.craft.recipes[kind]??CONFIG.workshop.recipes[kind];}
// Every material of one piece or batch, as [good, quantity].
function craftNeeds(kind){const r=craftRecipe(kind);return r.needs?Object.entries(r.needs).map(([k,q])=>[goodIds.indexOf(k),q]):[[goodIds.indexOf(r.from),r.need]];}
function craftUnits(kind){return lifeConfig.duration[kind]*100;}
function craftMaterial(kind){return goodIds.indexOf(craftRecipe(kind).from);}
function goodHeld(n,g){return n===s.player?n[goodIds[g]]:n.cargo[g];}
function goodAdd(n,g,qty){if(n===s.player)n[goodIds[g]]+=qty;else n.cargo[g]+=qty;}
// The materials go into the unfinished piece at once. It stays with its maker, progress and all,
// through interruptions and journeys. Nobody has more than one.
function craftReady(n,kind){
  if(!isCraft(kind)||isComplex(kind)&&!rentalHere(n,kind))return false;
  if(n.craft)return n.craft.kind===kind;
  return craftNeeds(kind).every(([g,q])=>goodHeld(n,g)>=q)&&(isGearKind(kind)||Number.isSafeInteger(goodHeld(n,goodIds.indexOf(kind))+craftRecipe(kind).gives));
}
function craftBegin(n,kind){
  if(!craftReady(n,kind))return false;
  if(n.craft)return true;
  for(const [g,q] of craftNeeds(kind)){goodAdd(n,g,-q);if(n!==s.player)cargoCostRemove(s,n,g,q);}
  n.craft={kind,units:0};return true;
}
// Giving up returns the materials; only the progress is lost.
function craftCancel(n){
  if(!n.craft)return false;
  for(const [g,q] of craftNeeds(n.craft.kind))goodAdd(n,g,q);delete n.craft;return true;
}
function dropCraft(){
  if(blocked()||!s.player.craft||!askConfirm(textOf('ui.confirm.drop-craft',{good:s.player.craft.kind})))return false;
  craftCancel(s.player);commit();return true;
}
function craftNode(n,efficiency){return Math.max(1,Math.ceil((craftUnits(n.craft.kind)-n.craft.units)/efficiency));}
// Returns how many were finished. Practice counts as labour, like town work.
function craftStep(n,units){
  const c=n.craft,q=n===s.player?n.lifeProgress:n.npcProgress;c.units+=units;
  q.workPractice+=units;if(q.workPractice>=lifeConfig.practiceUnits){q.workPractice-=lifeConfig.practiceUnits;trainAbility(n,c.kind);}
  if(c.units<craftUnits(c.kind))return 0;
  const qty=craftRecipe(c.kind).gives;
  if(isGearKind(c.kind)){
    const item=ensureEquipment()&&Equipment.grant(s,n,c.kind);if(!item)throw Error('crafted gear');
    delete n.craft;log('journal.gear-made-own',{gear:c.kind,item:item.id});return qty;
  }
  goodAdd(n,goodIds.indexOf(c.kind),qty);delete n.craft;
  log('journal.crafted'+(n===s.player?'-own':''),{who:n,good:c.kind,qty});return qty;
}
function validCraft(n,activity){
  if(!Object.hasOwn(n,'craft'))return !isCraft(activity?.kind);
  const c=n.craft;
  return !!c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length===2&&isCraft(c.kind)&&Number.isSafeInteger(c.units)&&c.units>=0&&c.units<craftUnits(c.kind)&&
    (!isCraft(activity?.kind)||activity.kind===c.kind);
}
function validCraftJob(n){
  if(!Object.hasOwn(n,'craftJob'))return true;
  const j=n.craftJob;
  return (n.role==='merchant'||j?.kind==='pot')&&!!j&&typeof j==='object'&&!Array.isArray(j)&&Object.keys(j).length===2&&isCraft(j.kind)&&
    (j.to===null||Number.isSafeInteger(j.to)&&j.to>=0&&j.to<towns.length);
}
// A visitor leaves the region with the materials, never with a half-made piece.
function leaveCrafting(n){craftCancel(n);delete n.craftJob;}

// What this town pays right now for a number of pieces: its public buying first, then the market.
function craftSale(n,g,qty){
  const i=n.loc,target=marketTarget(i,g),cap=reservedMarketCapacity(s,i,g,marketCap(g,i)),bonus=abilityBonus(n,'trade',CONFIG.ability.tradeStep,CONFIG.ability.tradeMax);
  let stock=s.towns[i].stock[g],cash=townOperatingBudget(i).procurement,sum=0;
  for(let k=0;k<qty&&stock<cap;k++,stock++){
    const open=stock<target?Math.max(1,price(i,g,stock+1)-1):0,shop=Math.max(CONFIG.market.sellMin,price(i,g,stock)-CONFIG.market.spread)+bonus,paid=open&&cash>=open?open:shop;
    sum+=paid;cash-=paid;
  }
  return sum;
}
function craftPurchase(i,g,qty){const stock=s.towns[i].stock[g];if(stock<qty)return Infinity;let sum=0;for(let k=0;k<qty;k++)sum+=price(i,g,stock-k);return sum;}
function craftWage(n){return payableWorkSlots(n.loc,n)>0?workWage(n.loc,n)/2:0;}
function craftMinutes(n,kind,batches=1){return Math.ceil(craftUnits(kind)/lifeEfficiency(n.stamina))*batches;}
// Crafting comes after food, rest, contracts and other people's goods.
function npcCraftFree(n){
  return CRAFT_GOODS&&!n.npcLocal&&!n.personTradeRoute&&!contractActorHeld(n.id)&&!npcPublicDelivery(s,n.id)&&!personalQuests().some(q=>q.carrier===n.id)&&
    n.stamina>=lifeConfig.npcRestBelow&&personalFood(n)>=lifeConfig.npcBuyBelow;
}
// Visitors only start what they can finish and sell before they leave.
function craftInTime(n,minutes){return !isVisitor(n)||s.worldMinute+minutes+60<n.visitorUntil*MINUTES_PER_DAY;}
// The gain from one batch here over selling the materials as they are; missing ones are bought.
function npcCraftPlan(n,kind){
  const r=craftRecipe(kind),g=craftMaterial(kind),own=Math.min(r.need,n.cargo[g]),missing=r.need-own,cost=missing?craftPurchase(n.loc,g,missing):0;
  if(missing&&n.gold-cost<personReserve(n))return null;
  const minutes=craftMinutes(n,kind);if(!craftInTime(n,minutes))return null;
  const gain=craftSale(n,goodIds.indexOf(kind),r.gives)-craftSale(n,g,own)-cost;
  return {kind,missing,gain,rate:gain*60/minutes};
}
function npcCraftPays(n,p){return !!p&&p.gain>0&&(!p.missing||p.rate>craftWage(n));}
function npcBuyMaterials(n,g,qty){
  let cost=0,bought=0;
  while(bought<qty){const p=price(n.loc,g);if(!townMarketGood(s,n,g,'cargo',true,1,p,marketCap(g,n.loc)))break;trainAbility(n,'trade');cost+=p;bought++;}
  if(bought)log('journal.materials-bought',{who:n,good:goodIds[g],qty:bought,cost});
  return bought===qty;
}
// Someone beside wood who would make a barrel of it: earnings an hour, cutting included.
function npcBarrelRate(n){
  if(!CRAFT_GOODS)return 0;
  const r=craftRecipe('barrel'),cut=Math.max(0,r.need-n.cargo[craftMaterial('barrel')]),minutes=cut*lifeConfig.duration.wood+lifeConfig.duration.barrel;
  return craftInTime(n,minutes+60)?craftSale(n,goodIds.indexOf('barrel'),r.gives)*60/minutes:0;
}
// How much of a material somebody keeps back from the ordinary sale, to make something of it.
function npcCraftKeeps(n,g){
  if(goodIds[g]!=='wood'||!npcCraftFree(n))return 0;
  const p=npcCraftPlan(n,'barrel');
  if(n.cargo[g]>=craftRecipe('barrel').need)return npcCraftPays(n,p)?n.cargo[g]:0;
  return npcCraftPays(n,p)||resourceCondition(s,'town-'+n.loc+':wood')==='available'&&gatherSelection(s,n,'wood')&&npcBarrelRate(n)>craftWage(n)?n.cargo[g]:0;
}
function npcCraftDecision(n){
  if(n.npcActivity||!npcCraftFree(n))return false;
  if(n.craft?.kind==='pot'){if(npcPotJob(n))return true;if(n.craft)return false;}
  if(n.craft)return craftInTime(n,craftMinutes(n,n.craft.kind))&&startNpcActivity(n,n.craft.kind,'make-goods');
  if(n.role==='merchant')return false;
  const best=CRAFT_KINDS.map(k=>npcCraftPlan(n,k)).filter(p=>npcCraftPays(n,p)).sort((a,b)=>b.gain-a.gain)[0];
  const pots=npcPotPlan(n);if(pots&&(!best||pots.rate>best.rate)&&startNpcPots(n,pots))return true;
  if(!best||best.missing&&!npcBuyMaterials(n,craftMaterial(best.kind),best.missing))return false;
  return startNpcActivity(n,best.kind,'make-goods');
}
// A merchant buys materials for one or more batches, makes them up here and sells here or in the next town.
function merchantCraftPlan(n){
  if(n.craft||n.craftJob||n.cargo.some(Boolean)||!npcCraftFree(n))return null;
  const reserve=personReserve(n),wage=craftWage(n),plans=[];
  for(const kind of CRAFT_KINDS){
    const r=craftRecipe(kind),g=craftMaterial(kind),out=goodIds.indexOf(kind);
    for(let b=1;b<=CONFIG.craft.merchantBatches;b++){
      const cost=craftPurchase(n.loc,g,r.need*b),minutes=craftMinutes(n,kind,b);if(n.gold-cost<reserve||!craftInTime(n,minutes))break;
      const work=wage*minutes/60;plans.push({kind,b,to:null,net:craftSale(n,out,r.gives*b)-cost-work});
      if(!isVisitor(n))for(const to of adj(n.loc)){
        const o=n.marketKnowledge?.[to];if(!o||!n.placeKnowledge.routes.includes(roadBetween(n.loc,to).id))continue;
        const trip=npcTravelChoice(n,to,'haul-goods',{profit:0});
        if(!trip||trip.fare||s.worldMinute+minutes+trip.minutes-o.at>2*MINUTES_PER_DAY)continue;
        const sales=merchantObservedSales(n,out,to);if(sales.length<r.gives*b)continue;
        const food=Math.max(reserve,Math.max(0,lifeConfig.npcBuyBelow-(personalFood(n)-trip.meals-Math.ceil(b/4)))*price(to,0,o.stock[0]));if(n.gold-cost<food)continue;
        const {mealCost,timeCost}=merchantTravelCost(n,trip);
        plans.push({kind,b,to,net:sales.slice(0,r.gives*b).reduce((a,x)=>a+x,0)-cost-work-mealCost-timeCost});
      }
    }
  }
  plans.push(...merchantPotPlans(n));
  return plans.filter(p=>p.net>0).sort((a,b)=>b.net-a.net||a.b-b.b)[0]??null;
}
function startMerchantCraft(n,p){
  if(p.kind==='pot')return startNpcPots(n,p);
  if(!npcBuyMaterials(n,craftMaterial(p.kind),craftRecipe(p.kind).need*p.b))return false;
  n.craftJob={kind:p.kind,to:p.to};return npcCraftJob(n);
}
// Goes on until the materials are used up, then takes the goods to the town they were meant for.
function npcCraftJob(n){
  const j=n.craftJob;if(!j||n.npcActivity||!npcCraftFree(n))return false;
  if(j.kind==='pot'){if(npcPotJob(n))return true;}
  else if(craftInTime(n,craftMinutes(n,j.kind))&&craftReady(n,j.kind)&&startNpcActivity(n,j.kind,'make-goods'))return true;
  delete n.craftJob;const g=goodIds.indexOf(j.kind);
  return j.to!==null&&n.cargo[g]>0&&!carriesOtherGood(n,g)&&startNpcTravel(n,j.to,'haul-goods',{profit:0});
}
