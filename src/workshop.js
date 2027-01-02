// Rented places for complex crafting: a forge or a leather bench, which iron pots and gear need.
// Saved as w.rentals=[{by,town,kind,until}], left out when there is none. One place has one renter,
// and nobody rents two at once. The time runs on wherever the renter goes, and the record ends with it.
const COMPLEX_KINDS=WORKSHOP_GOODS?Object.keys(CONFIG.workshop.recipes):[];
function isComplex(kind){return COMPLEX_KINDS.includes(kind);}
function isGearKind(kind){return Object.hasOwn(DATA.equipmentTypes,kind);}
function rentalOf(n,w=s){return (w.rentals??[]).find(r=>r.by===n.id)??null;}
function rentalsAt(i,kind,w=s){return (w.rentals??[]).filter(r=>r.town===i&&r.kind===kind);}
function setRentals(w,list){if(list.length)w.rentals=list;else delete w.rentals;}
function stationSlots(i,kind){return WORKSHOP_GOODS?CONFIG.workshop.stations[kind]?.[i]??0:0;}
function inTownNow(n){return n===s.player?!playerOutsideTown():!npcInTransit(n)&&!n.npcLocal;}
// The rental that lets this person do complex work where they stand.
function rentalHere(n,kind){
  const r=rentalOf(n);
  return r&&r.until>s.worldMinute&&r.kind===craftRecipe(kind).station&&r.town===n.loc&&inTownNow(n)?r:null;
}
function rentLeft(n,kind){const r=rentalHere(n,kind);return r?r.until-s.worldMinute:0;}
// Why this person cannot rent or extend here now; empty when they can.
function rentRefusal(n,kind,reserve=0){
  const c=CONFIG.workshop,i=n.loc,slots=stationSlots(i,kind),own=rentalOf(n);
  if(!slots||!inTownNow(n))return 'none';
  if(own&&(own.town!==i||own.kind!==kind))return 'elsewhere';
  if(own&&own.until-s.worldMinute+c.minutes>c.maxMinutes)return 'max';
  if(!own&&rentalsAt(i,kind).length>=slots)return 'full';
  return townCashAvailable(s,i,n,'background',true,c.fee,reserve)?'':'gold';
}
// The rent goes to the town. Paying again adds the same time to what is left.
function rentStation(n,kind,reserve=0){
  if(rentRefusal(n,kind,reserve))return false;
  const c=CONFIG.workshop,own=rentalOf(n);
  if(!settleTownCash(s,n.loc,n,'background',true,c.fee,reserve))return false;
  if(own)own.until+=c.minutes;else setRentals(s,[...(s.rentals??[]),{by:n.id,town:n.loc,kind,until:s.worldMinute+c.minutes}]);
  const values={who:n,place:townId(n.loc),station:kind,hours:c.minutes/60,cost:c.fee};
  if(n===s.player)log(own?'journal.rental-extended-own':'journal.rented-own',values);
  else if(!own)log('journal.rented',values);
  return true;
}
function playerRent(kind){if(!s||blocked()||!rentStation(s.player,kind))return false;commit();return true;}
// Leaving early frees the place; the rent is not returned.
function leaveRental(){
  const r=s&&!blocked()?rentalOf(s.player):null;
  if(!r||!askConfirm(textOf('ui.confirm.leave-station',{station:r.kind})))return false;
  setRentals(s,s.rentals.filter(x=>x!==r));log('journal.rental-left-own',{place:townId(r.town),station:r.kind});commit();return true;
}
// The player's own rental ends at its exact minute, whatever they are doing.
function nextRentalNode(){const r=rentalOf(s.player);return r?r.until-s.worldMinute:Infinity;}
function expireRentals(){
  if(!s.rentals?.some(r=>r.until<=s.worldMinute))return;
  const own=rentalOf(s.player);setRentals(s,s.rentals.filter(r=>r.until>s.worldMinute));
  if(own&&!rentalOf(s.player)&&!s.dead)log('journal.rental-over-own',{place:townId(own.town),station:own.kind});
}
function validRentals(w){
  const c=CONFIG.workshop,int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b,list=Object.hasOwn(w,'rentals')?w.rentals:[];
  if(!Array.isArray(list)||Object.hasOwn(w,'rentals')&&(!WORKSHOP_GOODS||!list.length))return false;
  if(!list.every(r=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).length===4&&(r.by===w.player.id||w.npcs.some(n=>n.id===r.by&&!isVisitor(n)))&&
    int(r.town,0,towns.length-1)&&typeof r.kind==='string'&&Object.hasOwn(c.stations,r.kind)&&int(r.until,w.worldMinute+1,w.worldMinute+c.maxMinutes)))return false;
  if(new Set(list.map(r=>r.by)).size!==list.length||!Object.entries(c.stations).every(([k,a])=>a.every((n,i)=>rentalsAt(i,k,w).length<=n)))return false;
  // Nobody does complex work without the place for it.
  return [[w.player,w.playerActivity],...w.npcs.map(n=>[n,n.npcActivity])].every(([n,a])=>{
    if(!isComplex(a?.kind))return true;
    const r=rentalOf(n,w);return !!r&&r.town===n.loc&&r.kind===craftRecipe(a.kind).station;
  });
}

// How long this much work takes from this stamina, and the stamina left.
function workForecast(stamina,units){
  let minutes=0;const loss=-lifeConfig.staminaRate.work;
  while(units>0){
    const e=lifeEfficiency(stamina),edge=stamina>=3000?stamina-2999:stamina>=1500?stamina-1499:stamina>0?stamina:Infinity;
    const step=Math.max(1,Math.min(Math.ceil(edge/loss),Math.ceil(units/e)));minutes+=step;units-=step*e;stamina=Math.max(0,stamina-step*loss);
  }
  return {minutes,stamina};
}
// NPCs make only pots, one to npcBatches at a time, from their own materials first; the rest is bought
// here. The rent must leave them their food money. Visitors are not here long enough to rent.
function npcPotPlans(n){
  if(!WORKSHOP_GOODS||isVisitor(n)||n.craft&&n.craft.kind!=='pot'||!npcCraftFree(n))return [];
  const c=CONFIG.workshop,i=n.loc,slots=stationSlots(i,'forge'),own=rentalOf(n);
  if(!slots||own&&(own.town!==i||own.kind!=='forge')||!own&&rentalsAt(i,'forge').length>=slots)return [];
  const out=goodIds.indexOf('pot'),reserve=personReserve(n),wage=craftWage(n),left=own?own.until-s.worldMinute:0,begun=n.craft?1:0,plans=[];
  for(let b=1;b<=c.npcBatches;b++){
    const f=workForecast(n.stamina,craftUnits('pot')*b-(n.craft?.units??0));
    if(f.stamina<lifeConfig.npcRestBelow&&b>1)break;
    const rents=Math.ceil(Math.max(0,f.minutes-left)/c.minutes);if(rents*c.minutes+left>c.maxMinutes)break;
    let cost=rents*c.fee,ownValue=0;
    for(const [g,q] of craftNeeds('pot')){const need=q*(b-begun),have=Math.min(need,n.cargo[g]);cost+=craftPurchase(i,g,need-have);if(have)ownValue+=craftSale(n,g,have);}
    if(n.gold-cost<reserve)break;
    const gain=craftSale(n,out,b)-ownValue-cost;
    plans.push({kind:'pot',b,to:null,rents,cost,reserve,minutes:f.minutes,rate:gain*60/f.minutes,net:gain-wage*f.minutes/60});
  }
  return plans;
}
function npcPotPlan(n){return npcPotPlans(n).filter(p=>p.net>0).sort((a,b)=>b.net-a.net||a.b-b.b)[0]??null;}
// A merchant may also take the pots to the next town, by the prices last seen there.
function merchantPotPlans(n){
  const here=npcPotPlans(n),all=[...here];
  for(const p of here)for(const to of adj(n.loc)){
    const o=n.marketKnowledge?.[to];if(!o||!n.placeKnowledge.routes.includes(roadBetween(n.loc,to).id))continue;
    const trip=npcTravelChoice(n,to,'haul-goods',{profit:0});
    if(!trip||trip.fare||s.worldMinute+p.minutes+trip.minutes-o.at>2*MINUTES_PER_DAY)continue;
    const sales=merchantObservedSales(n,goodIds.indexOf('pot'),to);if(sales.length<p.b)continue;
    const food=Math.max(p.reserve,Math.max(0,lifeConfig.npcBuyBelow-(personalFood(n)-trip.meals-Math.ceil(p.b/4)))*price(to,0,o.stock[0]));if(n.gold-p.cost<food)continue;
    const {mealCost,timeCost}=merchantTravelCost(n,trip);
    all.push({...p,to,net:sales.slice(0,p.b).reduce((a,x)=>a+x,0)-p.cost-craftWage(n)*p.minutes/60-mealCost-timeCost});
  }
  return all;
}
function startNpcPots(n,p){
  for(const [g,q] of craftNeeds('pot')){const missing=q*(p.b-(n.craft?1:0))-n.cargo[g];if(missing>0&&!npcBuyMaterials(n,g,missing))return false;}
  for(let k=0;k<p.rents;k++)if(!rentStation(n,'forge',p.reserve))return false;
  n.craftJob={kind:'pot',to:p.to};return npcCraftJob(n);
}
// A started job goes on while the forge is theirs. A half-done pot is worth one more rental; without
// one the materials come back. No pot is begun that the time left is too short for.
function npcPotJob(n){
  if(!rentalHere(n,'pot')){
    if(n.craft?.kind!=='pot')return false;
    if(!rentStation(n,'forge',personReserve(n))){craftCancel(n);return false;}
  }
  if(!n.craft&&workForecast(n.stamina,craftUnits('pot')).minutes>rentLeft(n,'pot'))return false;
  return craftReady(n,'pot')&&startNpcActivity(n,'pot','make-goods');
}
// Iron and wood somebody keeps back from the ordinary sale because pots pay better.
function npcPotKeeps(n,g){
  if(!WORKSHOP_GOODS||n.role==='merchant'||!['iron','wood'].includes(goodIds[g]))return 0;
  const p=npcPotPlan(n);return p?Math.min(n.cargo[g],p.b):0;
}
